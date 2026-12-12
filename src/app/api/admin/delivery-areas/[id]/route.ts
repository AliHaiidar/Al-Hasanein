import { NextResponse } from "next/server";
import { z } from "zod";
import { MONEY_MAX, hasAtMostTwoDecimals } from "@/domain/money";
import { requireStaff } from "@/lib/auth";
import { parseId, parseWith, readJson } from "@/lib/http";
import { withRequest } from "@/lib/route";
import { updateDeliveryArea } from "@/services/deliveryAreaService";

type Context = { params: Promise<{ id: string }> };

/** Body of PATCH: any of name, fee (above 0), active flag. At least one. */
const updateBodySchema = z
  .strictObject({
    name_ar: z.string().trim().min(1).max(100).optional(),
    fee_usd: z
      .number()
      .positive()
      .max(MONEY_MAX)
      .refine(hasAtMostTwoDecimals, { params: { reason: "TOO_MANY_DECIMALS" } })
      .optional(),
    is_active: z.boolean().optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    path: ["body"],
    params: { reason: "EMPTY_UPDATE" },
  });

/**
 * PATCH /api/admin/delivery-areas/{id} (FR-095). A new fee applies only to orders placed after
 * the change; existing orders keep the fee they were placed with.
 */
export const PATCH = withRequest(async (request, context: Context) => {
  const staff = await requireStaff(request);
  const id = parseId((await context.params).id);
  const input = parseWith(updateBodySchema, await readJson(request));
  return NextResponse.json(await updateDeliveryArea(staff, id, input));
});
