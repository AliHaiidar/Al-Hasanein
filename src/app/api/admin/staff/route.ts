import { NextResponse } from "next/server";
import { z } from "zod";
import { PASSWORD_MIN_LENGTH, passwordFitsBcrypt } from "@/domain/staffRules";
import { requireStaff } from "@/lib/auth";
import { parseWith, readJson } from "@/lib/http";
import { withRequest } from "@/lib/route";
import { createStaff, listStaff } from "@/services/staffService";

/** Body of POST. `role` defaults to staff; an owner may create owners. */
const createBodySchema = z.strictObject({
  email: z.string().trim().min(1).max(150).pipe(z.email()),
  password: z
    .string()
    .min(PASSWORD_MIN_LENGTH)
    .refine(passwordFitsBcrypt, { params: { reason: "TOO_LONG" } }),
  role: z.enum(["owner", "staff"]).default("staff"),
});

/** GET /api/admin/staff: every staff account (owner only, FR-N2, FR-N3). */
export const GET = withRequest(async (request) => {
  const actor = await requireStaff(request);
  const staff = await listStaff(actor);
  return NextResponse.json(staff);
});

/** POST /api/admin/staff: create a staff account (owner only, FR-N2). */
export const POST = withRequest(async (request) => {
  const actor = await requireStaff(request);
  const input = parseWith(createBodySchema, await readJson(request));
  const created = await createStaff(actor, input);
  return NextResponse.json(created, { status: 201 });
});
