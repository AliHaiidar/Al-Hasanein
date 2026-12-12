import type { staff_role } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import type { DbClient } from "@/repositories/transaction";

export interface SessionWithStaff {
  id: string;
  expires_at: Date;
  staff: { id: string; role: staff_role; is_active: boolean };
}

export async function create(
  data: { token_hash: string; staff_id: string; expires_at: Date },
  db: DbClient = prisma,
): Promise<void> {
  await db.session.create({ data });
}

/** The session for a token hash, with the staff fields every admin request checks. */
export function findByTokenHash(tokenHash: string, db: DbClient = prisma): Promise<SessionWithStaff | null> {
  return db.session.findUnique({
    where: { token_hash: tokenHash },
    select: {
      id: true,
      expires_at: true,
      staff: { select: { id: true, role: true, is_active: true } },
    },
  });
}

export async function deleteById(id: string, db: DbClient = prisma): Promise<void> {
  await db.session.deleteMany({ where: { id } });
}

/**
 * Ends every session of a staff member (deactivation, password reset).
 * `exceptSessionId` keeps one session alive (the owner resetting their own password).
 * Returns how many sessions were ended.
 */
export async function deleteAllForStaff(
  staffId: string,
  exceptSessionId?: string,
  db: DbClient = prisma,
): Promise<number> {
  const { count } = await db.session.deleteMany({
    where: { staff_id: staffId, ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}) },
  });
  return count;
}

/** Housekeeping on login: drops this staff member's expired sessions. */
export async function deleteExpiredForStaff(staffId: string, db: DbClient = prisma): Promise<void> {
  await db.session.deleteMany({ where: { staff_id: staffId, expires_at: { lte: new Date() } } });
}
