import { NextResponse } from "next/server";
import { z } from "zod";
import { PASSWORD_MIN_LENGTH, passwordFitsBcrypt } from "@/domain/staffRules";
import { requireStaff } from "@/lib/auth";
import { parseUuid, parseWith, readJson } from "@/lib/http";
import { withRequest } from "@/lib/route";
import { resetStaffPassword } from "@/services/staffService";

type Context = { params: Promise<{ id: string }> };

const resetBodySchema = z.strictObject({
  new_password: z
    .string()
    .min(PASSWORD_MIN_LENGTH)
    .refine(passwordFitsBcrypt, { params: { reason: "TOO_LONG" } }),
});

/**
 * POST /api/admin/staff/{id}/reset-password (owner only, FR-N2).
 * Ends the account's sessions; on your own account, the session you are using is kept.
 */
export const POST = withRequest(async (request, context: Context) => {
  const actor = await requireStaff(request);
  const id = parseUuid((await context.params).id);
  const { new_password } = parseWith(resetBodySchema, await readJson(request));
  await resetStaffPassword(actor, id, new_password);
  return new NextResponse(null, { status: 204 });
});
