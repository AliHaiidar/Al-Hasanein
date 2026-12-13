import { Prisma, type product_status } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import type { DbClient } from "@/repositories/transaction";

const imageSelect = {
  id: true,
  image_url: true,
  is_main: true,
  sort_order: true,
  created_at: true,
} satisfies Prisma.productImageSelect;

const imageOrder = [{ sort_order: "asc" }, { id: "asc" }] satisfies Prisma.productImageOrderByWithRelationInput[];

/** Newest first (owner decision for v0; sorting options are FR-013, v1). */
const listOrder = [{ created_at: "desc" }, { id: "desc" }] satisfies Prisma.productOrderByWithRelationInput[];

const adminSelect = {
  id: true,
  category_id: true,
  product_code: true,
  name_ar: true,
  description_ar: true,
  price_usd: true,
  stock_quantity: true,
  status: true,
  specs: true,
  created_at: true,
  updated_at: true,
  productImages: { select: imageSelect, orderBy: imageOrder },
} satisfies Prisma.productSelect;

export type AdminProductRow = Prisma.productGetPayload<{ select: typeof adminSelect }>;

const cardSelect = {
  id: true,
  name_ar: true,
  price_usd: true,
  stock_quantity: true,
  productImages: { select: { image_url: true }, where: { is_main: true }, take: 1 },
} satisfies Prisma.productSelect;

export type ProductCardRow = Prisma.productGetPayload<{ select: typeof cardSelect }>;

const pageSelect = {
  id: true,
  category_id: true,
  product_code: true,
  name_ar: true,
  description_ar: true,
  price_usd: true,
  stock_quantity: true,
  specs: true,
  productImages: { select: imageSelect, orderBy: imageOrder },
} satisfies Prisma.productSelect;

export type ProductPageRow = Prisma.productGetPayload<{ select: typeof pageSelect }>;

export interface Page<T> {
  items: T[];
  total: number;
}

export interface ListFilter {
  categoryId?: number;
  /** Already normalised with normaliseSearchText. */
  search?: string;
  skip: number;
  take: number;
}

/** Storefront: published products in active categories only (FR-005, owner decision). */
const visibleOnStorefront = {
  status: "published",
  Category: { is_active: true },
} satisfies Prisma.productWhereInput;

export async function listStorefront(filter: ListFilter, db: DbClient = prisma): Promise<Page<ProductCardRow>> {
  const where: Prisma.productWhereInput = {
    ...visibleOnStorefront,
    ...(filter.categoryId !== undefined ? { category_id: filter.categoryId } : {}),
    ...(filter.search ? { search_text: { contains: filter.search } } : {}),
  };
  const [items, total] = await Promise.all([
    db.product.findMany({ where, select: cardSelect, orderBy: listOrder, skip: filter.skip, take: filter.take }),
    db.product.count({ where }),
  ]);
  return { items, total };
}

export function findStorefrontById(id: number, db: DbClient = prisma): Promise<ProductPageRow | null> {
  return db.product.findFirst({ where: { id, ...visibleOnStorefront }, select: pageSelect });
}

export async function listAdmin(
  filter: ListFilter & { status?: product_status },
  db: DbClient = prisma,
): Promise<Page<AdminProductRow>> {
  const where: Prisma.productWhereInput = {
    ...(filter.status ? { status: filter.status } : {}),
    ...(filter.categoryId !== undefined ? { category_id: filter.categoryId } : {}),
    ...(filter.search ? { search_text: { contains: filter.search } } : {}),
  };
  const [items, total] = await Promise.all([
    db.product.findMany({ where, select: adminSelect, orderBy: listOrder, skip: filter.skip, take: filter.take }),
    db.product.count({ where }),
  ]);
  return { items, total };
}

export function findAdminById(id: number, db: DbClient = prisma): Promise<AdminProductRow | null> {
  return db.product.findUnique({ where: { id }, select: adminSelect });
}

export interface ProductWriteData {
  category_id: number;
  name_ar: string;
  product_code: string;
  description_ar: string | null;
  price_usd: Prisma.Decimal;
  stock_quantity: number;
  specs: Prisma.InputJsonValue;
  search_text: string;
}

/** New products start as draft (FR-067a). Throws P2002 when the product code is taken. */
export function create(data: ProductWriteData, db: DbClient = prisma): Promise<AdminProductRow> {
  return db.product.create({ data: { ...data, status: "draft" }, select: adminSelect });
}

/** Throws P2002 when the product code is taken. The caller has already checked the product exists. */
export function update(
  id: number,
  data: Partial<Omit<ProductWriteData, "stock_quantity">>,
  db: DbClient = prisma,
): Promise<AdminProductRow> {
  return db.product.update({ where: { id }, data, select: adminSelect });
}

export function setStatus(id: number, status: product_status, db: DbClient = prisma): Promise<AdminProductRow> {
  return db.product.update({ where: { id }, data: { status }, select: adminSelect });
}

/** Returns null when the product does not exist. */
export async function setStock(id: number, stock: number, db: DbClient = prisma): Promise<AdminProductRow | null> {
  const { count } = await db.product.updateMany({ where: { id }, data: { stock_quantity: stock } });
  return count === 1 ? findAdminById(id, db) : null;
}

export interface LockedProduct {
  id: number;
  status: product_status;
  category_id: number;
  price_usd: Prisma.Decimal;
  name_ar: string;
  product_code: string;
}

/**
 * Locks the product row until the transaction ends (SELECT ... FOR UPDATE), so publish, edits
 * and image changes on the same product run one after another. Must be called inside a transaction.
 */
export async function lockForUpdate(id: number, tx: Prisma.TransactionClient): Promise<LockedProduct | null> {
  const rows = await tx.$queryRaw<LockedProduct[]>`
    SELECT "id", "status", "category_id", "price_usd", "name_ar", "product_code"
    FROM "product" WHERE "id" = ${id} FOR UPDATE`;
  return rows[0] ?? null;
}

export interface OrderableProduct {
  id: number;
  name_ar: string;
  price_usd: Prisma.Decimal;
  stock_quantity: number;
  status: product_status;
  category_active: boolean;
}

/**
 * Locks the products of an order (FR-051, NFR-022) until the transaction ends, in id order so
 * two orders sharing products cannot deadlock. Missing ids are simply absent from the result.
 */
export function lockForOrder(ids: number[], tx: Prisma.TransactionClient): Promise<OrderableProduct[]> {
  if (ids.length === 0) return Promise.resolve([]);
  return tx.$queryRaw<OrderableProduct[]>`
    SELECT p."id", p."name_ar", p."price_usd", p."stock_quantity", p."status",
           c."is_active" AS "category_active"
    FROM "product" p JOIN "category" c ON c."id" = p."category_id"
    WHERE p."id" IN (${Prisma.join(ids)})
    ORDER BY p."id"
    FOR UPDATE OF p`;
}

/**
 * Takes `quantity` from stock only if enough is left (guarded update). Returns false when not,
 * so a one-of-a-kind piece can never be sold twice (FR-029, NFR-022).
 */
export async function decrementStock(id: number, quantity: number, tx: Prisma.TransactionClient): Promise<boolean> {
  const { count } = await tx.product.updateMany({
    where: { id, stock_quantity: { gte: quantity } },
    data: { stock_quantity: { decrement: quantity } },
  });
  return count === 1;
}

/** Puts stock back when an order is cancelled (FR-063). */
export async function incrementStock(id: number, quantity: number, tx: Prisma.TransactionClient): Promise<void> {
  await tx.product.updateMany({ where: { id }, data: { stock_quantity: { increment: quantity } } });
}
