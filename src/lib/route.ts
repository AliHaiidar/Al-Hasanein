import type { NextRequest } from "next/server";
import { AppError } from "@/lib/errors";
import { errorResponse } from "@/lib/http";
import { logger, serializeError } from "@/lib/logger";
import { getRequestContext, runWithRequestContext } from "@/lib/requestContext";

const REQUEST_ID_HEADERS = ["x-request-id", "x-railway-request-id"];
const VALID_REQUEST_ID = /^[\w.-]{8,100}$/;

/**
 * Wraps every route handler:
 * - gives the request an id (reuses a valid incoming `x-request-id` or Railway's own id)
 *   and returns it in the `x-request-id` response header (NFR-033)
 * - turns thrown errors into the OpenAPI error body (`errorResponse`)
 * - writes one `request` log line: method, path, status, duration, staff id, error code.
 *   5xx are logged as `error` with the stack, 4xx as `warn`, the rest as `info`.
 *
 * Only the path is logged, never the query string (it can hold a customer phone).
 */
export function withRequest<C>(handler: (request: NextRequest, context: C) => Promise<Response>) {
  return async (request: NextRequest, context: C): Promise<Response> => {
    const requestId = incomingRequestId(request) ?? crypto.randomUUID();

    return runWithRequestContext({ requestId }, async () => {
      const started = performance.now();
      let response: Response;
      let failure: unknown;

      try {
        response = await handler(request, context);
      } catch (err) {
        failure = err;
        response = errorResponse(err);
      }

      response.headers.set("x-request-id", requestId);
      logRequest(request, response.status, performance.now() - started, failure);
      return response;
    });
  };
}

function incomingRequestId(request: NextRequest): string | undefined {
  for (const name of REQUEST_ID_HEADERS) {
    const value = request.headers.get(name);
    if (value && VALID_REQUEST_ID.test(value)) return value;
  }
  return undefined;
}

function logRequest(request: NextRequest, status: number, durationMs: number, failure: unknown): void {
  const fields = {
    method: request.method,
    path: request.nextUrl.pathname,
    status,
    duration_ms: Math.round(durationMs),
    staff_id: getRequestContext()?.staffId,
    ...(failure instanceof AppError ? { error_code: failure.code } : {}),
  };

  if (status >= 500) {
    logger.error("request failed", { ...fields, error: serializeError(failure) });
  } else if (status >= 400) {
    logger.warn("request rejected", fields);
  } else {
    logger.info("request", fields);
  }
}
