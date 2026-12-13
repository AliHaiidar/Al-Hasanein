import type { order_status, payment_status, Prisma } from "@/generated/prisma/client";
import { money } from "@/domain/money";
import { newOrderEmail } from "@/domain/orderEmail";
import { generateOrderNumber, normaliseOrderNumber } from "@/domain/orderNumber";
import { canChangeStatus } from "@/domain/orderStatus";
import { MAX_LINE_QUANTITY, MAX_ORDER_LINES, mergeLines, orderTotals, type RequestedLine } from "@/domain/orderTotals";
import { normalisePhone } from "@/domain/phone";
import { requirePermission, type StaffContext } from "@/lib/auth";
import { runAfterResponse } from "@/lib/background";
import { sendEmail } from "@/lib/email";
import { AppError, notFound, type FieldError } from "@/lib/errors";
import { validationError } from "@/lib/http";
import { logger } from "@/lib/logger";
import { isUniqueViolation } from "@/lib/prismaErrors";
import { consume, RULES } from "@/lib/rateLimit";
import * as deliveryAreaRepository from "@/repositories/deliveryAreaRepository";
import * as orderRepository from "@/repositories/orderRepository";
import type { AdminOrderRow, OrderSummaryRow } from "@/repositories/orderRepository";
import * as productRepository from "@/repositories/productRepository";
import * as staffRepository from "@/repositories/staffRepository";
import { withTransaction } from "@/repositories/transaction";

// Orders: placing (FR-051..FR-053, NFR-022), tracking (FR-058, FR-059, NFR-016), the staff email
// (FR-N1, NFR-009) and the admin side (FR-089..FR-092, "orders.manage": Staff and Owner).

const ORDER_NOT_FOUND = "الطلب غير موجود";
const ITEMS_UNAVAILABLE = "بعض المنتجات غير متوفرة بالكمية المطلوبة";
const STATUS_CHANGE_NOT_ALLOWED = "لا يمكن تغيير حالة الطلب بهذا الشكل";
const ORDER_PAID = "لا يمكن إلغاء طلب مدفوع";
const ORDER_CANCELLED = "لا يمكن تغيير حالة الدفع لطلب ملغى";

/** Attempts when a random order number is already taken (very rare, 31^6 values). */
const ORDER_NUMBER_ATTEMPTS = 3;

// ---------- DTOs (snake_case, money as numbers with 2 decimals) ----------

export interface OrderConfirmationDto {
  order_number: string;
  subtotal_usd: number;
  delivery_fee_usd: number;
  total_usd: number;
  payment_method: "cash_on_delivery";
  tracking_url: string;
}

export interface TrackDto {
  order_number: string;
  order_status: order_status;
  history: { status: order_status; changed_at: Date }[];
}

export interface OrderSummaryDto {
  id: string;
  order_number: string;
  customer_name: string;
  phone: string;
  total_usd: number;
  order_status: order_status;
  payment_status: payment_status;
  created_at: Date;
}

export interface AdminOrderDto extends OrderSummaryDto {
  city: string;
  street_address: string;
  delivery_area_id: number;
  delivery_fee_usd: number;
  subtotal_usd: number;
  items: { product_id: number; product_name: string; unit_price_usd: number; quantity: number; created_at: Date }[];
  history: { status: order_status; changed_at: Date; changed_by_staff_id: string | null }[];
}

function toSummaryDto(row: OrderSummaryRow): OrderSummaryDto {
  return {
    id: row.id,
    order_number: row.order_number,
    customer_name: row.customer_name,
    phone: row.customer_phone,
    total_usd: money(row.total_usd),
    order_status: row.status,
    payment_status: row.payment_status,
    created_at: row.created_at,
  };
}

function toAdminDto(row: AdminOrderRow): AdminOrderDto {
  return {
    ...toSummaryDto(row),
    city: row.customer_city,
    street_address: row.customer_street_address,
    delivery_area_id: row.delivery_area_id,
    delivery_fee_usd: money(row.delivery_fee_usd),
    subtotal_usd: money(row.subtotal_usd),
    items: row.OrderItems.map((item) => ({
      product_id: item.product_id,
      product_name: item.product_name,
      unit_price_usd: money(item.unit_price_usd),
      quantity: item.quantity,
      created_at: item.created_at,
    })),
    history: row.orderStatusHistories,
  };
}

/** FR-055: the customer's tracking page, with the number filled in (never the phone). */
function trackingUrl(orderNumber: string): string {
  return `/track?order_number=${encodeURIComponent(orderNumber)}`;
}

// ---------- Placing an order ----------

export interface PlaceOrderInput {
  customer_name: string;
  phone: string;
  city: string;
  street_address: string;
  delivery_area_id: number;
  items: RequestedLine[];
}

/**
 * POST /orders. One transaction (FR-052, NFR-022): every product row is locked, re-checked
 * (published, active category, enough stock) and decremented with a guarded update, then the
 * order, its item snapshots (FR-065) and its first history row are saved. Any failure saves
 * nothing and says which field (422) or item (409) failed (FR-051).
 */
export async function placeOrder(input: PlaceOrderInput): Promise<OrderConfirmationDto> {
  const lines = mergeLines(input.items);
  const phone = normalisePhone(input.phone);
  const errors = lineLimitErrors(lines);
  if (!phone) errors.push({ field: "phone", reason: "INVALID_PHONE" });
  if (errors.length > 0) throw validationError(errors);

  for (let attempt = 1; ; attempt++) {
    try {
      const placed = await withTransaction((tx) => saveOrder(input, phone!, lines, tx));
      logger.info("order placed", {
        event: "order.placed",
        order_id: placed.id,
        order_number: placed.order_number,
        lines: lines.length,
        total_usd: placed.total_usd,
      });
      notifyStaff(placed.order_number, placed.total_usd);
      return {
        order_number: placed.order_number,
        subtotal_usd: placed.subtotal_usd,
        delivery_fee_usd: placed.delivery_fee_usd,
        total_usd: placed.total_usd,
        payment_method: "cash_on_delivery",
        tracking_url: trackingUrl(placed.order_number),
      };
    } catch (err) {
      // The only unique column written here is order_number: try again with a new number.
      if (isUniqueViolation(err) && attempt < ORDER_NUMBER_ATTEMPTS) {
        logger.warn("order number collision, retrying", { event: "order.number_collision", attempt });
        continue;
      }
      throw err;
    }
  }
}

function lineLimitErrors(lines: RequestedLine[]): FieldError[] {
  const errors: FieldError[] = [];
  if (lines.length > MAX_ORDER_LINES) errors.push({ field: "items", reason: "TOO_MANY_ITEMS" });
  for (const line of lines) {
    if (line.quantity > MAX_LINE_QUANTITY) {
      errors.push({ field: "items", product_id: line.product_id, reason: "TOO_BIG" });
    }
  }
  return errors;
}

async function saveOrder(
  input: PlaceOrderInput,
  phone: string,
  lines: RequestedLine[],
  tx: Prisma.TransactionClient,
) {
  const area = await deliveryAreaRepository.findById(input.delivery_area_id, tx);
  if (!area || !area.is_active) {
    throw validationError([{ field: "delivery_area_id", reason: "NOT_AVAILABLE" }]);
  }

  const products = await productRepository.lockForOrder(
    lines.map((line) => line.product_id),
    tx,
  );
  const byId = new Map(products.map((product) => [product.id, product]));

  const problems: FieldError[] = [];
  for (const line of lines) {
    const product = byId.get(line.product_id);
    const reason = !product || product.status !== "published" || !product.category_active
      ? "NOT_AVAILABLE"
      : product.stock_quantity === 0
        ? "OUT_OF_STOCK"
        : product.stock_quantity < line.quantity
          ? "INSUFFICIENT_STOCK"
          : null;
    if (reason) problems.push({ field: "items", product_id: line.product_id, reason });
  }
  if (problems.length > 0) throw new AppError(409, "ITEMS_UNAVAILABLE", ITEMS_UNAVAILABLE, problems);

  for (const line of lines) {
    // FR-029: guarded update; with the row lock above this cannot fail, but it is the last line
    // of defence against selling a one-of-a-kind piece twice.
    if (!(await productRepository.decrementStock(line.product_id, line.quantity, tx))) {
      throw new AppError(409, "ITEMS_UNAVAILABLE", ITEMS_UNAVAILABLE, [
        { field: "items", product_id: line.product_id, reason: "INSUFFICIENT_STOCK" },
      ]);
    }
  }

  const priced = lines.map((line) => {
    const product = byId.get(line.product_id)!;
    return { ...line, product_name: product.name_ar, unit_price_usd: product.price_usd };
  });
  const totals = orderTotals(
    priced.map((line) => ({ quantity: line.quantity, unitPriceUsd: line.unit_price_usd })),
    area.fee_usd,
  );

  const saved = await orderRepository.create(
    {
      order_number: generateOrderNumber(),
      customer_name: input.customer_name,
      customer_phone: phone,
      customer_city: input.city,
      customer_street_address: input.street_address,
      delivery_area_id: area.id,
      delivery_fee_usd: area.fee_usd,
      subtotal_usd: totals.subtotalUsd,
      total_usd: totals.totalUsd,
      items: priced,
    },
    tx,
  );
  return {
    id: saved.id,
    order_number: saved.order_number,
    subtotal_usd: money(totals.subtotalUsd),
    delivery_fee_usd: money(area.fee_usd),
    total_usd: money(totals.totalUsd),
  };
}

/** FR-N1: after the response, email every active staff account. A failure never touches the order (NFR-009). */
function notifyStaff(orderNumber: string, totalUsd: number): void {
  runAfterResponse("order.staff_email", async () => {
    const recipients = await staffRepository.listActiveEmails();
    const sent = await sendEmail({ to: recipients, ...newOrderEmail(orderNumber, totalUsd.toFixed(2)) }, "order.new");
    logger.info("new order email", { event: sent ? "order.email_sent" : "order.email_not_sent", order_number: orderNumber });
  });
}

// ---------- Tracking ----------

/**
 * POST /orders/track (FR-058, FR-059). Order number AND the phone used on the order. Unknown
 * number, wrong phone and an unreadable phone all give the same 404 (NFR-016). 10 lookups per IP
 * per hour, counted whether the lookup succeeds or not (NFR-013). Never returns the address,
 * phone or other customer data (NFR-017).
 */
export async function trackOrder(input: { order_number: string; phone: string }, ip: string): Promise<TrackDto> {
  await consume(RULES.orderTracking, ip);
  const phone = normalisePhone(input.phone);
  const row = await orderRepository.findForTracking(normaliseOrderNumber(input.order_number));
  if (!row || !phone || row.customer_phone !== phone) {
    logger.info("order tracking miss", { event: "order.track_miss" });
    throw notFound(ORDER_NOT_FOUND);
  }
  return { order_number: row.order_number, order_status: row.status, history: row.orderStatusHistories };
}

// ---------- Admin ----------

export interface AdminOrderQuery {
  status?: order_status;
  q?: string;
  page: number;
  pageSize: number;
}

/**
 * FR-089: newest first, optional status filter. `q` matches part of the order number (any case)
 * or part of the phone: its digits are compared with the stored +961... form, leading zeros
 * dropped ("03 123 456" finds +9613123456), and only when there are at least 3 digits.
 */
export async function listAdminOrders(staff: StaffContext, query: AdminOrderQuery) {
  requirePermission(staff, "orders.manage");
  const q = query.q?.trim() ?? "";
  const phoneDigits = q.replace(/\D/g, "").replace(/^0+/, "");
  const { items, total } = await orderRepository.listAdmin({
    status: query.status,
    orderNumberPart: q ? q.toUpperCase() : undefined,
    phoneDigits: phoneDigits.length >= 3 ? phoneDigits : undefined,
    skip: (query.page - 1) * query.pageSize,
    take: query.pageSize,
  });
  return { items: items.map(toSummaryDto), total, page: query.page, page_size: query.pageSize };
}

/** FR-090: the order with its items and full status history. */
export async function getAdminOrder(staff: StaffContext, id: string): Promise<AdminOrderDto> {
  requirePermission(staff, "orders.manage");
  const row = await orderRepository.findAdminById(id);
  if (!row) throw notFound(ORDER_NOT_FOUND);
  return toAdminDto(row);
}

/**
 * FR-091: only the transitions in `src/domain/orderStatus.ts`, else 409. A Paid order cannot be
 * cancelled (owner decision). Cancelling restocks every item in the same transaction (FR-063);
 * cancelled is final, so the restock can only happen once. The order row is locked, so two staff
 * cancelling at the same moment cannot both restock.
 */
export async function changeOrderStatus(staff: StaffContext, id: string, status: order_status): Promise<AdminOrderDto> {
  requirePermission(staff, "orders.manage");
  const from = await withTransaction(async (tx) => {
    const order = await orderRepository.lockById(id, tx);
    if (!order) throw notFound(ORDER_NOT_FOUND);
    if (!canChangeStatus(order.status, status)) {
      throw new AppError(409, "STATUS_CHANGE_NOT_ALLOWED", STATUS_CHANGE_NOT_ALLOWED);
    }
    if (status === "cancelled" && order.payment_status === "paid") {
      throw new AppError(409, "ORDER_PAID", ORDER_PAID);
    }
    if (status === "cancelled") {
      for (const item of await orderRepository.listItems(id, tx)) {
        await productRepository.incrementStock(item.product_id, item.quantity, tx);
      }
    }
    await orderRepository.changeStatus(id, status, staff.id, tx);
    return order.status;
  });
  logger.info("order status changed", {
    event: "order.status_changed",
    order_id: id,
    from,
    to: status,
    restocked: status === "cancelled",
  });
  return getAdminOrder(staff, id);
}

/**
 * FR-092: payment is separate from the order status. Allowed at any status except Cancelled
 * (owner decision, 409).
 */
export async function setPaymentStatus(
  staff: StaffContext,
  id: string,
  paymentStatus: payment_status,
): Promise<AdminOrderDto> {
  requirePermission(staff, "orders.manage");
  const from = await withTransaction(async (tx) => {
    const order = await orderRepository.lockById(id, tx);
    if (!order) throw notFound(ORDER_NOT_FOUND);
    if (order.status === "cancelled") throw new AppError(409, "ORDER_CANCELLED", ORDER_CANCELLED);
    await orderRepository.setPaymentStatus(id, paymentStatus, tx);
    return order.payment_status;
  });
  logger.info("order payment status set", {
    event: "order.payment_status_set",
    order_id: id,
    from,
    to: paymentStatus,
  });
  return getAdminOrder(staff, id);
}
