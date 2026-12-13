import { Prisma } from "@/generated/prisma/client";

/** Owner decision: at most 20 different products per order, each quantity 1 to 99. */
export const MAX_ORDER_LINES = 20;
export const MAX_LINE_QUANTITY = 99;

export interface RequestedLine {
  product_id: number;
  quantity: number;
}

/**
 * Lines for the same product are added together (owner decision), so an order has one line per
 * product. Keeps the order in which products first appear.
 */
export function mergeLines(lines: RequestedLine[]): RequestedLine[] {
  const merged = new Map<number, number>();
  for (const line of lines) merged.set(line.product_id, (merged.get(line.product_id) ?? 0) + line.quantity);
  return [...merged].map(([product_id, quantity]) => ({ product_id, quantity }));
}

export interface PricedLine {
  quantity: number;
  unitPriceUsd: Prisma.Decimal;
}

/**
 * subtotal = sum of unit price x quantity; total = subtotal + delivery fee (all Decimal, 2 places,
 * half-up, NFR-020). Prices come from the database, never from the request (NFR-021).
 */
export function orderTotals(lines: PricedLine[], deliveryFeeUsd: Prisma.Decimal) {
  const subtotal = lines.reduce(
    (sum, line) => sum.plus(line.unitPriceUsd.times(line.quantity)),
    new Prisma.Decimal(0),
  );
  const subtotalUsd = subtotal.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
  const totalUsd = subtotalUsd.plus(deliveryFeeUsd).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
  return { subtotalUsd, totalUsd };
}
