import { money, toDecimal } from "@/domain/money";
import { requirePermission, type StaffContext } from "@/lib/auth";
import { notFound } from "@/lib/errors";
import { validationError } from "@/lib/http";
import { logger } from "@/lib/logger";
import { isUniqueViolation } from "@/lib/prismaErrors";
import * as deliveryAreaRepository from "@/repositories/deliveryAreaRepository";
import type { DeliveryAreaRow } from "@/repositories/deliveryAreaRepository";

// FR-045, FR-095. Admin functions need "deliveryAreas.manage" (Staff and Owner; "an admin").
// There is no delete: areas are deactivated. A fee change only affects new orders, because each
// order copies the fee when it is placed (FR-065, FR-095).

const AREA_NOT_FOUND = "منطقة التوصيل غير موجودة";

export interface DeliveryAreaDto {
  id: number;
  name_ar: string;
  fee_usd: number;
  is_active: boolean;
  created_at: Date;
}

function toDto(row: DeliveryAreaRow): DeliveryAreaDto {
  return {
    id: row.id,
    name_ar: row.name_ar,
    fee_usd: money(row.fee_usd),
    is_active: row.is_active,
    created_at: row.created_at,
  };
}

/** Checkout: active areas with their fees, by name (FR-045). */
export async function listActiveDeliveryAreas(): Promise<DeliveryAreaDto[]> {
  return (await deliveryAreaRepository.listActive()).map(toDto);
}

export async function listAllDeliveryAreas(staff: StaffContext): Promise<DeliveryAreaDto[]> {
  requirePermission(staff, "deliveryAreas.manage");
  return (await deliveryAreaRepository.listAll()).map(toDto);
}

/** FR-095. A taken name is 422 `{ name_ar, TAKEN }`. */
export async function createDeliveryArea(
  staff: StaffContext,
  input: { name_ar: string; fee_usd: number },
): Promise<DeliveryAreaDto> {
  requirePermission(staff, "deliveryAreas.manage");
  const row = await withUniqueName(() =>
    deliveryAreaRepository.create({ name_ar: input.name_ar, fee_usd: toDecimal(input.fee_usd) }),
  );
  logger.info("delivery area created", { event: "delivery_area.created", delivery_area_id: row.id, fee_usd: money(row.fee_usd) });
  return toDto(row);
}

/** FR-095: rename, change the fee (new orders only) or (de)activate. */
export async function updateDeliveryArea(
  staff: StaffContext,
  id: number,
  input: { name_ar?: string; fee_usd?: number; is_active?: boolean },
): Promise<DeliveryAreaDto> {
  requirePermission(staff, "deliveryAreas.manage");
  const row = await withUniqueName(() =>
    deliveryAreaRepository.update(id, {
      name_ar: input.name_ar,
      fee_usd: input.fee_usd !== undefined ? toDecimal(input.fee_usd) : undefined,
      is_active: input.is_active,
    }),
  );
  if (!row) throw notFound(AREA_NOT_FOUND);
  logger.info("delivery area updated", {
    event: "delivery_area.updated",
    delivery_area_id: id,
    changed: Object.keys(input).filter((key) => input[key as keyof typeof input] !== undefined),
    fee_usd: money(row.fee_usd),
    is_active: row.is_active,
  });
  return toDto(row);
}

async function withUniqueName<T>(save: () => Promise<T>): Promise<T> {
  try {
    return await save();
  } catch (err) {
    if (isUniqueViolation(err)) throw validationError([{ field: "name_ar", reason: "TAKEN" }]);
    throw err;
  }
}
