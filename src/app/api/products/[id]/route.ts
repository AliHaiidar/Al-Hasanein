import { NextResponse } from "next/server";
import { parseId } from "@/lib/http";
import { withRequest } from "@/lib/route";
import { getStorefrontProduct } from "@/services/productService";

type Context = { params: Promise<{ id: string }> };

/**
 * GET /api/products/{id}: the product page (FR-016, FR-N4). Only verified spec rows (FR-022).
 * Draft products and products in inactive categories are 404.
 */
export const GET = withRequest(async (_request, context: Context) => {
  const id = parseId((await context.params).id);
  const product = await getStorefrontProduct(id);
  return NextResponse.json(product);
});
