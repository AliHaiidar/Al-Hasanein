import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { parseId } from "@/lib/http";
import { withRequest } from "@/lib/route";
import { publishProduct } from "@/services/productService";

type Context = { params: Promise<{ id: string }> };

/**
 * POST /api/admin/products/{id}/publish (FR-067b). Needs a main image, an active category and
 * a price above 0; otherwise 409 PUBLISH_REQUIREMENTS listing every failing rule.
 */
export const POST = withRequest(async (request, context: Context) => {
  const staff = await requireStaff(request);
  const id = parseId((await context.params).id);
  return NextResponse.json(await publishProduct(staff, id));
});
