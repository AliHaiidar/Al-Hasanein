import { NextResponse } from "next/server";
import { z } from "zod";
import { setSessionCookie } from "@/lib/auth";
import { clientIp } from "@/lib/clientIp";
import { parseWith, readJson } from "@/lib/http";
import { withRequest } from "@/lib/route";
import { login } from "@/services/authService";

/** Body of POST. Only the shape is checked here; the service decides if it is correct. */
const loginBodySchema = z.strictObject({
  email: z.string().trim().min(1).max(150),
  password: z.string().min(1).max(200),
});

/**
 * POST /api/admin/auth/login (FR-066, NFR-013).
 * Sets the httpOnly session cookie and returns the staff account. The token is never in the body.
 */
export const POST = withRequest(async (request) => {
  const { email, password } = parseWith(loginBodySchema, await readJson(request));
  const result = await login(email, password, clientIp(request));

  const response = NextResponse.json({ staff: result.staff });
  setSessionCookie(response, result.token, result.expiresAt);
  return response;
});
