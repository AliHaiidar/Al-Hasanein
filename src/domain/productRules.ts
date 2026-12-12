import type { FieldError } from "@/lib/errors";

/** FR-069: at most this many images per product. */
export const MAX_IMAGES_PER_PRODUCT = 10;

/** One specification row (FR-022). Only `verified` rows are shown on the storefront. */
export interface SpecRow {
  label: string;
  value: string;
  verified: boolean;
}

/** Field limits for the product create/edit routes (columns: name 200, code 50, price Decimal(10,2)). */
export const PRODUCT_LIMITS = {
  nameMax: 200,
  descriptionMax: 5000,
  specRowsMax: 30,
  specLabelMax: 50,
  specValueMax: 200,
  priceMax: 99_999_999.99,
  stockMax: 1_000_000,
} as const;

/** Prices are USD with at most 2 decimals (NFR-020). */
export function hasAtMostTwoDecimals(value: number): boolean {
  return Number.isFinite(value) && Math.abs(value * 100 - Math.round(value * 100)) < 1e-6;
}

/** Product codes: letters, digits, `-` and `_`, saved upper-case. */
export const PRODUCT_CODE_PATTERN = /^[A-Za-z0-9_-]{1,50}$/;

export function normaliseProductCode(code: string): string {
  return code.trim().toUpperCase();
}

/** What the publish rules need to know about a product. */
export interface PublishFacts {
  priceUsd: number;
  categoryActive: boolean;
  hasMainImage: boolean;
}

/**
 * FR-067b publish rules (owner decision): a main image, an active category and a price above 0.
 * Returns every rule that fails (empty = can be published). The same rules guard edits to a
 * product that is already published.
 */
export function publishProblems(facts: PublishFacts): FieldError[] {
  const problems: FieldError[] = [];
  if (!facts.hasMainImage) problems.push({ field: "images", reason: "MAIN_IMAGE_REQUIRED" });
  if (!facts.categoryActive) problems.push({ field: "category_id", reason: "CATEGORY_INACTIVE" });
  if (!(facts.priceUsd > 0)) problems.push({ field: "price_usd", reason: "PRICE_REQUIRED" });
  return problems;
}

/** Only verified spec rows reach the storefront (FR-022). */
export function storefrontSpecs(specs: SpecRow[]): { label: string; value: string }[] {
  return specs.filter((row) => row.verified).map(({ label, value }) => ({ label, value }));
}

/**
 * The product page address (FR-N4): `/products/<id>-<arabic-name>`. Only the id is used to find
 * the product; the name part is for people reading the link and may be anything.
 */
export function productUrlPath(id: number, nameAr: string): string {
  const slug = nameAr
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
  return slug ? `/products/${id}-${slug}` : `/products/${id}`;
}
