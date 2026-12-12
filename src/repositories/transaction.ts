import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";

/** The shared client or a transaction client, so services can run several calls atomically. */
export type DbClient = typeof prisma | Prisma.TransactionClient;

/**
 * Runs `fn` in one database transaction. Services use this so they never import
 * Prisma themselves; they pass `tx` on to repository functions.
 */
export function withTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  return prisma.$transaction(fn);
}
