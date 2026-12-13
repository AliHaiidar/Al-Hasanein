import { NextResponse } from "next/server";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { parseUuid, parseWith, readJson } from "@/lib/http";
import { withRequest } from "@/lib/route";
import { setPaymentStatus } from "@/services/orderService";

type Context = { params: Promise<{ id: string }> };

const bodySchema = z.strictObject({
  payment_status: z.enum(["unpaid", "paid"]),
});

/** PUT /api/admin/orders/{id}/payment-status (FR-092). */
export const PUT = withRequest(async (request, context: Context) => {
  const staff = await requireStaff(request);
  const id = parseUuid((await context.params).id);
  const { payment_status } = parseWith(bodySchema, await readJson(request));
  return NextResponse.json(await setPaymentStatus(staff, id, payment_status));
});
