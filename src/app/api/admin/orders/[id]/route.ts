import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth";
import { parseUuid } from "@/lib/http";
import { withRequest } from "@/lib/route";
import { getAdminOrder } from "@/services/orderService";

type Context = { params: Promise<{ id: string }> };

/** GET /api/admin/orders/{id}: the order with items and status history (FR-090). */
export const GET = withRequest(async (request, context: Context) => {
  const staff = await requireStaff(request);
  const id = parseUuid((await context.params).id);
  return NextResponse.json(await getAdminOrder(staff, id));
});
