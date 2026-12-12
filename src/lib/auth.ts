import type { NextRequest, NextResponse } from "next/server";
import { hasPermission, type Permission } from "@/domain/permissions";
import type { staff_role } from "@/generated/prisma/client";
import { AppError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { setRequestStaff } from "@/lib/requestContext";
import { hashToken, looksLikeSessionToken } from "@/lib/tokens";
import * as sessionRepository from "@/repositories/sessionRepository";

export const SESSION_COOKIE = "admin_session";
export const SESSION_HOURS = 12;

export interface StaffContext {
  id: string;
  role: staff_role;
  sessionId: string;
}

const UNAUTHORIZED_MESSAGE = "يرجى تسجيل الدخول";
const FORBIDDEN_MESSAGE = "ليست لديك صلاحية لهذا الإجراء";

/**
 * Every /api/admin/* handler calls this first (FR-066, NFR-012). It reads the session cookie,
 * loads the session and the staff row from the database on every request, and rejects with 401
 * when there is no cookie, the session is unknown or expired, or the account is deactivated
 * (FR-N2). The role comes from the database, never from the cookie.
 */
export async function requireStaff(request: NextRequest): Promise<StaffContext> {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token || !looksLikeSessionToken(token)) throw unauthorized();

  const session = await sessionRepository.findByTokenHash(hashToken(token));
  if (!session || session.expires_at.getTime() <= Date.now() || !session.staff.is_active) {
    throw unauthorized();
  }

  setRequestStaff(session.staff.id);
  return { id: session.staff.id, role: session.staff.role, sessionId: session.id };
}

/**
 * Services call this at the start of every admin action. The allowed roles come from the
 * permission table in src/domain/permissions.ts. Wrong role -> 403 FORBIDDEN (NFR-N1).
 */
export function requirePermission(staff: StaffContext, permission: Permission): void {
  if (!hasPermission(staff.role, permission)) {
    logger.warn("permission denied", { event: "auth.forbidden", permission, role: staff.role });
    throw new AppError(403, "FORBIDDEN", FORBIDDEN_MESSAGE);
  }
}

/** httpOnly so JavaScript cannot read it; Secure in production; SameSite=Strict against CSRF. */
export function setSessionCookie(response: NextResponse, token: string, expiresAt: Date): void {
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    expires: expiresAt,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
}

function unauthorized(): AppError {
  return new AppError(401, "UNAUTHORIZED", UNAUTHORIZED_MESSAGE);
}
