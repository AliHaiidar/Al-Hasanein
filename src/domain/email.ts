/** Emails are stored and compared trimmed and lower-case, so login is not case-sensitive. */
export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}
