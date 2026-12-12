import type { staff_role } from "@/generated/prisma/client";
import { AppError } from "@/lib/errors";

export interface StaffContext {
  id: string;
  role: staff_role;
}

/**
 * Every /api/admin/* handler calls this first (FR-066, NFR-012).
 *
 * PLACEHOLDER: admin login is not built yet (the session storage is still an open decision),
 * so this rejects every request with 401. That keeps the admin routes closed until real
 * sessions exist. When login is built, it must load the staff row on every request, reject
 * inactive accounts (FR-N2), and call `setRequestStaff(staff.id)` so logs name the staff member.
 */
export async function requireStaff(request: Request): Promise<StaffContext> {
  void request;
  throw new AppError(401, "UNAUTHORIZED", "يرجى تسجيل الدخول");
}
