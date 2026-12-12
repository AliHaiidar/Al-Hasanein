import { NextResponse } from "next/server";
import { clearSessionCookie, requireStaff } from "@/lib/auth";
import { withRequest } from "@/lib/route";
import { logout } from "@/services/authService";

/** POST /api/admin/auth/logout: deletes the session and clears the cookie. 401 without a session. */
export const POST = withRequest(async (request) => {
  const staff = await requireStaff(request);
  await logout(staff);

  const response = new NextResponse(null, { status: 204 });
  clearSessionCookie(response);
  return response;
});
