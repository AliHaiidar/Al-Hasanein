/**
 * Password rules for staff accounts (create and reset). bcrypt ignores everything after
 * 72 bytes, so longer passwords are rejected instead of being silently cut.
 */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_BYTES = 72;

/** UTF-8 size: Arabic letters take 2 bytes each, so the 72 limit is in bytes, not characters. */
export function passwordFitsBcrypt(password: string): boolean {
  return new TextEncoder().encode(password).length <= PASSWORD_MAX_BYTES;
}
