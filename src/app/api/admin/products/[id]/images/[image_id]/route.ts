import { NextResponse } from "next/server";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { parseId, parseWith, readJson } from "@/lib/http";
import { withRequest } from "@/lib/route";
import { deleteProductImage, updateProductImage } from "@/services/productImageService";

type Context = { params: Promise<{ id: string; image_id: string }> };

/** Body of PATCH: choose this as the main image and/or move it. */
const updateBodySchema = z
  .strictObject({
    is_main: z.literal(true).optional(),
    sort_order: z.number().int().min(0).max(1000).optional(),
  })
  .refine((data) => data.is_main !== undefined || data.sort_order !== undefined, {
    path: ["body"],
    params: { reason: "EMPTY_UPDATE" },
  });

/** PATCH /api/admin/products/{id}/images/{image_id} (FR-069). */
export const PATCH = withRequest(async (request, context: Context) => {
  const staff = await requireStaff(request);
  const params = await context.params;
  const productId = parseId(params.id);
  const imageId = parseId(params.image_id);
  const input = parseWith(updateBodySchema, await readJson(request));
  return NextResponse.json(await updateProductImage(staff, productId, imageId, input));
});

/**
 * DELETE /api/admin/products/{id}/images/{image_id}. Deleting the main image makes the next one
 * main; deleting the last image of a published product puts it back to Draft.
 */
export const DELETE = withRequest(async (request, context: Context) => {
  const staff = await requireStaff(request);
  const params = await context.params;
  await deleteProductImage(staff, parseId(params.id), parseId(params.image_id));
  return new NextResponse(null, { status: 204 });
});
