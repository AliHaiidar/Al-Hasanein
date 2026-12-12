import { NextResponse } from "next/server";
import { MAX_IMAGE_BYTES } from "@/domain/imageFormat";
import { requireStaff } from "@/lib/auth";
import { parseId, readFormFile } from "@/lib/http";
import { withRequest } from "@/lib/route";
import { addProductImage } from "@/services/productImageService";

type Context = { params: Promise<{ id: string }> };

/**
 * POST /api/admin/products/{id}/images (FR-069, NFR-015, NFR-005). multipart/form-data with
 * field `file`: JPG, PNG or WebP up to 5 MB, checked by content. Stored as one WebP <= 300 KB.
 */
export const POST = withRequest(async (request, context: Context) => {
  const staff = await requireStaff(request);
  const id = parseId((await context.params).id);
  const bytes = await readFormFile(request, "file", MAX_IMAGE_BYTES);
  const image = await addProductImage(staff, id, bytes);
  return NextResponse.json(image, { status: 201 });
});
