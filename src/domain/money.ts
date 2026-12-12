import { Prisma } from "@/generated/prisma/client";

/** Largest amount a Decimal(10,2) column holds (NFR-020). */
export const MONEY_MAX = 99_999_999.99;

/** Amounts are USD with at most 2 decimals (NFR-020). */
export function hasAtMostTwoDecimals(value: number): boolean {
  return Number.isFinite(value) && Math.abs(value * 100 - Math.round(value * 100)) < 1e-6;
}

/** A JSON amount (already validated to 2 decimals) as an exact Decimal for storage. */
export function toDecimal(value: number): Prisma.Decimal {
  return new Prisma.Decimal(value.toFixed(2));
}

/** A stored Decimal as the JSON number sent to clients (owner decision: numbers, 2 decimals). */
export function money(value: Prisma.Decimal): number {
  return Number(value.toFixed(2));
}
