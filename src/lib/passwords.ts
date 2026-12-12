import bcrypt from "bcryptjs";

/** NFR-012: bcrypt with a cost factor of 10 or more. */
export const BCRYPT_COST = 12;

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_COST);
}

let dummyHash: Promise<string> | undefined;

/**
 * Checks a password against a stored hash. When there is no hash (unknown email), it still
 * runs one bcrypt comparison against a dummy hash, so an unknown email takes about as long
 * as a wrong password and the response time does not reveal which emails exist.
 */
export async function verifyPasswordOrDummy(
  password: string,
  hash: string | null | undefined,
): Promise<boolean> {
  if (hash) return bcrypt.compare(password, hash);
  dummyHash ??= bcrypt.hash("dummy-password-for-timing", BCRYPT_COST);
  await bcrypt.compare(password, await dummyHash);
  return false;
}
