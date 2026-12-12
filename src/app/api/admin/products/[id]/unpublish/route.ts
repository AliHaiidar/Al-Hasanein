import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { parseId } from "@/lib/http";
import { withRequest } from "@/lib/route";
import { unpublishProduct } from "@/services/productService";

type Context = { params: Promise<{ id: string }> };

/** POST /api/admin/products/{id}/unpublish (FR-067b): back to Draft. */
export const POST = withRequest(async (request, context: Context) => {
  const staff = await requireStaff(request);
  const id = parseId((await context.params).id);
  return NextResponse.json(await unpublishProduct(staff, id));
});
