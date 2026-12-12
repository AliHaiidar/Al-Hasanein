import { NextResponse } from "next/server";
import { withRequest } from "@/lib/route";
import { listActiveDeliveryAreas } from "@/services/deliveryAreaService";

/** GET /api/delivery-areas: active areas with their fees, by name (FR-045). */
export const GET = withRequest(async () => {
  return NextResponse.json(await listActiveDeliveryAreas());
});
