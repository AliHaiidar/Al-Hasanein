# Frontend Planning, Step 1: Actors, Screens, Flows

| Field | Value |
|---|---|
| Student | Ali Haidar |
| Project name | Al-Hasanein online store (v0) |
| Repo link | https://github.com/AliHaiidar/Al-Hasanein |
| API contract link or path | `docs/al-hasanein-api-v0.openapi.yaml` (version 0.5.0) |
| ERD / schema link or path | `docs/erd.md` (diagram), `src/prisma/schema.prisma` (source of truth) |
| Started on | 2026-12-16 |
| Submitted on | 2026-12-16 |

Context that shapes every answer below: customers are **guests only** (no customer accounts, FR-001), the store is
**Arabic only, right to left**, prices are **USD**, payment is **cash on delivery**, and the admin side has two roles,
**Owner** and **Staff** (FR-N3). Admin sessions are an httpOnly cookie that lasts 12 hours (FR-066).

---

## Part A: Actors and jobs

Taken from the schema: `order` rows belong to no account (guest checkout, tracked by order number + phone), `staff.role`
is `owner | staff`, `staff.is_active` can be switched off, and `session` rows expire. There is no email verification or
pending state anywhere in the schema, so no "unverified user" actor exists.

| Actor | Primary job (the one thing they come back to do) | First thing they must see on landing | Frequency | Must never see or do |
|---|---|---|---|---|
| Guest shopper (logged-out visitor, the only customer type) | Find a piece and check its price, stock and purity without messaging the shop | Home page: store name, active categories, newest published products, store phone / WhatsApp / Instagram (FR-002) | A few visits a month, more before occasions | Draft products, inactive categories, unverified specs (FR-022), any admin page, any other customer's order, phone or address (NFR-017) |
| Guest arriving from a product link sent on WhatsApp or Instagram | Open that exact piece and decide to buy it | The product page itself (FR-N4), or the 404 page with a link to the catalog if it was unpublished (FR-009) | Once per link | Technical error details; a broken page because no session or cart exists |
| Guest who has placed an order | Check where the order is | Track page with the order number already filled in, asking for the phone used on the order (FR-058) | 2 to 5 times per order | The delivery address or phone in the result; an order looked up by id or by number alone (NFR-016) |
| Staff member | Process new orders: confirm, send out, mark delivered and paid | Orders list, newest first, with New orders easy to find (FR-089) | Daily, many times a day | Staff accounts screen or actions (403, FR-N3); password hashes; session tokens |
| Owner | Everything Staff does, plus managing staff accounts | Orders list (same as Staff) with an extra "Staff" menu entry | Daily | Deactivating their own account (409); any password in plain text after it is set |
| Brand-new Owner with an empty store (0 categories, products, delivery areas) | Set the store up for the first sale | Empty states that point to the next step: create a category, then a product, then a delivery area | Once, first day | A storefront that looks broken: with no delivery area, checkout cannot be completed, so it must say so |
| Staff member whose access ends while inside the app (session expired after 12 hours, or deactivated by the Owner) | Finish the action they were doing | Login page with a short "please sign in again" message (FR-066) | Rare | Saving anything after the session ended; the admin data staying on screen after the 401 |

**Actor I almost forgot and why it matters:**
The staff member deactivated mid-shift. Their very next request gets 401, so every admin screen must handle 401 the same
way (back to login, clear the admin data on screen), not only the login page.

---

## Part B: Screen inventory, mapped to the contract

Access: **public** = anyone; **session** = any logged-in staff account (Owner or Staff); **role:owner** = Owner only.

### B.1 Screen table

| # | Screen | Route | Purpose (one line) | Endpoints consumed | Access | Primary flow? |
|---|---|---|---|---|---|---|
| 1 | Home | `/` | Store name, contact links, categories, newest products (FR-002) | `GET /categories`, `GET /products` | public | yes (step 1) |
| 2 | Catalog and search | `/products?category_id=&q=&page=` | 24 products per page with total, by category or search text (FR-010, FR-011) | `GET /products`, `GET /categories` | public | yes (step 1) |
| 3 | Product page | `/products/{id}-{arabic-name}` | Images, description, verified specs, price, stock, Add to cart (FR-016, FR-020, FR-N4) | `GET /products/{id}` | public | yes (step 2) |
| 4 | Cart | `/cart` | Lines, quantities, subtotal; quantities and prices re-checked (FR-035..FR-038) | `GET /products/{id}` (once per cart line) | public | yes (step 3) |
| 5 | Checkout | `/checkout` | Name, phone, city, address, delivery area, summary, Confirm (FR-043..FR-051) | `GET /delivery-areas`, `POST /orders` | public | yes (steps 3 and 4) |
| 6 | Order confirmation | `/orders/confirmation?order_number=` | Order number, total, cash on delivery, tracking link (FR-055) | `POST /orders` (its response) | public | yes (step 5) |
| 7 | Track order | `/track?order_number=` | Status and each change with its time (FR-058, FR-059) | `POST /orders/track` | public | yes (step 5) |
| 8 | FAQ | `/faq` | Delivery fees, cash on delivery, purity, tracking (FR-085) | `GET /delivery-areas` (fee list); the text has no endpoint, see Findings #1 | public | no |
| 9 | Delivery information | `/delivery` | Delivery rules and fees per area (FR-008) | `GET /delivery-areas` | public | no |
| 10 | Privacy | `/privacy` | Privacy page linked from checkout (FR-008) | none (static text) | public | no |
| 11 | Returns | `/returns` | Returns page linked from checkout (FR-008) | none (static text) | public | no |
| 12 | Sign up | none: typing `/signup` or `/admin/signup` shows Not found (26) | Not built: guests only (FR-001); staff accounts are created by the Owner (FR-N2) | none | n/a | no |
| 13 | Admin sign in | `/admin/login?next=` | Email + password login; returns to `next` after a 401 (FR-066). `next` is used only if it is a path starting with `/admin/` (no scheme, host, `//` or `/\`); otherwise the user goes to `/admin/orders`. The storefront has no link to it: staff type the URL or use a bookmark | `POST /admin/auth/login` | public | no |
| 14 | Forgot password | none: typing `/admin/forgot-password` shows Not found (26) | Not built: there is no self-service reset. The Owner resets staff passwords on screen 24 (FR-N2). See Findings #6 | none | n/a | no |
| 15 | Admin menu / sign out | every `/admin/*` page | Navigation; "Staff" entry shown to the Owner only; Sign out | `POST /admin/auth/logout` | session | no |
| 16 | Orders list | `/admin/orders?status=&q=&page=` | Newest first, filter by status, search by number or phone (FR-089) | `GET /admin/orders` | session | no |
| 17 | Order detail | `/admin/orders/{id}` | Customer, items, totals, history; change status and payment (FR-090..FR-092) | `GET /admin/orders/{id}`, `POST /admin/orders/{id}/status`, `PUT /admin/orders/{id}/payment-status` | session | no |
| 18 | Products list | `/admin/products?status=&category_id=&q=&page=` | All products including drafts | `GET /admin/products`, `GET /admin/categories` | session | no |
| 19 | New product | `/admin/products/new` | Create a product, always as Draft (FR-067a) | `POST /admin/products`, `GET /admin/categories` | session | no |
| 20 | Edit product | `/admin/products/{id}` | Edit details and specs, stock, images, publish / unpublish (FR-067a..FR-071) | `GET /admin/products/{id}`, `PATCH /admin/products/{id}`, `PUT /admin/products/{id}/stock`, `POST /admin/products/{id}/publish`, `POST /admin/products/{id}/unpublish`, `POST /admin/products/{id}/images`, `PATCH /admin/products/{id}/images/{image_id}`, `DELETE /admin/products/{id}/images/{image_id}`, `GET /admin/categories` | session | no |
| 21 | Categories | `/admin/categories` | List, create, rename, deactivate, delete (FR-068) | `GET /admin/categories`, `POST /admin/categories`, `PATCH /admin/categories/{id}`, `DELETE /admin/categories/{id}` | session | no |
| 22 | Delivery areas | `/admin/delivery-areas` | List, create, change fee, deactivate (FR-095) | `GET /admin/delivery-areas`, `POST /admin/delivery-areas`, `PATCH /admin/delivery-areas/{id}` | session | no |
| 23 | Staff accounts | `/admin/staff` | List, create, deactivate / reactivate (FR-N2) | `GET /admin/staff`, `POST /admin/staff`, `PATCH /admin/staff/{id}` | role:owner | no |
| 24 | Reset password (Owner) | modal on `/admin/staff` | Set a new password for an account; ends its sessions (FR-N2) | `POST /admin/staff/{id}/reset-password` | role:owner | no |
| 25 | Settings / profile | none | Not built in v0: no endpoint returns the signed-in account. See Findings #2 (accepted) | none | n/a | no |
| 26 | Not found | any unknown route (storefront and admin) | Message plus a link to the catalog, no technical details (FR-009) | none | public | no |
| 27 | Unauthorized (403) | shown in place on any `/admin/*` page that returns 403 | "You do not have access to this page" with a link to the orders list | none (shown when an endpoint returns 403) | session | no |
| 28 | Global error | shown in place on any route | Generic Arabic error with Retry; no technical details | none | public | no |
| 29 | Store settings | `/admin/settings` | Store name, phone, WhatsApp, Instagram, support hours and FAQ text, shown on Home, the footer and FAQ (FR-002, FR-007, FR-085) | none yet: proposed `GET /store-settings` and `PUT /admin/store-settings` (Findings #1) | role:owner | no |

### B.2 Page or modal decisions

| Screen | Page or modal | Reason |
|---|---|---|
| Checkout (5) | Page | Long form; needs its own URL so the Back button and a refresh land somewhere sensible |
| New product (19) | Page | Long form (specs rows, description); after saving it goes straight to Edit product to add images |
| Edit product (20) | Page | Many sections (details, stock, images, publish); staff share its URL with each other |
| Create / rename category (21) | Modal | One field; the list stays visible |
| Create / edit delivery area (22) | Modal | Two fields (name, fee); the list stays visible |
| Create staff account (23) | Modal | Three fields; the list stays visible |
| Reset password (24) | Modal | One field; acts on one row of the list |
| Change order status (17) | Modal (confirmation) | Hard to undo (Cancelled and Delivered are final); the order detail stays visible |
| Set payment status (17) | Modal (confirmation) | Marking Paid is a money record; one confirmation step |
| Stock quantity (20) | Inline field on the Edit product page | One number, saved on its own endpoint |

### B.3 Deep-link check

Every admin screen takes its ids from the URL, and every storefront list keeps its filters in the query string, so
those open correctly when pasted. The cart lives in the browser only, and a cart that survives a refresh is v1.

| Screen | Why it breaks when opened directly | To be fixed in |
|---|---|---|
| Order confirmation (6) | The total and fees come from the `POST /orders` response held in memory. Opened directly or refreshed, only the order number (in the URL) is known, and there is no public endpoint to read an order by number alone (by design, NFR-016). Show the number and the tracking link, and hide the totals. | routing step |
| Checkout (5) | Needs the cart, which lives in memory in v0. Opened directly or after a refresh, the cart is empty: show the empty-cart message and a catalog link, and block submission (FR-041). | routing step |
| Cart (4) | Same reason as Checkout: a refresh empties it in v0. | routing step |
| Track order (7) | Works from a link with `order_number`, but the phone is never in the URL on purpose, so the customer always types it. Not a bug. | n/a (intended) |
| Admin pages (15 to 24) | Opened without a session they get 401. Must redirect to `/admin/login?next=<the page>`, not show an empty page. | routing step |

### B.4 Audit 1: screens with no endpoint

- Home (1): the store name, phone, WhatsApp, Instagram and support hours (FR-002, FR-007) have no endpoint. Findings #1.
- Store settings (29): its endpoints are proposed, not in the contract yet. Findings #1.
- FAQ (8): the question and answer text has no endpoint. Findings #1.
- Privacy (10) and Returns (11): static text pages; no data. Kept static, covered by Findings #1.
- Settings / profile (25): no endpoint returns the signed-in account. Findings #2.
- Order confirmation (6): reads only the response of `POST /orders`; no endpoint to read it again. Accepted by design (NFR-016), noted in B.3.
- Not found (26), Unauthorized (27), Global error (28): error screens, no data needed.

### B.5 Audit 2: endpoints with no screen

I went through all 33 operations in `docs/al-hasanein-api-v0.openapi.yaml`, one by one, against the "Endpoints
consumed" column above.

| Endpoint | Resolution |
|---|---|
| All 33 operations | Each appears in at least one screen row (screens 1 to 9, 13, 15 to 24). No endpoint is unused, so no removal is proposed. |

---

## Part C: The primary flow and every branch

The template's milestone flow is "find the app, register, log in, do the core action, see the result". This store has
**no customer sign-up or login** (guest only, FR-001), so register and login are replaced by the steps a guest actually
takes. Public endpoints never return 401 or 403, so those branches are "n/a" with the reason.

The contract returns **422 `VALIDATION_FAILED`** for invalid input (never 400). Below, "Server validation fails (400)"
means that 422.

### C.1 Primary flow

**Core action of this product:**
A guest finds a piece, places a cash-on-delivery order, and sees the order number and its status.

#### Step 1: Find the store and browse (Home / Catalog)

The guest opens `/` or `/products`, picks a category or searches. Calls `GET /categories` and `GET /products`.

- Session lost (401): n/a, public endpoints have no session.
  - User loses: nothing.
- Not allowed (403): n/a, public endpoints.
  - User loses: nothing.
- Client validation fails: search text over 100 characters is cut before sending; a page number below 1 goes to page 1.
  - User loses: nothing.
- Server validation fails (400 / 422): a hand-edited URL (for example `page=abc`) returns 422 from the server, but
  the contract declares only 200 for `GET /products` (Findings #9). Show page 1 of the catalog without filters.
  - User loses: the broken filter only.
- Conflict (409): n/a, these GET endpoints never return 409.
  - User loses: nothing.
- Not found (404): n/a, list endpoints never return 404. An unknown `category_id` is a 200 with an empty list, shown
  as "no products in this category" with a link to the whole catalog.
  - User loses: nothing.
- Server or network failure: show the global error message in Arabic with a Retry button.
  - User loses: nothing (no input on this screen).
- Slow (5+ seconds): show placeholder cards while loading; keep the categories visible.
  - User loses: time only.
- Success: product cards with main image, name, price and an In stock / Out of stock label (FR-015); total and pages.
  - User loses: nothing.

#### Step 2: Open a product and add it to the cart (Product page)

The guest opens `/products/{id}-{name}`, reads the details and taps Add to cart. Calls `GET /products/{id}`. Adding to
the cart is in the browser only.

- Session lost (401): n/a, public endpoint.
  - User loses: nothing.
- Not allowed (403): n/a, public endpoint.
  - User loses: nothing.
- Client validation fails: quantity must be a whole number from 1 to the shown stock (and at most 99); Add to cart is
  disabled at stock 0 (FR-020).
  - User loses: nothing; the field shows the allowed range.
- Server validation fails (400 / 422): n/a, the id is in the path and a bad id returns 404, not 422.
  - User loses: nothing.
- Conflict (409): n/a, a GET never returns 409.
  - User loses: nothing.
- Not found (404): the product was unpublished, deleted or its category deactivated; show the 404 page with a link to
  the catalog (FR-009). Typical after an old WhatsApp link.
  - User loses: that product only.
- Server or network failure: global error with Retry.
  - User loses: nothing.
- Slow (5+ seconds): image and text placeholders; Add to cart stays disabled until the data arrives.
  - User loses: time only.
- Success: images, description, verified specs only, price, stock label, Add to cart; the cart count updates (FR-035).
  - User loses: nothing.

#### Step 3: Review the cart and fill in the checkout form (Cart, Checkout)

The guest opens the cart, adjusts quantities, then the checkout form. The cart calls `GET /products/{id}` per line to
refresh prices and stock; checkout calls `GET /delivery-areas` for the area list and fees.

- Session lost (401): n/a, public endpoints.
  - User loses: nothing.
- Not allowed (403): n/a, public endpoints.
  - User loses: nothing.
- Client validation fails: name (max 100), phone, city, street address (max 300) and delivery area are required
  (FR-043); an empty cart blocks Continue (FR-041). Each field shows its own Arabic message.
  - User loses: nothing; typed text stays in the form.
- Server validation fails (400 / 422): n/a for these reads.
  - User loses: nothing.
- Conflict (409): n/a, reads only.
  - User loses: nothing.
- Not found (404): a cart line's product now returns 404; the line is marked "no longer available" and must be
  removed before checkout.
  - User loses: that line.
- Server or network failure: the area list cannot load; show an error with Retry and keep the form.
  - User loses: nothing; typed text stays.
- Slow (5+ seconds): show a loading state on the area list; the rest of the form stays usable.
  - User loses: time only.
- Success: the summary shows every item, quantity and price, the delivery fee and the total, and "cash on delivery"
  (FR-038, FR-045, FR-047, FR-050).
  - User loses: nothing.

#### Step 4: Confirm the order (Checkout, Confirm button)

The guest taps Confirm. Calls `POST /orders` with name, phone, city, address, area id and `{ product_id, quantity }`
lines only (no prices, NFR-021).

- Session lost (401): n/a, public endpoint.
  - User loses: nothing.
- Not allowed (403): n/a, public endpoint.
  - User loses: nothing.
- Client validation fails: same checks as step 3, run again before sending; the Confirm button is disabled while
  sending.
  - User loses: nothing.
- Server validation fails (400 / 422): `VALIDATION_FAILED` with `errors[]` (for example `phone INVALID_PHONE`,
  `delivery_area_id NOT_AVAILABLE`); show each message next to its field. Nothing was saved.
  - User loses: nothing; the form keeps every value.
- Conflict (409): `ITEMS_UNAVAILABLE` with one entry per item (`NOT_AVAILABLE`, `OUT_OF_STOCK`,
  `INSUFFICIENT_STOCK`); mark those cart lines and ask the customer to remove or reduce them. Nothing was saved
  (FR-051).
  - User loses: the pieces someone else bought first (for a one-of-a-kind piece, that sale is lost).
- Not found (404): n/a, `POST /orders` reports a missing area or product as 422 / 409, never 404.
  - User loses: nothing.
- Server or network failure: show "the order was not sent" with Retry; never show a confirmation (NFR-010).
  - User loses: nothing; the form and cart stay. Risk: see Slow.
- Slow (5+ seconds): keep a "sending" state; at 10 seconds with no answer, show an error with Retry and never a
  confirmation (NFR-010).
  - User loses: certainty. If the first request did reach the server, Retry places a second order (duplicate-submit
    protection is v1). Findings #4.
- Success: 201 with `order_number`, totals, `payment_method` and `tracking_url`; clear the cart and go to the
  confirmation screen.
  - User loses: nothing.

#### Step 5: See the result and track it (Order confirmation, Track order)

The confirmation shows the order number, total, cash on delivery and the tracking link (FR-055). Later the guest opens
`/track?order_number=...`, types the phone and calls `POST /orders/track`.

- Session lost (401): n/a, public endpoint.
  - User loses: nothing.
- Not allowed (403): n/a, public endpoint.
  - User loses: nothing.
- Client validation fails: order number and phone are required.
  - User loses: nothing.
- Server validation fails (400 / 422): an empty or over-long field returns 422; show it next to the field.
  - User loses: nothing.
- Conflict (409): n/a, tracking never returns 409.
  - User loses: nothing.
- Not found (404): wrong number, wrong phone or unreadable phone all give the same 404 (NFR-016): "no order matches
  this number and phone", with a hint to check both.
  - User loses: nothing; the typed values stay.
- Rate limited (429, extra branch): after 10 lookups per hour from one IP, show "try again in N minutes" from
  `Retry-After`.
  - User loses: tracking for up to an hour.
- Server or network failure: global error with Retry.
  - User loses: nothing.
- Slow (5+ seconds): keep the button in a "checking" state.
  - User loses: time only.
- Success: the current status and every change with its time (FR-059), with no address or phone.
  - User loses: nothing.

### C.2 Branch coverage check

| Step | 401 | 403 | Client validation | 400 | 409 | 404 | 500 / network | Slow | Success |
|---|---|---|---|---|---|---|---|---|---|
| 1 Browse (`GET /categories`, `GET /products`) | n/a: public | n/a: public | yes | yes (422, not declared: Findings #9) | n/a: GET never 409 | n/a: an empty list is a 200, not a 404 | yes | yes | yes |
| 2 Product page (`GET /products/{id}`) | n/a: public | n/a: public | yes | n/a: bad id is 404 | n/a: GET never 409 | yes | yes | yes | yes |
| 3 Cart and checkout form (`GET /products/{id}`, `GET /delivery-areas`) | n/a: public | n/a: public | yes | n/a: reads only | n/a: reads only | yes | yes | yes | yes |
| 4 Confirm (`POST /orders`) | n/a: public | n/a: public | yes | yes (as 422) | yes | n/a: never 404 | yes | yes | yes |
| 5 Track (`POST /orders/track`) | n/a: public | n/a: public | yes | yes (as 422) | n/a: never 409 | yes | yes | yes | yes |

### C.3 Secondary flows

#### Flow: Staff sign in (Admin sign in)

- Session lost: n/a on this screen; any other admin page that gets 401 sends the user here with `next=`, and after
  login they return to that page.
- Validation failed: empty email or password is caught on the form; wrong credentials give one `401
  INVALID_CREDENTIALS` message for every cause; after 5 failures, `429` with the wait time. The email stays filled in.
- Server failed: error with Retry; the email stays filled in.
- Success: cookie set; go to `next` if it is a path starting with `/admin/` (no scheme, host, `//` or `/\`),
  otherwise to the orders list. A login link whose `next` points to another site therefore lands on the orders list.

#### Flow: Process an order (Orders list, Order detail)

- Session lost: 401 on any call sends the user to login with `next=/admin/orders/{id}`; the unconfirmed status choice
  is lost.
- Validation failed: only the allowed next statuses are offered (FR-091). A 409 (`STATUS_CHANGE_NOT_ALLOWED`,
  `ORDER_PAID`, `ORDER_CANCELLED`) means someone else changed the order first: show the message and reload the order.
- Server failed: error with Retry; the order on screen is reloaded before any retry.
- Success: the new status or payment status and a new history row are shown; cancelling also restocks the items.

#### Flow: Create and publish a product (New product, Edit product)

- Session lost: 401 sends the user to login; unsaved form text is lost (accepted for v0).
- Validation failed: 422 errors shown next to each field (for example `product_code TAKEN`); a refused image (type,
  size) is shown on the upload; publishing without a main image, an active category or a price above 0 gives `409
  PUBLISH_REQUIREMENTS` with the list of what is missing.
- Server failed: error with Retry; the form keeps its values; an image upload can be retried alone. `503
  STORAGE_NOT_CONFIGURED` is shown as "image upload is not available".
- Success: saved as Draft, then images added, then Published; the product appears on the storefront.

#### Flow: Manage delivery areas (Delivery areas)

- Session lost: 401 sends the user to login; the open modal's text is lost.
- Validation failed: a taken name (`name_ar TAKEN`) or a fee of 0 or less is shown in the modal; the modal stays open.
- Server failed: error in the modal with Retry; values kept.
- Success: the list refreshes; a new fee applies only to new orders (FR-095).

#### Flow: Manage categories (Categories)

- Session lost: 401 sends the user to login; the open modal's text is lost.
- Validation failed: an empty or over-long name is shown in the modal; deleting a category that still has products
  gives `409 CATEGORY_HAS_PRODUCTS`, so offer to deactivate it instead.
- Server failed: error with Retry; values kept.
- Success: the list refreshes; a deactivated category disappears from the storefront.

#### Flow: Manage staff accounts (Staff accounts, Owner only)

- Session lost: 401 sends the user to login; the open modal's text is lost. A Staff account that opens this page gets
  403 and sees the Unauthorized screen.
- Validation failed: a taken email (`email TAKEN`) or a password under 8 characters is shown in the modal; deactivating
  your own account gives `409 CANNOT_DEACTIVATE_SELF`.
- Server failed: error with Retry; values kept (the password field is cleared).
- Success: the list refreshes; a deactivated account is signed out everywhere at once.

---

## Contract Findings Log

| # | Screen or flow | What is missing or wrong in the contract | Proposed change | Status (mentor) |
|---|---|---|---|---|
| 1 | Home (1), FAQ (8), footer on every page | No endpoint for store settings: name, phone, WhatsApp, Instagram, support hours (FR-002, FR-007) and FAQ text (FR-085). Decided on 2026-12-29: a database table. | A `store_settings` table, `GET /store-settings` (public) and `PUT /admin/store-settings` (Owner), edited on screen 29. | pending (decision made: database table) |
| 2 | Admin menu (15), Settings (25) | No "who am I" endpoint. The UI cannot know the signed-in role (to hide the Staff menu from Staff, FR-N3), cannot check the session when an admin page first loads, and the Owner cannot find their own id to change their own password. | Add `GET /admin/auth/me` returning `{ id, email, role }`; 401 without a session. | accepted |
| 3 | Order detail (17) history | `AdminStatusChange.changed_by_staff_id` is only a UUID. Staff cannot call `GET /admin/staff` (Owner only), so the screen cannot show who made each change (FR-091 asks to record who). | Add `changed_by_email` (nullable) to `AdminStatusChange` in the response. | accepted |
| 4 | Checkout, step 4 (Slow branch) | After the 10-second timeout (NFR-010), Retry can place a second order if the first one did reach the server. The contract has no way to send the same order twice safely. | Accept for v0 (duplicate-submit protection is v1). In v1, add an `Idempotency-Key` header to `POST /orders`. | accepted (v1) |
| 5 | Order detail (17) | The UI must repeat the allowed status changes table (FR-091) to know which buttons to show; the two copies can drift apart. | Add `allowed_next_statuses: OrderStatus[]` to `AdminOrder`. | rejected: the 409 on a status change already catches a stale button |
| 6 | Forgot password (14) | There is no self-service password reset. Staff ask the Owner. If the only Owner forgets their password, nothing can reset it (`create-owner` refuses once an owner exists). | No endpoint (keep the admin surface small). Add an operator script to reset an Owner's password from the server, and document it. | rejected: a backend script, not an endpoint |
| 7 | Cart (4) | Refreshing the cart takes one `GET /products/{id}` per line (up to 20 calls). | Accept for v0 (at most 20 lines), or add an `ids` filter to `GET /products` later if it is slow. | rejected: fine for 20 lines, revisit only if slow |
| 8 | Orders list (16) | Staff cannot list delivered but still unpaid orders (cash to collect); only `status` and `q` filters exist. FR-089 does not ask for it. | Optional: add a `payment_status` query filter to `GET /admin/orders`. | rejected: FR-089 does not ask for it, a feature idea |
| 9 | Browse, step 1 (`GET /products`) | The contract declares only 200, but the server returns `422 VALIDATION_FAILED` for an invalid query (for example `page=abc`, `page_size=99`). | Declare `422` (ValidationFailed) on `GET /products`, and on `GET /admin/products` and `GET /admin/orders`, which validate their query the same way. | |

**Notes:**
- How I checked: every endpoint in the contract was matched to a screen row (B.5); every screen was checked for data
  with no endpoint (B.4); every step of the primary flow was checked for each status code the endpoint can return.
- The contract uses 422 for validation errors and never returns 400. The 400 column of C.2 refers to that 422.
- Revised on 2026-12-29 after the mentor review: the Browse step now matches the contract (404 is n/a, the undeclared
  422 is Findings #9), the `next=` check is written out (screen 13 and the sign-in flow), typed sign-up and
  forgot-password URLs show Not found (screens 12 and 14), finding #1 is decided as a database table (screen 29
  added), and the mentor's statuses are recorded.

---

## Submission checklist

- [x] Part A lists every actor, including the logged-out visitor and the brand-new user with no data
- [x] Every actor row has all five columns filled
- [x] Part B has one row per screen, including sign in, sign up, forgot password, settings, not-found, unauthorized, and global error
- [x] Every data screen names at least one endpoint from the approved contract, written exactly as in the contract
- [x] Every endpoint in the contract appears in at least one screen row, or has a Findings Log entry proposing its removal (B.5)
- [x] Every create and edit screen has a page-or-modal decision with a reason (B.2)
- [x] Every screen is marked public, session, or role
- [x] Part C has the primary flow as numbered steps with a stated core action
- [x] Every server-touching step in the primary flow has all nine mandatory branches (C.2 has no empty cells)
- [x] Every branch states what the user loses
- [x] Secondary flows have the four mandatory branches
- [x] Contract Findings Log is filled, or says "No findings" with how you checked
- [x] No drawings, wireframes, Figma links, colors, or code anywhere in this file
- [x] File is at /docs/frontend-planning-step-1.md in the project repo

---

## Mentor review (do not fill)

| Result | pass / conditional pass / redo |
|---|---|
| Reviewer | |
| Date | |
| Notes | |
