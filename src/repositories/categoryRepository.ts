import { Prisma, type product_status } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { isRecordNotFound } from "@/lib/prismaErrors";

/** The shared client or a transaction client, so services can run several calls atomically. */
export type DbClient = typeof prisma | Prisma.TransactionClient;

const categorySelect = {
  id: true,
  name_ar: true,
  is_active: true,
  created_at: true,
} satisfies Prisma.categorySelect;

export type CategoryRow = Prisma.categoryGetPayload<{ select: typeof categorySelect }>;

export interface CategoryCreateData {
  name_ar: string;
}

export interface CategoryUpdateData {
  name_ar?: string;
  is_active?: boolean;
}

/** Storefront list: active categories only (FR-002, FR-004). */
export function listActive(db: DbClient = prisma): Promise<CategoryRow[]> {
  return db.category.findMany({
    where: { is_active: true },
    select: categorySelect,
    orderBy: { id: "asc" },
  });
}

/** Admin list: every category, including inactive ones. */
export function listAll(db: DbClient = prisma): Promise<CategoryRow[]> {
  return db.category.findMany({
    select: categorySelect,
    orderBy: { id: "asc" },
  });
}

export function findById(id: number, db: DbClient = prisma): Promise<CategoryRow | null> {
  return db.category.findUnique({ where: { id }, select: categorySelect });
}

/** True when the category exists and is active (used before saving a product into it). */
export async function isActive(id: number, db: DbClient = prisma): Promise<boolean> {
  const row = await db.category.findUnique({ where: { id }, select: { is_active: true } });
  return row?.is_active === true;
}

export function create(data: CategoryCreateData, db: DbClient = prisma): Promise<CategoryRow> {
  return db.category.create({
    data: { name_ar: data.name_ar },
    select: categorySelect,
  });
}

/** Rename and/or (de)activate (FR-068). Returns null when the category does not exist. */
export async function update(
  id: number,
  data: CategoryUpdateData,
  db: DbClient = prisma,
): Promise<CategoryRow | null> {
  try {
    return await db.category.update({
      where: { id },
      data: { name_ar: data.name_ar, is_active: data.is_active },
      select: categorySelect,
    });
  } catch (err) {
    if (isRecordNotFound(err)) return null;
    throw err;
  }
}

/**
 * Deletes the category. Returns false when it does not exist.
 * The service must check `countProducts` first (FR-068); the foreign key on
 * `product.category_id` also blocks the delete while any product points at it.
 */
export async function remove(id: number, db: DbClient = prisma): Promise<boolean> {
  const { count } = await db.category.deleteMany({ where: { id } });
  return count === 1;
}

/** Number of products in the category, optionally only those with one status. */
export function countProducts(
  categoryId: number,
  status?: product_status,
  db: DbClient = prisma,
): Promise<number> {
  return db.product.count({
    where: { category_id: categoryId, ...(status ? { status } : {}) },
  });
}
