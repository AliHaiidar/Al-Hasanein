# Frontend Planning, Step 2: State Matrix and Routing

| Field | Value |
|---|---|
| Student | Ali Haidar |
| Project name | Al-Hasanein online store (v0) |
| Repo link | https://github.com/AliHaiidar/Al-Hasanein |
| Step 1 file | /docs/frontend-planning-step-1.md |
| API contract link or path | `docs/al-hasanein-api-v0.openapi.yaml` (version 0.5.0) |
| ERD / schema link or path | `docs/erd.md` (diagram), `src/prisma/schema.prisma` (source of truth) |
| Started on | 2026-12-29 |
| Submitted on | YYYY-MM-DD |

> **What this step produces:** the build list for the Step 3 prototype. The rows filled in Part A that are not "n/a"
> are the routes of the state gallery.

**Rules that apply to every screen (decided once):**
- **First load:** storefront pages are server-rendered, so they arrive with their data and have no client loading
  state on first load.
- **Slow (5+ seconds):** lists show placeholders at their real size so the page does not jump; every button that
  sends data shows a spinner and stays disabled until the answer, so nothing is sent twice.
- **Network error vs server error:** different Arabic messages ("تعذر الاتصال، تحقق من الإنترنت" for the network,
  "حدث خطأ من جهتنا" for a 5xx), the same Retry button, and anything the user typed is kept.
- **Offline:** not supported in v0. One banner from the root layout ("لا يوجد اتصال بالإنترنت"), and buttons that
  send data are disabled while offline. Deferred (A.5).

---

## Part A: State matrix

### A.1 Primary-flow screens (full matrix)

#### Screen: Home

Endpoints: `GET /categories`, `GET /products`; proposed `GET /store-settings` (Step 1 finding #1)

| State | Decision (one line) |
|---|---|
| Loading (initial) | Server-rendered: the page arrives with categories, the 8 newest products and the store settings. |
| Loading (refetch) | n/a: Home does not page or filter; "عرض كل المنتجات" opens the catalog. |
| Empty (never had data) | New store: "المنتجات قادمة قريبًا" with the store phone, WhatsApp and Instagram so the visitor can still reach the shop; the categories section is hidden when there are none. |
| Empty (filtered to zero) | n/a: Home has no search or filter. |
| Error (network) | The page cannot reach the server: the browser's load fails, and the offline banner shows when the phone is offline. |
| Error (4xx), one per code | n/a: `GET /categories` and `GET /products` (with no query sent from Home) declare only 200; 401/403 n/a (public), 404 n/a (lists), 409 n/a (read only). |
| Error (5xx) | Every source failed: the global error screen with "حدث خطأ من جهتنا" and Retry. |
| Partial | Show the sections that loaded; a failed section shows "تعذر التحميل" with Retry inside it. If the store settings fail, the contact links are hidden (FR-007: show only what is supplied). |
| Success | Store name and contact links, active categories as tiles, the 8 newest published products (main image, name, price, In stock / Out of stock label, FR-015), and a link to the catalog. |
| Permission variant | n/a: public; every visitor sees the same page. |
| Stale / conflict | n/a: read only. |
| Unsaved changes | n/a: no form. |
| Destructive confirm | n/a: no destructive action. |
| Slow | Header and footer appear at once; category tiles and 8 product cards show as placeholders at their real size until the data streams in. |
| Offline | Global banner only (deferred, A.5). |

#### Screen: Catalog and search

Endpoints: `GET /products` (`category_id`, `q`, `page`, `page_size`), `GET /categories`

| State | Decision (one line) |
|---|---|
| Loading (initial) | Server-rendered: the page arrives with the first 24 matching products, the total and the categories. |
| Loading (refetch) | Numbered pages from the total. Changing page, category or search updates the URL; the current grid stays visible but dimmed with a small spinner, then the new results replace it and the page scrolls to the top. |
| Empty (never had data) | No published products at all: "المنتجات قادمة قريبًا" with the store phone, WhatsApp and Instagram; no search box. |
| Empty (filtered to zero) | "لا توجد نتائج لـ «…»" with a "مسح البحث" button (back to all products) and a WhatsApp link to ask the shop about the piece. An unknown `category_id` is a 200 with an empty list and lands here too. |
| Error (network) | Grid area shows "تعذر الاتصال، تحقق من الإنترنت" with Retry; header, categories and search stay usable. |
| Error (4xx), one per code | 422 (not declared, finding #9): a hand-edited bad query such as `page=abc` redirects to `/products` (page 1, no filters) with no message. 401/403: n/a, public. 404: n/a, a list never returns 404. 409: n/a, read only. |
| Error (5xx) | Grid area shows "حدث خطأ من جهتنا" with Retry. |
| Partial | Products loaded, categories failed: show the products; the category bar shows "تعذر التحميل" with Retry. |
| Success | 24 product cards (main image, name, price, In stock / Out of stock label, FR-015), the total, page numbers, the active category highlighted and the search text kept in the box. |
| Permission variant | n/a: public; every visitor sees the same results. |
| Stale / conflict | n/a: read only. |
| Unsaved changes | n/a: the search box is the only input and it lives in the URL. |
| Destructive confirm | n/a: no destructive action. |
| Slow | 24 placeholder cards at their real size; the category bar and search box stay usable. |
| Offline | Global banner only (deferred, A.5). |

#### Screen: Product page

Endpoints: `GET /products/{id}`

| State | Decision (one line) |
|---|---|
| Loading (initial) | Server-rendered: the page arrives with the product, its images and verified specs. A right id with an old or wrong name in the URL redirects permanently to the product's current `url_path` (FR-N4). |
| Loading (refetch) | n/a: nothing is refetched on this page; Add to cart works in the browser only. |
| Empty (never had data) | n/a: the page is one product; a missing product is the 404 below. A product with no description or no verified specs simply hides those sections. |
| Empty (filtered to zero) | n/a: no list on this page. |
| Error (network) | Full-page "تعذر الاتصال، تحقق من الإنترنت" with Retry; the product is the whole page, so nothing partial is shown. |
| Error (4xx), one per code | 404 (declared): unpublished, category deactivated or wrong id: "هذه القطعة لم تعد متوفرة" with a link to the catalog and a WhatsApp link to ask about similar pieces; the HTTP status stays 404. 422: n/a, the id is in the path. 401/403: n/a, public. 409: n/a, read only. |
| Error (5xx) | Full-page "حدث خطأ من جهتنا" with Retry. |
| Partial | Product loaded but an image fails: a neutral placeholder with the product name as alt text in its place; the rest of the page and Add to cart work. |
| Success | All images, name, price, description, verified specs only (FR-016, FR-022), In stock / Out of stock label; quantity 1 to min(stock, 99); Add to cart shows "أُضيفت إلى السلة" and updates the cart count (FR-035). Stock 0: Add to cart disabled with "غير متوفر" (FR-020). |
| Permission variant | n/a: public; every visitor sees the same page. |
| Stale / conflict | The stock shown may be old. No request on Add to cart; the cart can never hold more of this product than the stock shown, and checkout's 409 catches a piece sold in the meantime (FR-051). |
| Unsaved changes | n/a: the quantity picker is the only input and nothing is lost by leaving. |
| Destructive confirm | n/a: no destructive action. |
| Slow | Image and text placeholders at their real size; Add to cart stays disabled until the data arrives. |
| Offline | Global banner only (deferred, A.5). Add to cart still works, since the cart is in the browser. |

#### Screen: Cart

Endpoints: `GET /products/{id}` (once per cart line, up to 20)

| State | Decision (one line) |
|---|---|
| Loading (initial) | Lines show at once with the price and stock saved when they were added; each line refreshes in place. "متابعة" (Continue) is disabled until every line has finished refreshing (refreshed or failed). |
| Loading (refetch) | Changing a quantity recalculates the subtotal in the browser (FR-037a); no request. |
| Empty (never had data) | "سلتك فارغة" with a link to the catalog; Continue is blocked (FR-041). |
| Empty (filtered to zero) | n/a: the cart has no filter. |
| Error (network) | The line that failed keeps its saved price with "تعذر التحقق" and a Retry on that line. |
| Error (4xx), one per code | 404 (declared): that line is marked "لم تعد متوفرة" and must be removed before Continue. 422: n/a, the id comes from the cart. 401/403: n/a, public. 409: n/a, read only. |
| Error (5xx) | Same as network, per line: saved price kept, "تعذر التحقق" with Retry. |
| Partial | Some lines refreshed, others failed: Continue is allowed, because the server re-checks every item when the order is confirmed (409, FR-051). |
| Success | Every line with image, name, unit price, quantity (1 to min(stock, 99)) and line total; the items subtotal (FR-038); Continue to checkout. |
| Permission variant | n/a: public; every visitor sees only their own browser's cart. |
| Stale / conflict | A changed price shows the new price with "تغيّر السعر"; a quantity above the new stock is lowered with "الكمية المتوفرة … فقط"; stock 0 marks the line "غير متوفر" and it must be removed. The subtotal recalculates. |
| Unsaved changes | The cart lives in memory: a page refresh empties it. A cart that survives a refresh is v1 (deferred, A.5). |
| Destructive confirm | Removing a line is immediate, with a short "تم الحذف — تراجع" bar to bring it back for a few seconds (FR-037b). |
| Slow | Each line shows a small spinner while it refreshes; Continue stays disabled until all lines have finished. |
| Offline | Global banner only (deferred, A.5); lines keep their saved values and Continue is disabled. |

#### Screen: Checkout

Endpoints: `GET /delivery-areas`, `POST /orders`

| State | Decision (one line) |
|---|---|
| Loading (initial) | One page: the form (name, phone, city, street address, delivery area) on top, the order summary under it, one "تأكيد الطلب" button. The area list loads with the page. |
| Loading (refetch) | n/a: choosing an area updates the fee and total in the browser from the loaded list (FR-045); no request. |
| Empty (never had data) | Empty cart (opened directly or after a refresh): "سلتك فارغة" with a link to the catalog; Confirm blocked (FR-041). No active delivery areas: "التوصيل غير متاح حاليًا" with the store's WhatsApp to order by message; Confirm disabled; the cart is kept. |
| Empty (filtered to zero) | n/a: no filter on this screen. |
| Error (network) | Confirm fails: "تعذر الاتصال، تحقق من الإنترنت" with Retry; every typed value and the cart are kept; never a confirmation (NFR-010). |
| Error (4xx), one per code | 422 (declared): each error next to its field (for example `phone INVALID_PHONE`); `delivery_area_id NOT_AVAILABLE` reloads the area list and asks to choose again; nothing was saved. 409 (declared) `ITEMS_UNAVAILABLE`: the summary marks each failed item ("غير متوفر" / "المتوفر … فقط") with Remove or lower-quantity buttons right there; the form keeps every value; confirm again after fixing. 401/403: n/a, public. 404: n/a, `POST /orders` never returns 404. |
| Error (5xx) | "حدث خطأ من جهتنا" with Retry; values kept; never a confirmation. |
| Partial | The area list fails while the cart is fine: the area field shows "تعذر التحميل" with Retry and Confirm stays disabled; the rest of the form is usable. |
| Success | 201: the cart is cleared and the customer goes to the order confirmation with `order_number` in the URL. |
| Permission variant | n/a: public; every visitor sees the same form. |
| Stale / conflict | The 409 above is the conflict: another customer bought the piece first, and the customer fixes the marked items on this page. |
| Unsaved changes | No warning dialog: typed details stay in memory while the tab is open, so going back to the cart and returning keeps them. Closing or refreshing the tab loses them (same as the cart, deferred, A.5). |
| Destructive confirm | n/a: Confirm is the deliberate final step, with the full summary shown above it (FR-050); nothing is deleted. |
| Slow | Confirm shows a spinner and is disabled. At 10 seconds with no answer: error with Retry and never a confirmation (NFR-010). Retry may place a second order if the first arrived: accepted for v1 (Step 1 finding #4). |
| Offline | Global banner; Confirm disabled while offline; typed values kept. |

#### Screen: Order confirmation

Endpoints: `POST /orders` (its 201 response only; this screen makes no request of its own)

| State | Decision (one line) |
|---|---|
| Loading (initial) | n/a: the data is the `POST /orders` response, already in the browser when the screen opens. |
| Loading (refetch) | n/a: nothing is fetched. |
| Empty (never had data) | Opened in a new tab or from a link, with only `order_number` in the URL: show the number and the tracking link, without totals. |
| Empty (filtered to zero) | n/a: no list. |
| Error (network) | n/a: no request. |
| Error (4xx), one per code | n/a: no request; the order's own errors are handled on Checkout. |
| Error (5xx) | n/a: no request. |
| Partial | After a refresh in the same tab, the confirmation (number and totals; never the phone or address) is read back from the tab's session storage, so everything still shows. |
| Success | Order number with a "نسخ رقم الطلب" (copy) button, items subtotal, delivery fee, total, "الدفع عند الاستلام" with the amount due in USD (FR-047, FR-055), and the tracking link. |
| Permission variant | n/a: public; nothing private is shown. |
| Stale / conflict | n/a: read only, and the order cannot change from this screen. |
| Unsaved changes | n/a: no form. |
| Destructive confirm | n/a: no destructive action. |
| Slow | n/a: nothing is loaded. |
| Offline | Global banner only; the confirmation still shows. |

#### Screen: Track order

Endpoints: `POST /orders/track`

| State | Decision (one line) |
|---|---|
| Loading (initial) | The form shows at once: the order number pre-filled from the URL when present, the phone always typed (never stored in the browser, NFR-017). |
| Loading (refetch) | After a result, an "تحديث" button re-sends the same lookup (it counts toward the 10 per hour); the current result stays visible, dimmed, until the new one arrives. |
| Empty (never had data) | Opened with no order number: an empty form with a short line explaining that the number is on the confirmation and the phone is the one used on the order. |
| Empty (filtered to zero) | n/a: a lookup returns one order or a 404, never an empty list. |
| Error (network) | "تعذر الاتصال، تحقق من الإنترنت" with Retry; both typed values kept. |
| Error (4xx), one per code | 404 (declared): one message for a wrong number, a wrong phone or an unreadable phone, "لا يوجد طلب بهذا الرقم وهذا الهاتف", with a hint to check both; values kept (NFR-016). 422 (declared): next to the empty or too-long field. 429 (declared): "حاولت كثيرًا، حاول بعد N دقيقة" from `Retry-After`, with the button disabled until then. 401/403: n/a, public. 409: n/a, never returned. |
| Error (5xx) | "حدث خطأ من جهتنا" with Retry; values kept. |
| Partial | n/a: one request, one result. |
| Success | A steps timeline (جديد → مؤكد → قيد التوصيل → تم التسليم): done steps with their date and time (FR-059), the current step marked in words and with an icon, not by colour alone (NFR-029). A cancelled order shows "ملغى" with its time instead of the remaining steps. No address or phone. |
| Permission variant | n/a: public; the order number and phone together are the only key. |
| Stale / conflict | The status may change after it is shown; the "تحديث" button gets the latest. |
| Unsaved changes | n/a: two short fields; after a lookup the phone stays in the field only for that page view. |
| Destructive confirm | n/a: no destructive action (customer cancellation is v1). |
| Slow | The button shows "جارٍ البحث…" with a spinner and is disabled. |
| Offline | Global banner; the button is disabled while offline. |

### A.2 Secondary screens (short matrix)

#### Screen: FAQ

Endpoints: `GET /delivery-areas`; proposed `GET /store-settings` for the Owner's own questions (Step 1 finding #1)

| State | Decision (one line) |
|---|---|
| Loading | Server-rendered: arrives with the answers and the fee list. |
| Empty | The Owner has written no questions yet: show the built-in answers only (cash on delivery, how tracking works, the delivery fee list). The Owner's questions appear above them once written. |
| Error | Fee list or settings fail: the built-in answers still show; the fee list shows "تعذر التحميل" with Retry. |
| Success | The Owner's questions, then the built-in answers on delivery fees, cash on delivery, purity and tracking (FR-085). |
| Unsaved changes (if a form) | n/a: no form. |
| Destructive confirm (if a delete) | n/a: no delete. |

#### Screen: Delivery information

Endpoints: `GET /delivery-areas`

| State | Decision (one line) |
|---|---|
| Loading | Server-rendered: arrives with the areas and their fees. |
| Empty | No active areas: "التوصيل غير متاح حاليًا" with the store's WhatsApp. |
| Error | The fixed delivery text still shows; the fee table shows "تعذر التحميل" with Retry. |
| Success | Delivery rules (fixed text) and a table of active areas with their fees in USD, sorted by name (FR-008, FR-045). |
| Unsaved changes (if a form) | n/a: no form. |
| Destructive confirm (if a delete) | n/a: no delete. |

#### Screen: Privacy

Endpoints: none (text fixed in the code, changed with a deploy)

| State | Decision (one line) |
|---|---|
| Loading | n/a: static text, nothing to load. |
| Empty | n/a: the text is always there. |
| Error | n/a: no request. |
| Success | The privacy text, with links to the catalog and the cart (FR-003). Linked from checkout (FR-008). |
| Unsaved changes (if a form) | n/a: no form. |
| Destructive confirm (if a delete) | n/a: no delete. |

#### Screen: Returns

Endpoints: none (text fixed in the code, changed with a deploy)

| State | Decision (one line) |
|---|---|
| Loading | n/a: static text, nothing to load. |
| Empty | n/a: the text is always there. |
| Error | n/a: no request. |
| Success | The returns text, with links to the catalog and the cart (FR-003). Linked from checkout (FR-008). |
| Unsaved changes (if a form) | n/a: no form. |
| Destructive confirm (if a delete) | n/a: no delete. |

#### Screen: Sign up

Endpoints: none. Not built: guests only (FR-001); staff accounts are created by the Owner (FR-N2).

| State | Decision (one line) |
|---|---|
| Loading | n/a: no such route; `/signup` and `/admin/signup` show Not found. |
| Empty | n/a: no such route. |
| Error | n/a: no such route. |
| Success | n/a: no such route. |
| Unsaved changes (if a form) | n/a: no form. |
| Destructive confirm (if a delete) | n/a: no delete. |

#### Screen: Admin sign in

Endpoints: `POST /admin/auth/login`; then the accepted `GET /admin/auth/me` (Step 1 finding #2) to learn the role

| State | Decision (one line) |
|---|---|
| Loading | n/a: a static form. A visitor who already has a valid session is sent straight to `next` or `/admin/orders`. |
| Empty | n/a: a form, not a list. |
| Error | 401 `INVALID_CREDENTIALS` (declared): one message for every cause, at form level, so the form never reveals which emails exist; the password is cleared, the email kept. 422 (declared): next to the empty field. 429 (declared): "محاولات كثيرة، حاول بعد N دقيقة" from `Retry-After`, button disabled until then. Network and 5xx: the global rules, email kept. |
| Success | Cookie set; go to `next` only if it is a path starting with `/admin/` (no scheme, host, `//` or `/\`), else `/admin/orders`. The admin layout then calls `GET /admin/auth/me`: the Owner sees the Staff and Store settings menu entries, Staff do not. |
| Unsaved changes (if a form) | The password is cleared on any failure; the email stays. Nothing to save on leaving. |
| Destructive confirm (if a delete) | n/a: no delete. |

#### Screen: Forgot password

Endpoints: none. Not built: the Owner resets passwords on the Staff accounts screen (FR-N2).

| State | Decision (one line) |
|---|---|
| Loading | n/a: no such route; `/admin/forgot-password` shows Not found. |
| Empty | n/a: no such route. |
| Error | n/a: no such route. |
| Success | n/a: no such route. |
| Unsaved changes (if a form) | n/a: no form. |
| Destructive confirm (if a delete) | n/a: no delete. |

#### Screen: Admin menu / sign out

Endpoints: `POST /admin/auth/logout`; the accepted `GET /admin/auth/me` (Step 1 finding #2) for the role

| State | Decision (one line) |
|---|---|
| Loading | The menu shows the entries every role has (Orders, Products, Categories, Delivery areas) at once; the Owner-only entries (Staff, Store settings) appear when `GET /admin/auth/me` answers. |
| Empty | n/a: the menu always has entries. |
| Error | `GET /admin/auth/me` 401: go to `/admin/login?next=<current page>`. Sign out fails (network or 5xx): "تعذر تسجيل الخروج" with Retry, and the user stays signed in, because the session is still valid on the server (matters on a shared shop computer). |
| Success | Sign out deletes the session and goes to `/admin/login`. |
| Unsaved changes (if a form) | n/a: no form. |
| Destructive confirm (if a delete) | n/a: signing out needs no confirmation. |

#### Screen: Orders list

Endpoints: `GET /admin/orders` (`status`, `q`, `page`, `page_size`)

| State | Decision (one line) |
|---|---|
| Loading | First load: 10 placeholder rows. Changing filter, search or page: the current rows stay, dimmed, until the new page arrives. |
| Empty | Never had data: "لا توجد طلبات بعد" with a link to the storefront. Filtered to zero: "لا توجد طلبات تطابق البحث" with a "مسح الفلاتر" button back to all orders, page 1. |
| Error | 401 (declared): `/admin/login?next=<this URL>`. 422 (not declared, Step 1 finding #9): a bad hand-edited query goes back to `/admin/orders`. Network and 5xx: banner above the table with Retry; filters kept. |
| Success | Newest first (FR-089): order number, customer name, phone, total, order status and payment status in words, date. A "تحديث" button and "آخر تحديث 10:42"; no auto-refresh (the staff email, FR-N1, announces new orders). |
| Unsaved changes (if a form) | n/a: the search box lives in the URL. |
| Destructive confirm (if a delete) | n/a: orders are never deleted. |

#### Screen: Order detail

Endpoints: `GET /admin/orders/{id}`, `POST /admin/orders/{id}/status`, `PUT /admin/orders/{id}/payment-status`

| State | Decision (one line) |
|---|---|
| Loading | Placeholders for the customer block, items and history. |
| Empty | n/a: an order always has at least one item and one history row. |
| Error | 401 (declared): `/admin/login?next=/admin/orders/{id}`; the unconfirmed choice is lost. 404 (declared): "الطلب غير موجود" with a link to the orders list. 409 (declared) `STATUS_CHANGE_NOT_ALLOWED`, `ORDER_PAID`, `ORDER_CANCELLED`: show the Arabic message and reload the order, because someone else changed it first. 422: n/a, the buttons only send allowed values. Network and 5xx: message with Retry; the order is reloaded before any retry. |
| Success | Customer name, phone, address, items with quantity and price, fee, total, order status and payment status in words (FR-090); the history with each change's time and who made it (`changed_by_email`, Step 1 finding #3). Buttons for the allowed next statuses only (FR-091) and a payment button. |
| Stale / conflict | The order may have been changed by another staff member; the 409 above catches it (Step 1 finding #5 was rejected for this reason). |
| Unsaved changes (if a form) | n/a: no form; each action saves at once. |
| Destructive confirm (if a delete) | Confirmation dialogs for the final or money steps only: Cancel ("سيُعاد المخزون", FR-063), Delivered (final) and marking Paid. Confirm and Out for delivery are one tap. |

#### Screen: Products list

Endpoints: `GET /admin/products` (`status`, `category_id`, `q`, `page`, `page_size`), `GET /admin/categories`

| State | Decision (one line) |
|---|---|
| Loading | First load: 10 placeholder rows. Changing a filter, search or page: the current rows stay, dimmed, until the new page arrives. |
| Empty | Never had data: "لا توجد منتجات بعد" with "إضافة منتج" (and "أنشئ فئة أولًا" when there are no categories). Filtered to zero: "لا توجد منتجات تطابق البحث" with "مسح الفلاتر". |
| Error | 401 (declared): `/admin/login?next=<this URL>`. 422 (not declared, Step 1 finding #9): a bad hand-edited query goes back to `/admin/products`. Network and 5xx: banner above the table with Retry; filters kept. If only the categories fail, the category filter shows "تعذر التحميل" and the list still works. |
| Success | Drafts and published, newest first: main image, name, code, price, stock, status in words; "إضافة منتج" button. |
| Unsaved changes (if a form) | n/a: the filters live in the URL. |
| Destructive confirm (if a delete) | n/a: products are never deleted (they are unpublished). |

#### Screen: New product

Endpoints: `POST /admin/products`, `GET /admin/categories`

| State | Decision (one line) |
|---|---|
| Loading | The form shows at once; the category field shows a small spinner until `GET /admin/categories` answers. |
| Empty | No categories yet: "أنشئ فئة أولًا" with a link to Categories; Save disabled. |
| Error | 401 (declared): `/admin/login?next=/admin/products/new`; typed values lost (accepted, A.5). 422 (declared): each error next to its field, for example `product_code TAKEN`. Network and 5xx: form-level message with Retry; values kept. |
| Success | 201: the product is saved as Draft (FR-067a) and the user goes to Edit product to add images. |
| Unsaved changes (if a form) | Leaving with typed values (or closing the tab) asks "لديك تغييرات غير محفوظة، هل تريد المغادرة؟". |
| Destructive confirm (if a delete) | n/a: no delete. |

#### Screen: Edit product

Endpoints: `GET /admin/products/{id}`, `PATCH /admin/products/{id}`, `PUT /admin/products/{id}/stock`, `POST /admin/products/{id}/publish`, `POST /admin/products/{id}/unpublish`, `POST /admin/products/{id}/images`, `PATCH /admin/products/{id}/images/{image_id}`, `DELETE /admin/products/{id}/images/{image_id}`, `GET /admin/categories`

| State | Decision (one line) |
|---|---|
| Loading | Placeholders for the details form, stock, images and status. |
| Empty | No images yet: "أضف صورة رئيسية لنشر المنتج" next to the upload button; Publish shows why it is not possible. |
| Error | 401 (declared, every endpoint): `/admin/login?next=/admin/products/{id}`; unsaved text lost (A.5). 404 (declared): "المنتج غير موجود" with a link to the list. 422 (declared): next to the field, or on the image ("JPG أو PNG أو WebP حتى 5 ميغابايت"). 409 (declared): `PUBLISH_REQUIREMENTS` lists what is missing (main image, active category, price above 0); `IMAGE_LIMIT_REACHED` on the upload. 503 (declared on upload): "رفع الصور غير متاح حاليًا". Network and 5xx: message in the failing section with Retry; other sections untouched. |
| Success | Sections save separately: details and specs with one "حفظ" (PATCH), stock with its own Save (PUT), each image upload, delete or "set as main" at once, Publish / Unpublish as its own button. Each section shows "تم الحفظ". |
| Stale / conflict | Two staff editing the same product: the last save wins. Edit-conflict protection is v1 (deferred, A.5). |
| Unsaved changes (if a form) | Leaving with unsaved details or stock asks "لديك تغييرات غير محفوظة، هل تريد المغادرة؟"; each Save stays disabled until its section changes. |
| Destructive confirm (if a delete) | Asks first: delete image ("حذف هذه الصورة؟"; for the last image of a published product it adds that the product goes back to Draft), Unpublish ("سيختفي المنتج من المتجر"), and saving stock 0 on a published product ("سيظهر المنتج غير متوفر"). |

#### Screen: Categories

Endpoints: `GET /admin/categories`, `POST /admin/categories`, `PATCH /admin/categories/{id}`, `DELETE /admin/categories/{id}`

| State | Decision (one line) |
|---|---|
| Loading | 5 placeholder rows. |
| Empty | "لا توجد فئات بعد" with "إضافة فئة" (the first step for a new store). The list has no filter, so there is only one empty state. |
| Error | 401 (declared): `/admin/login?next=/admin/categories`. 422 (declared): in the modal, next to the name. 404 (declared): "الفئة غير موجودة" and the list reloads. 409 (declared) `CATEGORY_HAS_PRODUCTS`: see Destructive confirm. Network and 5xx: banner or modal message with Retry; typed name kept. |
| Success | Categories with their name and active state in words; create and rename in a modal; activate / deactivate per row. |
| Unsaved changes (if a form) | Closing the create or rename modal with a typed name asks to discard. |
| Destructive confirm (if a delete) | Delete: "حذف الفئة «…»؟". On 409 the dialog changes to "هذه الفئة فيها منتجات، يمكنك إيقافها بدلًا من ذلك" with a Deactivate button. Deactivate: "ستختفي منتجات هذه الفئة من المتجر". |

#### Screen: Delivery areas

Endpoints: `GET /admin/delivery-areas`, `POST /admin/delivery-areas`, `PATCH /admin/delivery-areas/{id}`

| State | Decision (one line) |
|---|---|
| Loading | 5 placeholder rows. |
| Empty | "لا توجد مناطق توصيل، لن يتمكن الزبائن من إتمام الطلب" with "إضافة منطقة". One empty state (no filter). |
| Error | 401 (declared): `/admin/login?next=/admin/delivery-areas`. 422 (declared): in the modal (`name_ar TAKEN`, fee of 0 or less). 404 (declared): "المنطقة غير موجودة" and the list reloads. Network and 5xx: message with Retry; values kept. |
| Success | Areas sorted by name with fee in USD and active state in words; create and edit in a modal; a new fee applies only to new orders, said in the modal (FR-095). |
| Unsaved changes (if a form) | Closing the modal with typed values asks to discard. |
| Destructive confirm (if a delete) | No delete (areas are only deactivated). Deactivate asks first: "لن تظهر هذه المنطقة عند الطلب". |

#### Screen: Staff accounts

Endpoints: `GET /admin/staff`, `POST /admin/staff`, `PATCH /admin/staff/{id}` (Owner only)

| State | Decision (one line) |
|---|---|
| Loading | 5 placeholder rows. |
| Empty | The Owner is always listed; with no one else: "لا يوجد موظفون غيرك" with "إضافة حساب". |
| Error | 401 (declared): `/admin/login?next=/admin/staff`. 403 (declared): a Staff account sees the Unauthorized screen (the menu entry is hidden for them). 422 (declared): in the modal (`email TAKEN`, password too short). 404 (declared): "الحساب غير موجود" and the list reloads. 409 (declared) `CANNOT_DEACTIVATE_SELF`: the button is hidden on the Owner's own row; if it still happens, the Arabic message. Network and 5xx: message with Retry; values kept, the password field cleared. |
| Success | Email, role and active state in words; create in a modal; deactivate / reactivate and reset password per row. |
| Unsaved changes (if a form) | Closing the create modal with typed values asks to discard. |
| Destructive confirm (if a delete) | No delete. Deactivate asks first: "سيُسجَّل خروج الحساب فورًا ولن يستطيع الدخول". |

#### Screen: Reset password (Owner)

Endpoints: `POST /admin/staff/{id}/reset-password` (modal on the Staff accounts screen)

| State | Decision (one line) |
|---|---|
| Loading | n/a: opens from a row already on screen. |
| Empty | n/a: one field. |
| Error | 401/403/404 (declared): as on Staff accounts. 422 (declared): next to the password field. Network and 5xx: message in the modal with Retry; the password is kept until the modal closes. |
| Success | 204: the modal closes with "تم تغيير كلمة المرور". The Owner types the new password (8+ characters, show/hide) and gives it in person; the modal says all that account's sessions will end. |
| Unsaved changes (if a form) | Closing the modal with a typed password asks to discard. |
| Destructive confirm (if a delete) | The Save button itself is the confirmation; the modal already says the sessions will end. |

#### Screen: Settings / profile

Endpoints: none. Not built in v0 (Step 1 finding #2 adds `GET /admin/auth/me` for the menu, not a profile screen).

| State | Decision (one line) |
|---|---|
| Loading | n/a: no such screen in v0. |
| Empty | n/a: no such screen. |
| Error | n/a: no such screen. |
| Success | n/a: an Owner who wants a new password uses Reset password on their own row; Staff ask the Owner. |
| Unsaved changes (if a form) | n/a: no form. |
| Destructive confirm (if a delete) | n/a: no delete. |

#### Screen: Store settings

Endpoints: proposed `GET /store-settings` and `PUT /admin/store-settings` (Step 1 finding #1, decided: database table)

| State | Decision (one line) |
|---|---|
| Loading | Placeholders for the fields. |
| Empty | Nothing filled yet: every field empty with a hint; the storefront shows no contact links until they are filled (FR-007). |
| Error | 401: `/admin/login?next=/admin/settings`. 403: a Staff account sees the Unauthorized screen. 422: next to each field. Network and 5xx: message with Retry; values kept. (Codes assumed until the endpoints are in the contract.) |
| Success | Store name, phone, WhatsApp, Instagram, support hours and FAQ questions with answers; one "حفظ" button, disabled until something changes. |
| Unsaved changes (if a form) | Leaving with unsaved changes asks "لديك تغييرات غير محفوظة، هل تريد المغادرة؟". |
| Destructive confirm (if a delete) | Removing an FAQ entry is part of the form and only takes effect on Save; no separate confirmation. |

### A.3 Static screens

| Screen | What the user sees | Action that gets them out |
|---|---|---|
| Not found | Storefront: "الصفحة غير موجودة", no technical details (FR-009); typed `/signup`, `/admin/signup` and `/admin/forgot-password` land here too. Admin area: the same message inside the admin layout (a signed-out visitor is sent to sign in first). | Storefront: link to the catalog. Admin: link to the orders list. |
| Unauthorized | "ليس لديك صلاحية لفتح هذه الصفحة", shown in place when a Staff account opens an Owner-only page (Staff accounts, Store settings) or an endpoint returns 403. It does not say whether anything exists there. | Link to the orders list. |
| Global error | "حدث خطأ من جهتنا", no stack trace and no error code (FR-009). | "إعادة المحاولة" (reload) and a link to the catalog (storefront) or the orders list (admin). |

### A.4 Error code coverage check

The contract returns 422 for invalid input and never 400, so the 400 column below means 422. `POST /orders/track`
also declares 429, handled on Track order.

| Endpoint | 400 | 401 | 403 | 404 | 409 | 5xx |
|---|---|---|---|---|---|---|
| `GET /categories` | cannot occur: no params | cannot occur: public | cannot occur: public | cannot occur: list | cannot occur: read only | handled: Home, Catalog (contract missing: finding #10) |
| `GET /products` | contract missing: finding #9; handled: Catalog redirects to a clean URL | cannot occur: public | cannot occur: public | cannot occur: list (unknown category is an empty 200) | cannot occur: read only | handled: Home, Catalog (contract missing: finding #10) |
| `GET /products/{id}` | cannot occur: id in the path | cannot occur: public | cannot occur: public | handled: Product page, Cart | cannot occur: read only | handled: Product page, Cart (contract missing: finding #10) |
| `GET /delivery-areas` | cannot occur: no params | cannot occur: public | cannot occur: public | cannot occur: list | cannot occur: read only | handled: Checkout (contract missing: finding #10) |
| `POST /orders` | handled: Checkout (declared 422) | cannot occur: public | cannot occur: public | cannot occur: missing area or product is 422 / 409 | handled: Checkout (declared) | handled: Checkout (contract missing: finding #10) |
| `POST /orders/track` | handled: Track order (declared 422) | cannot occur: public | cannot occur: public | handled: Track order (declared) | cannot occur: never returned | handled: Track order (contract missing: finding #10) |

### A.5 Deferred decisions

| Screen | State | What is deferred | Why |
|---|---|---|---|
| All | Offline | No offline support; a global banner and disabled send buttons only | No offline use case for a shop website in v0 |
| Cart, Checkout | Unsaved changes | A page refresh empties the cart and the typed details | A cart that survives a refresh is v1 |
| Checkout | Slow | Retry after the 10-second timeout can place a second order | Duplicate-submit protection is v1 (Step 1 finding #4, accepted for v1) |
| Edit product | Stale / conflict | Two staff editing one product: the last save wins | Edit-conflict protection is v1 |
| Admin forms (New product, Edit product, modals) | Session lost | Text typed before a 401 is lost | Sessions last 12 hours; short forms |
| Track order | Destructive confirm | The customer cannot cancel an order | Customer cancellation is v1 |
| Settings / profile | All | No profile screen | Not in v0; the Owner resets passwords on Staff accounts |
| Store settings, Home, FAQ | All | Built against proposed endpoints | Waiting on Step 1 finding #1 to be added to the contract |

### A.6 Route count

Counted as the rows in A.1 and A.2 that are not "n/a", plus the three rows of A.3.

| | Count |
|---|---|
| Primary-flow state routes | 66 |
| Secondary state routes | 69 |
| Static screens | 3 |
| **Total routes for the Step 3 gallery** | **138** |

---

## Part B: Routing and URL state

### B.1 Route tree

```
src/app/
  layout.tsx                          root: lang="ar" dir="rtl", offline banner
  not-found.tsx                       Not found (storefront): link to the catalog
  error.tsx, global-error.tsx         Global error
  (store)/
    layout.tsx                        storefront header (catalog and cart links, FR-003) and footer with contacts
    page.tsx                          Home
    products/page.tsx                 Catalog and search
    products/[slug]/page.tsx          Product page (slug = <id>-<arabic-name>; only the id is used)
    cart/page.tsx                     Cart
    checkout/page.tsx                 Checkout
    orders/confirmation/page.tsx      Order confirmation
    track/page.tsx                    Track order
    faq/page.tsx                      FAQ
    delivery/page.tsx                 Delivery information
    privacy/page.tsx                  Privacy
    returns/page.tsx                  Returns
  admin/
    login/page.tsx                    Admin sign in (outside the protected group)
    (protected)/
      layout.tsx                      auth check (no session -> /admin/login?next=), GET /admin/auth/me, admin menu and sign out
      page.tsx                        /admin -> redirect to /admin/orders
      not-found.tsx                   Not found (admin): link to the orders list
      orders/page.tsx                 Orders list
      orders/[id]/page.tsx            Order detail
      products/page.tsx               Products list
      products/new/page.tsx           New product
      products/[id]/page.tsx          Edit product
      categories/page.tsx             Categories (create / rename modal)
      delivery-areas/page.tsx         Delivery areas (create / edit modal)
      staff/page.tsx                  Staff accounts + Reset password modal (role:owner)
      settings/page.tsx               Store settings (role:owner)
```

No route exists for Sign up, Forgot password or Settings / profile: those URLs show Not found. The Unauthorized
screen is shown in place (not a route) by the Owner-only pages and on any 403.

### B.2 Layout ownership

| Concern | Owned by | Notes |
|---|---|---|
| Auth check (redirect when no session) | `admin/(protected)/layout.tsx` | No session or a 401 from `GET /admin/auth/me`: redirect to `/admin/login?next=<path>`. The storefront has no auth. |
| Role check (Owner only) | `staff/page.tsx` and `settings/page.tsx` | Render the Unauthorized screen when `/me` says Staff; the API's 403 is the backstop. Menu entries hidden for Staff by the protected layout. |
| Navigation | `(store)/layout.tsx` and `admin/(protected)/layout.tsx` | Storefront: catalog and cart on every page (FR-003), contacts in the footer. Admin: Orders, Products, Categories, Delivery areas, plus Staff and Store settings for the Owner; Sign out. |
| Global error boundary | `app/error.tsx` and `app/global-error.tsx` | Arabic message, Retry, no technical details. |
| Offline / global banners | Root `layout.tsx` | One "لا يوجد اتصال بالإنترنت" banner (A.5). |

### B.3 URL state per list screen

| Screen | In the URL (search params) | Component state only | Why the split |
|---|---|---|---|
| Catalog and search | `category_id`, `q`, `page` | the dimmed-while-loading state | A customer or staff member shares a search or category link and it must open the same results. |
| Track order | `order_number` | the phone | The confirmation links here with the number; the phone never goes in a URL (NFR-017). |
| Orders list | `status`, `q`, `page` | the dimmed-while-loading state, "last refreshed" time | Staff filter constantly and share links to a filtered list; a refresh must keep them. |
| Products list | `status`, `category_id`, `q`, `page` | the dimmed-while-loading state | Same reason as the orders list. |
| Categories, Delivery areas, Staff accounts | none | which modal is open (a history step, so Back closes it) | Short lists with no filter or paging. |
| Cart | none | the cart lines (memory, v0) | The cart is the visitor's own and lives in the browser; a persistent cart is v1. |

### B.4 Back-button behavior

| Situation | Decision |
|---|---|
| Back while a modal is open | Opening a modal adds a history step, so Back closes the modal and stays on the page; if something was typed, the discard question comes first. |
| Back inside a multi-step form | n/a: there are no multi-step forms (Checkout is one page). |
| Back after a mutation redirect | The saved form's history entry is replaced: Back from Edit product (after creating) goes to the products list, not an empty New product form; Back from the order confirmation goes to the cart (now empty), never to a checkout that could be submitted again. |

### B.5 Sign-in landing

| Situation | Lands on |
|---|---|
| Sign-in with no prior intent | `/admin/orders` for both roles. |
| Sign-in after being redirected from a deep link | The original path from `?next=`, only if it starts with `/admin/` and has no scheme, host, `//` or `/\`; anything else lands on `/admin/orders`, so a link cannot send staff to another site. |
| Sign-up completion | n/a: there is no sign-up (guests only, FR-001; staff accounts are created by the Owner). |
| Session expired mid-form | `/admin/login?next=<current path>`; text typed before the 401 is lost (A.5). |

### B.6 Access check

| Route | Access (public / session / role:name) | Shows user data? |
|---|---|---|
| `/`, `/products`, `/products/[slug]` | public | no: published products only |
| `/cart`, `/checkout` | public | only the visitor's own cart and typed details, in their own browser |
| `/orders/confirmation` | public | only the visitor's own order number and totals from their own tab; never a phone or address |
| `/track` | public | the status and its times, only after the order number and the phone both match (NFR-016); never a phone or address |
| `/faq`, `/delivery`, `/privacy`, `/returns` | public | no |
| `/admin/login` | public | no |
| `/admin`, `/admin/orders`, `/admin/orders/[id]` | session | yes: customer names, phones and addresses |
| `/admin/products`, `/admin/products/new`, `/admin/products/[id]`, `/admin/categories`, `/admin/delivery-areas` | session | no customer data |
| `/admin/staff`, `/admin/settings` | role:owner | staff emails (Staff accounts) |
| Not found, Unauthorized, Global error | all | no |

No public route shows another person's data. Customer phones and addresses appear only behind a staff session.

### B.7 The paste test

URL: `/admin/orders?status=new&q=961&page=2`

Result: passes. A colleague with a session sees the same filtered page; a colleague without one signs in and lands
back on this exact URL through `next`. New orders may have arrived since, so page 2 can shift by a row; the
"آخر تحديث" time shows how fresh it is. The storefront equivalent, `/products?category_id=3&q=خاتم&page=2`, gives any
visitor the same results.

---

## Contract Findings Log, continued

Continuing from Step 1, which ended at #9.

| # | Screen or endpoint | What is missing or wrong in the contract | Proposed change | Status (mentor) |
|---|---|---|---|---|
| 10 | Every endpoint (A.4, 5xx column) | No operation declares a 5xx response, although the server returns `500 INTERNAL_ERROR` with the usual error body on unexpected failures. | Add one shared `InternalError` response (code `INTERNAL_ERROR`, Arabic message) and reference it from every operation. | |

**Notes:** checked by listing every response code each endpoint declares in the contract and comparing it with each
screen's error rows (A.4). Store settings (finding #1) and `GET /admin/auth/me` (finding #2) are not repeated here;
when they are added to the contract they need 401, 403 (store settings) and 422 declared.

---

## Submission checklist

- [x] Every screen from Step 1 Part B has a block in Part A, same names, same order
- [x] Every primary-flow screen has all 15 rows with a one-line decision each
- [x] Every secondary screen has Loading, Empty, Error, Success, plus Unsaved changes and Destructive confirm where a form or delete exists
- [x] Every "n/a" has a reason in the same cell
- [x] A.4 has no empty cells: every declared error code is handled, cannot occur, or logged as a finding
- [x] Both empty states are distinct for every filterable list, with different actions
- [x] A.5 collects every deferred decision
- [x] A.6 route count is filled, and that is the number of routes you owe in Step 3
- [x] B.1 route tree has route groups, layouts, and a comment per route naming its screen
- [x] B.3 states URL vs component state for every list screen
- [x] B.5 sign-in landing covers the deep-link return path
- [x] B.6 lists every route with its access level and none shows user data publicly
- [x] Contract Findings Log continues Step 1 numbering, or says "No new findings" with how you checked
- [x] No code, no shadcn, no drawings anywhere in this file
- [x] File is at /docs/frontend-planning-step-2.md in the project repo

---

## Mentor review (do not fill)

| Result | pass / conditional pass / redo |
|---|---|
| Reviewer | |
| Date | |
| Notes | |
