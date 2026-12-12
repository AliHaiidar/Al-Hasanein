import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import type { DbClient } from "@/repositories/transaction";

const areaSelect = {
  id: true,
  name_ar: true,
  fee_usd: true,
  is_active: true,
  created_at: true,
} satisfies Prisma.deliveryAreasSelect;

export type DeliveryAreaRow = Prisma.deliveryAreasGetPayload<{ select: typeof areaSelect }>;

/** Owner decision: listed by name, A to Z. */
const byName = [{ name_ar: "asc" }, { id: "asc" }] satisfies Prisma.deliveryAreasOrderByWithRelationInput[];

/** Checkout list: active areas only (FR-045). */
export function listActive(db: DbClient = prisma): Promise<DeliveryAreaRow[]> {
  return db.deliveryAreas.findMany({ where: { is_active: true }, select: areaSelect, orderBy: byName });
}

export function listAll(db: DbClient = prisma): Promise<DeliveryAreaRow[]> {
  return db.deliveryAreas.findMany({ select: areaSelect, orderBy: byName });
}

/** Used by orders: the area and its current fee. */
export function findById(id: number, db: DbClient = prisma): Promise<DeliveryAreaRow | null> {
  return db.deliveryAreas.findUnique({ where: { id }, select: areaSelect });
}

/** Throws P2002 when the name is taken. */
export function create(
  data: { name_ar: string; fee_usd: Prisma.Decimal },
  db: DbClient = prisma,
): Promise<DeliveryAreaRow> {
  return db.deliveryAreas.create({ data, select: areaSelect });
}

/** Returns null when the area does not exist. Throws P2002 when the new name is taken. */
export async function update(
  id: number,
  data: { name_ar?: string; fee_usd?: Prisma.Decimal; is_active?: boolean },
  db: DbClient = prisma,
): Promise<DeliveryAreaRow | null> {
  const { count } = await db.deliveryAreas.updateMany({ where: { id }, data });
  return count === 1 ? findById(id, db) : null;
}
