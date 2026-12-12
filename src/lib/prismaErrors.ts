import { Prisma } from "@/generated/prisma/client";

/** P2025: the record to update or delete does not exist. */
export function isRecordNotFound(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2025";
}

/** P2002: a unique constraint was violated (NFR-023). */
export function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

/** P2003: a foreign key blocked the write (for example deleting a category that still has products). */
export function isForeignKeyViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2003";
}
