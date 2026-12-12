import { Prisma, type product_status } from "@/generated/prisma/client";
import { buildProductSearchText, normaliseSearchText } from "@/domain/arabicSearch";
import { normaliseProductCode, publishProblems, type SpecRow } from "@/domain/productRules";
import { requirePermission, type StaffContext } from "@/lib/auth";
import { AppError, notFound, type FieldError } from "@/lib/errors";
import { validationError } from "@/lib/http";
import { logger } from "@/lib/logger";
import { isUniqueViolation } from "@/lib/prismaErrors";
import * as categoryRepository from "@/repositories/categoryRepository";
import * as productImageRepository from "@/repositories/productImageRepository";
import * as productRepository from "@/repositories/productRepository";
import { withTransaction } from "@/repositories/transaction";
import {
  toAdminProductDto,
  toProductCardDto,
  toProductPageDto,
  type AdminProductDto,
} from "@/services/productDto";

const PRODUCT_NOT_FOUND = "المنتج غير موجود";
const CANNOT_PUBLISH = "لا يمكن نشر المنتج قبل استكمال الشروط";
const PUBLISHED_RULES = "لا يمكن حفظ هذا التعديل على منتج منشور؛ ألغِ النشر أولاً";

export interface ListQuery {
  categoryId?: number;
  q?: string;
  page: number;
  pageSize: number;
}

// ---------- Storefront (no session) ----------

/** FR-005, FR-010, FR-011, FR-015: published products in active categories, newest first. */
export async function listStorefrontProducts(query: ListQuery) {
  const { items, total } = await productRepository.listStorefront(listFilter(query));
  return { items: items.map(toProductCardDto), total, page: query.page, page_size: query.pageSize };
}

/** FR-016, FR-N4: a hidden product (draft or inactive category) is 404. */
export async function getStorefrontProduct(id: number) {
  const row = await productRepository.findStorefrontById(id);
  if (!row) throw notFound(PRODUCT_NOT_FOUND);
  return toProductPageDto(row);
}

// ---------- Admin ("products.manage") ----------

export async function listAdminProducts(staff: StaffContext, query: ListQuery & { status?: product_status }) {
  requirePermission(staff, "products.manage");
  const { items, total } = await productRepository.listAdmin({ ...listFilter(query), status: query.status });
  return { items: items.map(toAdminProductDto), total, page: query.page, page_size: query.pageSize };
}

export async function getAdminProduct(staff: StaffContext, id: number): Promise<AdminProductDto> {
  requirePermission(staff, "products.manage");
  const row = await productRepository.findAdminById(id);
  if (!row) throw notFound(PRODUCT_NOT_FOUND);
  return toAdminProductDto(row);
}

export interface ProductInput {
  category_id: number;
  name_ar: string;
  product_code: string;
  description_ar?: string | null;
  price_usd: number;
  stock_qty: number;
  specs?: SpecRow[];
}

/** FR-067a: new products start as Draft. A taken code is 422 `{ product_code, TAKEN }`. */
export async function createProduct(staff: StaffContext, input: ProductInput): Promise<AdminProductDto> {
  requirePermission(staff, "products.manage");
  await requireCategoryExists(input.category_id);

  const productCode = normaliseProductCode(input.product_code);
  const row = await saveWithUniqueCode(() =>
    productRepository.create({
      category_id: input.category_id,
      name_ar: input.name_ar,
      product_code: productCode,
      description_ar: input.description_ar ?? null,
      price_usd: toDecimal(input.price_usd),
      stock_quantity: input.stock_qty,
      specs: (input.specs ?? []) as unknown as Prisma.InputJsonValue,
      search_text: buildProductSearchText(input.name_ar, productCode),
    }),
  );
  logger.info("product created", { event: "product.created", product_id: row.id });
  return toAdminProductDto(row);
}

export type ProductUpdate = Partial<Omit<ProductInput, "stock_qty">>;

/**
 * FR-067a, FR-071. Specs are saved as sent (the whole list replaces the old one).
 * On a PUBLISHED product, an edit that would break the publish rules (price 0, inactive
 * category) is refused with 409; unpublish first (owner decision).
 */
export async function updateProduct(staff: StaffContext, id: number, input: ProductUpdate): Promise<AdminProductDto> {
  requirePermission(staff, "products.manage");

  const row = await saveWithUniqueCode(() =>
    withTransaction(async (tx) => {
      const current = await productRepository.lockForUpdate(id, tx);
      if (!current) throw notFound(PRODUCT_NOT_FOUND);

      const categoryId = input.category_id ?? current.category_id;
      const category = await categoryRepository.findById(categoryId, tx);
      if (!category) throw validationError([{ field: "category_id", reason: "NOT_FOUND" }]);

      if (current.status === "published") {
        const problems = publishProblems({
          priceUsd: input.price_usd ?? Number(current.price_usd),
          categoryActive: category.is_active,
          hasMainImage: true, // editing fields never removes images
        });
        if (problems.length > 0) throw new AppError(409, "PUBLISH_REQUIREMENTS", PUBLISHED_RULES, problems);
      }

      const nameAr = input.name_ar ?? current.name_ar;
      const productCode = input.product_code !== undefined ? normaliseProductCode(input.product_code) : current.product_code;
      return productRepository.update(
        id,
        {
          category_id: input.category_id,
          name_ar: input.name_ar,
          product_code: input.product_code !== undefined ? productCode : undefined,
          description_ar: input.description_ar,
          price_usd: input.price_usd !== undefined ? toDecimal(input.price_usd) : undefined,
          specs: input.specs !== undefined ? (input.specs as unknown as Prisma.InputJsonValue) : undefined,
          search_text: buildProductSearchText(nameAr, productCode),
        },
        tx,
      );
    }),
  );

  logger.info("product updated", { event: "product.updated", product_id: id, changed: Object.keys(input) });
  return toAdminProductDto(row);
}

/**
 * FR-067b. Draft -> Published only when it has a main image, an active category and a price
 * above 0; otherwise 409 with every failing rule. Publishing a published product changes nothing.
 */
export async function publishProduct(staff: StaffContext, id: number): Promise<AdminProductDto> {
  requirePermission(staff, "products.manage");

  const row = await withTransaction(async (tx) => {
    const current = await productRepository.lockForUpdate(id, tx);
    if (!current) throw notFound(PRODUCT_NOT_FOUND);
    if (current.status !== "published") {
      const category = await categoryRepository.findById(current.category_id, tx);
      const problems = publishProblems({
        priceUsd: Number(current.price_usd),
        categoryActive: category?.is_active === true,
        hasMainImage: await productImageRepository.hasMainImage(id, tx),
      });
      if (problems.length > 0) throw new AppError(409, "PUBLISH_REQUIREMENTS", CANNOT_PUBLISH, problems);
      await productRepository.setStatus(id, "published", tx);
    }
    return productRepository.findAdminById(id, tx);
  });

  logger.info("product published", { event: "product.published", product_id: id });
  return toAdminProductDto(requireRow(row));
}

/** FR-067b. Published -> Draft. Unpublishing a draft changes nothing. */
export async function unpublishProduct(staff: StaffContext, id: number): Promise<AdminProductDto> {
  requirePermission(staff, "products.manage");

  const row = await withTransaction(async (tx) => {
    const current = await productRepository.lockForUpdate(id, tx);
    if (!current) throw notFound(PRODUCT_NOT_FOUND);
    if (current.status !== "draft") await productRepository.setStatus(id, "draft", tx);
    return productRepository.findAdminById(id, tx);
  });

  logger.info("product unpublished", { event: "product.unpublished", product_id: id });
  return toAdminProductDto(requireRow(row));
}

/** FR-070: a whole number of 0 or more; a unique piece has stock 1. */
export async function setProductStock(staff: StaffContext, id: number, stock: number): Promise<AdminProductDto> {
  requirePermission(staff, "products.manage");
  const row = await productRepository.setStock(id, stock);
  if (!row) throw notFound(PRODUCT_NOT_FOUND);
  logger.info("product stock set", { event: "product.stock_set", product_id: id, stock_qty: stock });
  return toAdminProductDto(row);
}

// ---------- helpers ----------

function listFilter(query: ListQuery): productRepository.ListFilter {
  const search = query.q ? normaliseSearchText(query.q) : "";
  return {
    categoryId: query.categoryId,
    search: search || undefined,
    skip: (query.page - 1) * query.pageSize,
    take: query.pageSize,
  };
}

async function requireCategoryExists(categoryId: number): Promise<void> {
  if (!(await categoryRepository.findById(categoryId))) {
    throw validationError([{ field: "category_id", reason: "NOT_FOUND" }]);
  }
}

/** Turns a duplicate product code into 422 `{ product_code, TAKEN }`. */
async function saveWithUniqueCode<T>(save: () => Promise<T>): Promise<T> {
  try {
    return await save();
  } catch (err) {
    if (isUniqueViolation(err)) {
      const taken: FieldError = { field: "product_code", reason: "TAKEN" };
      throw validationError([taken]);
    }
    throw err;
  }
}

/** Prices arrive as JSON numbers with at most 2 decimals; stored exactly as Decimal(10,2). */
function toDecimal(value: number): Prisma.Decimal {
  return new Prisma.Decimal(value.toFixed(2));
}

function requireRow<T>(row: T | null): T {
  if (!row) throw notFound(PRODUCT_NOT_FOUND);
  return row;
}
