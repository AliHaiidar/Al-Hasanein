import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import type { DbClient } from "@/repositories/transaction";

const imageSelect = {
  id: true,
  product_id: true,
  image_url: true,
  storage_key: true,
  is_main: true,
  sort_order: true,
  created_at: true,
} satisfies Prisma.productImageSelect;

export type ProductImageRow = Prisma.productImageGetPayload<{ select: typeof imageSelect }>;

export function countForProduct(productId: number, db: DbClient = prisma): Promise<number> {
  return db.productImage.count({ where: { product_id: productId } });
}

export async function hasMainImage(productId: number, db: DbClient = prisma): Promise<boolean> {
  return (await db.productImage.count({ where: { product_id: productId, is_main: true } })) > 0;
}

/** The next free sort_order (after the last image). */
export async function nextSortOrder(productId: number, db: DbClient = prisma): Promise<number> {
  const result = await db.productImage.aggregate({ where: { product_id: productId }, _max: { sort_order: true } });
  return (result._max.sort_order ?? -1) + 1;
}

export function create(
  data: { product_id: number; image_url: string; storage_key: string; is_main: boolean; sort_order: number },
  db: DbClient = prisma,
): Promise<ProductImageRow> {
  return db.productImage.create({ data, select: imageSelect });
}

/** An image only if it belongs to that product. */
export function findForProduct(productId: number, imageId: number, db: DbClient = prisma): Promise<ProductImageRow | null> {
  return db.productImage.findFirst({ where: { id: imageId, product_id: productId }, select: imageSelect });
}

export async function clearMain(productId: number, db: DbClient = prisma): Promise<void> {
  await db.productImage.updateMany({ where: { product_id: productId, is_main: true }, data: { is_main: false } });
}

export function update(
  imageId: number,
  data: { is_main?: boolean; sort_order?: number },
  db: DbClient = prisma,
): Promise<ProductImageRow> {
  return db.productImage.update({ where: { id: imageId }, data, select: imageSelect });
}

export async function remove(imageId: number, db: DbClient = prisma): Promise<void> {
  await db.productImage.deleteMany({ where: { id: imageId } });
}

/** The first image by sort_order, used to pick a new main image. */
export function findFirstForProduct(productId: number, db: DbClient = prisma): Promise<ProductImageRow | null> {
  return db.productImage.findFirst({
    where: { product_id: productId },
    orderBy: [{ sort_order: "asc" }, { id: "asc" }],
    select: imageSelect,
  });
}
