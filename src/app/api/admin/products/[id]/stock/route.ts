import { NextResponse } from "next/server";
import { z } from "zod";
import { PRODUCT_LIMITS as L } from "@/domain/productRules";
import { requireStaff } from "@/lib/auth";
import { parseId, parseWith, readJson } from "@/lib/http";
import { withRequest } from "@/lib/route";
import { setProductStock } from "@/services/productService";

type Context = { params: Promise<{ id: string }> };

const stockBodySchema = z.strictObject({
  stock_qty: z.number().int().min(0).max(L.stockMax),
});

/** PUT /api/admin/products/{id}/stock (FR-070): a whole number of 0 or more. */
export const PUT = withRequest(async (request, context: Context) => {
  const staff = await requireStaff(request);
  const id = parseId((await context.params).id);
  const { stock_qty } = parseWith(stockBodySchema, await readJson(request));
  return NextResponse.json(await setProductStock(staff, id, stock_qty));
});
