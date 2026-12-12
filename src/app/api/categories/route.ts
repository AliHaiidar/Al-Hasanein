import { NextResponse } from "next/server";
import { withRequest } from "@/lib/route";
import { listActiveCategories } from "@/services/categoryService";

/** GET /api/categories: active categories for the storefront (FR-002, FR-004). */
export const GET = withRequest(async () => {
  const categories = await listActiveCategories();
  return NextResponse.json(categories);
});
