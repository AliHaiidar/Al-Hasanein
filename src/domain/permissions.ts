import type { staff_role } from "@/generated/prisma/client";

/**
 * Every admin action and the roles allowed to do it. This is the ONE place permission rules live;
 * services call `requirePermission(staff, "<action>")` (src/lib/auth.ts). Wrong role -> 403 (NFR-N1).
 *
 * Source: FR-N3 ("the Owner manages staff accounts; Staff manage products, categories and orders,
 * but not staff accounts") and FR-095 ("an admin" manages delivery areas).
 */
export const PERMISSIONS = {
  /** FR-N2, FR-N3: list, create, deactivate/reactivate staff accounts, reset passwords. */
  "staff.manage": ["owner"],
  /** FR-068. */
  "categories.manage": ["owner", "staff"],
  /** FR-067a, FR-067b, FR-069, FR-070, FR-071. */
  "products.manage": ["owner", "staff"],
  /** FR-095. */
  "deliveryAreas.manage": ["owner", "staff"],
  /** FR-089 to FR-092, FR-063. */
  "orders.manage": ["owner", "staff"],
} as const satisfies Record<string, readonly staff_role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function hasPermission(role: staff_role, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly staff_role[]).includes(role);
}
