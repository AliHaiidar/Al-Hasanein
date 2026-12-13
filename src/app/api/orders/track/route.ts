import { NextResponse } from "next/server";
import { z } from "zod";
import { clientIp } from "@/lib/clientIp";
import { parseWith, readJson } from "@/lib/http";
import { withRequest } from "@/lib/route";
import { trackOrder } from "@/services/orderService";

/** Body of POST (TrackRequest). POST keeps the phone out of URLs and logs. */
const trackBodySchema = z.strictObject({
  order_number: z.string().trim().min(1).max(30),
  phone: z.string().trim().min(1).max(30),
});

/** POST /api/orders/track (FR-058, FR-059, NFR-016). */
export const POST = withRequest(async (request) => {
  const input = parseWith(trackBodySchema, await readJson(request));
  const result = await trackOrder(input, clientIp(request));
  return NextResponse.json(result, { headers: { "cache-control": "no-store" } });
});
