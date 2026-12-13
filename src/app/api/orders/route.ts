import { NextResponse } from "next/server";
import { z } from "zod";
import { MAX_LINE_QUANTITY } from "@/domain/orderTotals";
import { parseWith, readJson } from "@/lib/http";
import { withRequest } from "@/lib/route";
import { placeOrder } from "@/services/orderService";

/**
 * Body of POST (OrderCreate). Prices are never accepted (NFR-021). The array allows up to 100
 * raw lines; after lines for the same product are merged the service enforces 20 products and
 * 99 per product.
 */
const createBodySchema = z.strictObject({
  customer_name: z.string().trim().min(1).max(100),
  phone: z.string().trim().min(1).max(30),
  city: z.string().trim().min(1).max(100),
  street_address: z.string().trim().min(1).max(300),
  delivery_area_id: z.number().int().positive(),
  items: z
    .array(
      z.strictObject({
        product_id: z.number().int().positive(),
        quantity: z.number().int().min(1).max(MAX_LINE_QUANTITY),
      }),
    )
    .min(1)
    .max(100),
});

/** POST /api/orders: place a guest order, cash on delivery (FR-051..FR-053). */
export const POST = withRequest(async (request) => {
  const input = parseWith(createBodySchema, await readJson(request));
  return NextResponse.json(await placeOrder(input), { status: 201 });
});
