import { NextResponse } from "next/server";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { parseWith, readJson } from "@/lib/http";
import { withRequest } from "@/lib/route";
import { createCategory, listAllCategories } from "@/services/categoryService";

/** Body of POST (CategoryInput in the OpenAPI file). */
const createBodySchema = z.strictObject({
  name_ar: z.string().trim().min(1).max(100),
});

/** GET /api/admin/categories: every category, including inactive. */
export const GET = withRequest(async (request) => {
  const staff = await requireStaff(request);
  const categories = await listAllCategories(staff);
  return NextResponse.json(categories);
});

/** POST /api/admin/categories: create a category (FR-068). */
export const POST = withRequest(async (request) => {
  const staff = await requireStaff(request);
  const input = parseWith(createBodySchema, await readJson(request));
  const category = await createCategory(staff, input);
  return NextResponse.json(category, { status: 201 });
});
