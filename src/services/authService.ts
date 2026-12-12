import { normaliseEmail } from "@/domain/email";
import { SESSION_HOURS, type StaffContext } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { verifyPasswordOrDummy } from "@/lib/passwords";
import { RULES, assertNotLimited, recordFailure } from "@/lib/rateLimit";
import { hashToken, newSessionToken } from "@/lib/tokens";
import * as sessionRepository from "@/repositories/sessionRepository";
import * as staffRepository from "@/repositories/staffRepository";
import type { StaffRow } from "@/repositories/staffRepository";

const INVALID_CREDENTIALS_MESSAGE = "البريد الإلكتروني أو كلمة المرور غير صحيحة";

export interface LoginResult {
  token: string;
  expiresAt: Date;
  staff: StaffRow;
}

/**
 * Admin login (FR-066).
 * - 429 while this IP has 5 failed attempts in the last 15 minutes (NFR-013).
 * - Unknown email, wrong password and deactivated account (FR-N2) all give the same 401 with the
 *   same message, and take about the same time, so the response never reveals which emails exist.
 * - On success: a new random session token; only its hash is stored. Expires in SESSION_HOURS.
 */
export async function login(email: string, password: string, ip: string): Promise<LoginResult> {
  await assertNotLimited(RULES.adminLoginFailures, ip);

  const staff = await staffRepository.findByEmailForLogin(normaliseEmail(email));
  const passwordOk = await verifyPasswordOrDummy(password, staff?.password_hash);

  if (!staff || !passwordOk || !staff.is_active) {
    const failures = await recordFailure(RULES.adminLoginFailures, ip);
    logger.warn("admin login failed", {
      event: "auth.login_failed",
      reason: !staff ? "unknown_email" : !passwordOk ? "wrong_password" : "account_inactive",
      staff_id: staff?.id,
      failures_from_ip: failures,
    });
    throw new AppError(401, "INVALID_CREDENTIALS", INVALID_CREDENTIALS_MESSAGE);
  }

  const token = newSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_HOURS * 60 * 60 * 1000);
  await sessionRepository.deleteExpiredForStaff(staff.id);
  await sessionRepository.create({ token_hash: hashToken(token), staff_id: staff.id, expires_at: expiresAt });

  logger.info("admin login", { event: "auth.login_succeeded", staff_id: staff.id, role: staff.role });
  return { token, expiresAt, staff: toStaff(staff) };
}

/** Ends the current session at once (the row is deleted, so the cookie stops working). */
export async function logout(staff: StaffContext): Promise<void> {
  await sessionRepository.deleteById(staff.sessionId);
  logger.info("admin logout", { event: "auth.logout", staff_id: staff.id });
}

function toStaff(row: StaffRow): StaffRow {
  return { id: row.id, email: row.email, role: row.role, is_active: row.is_active, created_at: row.created_at };
}
