import { after } from "next/server";
import { logger, serializeError } from "@/lib/logger";
import { getRequestContext, runWithRequestContext } from "@/lib/requestContext";

/**
 * Runs `task` after the response has been sent (Next.js `after()`), so slow work such as email
 * never delays or fails the request (NFR-009). The request id and staff id are carried over, so
 * the task's log lines can be matched to the request. Errors are logged, never thrown.
 */
export function runAfterResponse(name: string, task: () => Promise<unknown>): void {
  const context = getRequestContext();
  after(async () => {
    const run = async () => {
      try {
        await task();
      } catch (err) {
        logger.error("background task failed", { event: "background.failed", task: name, error: serializeError(err) });
      }
    };
    await (context ? runWithRequestContext({ ...context }, run) : run());
  });
}
