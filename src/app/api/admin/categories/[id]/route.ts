import { NextResponse } from "next/server";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { parseId, parseWith, readJson } from "@/lib/http";
import { withRequest } from "@/lib/route";
import { deleteCategory, updateCategory } from "@/services/categoryService";

type Context = { params: Promise<{ id: string }> };

/** Body of PATCH: rename and/or (de)activate. At least one field. */
const updateBodySchema = z
  .strictObject({
    name_ar: z.string().trim().min(1).max(100).optional(),
    is_active: z.boolean().optional(),
  })
  .refine((data) => data.name_ar !== undefined || data.is_active !== undefined, {
    message: "Send name_ar or is_active",
    path: ["body"],
  });

/** PATCH /api/admin/categories/{id}: rename or (de)activate (FR-068). */
export const PATCH = withRequest(async (request, context: Context) => {
  const staff = await requireStaff(request);
  const id = parseId((await context.params).id);
  const input = parseWith(updateBodySchema, await readJson(request));
  const category = await updateCategory(staff, id, input);
  return NextResponse.json(category);
});

/** DELETE /api/admin/categories/{id}: 409 while the category still has products (FR-068). */
export const DELETE = withRequest(async (request, context: Context) => {
  const staff = await requireStaff(request);
  const id = parseId((await context.params).id);
  await deleteCategory(staff, id);
  return new NextResponse(null, { status: 204 });
});
