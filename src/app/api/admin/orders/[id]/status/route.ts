import { NextResponse } from "next/server";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { parseUuid, parseWith, readJson } from "@/lib/http";
import { withRequest } from "@/lib/route";
import { changeOrderStatus } from "@/services/orderService";

type Context = { params: Promise<{ id: string }> };

const bodySchema = z.strictObject({
  status: z.enum(["new", "confirmed", "out_for_delivery", "delivered", "cancelled"]),
});

/** POST /api/admin/orders/{id}/status (FR-091; cancelling restocks once, FR-063). */
export const POST = withRequest(async (request, context: Context) => {
  const staff = await requireStaff(request);
  const id = parseUuid((await context.params).id);
  const { status } = parseWith(bodySchema, await readJson(request));
  return NextResponse.json(await changeOrderStatus(staff, id, status));
});
