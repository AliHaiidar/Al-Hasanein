import { NextResponse } from "next/server";
import { z } from "zod";
import { hasAtMostTwoDecimals } from "@/domain/money";
import { PRODUCT_CODE_PATTERN, PRODUCT_LIMITS as L } from "@/domain/productRules";
import { requireStaff } from "@/lib/auth";
import { parseQuery, parseWith, readJson } from "@/lib/http";
import { withRequest } from "@/lib/route";
import { createProduct, listAdminProducts } from "@/services/productService";

const querySchema = z.object({
  status: z.enum(["draft", "published"]).optional(),
  category_id: z.coerce.number().int().positive().optional(),
  q: z.string().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  page_size: z.coerce.number().int().min(1).max(50).default(24),
});

const specRowSchema = z.strictObject({
  label: z.string().trim().min(1).max(L.specLabelMax),
  value: z.string().trim().min(1).max(L.specValueMax),
  verified: z.boolean(),
});

/** Body of POST (ProductInput). */
const createBodySchema = z.strictObject({
  category_id: z.number().int().positive(),
  name_ar: z.string().trim().min(1).max(L.nameMax),
  product_code: z.string().trim().regex(PRODUCT_CODE_PATTERN),
  description_ar: z.string().trim().max(L.descriptionMax).nullable().optional(),
  price_usd: z
    .number()
    .min(0)
    .max(L.priceMax)
    .refine(hasAtMostTwoDecimals, { params: { reason: "TOO_MANY_DECIMALS" } }),
  stock_qty: z.number().int().min(0).max(L.stockMax).default(0),
  specs: z.array(specRowSchema).max(L.specRowsMax).optional(),
});

/** GET /api/admin/products: all products including drafts, newest first. */
export const GET = withRequest(async (request) => {
  const staff = await requireStaff(request);
  const query = parseQuery(request, querySchema);
  const result = await listAdminProducts(staff, {
    status: query.status,
    categoryId: query.category_id,
    q: query.q,
    page: query.page,
    pageSize: query.page_size,
  });
  return NextResponse.json(result);
});

/** POST /api/admin/products: create a product, always as Draft (FR-067a). */
export const POST = withRequest(async (request) => {
  const staff = await requireStaff(request);
  const input = parseWith(createBodySchema, await readJson(request));
  const product = await createProduct(staff, input);
  return NextResponse.json(product, { status: 201 });
});
