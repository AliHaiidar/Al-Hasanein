import { NextResponse } from "next/server";
import type { z } from "zod";
import { AppError, type FieldError } from "@/lib/errors";

const VALIDATION_MESSAGE = "بعض الحقول ناقصة أو غير صحيحة";
const SERVER_ERROR_MESSAGE = "حدث خطأ، يرجى المحاولة مرة أخرى";

/**
 * Turns any thrown error into the OpenAPI error body. Unknown errors become a generic 500
 * with no technical details. Logging is done by `withRequest` (src/lib/route.ts).
 */
export function errorResponse(err: unknown): NextResponse {
  if (err instanceof AppError) {
    const body = err.errors
      ? { code: err.code, message: err.message, errors: err.errors }
      : { code: err.code, message: err.message };
    return NextResponse.json(body, { status: err.status, headers: err.headers });
  }
  return NextResponse.json(
    { code: "INTERNAL_ERROR", message: SERVER_ERROR_MESSAGE },
    { status: 500 },
  );
}

export function validationError(errors: FieldError[]): AppError {
  return new AppError(422, "VALIDATION_FAILED", VALIDATION_MESSAGE, errors);
}

/** Reads a JSON body. A missing JSON content type or broken JSON is a 422 on field `body`. */
export async function readJson(request: Request): Promise<unknown> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("application/json")) {
    throw validationError([{ field: "body", reason: "JSON_REQUIRED" }]);
  }
  try {
    return await request.json();
  } catch {
    throw validationError([{ field: "body", reason: "INVALID_JSON" }]);
  }
}

/** Validates `data` with a Zod schema; failures become 422 with one entry per field. */
export function parseWith<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  throw validationError(result.error.issues.flatMap((issue) => toFieldErrors(issue, data)));
}

/** Validates the query string with a Zod schema (use `z.coerce` for numbers). */
export function parseQuery<T extends z.ZodType>(request: Request, schema: T): z.infer<T> {
  const params = Object.fromEntries(new URL(request.url).searchParams);
  return parseWith(schema, params);
}

/**
 * Reads one file field from a multipart/form-data body. Missing file, wrong content type,
 * broken body or a file larger than `maxBytes` are 422 on that field. The declared body size is
 * checked first, so an oversized upload is refused before it is read.
 */
export async function readFormFile(request: Request, field: string, maxBytes: number): Promise<Uint8Array> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data")) {
    throw validationError([{ field: "body", reason: "MULTIPART_REQUIRED" }]);
  }
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > maxBytes + 64 * 1024) throw validationError([{ field, reason: "TOO_LARGE" }]);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw validationError([{ field: "body", reason: "INVALID_MULTIPART" }]);
  }
  const file = form.get(field);
  if (!(file instanceof File) || file.size === 0) throw validationError([{ field, reason: "REQUIRED" }]);
  if (file.size > maxBytes) throw validationError([{ field, reason: "TOO_LARGE" }]);
  return new Uint8Array(await file.arrayBuffer());
}

/** Path ids are positive integers; anything else cannot exist, so it is a 404. */
export function parseId(raw: string): number {
  if (!/^[1-9]\d{0,9}$/.test(raw)) throw new AppError(404, "NOT_FOUND", "غير موجود");
  const id = Number(raw);
  if (id > 2_147_483_647) throw new AppError(404, "NOT_FOUND", "غير موجود");
  return id;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** UUID path ids (staff, orders); anything else cannot exist, so it is a 404. */
export function parseUuid(raw: string): string {
  if (!UUID.test(raw)) throw new AppError(404, "NOT_FOUND", "غير موجود");
  return raw.toLowerCase();
}

function toFieldErrors(issue: z.core.$ZodIssue, data: unknown): FieldError[] {
  const field = issue.path.join(".") || "body";
  switch (issue.code) {
    case "unrecognized_keys":
      return issue.keys.map((key) => ({ field: key, reason: "UNKNOWN_FIELD" }));
    case "invalid_type":
      return [{ field, reason: valueAt(data, issue.path) === undefined ? "REQUIRED" : "INVALID_TYPE" }];
    case "too_small":
      if (issue.origin !== "string") return [{ field, reason: "TOO_SMALL" }];
      return [{ field, reason: issue.minimum === 1 ? "REQUIRED" : "TOO_SHORT" }];
    case "too_big":
      return [{ field, reason: issue.origin === "string" ? "TOO_LONG" : "TOO_BIG" }];
    case "invalid_format":
      return [{ field, reason: "INVALID_FORMAT" }];
    case "invalid_value":
      return [{ field, reason: "INVALID_VALUE" }];
    case "custom":
      // A `.refine(..., { params: { reason: "TOO_LONG" } })` can name its own reason.
      return [{ field, reason: typeof issue.params?.reason === "string" ? issue.params.reason : "INVALID" }];
    default:
      return [{ field, reason: "INVALID" }];
  }
}

function valueAt(data: unknown, path: PropertyKey[]): unknown {
  let current: unknown = data;
  for (const key of path) {
    if (current === null || typeof current !== "object") return undefined;
    current = (current as Record<PropertyKey, unknown>)[key];
  }
  return current;
}
