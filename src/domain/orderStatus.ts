import type { order_status } from "@/generated/prisma/client";

/**
 * FR-091: the ONLY allowed status changes.
 *   new -> confirmed -> out_for_delivery -> delivered
 *   new -> cancelled, confirmed -> cancelled
 * delivered and cancelled are final, so a cancelled order can never be cancelled (and
 * restocked, FR-063) twice.
 */
export const ORDER_TRANSITIONS: Record<order_status, readonly order_status[]> = {
  new: ["confirmed", "cancelled"],
  confirmed: ["out_for_delivery", "cancelled"],
  out_for_delivery: ["delivered"],
  delivered: [],
  cancelled: [],
};

export function canChangeStatus(from: order_status, to: order_status): boolean {
  return ORDER_TRANSITIONS[from].includes(to);
}
