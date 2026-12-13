import { randomInt } from "node:crypto";

/**
 * Order numbers (FR-053, owner decision): "HS-" + 6 random characters, e.g. HS-7K3P9Q.
 * Random, so they reveal nothing about how many orders the shop gets. The alphabet leaves out
 * look-alikes (0/O, 1/I/L) so customers can read them over the phone. 31^6 ≈ 887 million values;
 * the database unique index catches the rare collision and the caller retries.
 */
export const ORDER_NUMBER_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const LENGTH = 6;

export function generateOrderNumber(): string {
  let code = "";
  for (let i = 0; i < LENGTH; i++) code += ORDER_NUMBER_ALPHABET[randomInt(ORDER_NUMBER_ALPHABET.length)];
  return `HS-${code}`;
}

/** What the customer typed, in the stored form (trimmed, upper-case). */
export function normaliseOrderNumber(input: string): string {
  return input.trim().toUpperCase();
}
