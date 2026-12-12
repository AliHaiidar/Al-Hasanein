import { NextResponse } from "next/server";
import { z } from "zod";
import { hasAtMostTwoDecimals } from "@/domain/money";
import { PRODUCT_CODE_PATTERN, PRODUCT_LIMITS as L } from "@/domain/productRules";
import { requireStaff } from "@/lib/auth";
import { parseId, parseWith, readJson } from "@/lib/http";
import { withRequest } from "@/lib/route";
import { getAdminProduct, updateProduct } from "@/services/productService";

type Context = { params: Promise<{ id: string }> };

const specRowSchema = z.strictObject({
  label: z.string().trim().min(1).max(L.specLabelMax),
  value: z.string().trim().min(1).max(L.specValueMax),
  verified: z.boolean(),
});

/** Body of PATCH (ProductUpdate): any subset; stock and status have their own endpoints. */
const updateBodySchema = z
  .strictObject({
    category_id: z.number().int().positive().optional(),
    name_ar: z.string().trim().min(1).max(L.nameMax).optional(),
    product_code: z.string().trim().regex(PRODUCT_CODE_PATTERN).optional(),
    description_ar: z.string().trim().max(L.descriptionMax).nullable().optional(),
    price_usd: z
      .number()
      .min(0)
      .max(L.priceMax)
      .refine(hasAtMostTwoDecimals, { params: { reason: "TOO_MANY_DECIMALS" } })
      .optional(),
    specs: z.array(specRowSchema).max(L.specRowsMax).optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    path: ["body"],
    params: { reason: "EMPTY_UPDATE" },
  });

/** GET /api/admin/products/{id}: one product with all spec rows (verified or not) and images. */
export const GET = withRequest(async (request, context: Context) => {
  const staff = await requireStaff(request);
  const id = parseId((await context.params).id);
  return NextResponse.json(await getAdminProduct(staff, id));
});

/**
 * PATCH /api/admin/products/{id} (FR-067a, FR-071). Specs replace the whole list.
 * On a published product, price 0 or an inactive category is refused (409 PUBLISH_REQUIREMENTS).
 */
export const PATCH = withRequest(async (request, context: Context) => {
  const staff = await requireStaff(request);
  const id = parseId((await context.params).id);
  const input = parseWith(updateBodySchema, await readJson(request));
  return NextResponse.json(await updateProduct(staff, id, input));
});
