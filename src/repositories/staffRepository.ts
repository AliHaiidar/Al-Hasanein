import type { Prisma, staff_role } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import type { DbClient } from "@/repositories/transaction";

/** Public fields of a staff account. Never includes `password_hash`. */
const staffSelect = {
  id: true,
  email: true,
  role: true,
  is_active: true,
  created_at: true,
} satisfies Prisma.staffSelect;

export type StaffRow = Prisma.staffGetPayload<{ select: typeof staffSelect }>;
export type StaffLoginRow = StaffRow & { password_hash: string };

/** Login only: the one lookup that returns the password hash. `email` must already be normalised. */
export function findByEmailForLogin(email: string, db: DbClient = prisma): Promise<StaffLoginRow | null> {
  return db.staff.findUnique({
    where: { email },
    select: { ...staffSelect, password_hash: true },
  });
}

/** Every staff account, oldest first. */
export function listAll(db: DbClient = prisma): Promise<StaffRow[]> {
  return db.staff.findMany({ select: staffSelect, orderBy: { created_at: "asc" } });
}

export function findById(id: string, db: DbClient = prisma): Promise<StaffRow | null> {
  return db.staff.findUnique({ where: { id }, select: staffSelect });
}

/** Throws a unique-constraint error (P2002) when the email is taken. */
export function create(
  data: { email: string; password_hash: string; role: staff_role },
  db: DbClient = prisma,
): Promise<StaffRow> {
  return db.staff.create({ data, select: staffSelect });
}

/** Returns null when the account does not exist. */
export async function setActive(id: string, isActive: boolean, db: DbClient = prisma): Promise<StaffRow | null> {
  const { count } = await db.staff.updateMany({ where: { id }, data: { is_active: isActive } });
  return count === 1 ? findById(id, db) : null;
}

/** Returns false when the account does not exist. */
export async function setPasswordHash(id: string, passwordHash: string, db: DbClient = prisma): Promise<boolean> {
  const { count } = await db.staff.updateMany({ where: { id }, data: { password_hash: passwordHash } });
  return count === 1;
}

/** FR-N1: emails of every active staff account (owners included). */
export async function listActiveEmails(db: DbClient = prisma): Promise<string[]> {
  const rows = await db.staff.findMany({ where: { is_active: true }, select: { email: true } });
  return rows.map((row) => row.email);
}
