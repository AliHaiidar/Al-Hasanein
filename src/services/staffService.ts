import type { staff_role } from "@/generated/prisma/client";
import { normaliseEmail } from "@/domain/email";
import { requirePermission, type StaffContext } from "@/lib/auth";
import { AppError, notFound } from "@/lib/errors";
import { validationError } from "@/lib/http";
import { logger } from "@/lib/logger";
import { hashPassword } from "@/lib/passwords";
import { isUniqueViolation } from "@/lib/prismaErrors";
import * as sessionRepository from "@/repositories/sessionRepository";
import * as staffRepository from "@/repositories/staffRepository";
import type { StaffRow } from "@/repositories/staffRepository";
import { withTransaction } from "@/repositories/transaction";

// Staff accounts are owner-only (FR-N2, FR-N3): every function checks "staff.manage" first.

const STAFF_NOT_FOUND = "الحساب غير موجود";
const CANNOT_DEACTIVATE_SELF = "لا يمكنك إيقاف حسابك";

export function listStaff(actor: StaffContext): Promise<StaffRow[]> {
  requirePermission(actor, "staff.manage");
  return staffRepository.listAll();
}

/**
 * FR-N2. The email is saved trimmed and lower-case, like login compares it.
 * A taken email is a 422 field error `{ field: "email", reason: "TAKEN" }`.
 * An owner may create other owners.
 */
export async function createStaff(
  actor: StaffContext,
  data: { email: string; password: string; role: staff_role },
): Promise<StaffRow> {
  requirePermission(actor, "staff.manage");

  const passwordHash = await hashPassword(data.password);
  try {
    const created = await staffRepository.create({
      email: normaliseEmail(data.email),
      password_hash: passwordHash,
      role: data.role,
    });
    logger.info("staff created", { event: "staff.created", target_staff_id: created.id, role: created.role });
    return created;
  } catch (err) {
    if (isUniqueViolation(err)) throw validationError([{ field: "email", reason: "TAKEN" }]);
    throw err;
  }
}

/**
 * Deactivate or reactivate (FR-N2). Deactivating ends all the account's sessions in the same
 * transaction, so it is locked out at once. An owner cannot deactivate their own account (409),
 * so at least one active owner always remains.
 */
export async function setStaffActive(actor: StaffContext, id: string, isActive: boolean): Promise<StaffRow> {
  requirePermission(actor, "staff.manage");
  if (!isActive && id === actor.id) {
    throw new AppError(409, "CANNOT_DEACTIVATE_SELF", CANNOT_DEACTIVATE_SELF);
  }

  const { staff, endedSessions } = await withTransaction(async (tx) => {
    const updated = await staffRepository.setActive(id, isActive, tx);
    if (!updated) throw notFound(STAFF_NOT_FOUND);
    const ended = isActive ? 0 : await sessionRepository.deleteAllForStaff(id, undefined, tx);
    return { staff: updated, endedSessions: ended };
  });

  logger.info(isActive ? "staff reactivated" : "staff deactivated", {
    event: isActive ? "staff.reactivated" : "staff.deactivated",
    target_staff_id: id,
    ended_sessions: endedSessions,
  });
  return staff;
}

/**
 * The owner sets a new password (FR-N2). All the account's sessions end, so it must log in
 * again with the new password. When owners reset their own password, the session they are
 * using is kept and only their other sessions end.
 */
export async function resetStaffPassword(actor: StaffContext, id: string, newPassword: string): Promise<void> {
  requirePermission(actor, "staff.manage");

  const passwordHash = await hashPassword(newPassword);
  const keepSession = id === actor.id ? actor.sessionId : undefined;

  const endedSessions = await withTransaction(async (tx) => {
    if (!(await staffRepository.setPasswordHash(id, passwordHash, tx))) throw notFound(STAFF_NOT_FOUND);
    return sessionRepository.deleteAllForStaff(id, keepSession, tx);
  });

  logger.info("staff password reset", {
    event: "staff.password_reset",
    target_staff_id: id,
    own_account: id === actor.id,
    ended_sessions: endedSessions,
  });
}
