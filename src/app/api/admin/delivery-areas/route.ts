import { NextResponse } from "next/server";
import { z } from "zod";
import { MONEY_MAX, hasAtMostTwoDecimals } from "@/domain/money";
import { requireStaff } from "@/lib/auth";
import { parseWith, readJson } from "@/lib/http";
import { withRequest } from "@/lib/route";
import { createDeliveryArea, listAllDeliveryAreas } from "@/services/deliveryAreaService";

/** Body of POST (DeliveryAreaInput). The fee must be above 0 (owner decision). */
const createBodySchema = z.strictObject({
  name_ar: z.string().trim().min(1).max(100),
  fee_usd: z
    .number()
    .positive()
    .max(MONEY_MAX)
    .refine(hasAtMostTwoDecimals, { params: { reason: "TOO_MANY_DECIMALS" } }),
});

/** GET /api/admin/delivery-areas: all areas, including inactive, by name. */
export const GET = withRequest(async (request) => {
  const staff = await requireStaff(request);
  return NextResponse.json(await listAllDeliveryAreas(staff));
});

/** POST /api/admin/delivery-areas: create an area with its fee (FR-095). */
export const POST = withRequest(async (request) => {
  const staff = await requireStaff(request);
  const input = parseWith(createBodySchema, await readJson(request));
  return NextResponse.json(await createDeliveryArea(staff, input), { status: 201 });
});
