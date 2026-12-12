import { NextResponse } from "next/server";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { parseUuid, parseWith, readJson } from "@/lib/http";
import { withRequest } from "@/lib/route";
import { setStaffActive } from "@/services/staffService";

type Context = { params: Promise<{ id: string }> };

/** Body of PATCH: only the active flag can change. */
const updateBodySchema = z.strictObject({
  is_active: z.boolean(),
});

/**
 * PATCH /api/admin/staff/{id}: deactivate or reactivate (owner only, FR-N2).
 * Deactivating ends the account's sessions at once; an owner cannot deactivate themselves (409).
 */
export const PATCH = withRequest(async (request, context: Context) => {
  const actor = await requireStaff(request);
  const id = parseUuid((await context.params).id);
  const { is_active } = parseWith(updateBodySchema, await readJson(request));
  const staff = await setStaffActive(actor, id, is_active);
  return NextResponse.json(staff);
});
