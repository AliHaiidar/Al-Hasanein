import { NextResponse } from "next/server";
import { z } from "zod";
import { parseQuery } from "@/lib/http";
import { withRequest } from "@/lib/route";
import { listStorefrontProducts } from "@/services/productService";

const querySchema = z.object({
  category_id: z.coerce.number().int().positive().optional(),
  q: z.string().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  page_size: z.coerce.number().int().min(1).max(50).default(24),
});

/**
 * GET /api/products: published products in active categories, newest first, 24 per page with
 * the total (FR-005, FR-010). `q` matches name or product code, Arabic-normalised (FR-011).
 */
export const GET = withRequest(async (request) => {
  const query = parseQuery(request, querySchema);
  const result = await listStorefrontProducts({
    categoryId: query.category_id,
    q: query.q,
    page: query.page,
    pageSize: query.page_size,
  });
  return NextResponse.json(result);
});
