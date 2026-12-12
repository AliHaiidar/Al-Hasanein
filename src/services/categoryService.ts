import { requirePermission, type StaffContext } from "@/lib/auth";
import { AppError, notFound } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { isForeignKeyViolation } from "@/lib/prismaErrors";
import * as categoryRepository from "@/repositories/categoryRepository";
import type {
  CategoryCreateData,
  CategoryRow,
  CategoryUpdateData,
} from "@/repositories/categoryRepository";
import { withTransaction } from "@/repositories/transaction";

// Admin functions take the signed-in staff member and check "categories.manage"
// (src/domain/permissions.ts). The route handler has already checked the session (401).

const CATEGORY_NOT_FOUND = "التصنيف غير موجود";
const CATEGORY_HAS_PRODUCTS = "لا يمكن حذف تصنيف ما زالت فيه منتجات";

/** Storefront: active categories only (FR-002, FR-004). */
export function listActiveCategories(): Promise<CategoryRow[]> {
  return categoryRepository.listActive();
}

/** Admin: every category, including inactive ones. */
export function listAllCategories(staff: StaffContext): Promise<CategoryRow[]> {
  requirePermission(staff, "categories.manage");
  return categoryRepository.listAll();
}

/** FR-068. */
export async function createCategory(staff: StaffContext, data: CategoryCreateData): Promise<CategoryRow> {
  requirePermission(staff, "categories.manage");
  const category = await categoryRepository.create(data);
  logger.info("category created", { event: "category.created", category_id: category.id });
  return category;
}

/** Rename and/or (de)activate a category (FR-068). */
export async function updateCategory(
  staff: StaffContext,
  id: number,
  data: CategoryUpdateData,
): Promise<CategoryRow> {
  requirePermission(staff, "categories.manage");
  const category = await categoryRepository.update(id, data);
  if (!category) throw notFound(CATEGORY_NOT_FOUND);
  logger.info("category updated", {
    event: "category.updated",
    category_id: id,
    changed: Object.keys(data).filter((key) => data[key as keyof CategoryUpdateData] !== undefined),
    is_active: category.is_active,
  });
  return category;
}

/**
 * FR-068: refuse (409) while the category still has products. Drafts count too: the
 * foreign key on product.category_id would block the delete anyway. The count and the
 * delete run in one transaction; a product added in between is caught by the foreign key.
 */
export async function deleteCategory(staff: StaffContext, id: number): Promise<void> {
  requirePermission(staff, "categories.manage");
  try {
    await withTransaction(async (tx) => {
      const category = await categoryRepository.findById(id, tx);
      if (!category) throw notFound(CATEGORY_NOT_FOUND);

      const products = await categoryRepository.countProducts(id, undefined, tx);
      if (products > 0) throw categoryHasProducts();

      await categoryRepository.remove(id, tx);
    });
  } catch (err) {
    if (isForeignKeyViolation(err)) {
      logger.warn("category delete blocked by foreign key", {
        event: "category.delete_race",
        category_id: id,
      });
      throw categoryHasProducts();
    }
    throw err;
  }
  logger.info("category deleted", { event: "category.deleted", category_id: id });
}

function categoryHasProducts(): AppError {
  return new AppError(409, "CATEGORY_HAS_PRODUCTS", CATEGORY_HAS_PRODUCTS);
}
