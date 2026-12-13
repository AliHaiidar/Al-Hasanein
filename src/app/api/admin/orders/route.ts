import { NextResponse } from "next/server";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { parseQuery } from "@/lib/http";
import { withRequest } from "@/lib/route";
import { listAdminOrders } from "@/services/orderService";

const querySchema = z.object({
  status: z.enum(["new", "confirmed", "out_for_delivery", "delivered", "cancelled"]).optional(),
  q: z.string().max(50).optional(),
  page: z.coerce.number().int().min(1).default(1),
  page_size: z.coerce.number().int().min(1).max(50).default(24),
});

/** GET /api/admin/orders: newest first, filter by status, search by order number or phone (FR-089). */
export const GET = withRequest(async (request) => {
  const staff = await requireStaff(request);
  const query = parseQuery(request, querySchema);
  const result = await listAdminOrders(staff, {
    status: query.status,
    q: query.q,
    page: query.page,
    pageSize: query.page_size,
  });
  return NextResponse.json(result);
});
