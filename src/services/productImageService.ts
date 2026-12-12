import { randomUUID } from "node:crypto";
import { detectImageType } from "@/domain/imageFormat";
import { MAX_IMAGES_PER_PRODUCT } from "@/domain/productRules";
import { requirePermission, type StaffContext } from "@/lib/auth";
import { AppError, notFound } from "@/lib/errors";
import { validationError } from "@/lib/http";
import { toStorefrontWebp } from "@/lib/imageProcessing";
import { logger, serializeError } from "@/lib/logger";
import { deleteObject, putPublicObject } from "@/lib/storage";
import * as productImageRepository from "@/repositories/productImageRepository";
import * as productRepository from "@/repositories/productRepository";
import { withTransaction } from "@/repositories/transaction";
import { toImageDto, type ImageDto } from "@/services/productDto";

// All functions need "products.manage" (FR-069). Every change locks the product row first,
// so two staff members changing images of the same product cannot leave it without a main image.

const PRODUCT_NOT_FOUND = "المنتج غير موجود";
const IMAGE_NOT_FOUND = "الصورة غير موجودة";
const IMAGE_LIMIT = `لا يمكن إضافة أكثر من ${MAX_IMAGES_PER_PRODUCT} صور للمنتج`;

/**
 * FR-069, NFR-015, NFR-005. Checks the file content (not the name), converts it to one WebP of
 * 300 KB or less, uploads it, then saves the row. The first image of a product becomes its main
 * image automatically. At most MAX_IMAGES_PER_PRODUCT images (409 IMAGE_LIMIT_REACHED).
 */
export async function addProductImage(staff: StaffContext, productId: number, bytes: Uint8Array): Promise<ImageDto> {
  requirePermission(staff, "products.manage");

  // Cheap checks before the slow work (the limit is checked again under the lock).
  if (!(await productRepository.findAdminById(productId))) throw notFound(PRODUCT_NOT_FOUND);
  if ((await productImageRepository.countForProduct(productId)) >= MAX_IMAGES_PER_PRODUCT) throw imageLimit();
  if (!detectImageType(bytes)) throw validationError([{ field: "file", reason: "UNSUPPORTED_TYPE" }]);

  let webp: Buffer;
  try {
    webp = await toStorefrontWebp(Buffer.from(bytes));
  } catch {
    throw validationError([{ field: "file", reason: "UNREADABLE_IMAGE" }]);
  }

  const storageKey = `products/${productId}/${randomUUID()}.webp`;
  const imageUrl = await putPublicObject(storageKey, webp, "image/webp");

  try {
    const image = await withTransaction(async (tx) => {
      if (!(await productRepository.lockForUpdate(productId, tx))) throw notFound(PRODUCT_NOT_FOUND);
      if ((await productImageRepository.countForProduct(productId, tx)) >= MAX_IMAGES_PER_PRODUCT) throw imageLimit();
      return productImageRepository.create(
        {
          product_id: productId,
          image_url: imageUrl,
          storage_key: storageKey,
          is_main: !(await productImageRepository.hasMainImage(productId, tx)),
          sort_order: await productImageRepository.nextSortOrder(productId, tx),
        },
        tx,
      );
    });
    logger.info("product image added", {
      event: "product.image_added",
      product_id: productId,
      image_id: image.id,
      is_main: image.is_main,
      bytes: webp.length,
    });
    return toImageDto(image);
  } catch (err) {
    await deleteStoredFile(storageKey, productId);
    throw err;
  }
}

/**
 * FR-069: `is_main: true` makes this the main image and clears it on the others;
 * `sort_order` moves it. (A main image is replaced by choosing another, not unset.)
 */
export async function updateProductImage(
  staff: StaffContext,
  productId: number,
  imageId: number,
  input: { is_main?: true; sort_order?: number },
): Promise<ImageDto> {
  requirePermission(staff, "products.manage");

  const image = await withTransaction(async (tx) => {
    if (!(await productRepository.lockForUpdate(productId, tx))) throw notFound(PRODUCT_NOT_FOUND);
    const existing = await productImageRepository.findForProduct(productId, imageId, tx);
    if (!existing) throw notFound(IMAGE_NOT_FOUND);
    if (input.is_main) await productImageRepository.clearMain(productId, tx);
    return productImageRepository.update(imageId, { is_main: input.is_main, sort_order: input.sort_order }, tx);
  });

  logger.info("product image updated", {
    event: "product.image_updated",
    product_id: productId,
    image_id: imageId,
    changed: Object.keys(input),
  });
  return toImageDto(image);
}

/**
 * Deletes an image (owner decisions):
 * - if it was the main image, the next image by sort_order becomes main;
 * - if no image remains and the product is published, it goes back to Draft.
 * The file in the bucket is deleted after the database change; a failure there is only logged.
 */
export async function deleteProductImage(staff: StaffContext, productId: number, imageId: number): Promise<void> {
  requirePermission(staff, "products.manage");

  const { storageKey, newMainId, unpublished } = await withTransaction(async (tx) => {
    const product = await productRepository.lockForUpdate(productId, tx);
    if (!product) throw notFound(PRODUCT_NOT_FOUND);
    const image = await productImageRepository.findForProduct(productId, imageId, tx);
    if (!image) throw notFound(IMAGE_NOT_FOUND);

    await productImageRepository.remove(imageId, tx);

    let promoted: number | null = null;
    let backToDraft = false;
    if (image.is_main) {
      const next = await productImageRepository.findFirstForProduct(productId, tx);
      if (next) {
        await productImageRepository.update(next.id, { is_main: true }, tx);
        promoted = next.id;
      }
    }
    if ((await productImageRepository.countForProduct(productId, tx)) === 0 && product.status === "published") {
      await productRepository.setStatus(productId, "draft", tx);
      backToDraft = true;
    }
    return { storageKey: image.storage_key, newMainId: promoted, unpublished: backToDraft };
  });

  logger.info("product image deleted", {
    event: "product.image_deleted",
    product_id: productId,
    image_id: imageId,
    new_main_image_id: newMainId,
    product_unpublished: unpublished,
  });
  await deleteStoredFile(storageKey, productId);
}

function imageLimit(): AppError {
  return new AppError(409, "IMAGE_LIMIT_REACHED", IMAGE_LIMIT);
}

/** Best effort: a file left in the bucket costs a little storage but never breaks the shop. */
async function deleteStoredFile(storageKey: string, productId: number): Promise<void> {
  try {
    await deleteObject(storageKey);
  } catch (err) {
    logger.error("could not delete image file", {
      event: "product.image_file_delete_failed",
      product_id: productId,
      storage_key: storageKey,
      error: serializeError(err),
    });
  }
}
