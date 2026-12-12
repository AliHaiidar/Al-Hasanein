import { AsyncLocalStorage } from "node:async_hooks";

/** Data about the current request, readable anywhere below the route handler. */
export interface RequestContext {
  requestId: string;
  staffId?: string;
}

const storage = new AsyncLocalStorage<RequestContext>();

export function runWithRequestContext<T>(context: RequestContext, fn: () => T): T {
  return storage.run(context, fn);
}

export function getRequestContext(): RequestContext | undefined {
  return storage.getStore();
}

/** Called by the auth guard once the staff member is known, so logs can name them. */
export function setRequestStaff(staffId: string): void {
  const context = storage.getStore();
  if (context) context.staffId = staffId;
}
