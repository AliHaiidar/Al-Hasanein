/** One failed field or item, as in the OpenAPI ValidationError (FR-051). */
export interface FieldError {
  field: string;
  reason: string;
  product_id?: number | null;
}

/**
 * A known failure with its HTTP status. Services throw it; route handlers turn it into
 * `{ code, message }` (plus `errors` for validation). `message` is Arabic (NFR-N2).
 */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly errors?: FieldError[],
    /** Extra response headers, for example `Retry-After` on a 429. */
    public readonly headers?: Record<string, string>,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const notFound = (message = "غير موجود") => new AppError(404, "NOT_FOUND", message);
