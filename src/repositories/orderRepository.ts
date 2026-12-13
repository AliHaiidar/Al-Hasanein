import type { order_status, payment_status, Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import type { DbClient } from "@/repositories/transaction";

const historyOrder = [{ changed_at: "asc" }, { id: "asc" }] satisfies Prisma.orderStatusHistoryOrderByWithRelationInput[];

const summarySelect = {
  id: true,
  order_number: true,
  customer_name: true,
  customer_phone: true,
  total_usd: true,
  status: true,
  payment_status: true,
  created_at: true,
} satisfies Prisma.orderSelect;

export type OrderSummaryRow = Prisma.orderGetPayload<{ select: typeof summarySelect }>;

const adminSelect = {
  ...summarySelect,
  customer_city: true,
  customer_street_address: true,
  delivery_area_id: true,
  delivery_fee_usd: true,
  subtotal_usd: true,
  OrderItems: {
    select: { product_id: true, product_name: true, unit_price_usd: true, quantity: true, created_at: true },
    orderBy: { id: "asc" },
  },
  orderStatusHistories: {
    select: { status: true, changed_at: true, changed_by_staff_id: true },
    orderBy: historyOrder,
  },
} satisfies Prisma.orderSelect;

export type AdminOrderRow = Prisma.orderGetPayload<{ select: typeof adminSelect }>;

export interface NewOrder {
  order_number: string;
  customer_name: string;
  customer_phone: string;
  customer_city: string;
  customer_street_address: string;
  delivery_area_id: number;
  delivery_fee_usd: Prisma.Decimal;
  subtotal_usd: Prisma.Decimal;
  total_usd: Prisma.Decimal;
  items: { product_id: number; product_name: string; quantity: number; unit_price_usd: Prisma.Decimal }[];
}

/**
 * Saves the order with its item snapshots (FR-065) and the first history row (status new, no
 * staff). Status New and payment Unpaid are the column defaults (FR-053).
 * Throws P2002 if the order number is already used (the caller retries with a new one).
 */
export function create(order: NewOrder, tx: Prisma.TransactionClient): Promise<{ id: string; order_number: string }> {
  const { items, ...fields } = order;
  return tx.order.create({
    data: {
      ...fields,
      OrderItems: { create: items },
      orderStatusHistories: { create: { status: "new", changed_by_staff_id: null } },
    },
    select: { id: true, order_number: true },
  });
}

/** Tracking (FR-058, FR-059): only what the customer may see, plus the phone to compare. */
export function findForTracking(orderNumber: string, db: DbClient = prisma) {
  return db.order.findUnique({
    where: { order_number: orderNumber },
    select: {
      order_number: true,
      customer_phone: true,
      status: true,
      orderStatusHistories: { select: { status: true, changed_at: true }, orderBy: historyOrder },
    },
  });
}

export interface AdminOrderFilter {
  status?: order_status;
  /** Upper-case text matched inside the order number. */
  orderNumberPart?: string;
  /** Digits matched inside the stored phone. */
  phoneDigits?: string;
  skip: number;
  take: number;
}

/** FR-089: newest first; `q` matches part of the order number OR part of the phone digits. */
export async function listAdmin(filter: AdminOrderFilter, db: DbClient = prisma) {
  const search: Prisma.orderWhereInput[] = [];
  if (filter.orderNumberPart) search.push({ order_number: { contains: filter.orderNumberPart } });
  if (filter.phoneDigits) search.push({ customer_phone: { contains: filter.phoneDigits } });
  const where: Prisma.orderWhereInput = {
    ...(filter.status ? { status: filter.status } : {}),
    ...(search.length > 0 ? { OR: search } : {}),
  };
  const [items, total] = await Promise.all([
    db.order.findMany({
      where,
      select: summarySelect,
      orderBy: [{ created_at: "desc" }, { id: "desc" }],
      skip: filter.skip,
      take: filter.take,
    }),
    db.order.count({ where }),
  ]);
  return { items, total };
}

export function findAdminById(id: string, db: DbClient = prisma): Promise<AdminOrderRow | null> {
  return db.order.findUnique({ where: { id }, select: adminSelect });
}

export interface LockedOrder {
  id: string;
  status: order_status;
  payment_status: payment_status;
}

/** Locks the order row (SELECT ... FOR UPDATE) so status and payment changes run one at a time. */
export async function lockById(id: string, tx: Prisma.TransactionClient): Promise<LockedOrder | null> {
  const rows = await tx.$queryRaw<LockedOrder[]>`
    SELECT "id", "status", "payment_status" FROM "order" WHERE "id" = ${id} FOR UPDATE`;
  return rows[0] ?? null;
}

export function listItems(orderId: string, tx: Prisma.TransactionClient) {
  return tx.orderItem.findMany({ where: { order_id: orderId }, select: { product_id: true, quantity: true } });
}

/** FR-091: the new status plus a history row with the staff account and time. */
export async function changeStatus(
  id: string,
  status: order_status,
  staffId: string,
  tx: Prisma.TransactionClient,
): Promise<void> {
  await tx.order.update({ where: { id }, data: { status } });
  await tx.orderStatusHistory.create({ data: { order_id: id, status, changed_by_staff_id: staffId } });
}

export async function setPaymentStatus(id: string, paymentStatus: payment_status, tx: Prisma.TransactionClient): Promise<void> {
  await tx.order.update({ where: { id }, data: { payment_status: paymentStatus } });
}
