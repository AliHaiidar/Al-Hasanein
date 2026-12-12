import type { Prisma, product_status } from "@/generated/prisma/client";
import { productUrlPath, storefrontSpecs, type SpecRow } from "@/domain/productRules";
import type { AdminProductRow, ProductCardRow, ProductPageRow } from "@/repositories/productRepository";
import type { ProductImageRow } from "@/repositories/productImageRepository";

// Maps database rows to the OpenAPI shapes. Money travels as JSON numbers with 2 decimals
// (owner decision); maths is always done on Decimal before this point.

export function money(value: Prisma.Decimal): number {
  return Number(value.toFixed(2));
}

/** Reads the stored specs JSON defensively; anything malformed is skipped. */
export function parseSpecs(value: Prisma.JsonValue | null): SpecRow[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row) => {
    if (row && typeof row === "object" && !Array.isArray(row)) {
      const { label, value: text, verified } = row as Record<string, unknown>;
      if (typeof label === "string" && typeof text === "string" && typeof verified === "boolean") {
        return [{ label, value: text, verified }];
      }
    }
    return [];
  });
}

export interface ImageDto {
  id: number;
  url: string;
  is_main: boolean;
  sort_order: number;
  created_at: Date;
}

export function toImageDto(row: Pick<ProductImageRow, "id" | "image_url" | "is_main" | "sort_order" | "created_at">): ImageDto {
  return { id: row.id, url: row.image_url, is_main: row.is_main, sort_order: row.sort_order, created_at: row.created_at };
}

export interface AdminProductDto {
  id: number;
  category_id: number;
  product_code: string;
  name_ar: string;
  description_ar: string | null;
  price_usd: number;
  stock_qty: number;
  status: product_status;
  specs: SpecRow[];
  images: ImageDto[];
  url_path: string;
  created_at: Date;
  updated_at: Date | null;
}

export function toAdminProductDto(row: AdminProductRow): AdminProductDto {
  return {
    id: row.id,
    category_id: row.category_id,
    product_code: row.product_code,
    name_ar: row.name_ar,
    description_ar: row.description_ar,
    price_usd: money(row.price_usd),
    stock_qty: row.stock_quantity,
    status: row.status,
    specs: parseSpecs(row.specs),
    images: row.productImages.map(toImageDto),
    url_path: productUrlPath(row.id, row.name_ar),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

/** Storefront card (FR-005, FR-015): no stock number, only in/out of stock. */
export function toProductCardDto(row: ProductCardRow) {
  return {
    id: row.id,
    name_ar: row.name_ar,
    price_usd: money(row.price_usd),
    in_stock: row.stock_quantity > 0,
    main_image_url: row.productImages[0]?.image_url ?? null,
    url_path: productUrlPath(row.id, row.name_ar),
  };
}

/** Storefront product page (FR-016, FR-020, FR-022): verified specs only. */
export function toProductPageDto(row: ProductPageRow) {
  return {
    id: row.id,
    category_id: row.category_id,
    product_code: row.product_code,
    name_ar: row.name_ar,
    description_ar: row.description_ar,
    price_usd: money(row.price_usd),
    in_stock: row.stock_quantity > 0,
    images: row.productImages.map(({ id, image_url, is_main, sort_order }) => ({
      id,
      url: image_url,
      is_main,
      sort_order,
    })),
    specs: storefrontSpecs(parseSpecs(row.specs)),
    url_path: productUrlPath(row.id, row.name_ar),
  };
}
