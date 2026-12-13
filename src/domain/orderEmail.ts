/**
 * FR-N1: the "new order" email to every active staff account, in Arabic (NFR-N2).
 * It carries the order number and total only (no customer phone or address).
 */
export function newOrderEmail(orderNumber: string, totalUsd: string): { subject: string; text: string; html: string } {
  const subject = `طلب جديد ${orderNumber}`;
  const text = `وصل طلب جديد.\nرقم الطلب: ${orderNumber}\nالمجموع: ${totalUsd} $`;
  const html =
    `<div dir="rtl" lang="ar" style="font-family:Tahoma,Arial,sans-serif;font-size:16px">` +
    `<p>وصل طلب جديد.</p>` +
    `<p>رقم الطلب: <strong>${escapeHtml(orderNumber)}</strong></p>` +
    `<p>المجموع: <strong>${escapeHtml(totalUsd)} $</strong></p>` +
    `</div>`;
  return { subject, text, html };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
