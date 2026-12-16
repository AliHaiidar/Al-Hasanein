# Project rules: Al-Hasanein online store (v0)

Read this file at the start of every session. These rules take priority over convenience.

@AGENTS.md

## What we are building
An online store for Al-Hasanein, a silver and jewellery shop in Lebanon. The goal is fewer WhatsApp
and Instagram conversations: customers find the price, stock, purity, delivery fee and order status
on the site instead of asking. The target, measured after launch, is for those messages to drop by
half within three months.

- **Guests only.** Customers browse and order without an account. There are no customer accounts.
- **Arabic only, right to left.** Names and descriptions are stored once, in Arabic (`name_ar`, `description_ar`).
- **USD only.** There is no exchange-rate table.
- **Cash on delivery only.** There is no payment provider. Staff mark an order Paid when the driver hands over the money.
- **Staff run the admin side** with two roles: Owner and Staff.

We are building **v0**. Do not build v1 or v2 features unless asked (see "Not in v0" below).

Source of truth files:
- `Al-Hasanein Store Requirements.docx`: functional (FR-xxx) and non-functional (NFR-xxx) requirements, by stage.
- `docs/al-hasanein-api-v0.openapi.yaml`: the API contract. Update it in the same change as any endpoint change.
- `src/prisma/schema.prisma`: the data model (diagram in `docs/erd.md`; update it with every schema change).

Cite the FR/NFR id in code comments, tests and commit messages when a rule comes from one (for example `// FR-091`).

## Stack (fixed, do not swap)
- Next.js 16 (App Router) with route handlers under `src/app/api/**/route.ts`. This Next.js version has
  breaking changes: read `node_modules/next/dist/docs/` before using an API you are unsure of. Dynamic
  route params are async: `context: { params: Promise<{ id: string }> }`, then `await context.params`.
- React 19, Tailwind CSS 4, TypeScript (strict, no `any`).
- PostgreSQL with **Prisma 7**:
  - config in `prisma7.config.ts` (schema `src/prisma/schema.prisma`, migrations `src/prisma/migrations`, seed `src/prisma/seed.ts`)
  - driver adapter `@prisma/adapter-pg`
  - generated client in `src/generated/prisma` (gitignored; import from `@/generated/prisma/client`)
  - one shared client in `src/lib/db.ts`
- Path alias `@/*` -> `./src/*`.
- Developer machine: Windows / PowerShell.

After any change to `schema.prisma`, create a migration (`npx prisma migrate dev --name <what>`) and run
`npx prisma generate`. Never edit a migration that has already been applied; add a new one.

## Database safety
- `.env` `DATABASE_URL` currently points at a **Railway** database, not a local one. Before any
  `migrate dev`, `migrate reset`, `db push` or seed, check which database it targets.
- The seed (`src/prisma/seed.ts`) **deletes all rows** before inserting demo data. Never run it against
  a database holding real orders.
- Never reset, drop or truncate a database with real data. When a command wants to reset, stop and ask.

## Code layout
- `src/app/(store)/...`: storefront pages (Arabic, RTL)
- `src/app/admin/...`: admin pages
- `src/app/api/**/route.ts`: route handlers that match the OpenAPI paths (the `/api` prefix is the server base URL)
- `src/services/*`: business logic and role checks (orders, products, categories, delivery areas, staff, auth)
- `src/repositories/*`: data access only (the only code that imports `@/lib/db`); no business rules.
  Each function takes an optional `db: DbClient` so services can pass a transaction client.
- `src/domain/*`: pure functions with no I/O (order totals, allowed status transitions, stock checks,
  order number format), so they are easy to unit test
- `src/lib/*`: infrastructure and external services (`db.ts`, logger, auth/session, rate limit, email, HTTP/error helpers)
- `tests/*`: unit and integration tests

Direction of calls: route handler -> service -> repository -> Prisma. Route handlers parse input, authenticate, call one
service function and map the result to HTTP. No business rules in route handlers or in React components.

Every route handler is wrapped in `withRequest` (`src/lib/route.ts`): `export const GET = withRequest(async (request) => ...)`.
It catches errors (no try/catch in handlers), adds the `x-request-id` header and writes the request log line.

Zod schemas for a route's body and query live in that `route.ts` file as private (non-exported) constants.
A `route.ts` may export only HTTP methods and route config, so never `export` a schema from it.

## Logging (NFR-033)
- Use `logger` from `src/lib/logger.ts`, never `console.*`. It writes one JSON line per event (Railway log search),
  with `request_id` and `staff_id` added automatically.
- Services log each change as `logger.info("...", { event: "<entity>.<action>", <entity>_id })`, for example
  `category.created`. Log ids and statuses, not customer data.
- Never log passwords, tokens, cookies, customer phones, addresses or emails. Keys matching those names are redacted
  automatically, but do not rely on that: do not pass them in the first place. Never log a query string.
- `LOG_LEVEL` env var (`debug | info | warn | error`, default `info`).

## API conventions (from the OpenAPI file)
- JSON field names are `snake_case`, the same as the database columns.
- Validate every body, query and path parameter with Zod.
- Error body: `{ "code": "STRING_CODE", "message": "..." }`. Validation errors add
  `errors: [{ field, product_id?, reason }]` saying which field or item failed (FR-051).
- Status codes:
  - 401: no valid session on an admin endpoint (NFR-012)
  - 403: a Staff account calls an owner-only endpoint (NFR-N1)
  - 404: not found
  - 409: business conflict (stock too low, product unpublished, status change not allowed, category still has active products)
  - 422: a field is missing or invalid; nothing was saved
  - 429: rate limited
- Customer-facing messages are in Arabic with no English fallback (NFR-N2). Codes stay in English.
- Pagination: `page` (default 1) and `page_size` (default 24, max 50). The response is `{ items, total, page, page_size }` (FR-010, NFR-004).

## Money and prices
- Every amount is USD, stored as `Decimal(10,2)`, rounded half up to 2 decimals (NFR-020).
  Never do money maths with JS `number`. Use `Prisma.Decimal` (or `decimal.js`).
- **Never trust a price from the client** (NFR-021). The order API takes only `product_id` and `quantity`.
  Prices and the delivery fee are read from the database at submission.
- `total_usd = subtotal_usd + delivery_fee_usd`. The subtotal is the sum of `unit_price_usd x quantity`.
- **Order snapshots are immutable** (FR-065, NFR-024): `orderItem.product_name` and `unit_price_usd`, and
  `order.delivery_fee_usd`, are copied when the order is placed. Never recompute an order from current
  prices. A new delivery fee applies only to orders placed after the change (FR-095).
- Money helpers live in `src/domain/money.ts`: `hasAtMostTwoDecimals` (Zod refine), `toDecimal` (JSON number ->
  Decimal for storage), `money` (Decimal -> JSON number), `MONEY_MAX` (Decimal(10,2) limit).

## Delivery areas (FR-045, FR-095)
- Staff and Owner manage them (`deliveryAreas.manage`). Never deleted, only deactivated; inactive areas are hidden
  from checkout. Names are unique (`422 { name_ar, TAKEN }`), fees are above 0, lists are sorted by name.

## Orders (the most important rules)
- **Placing an order** (`POST /orders`) is one transaction (FR-051, FR-052, NFR-022):
  1. Validate every field: name max 100, address max 300, phone, city, delivery area active, at least one item.
  2. For each item, re-read the product: it must be `published`, and the quantity must be at most `stock_quantity`.
  3. Decrement stock with a guarded update (`updateMany where { id, stock_quantity: { gte: qty } }` and check
     `count === 1`), or lock the row. Two customers buying the same one-of-a-kind piece (stock 1) at the
     same time must produce exactly one order (FR-029, NFR-022).
  4. Create the order (status `new`, payment `unpaid`, unique `order_number`) with its items and the
     first `orderStatusHistory` row (`new`, `changed_by_staff_id = null`).
  5. On any failure, create nothing and report which field or item failed.
  Code: `orderService.placeOrder`. Products are locked with `productRepository.lockForOrder` (id order, no
  deadlocks) and then decremented with the guarded `decrementStock`. Lines for the same product are merged first;
  limits are 20 products and 1 to 99 each (`src/domain/orderTotals.ts`). Field problems are 422
  (`INVALID_PHONE`, `delivery_area_id NOT_AVAILABLE`, `TOO_MANY_ITEMS`, `TOO_BIG`); item problems are
  `409 ITEMS_UNAVAILABLE` with `{ field: "items", product_id, reason }` (`NOT_AVAILABLE`, `OUT_OF_STOCK`,
  `INSUFFICIENT_STOCK`).
- **Order number** (`src/domain/orderNumber.ts`): `HS-` + 6 random characters without look-alikes; a collision
  on the unique index retries the whole transaction (3 attempts).
- **Phones** are stored in E.164 (`src/domain/phone.ts`, libphonenumber-js, Lebanon when no country code), so
  checkout and tracking compare the same form.
- **Staff email** (FR-N1): after the order is saved, email the order number and total, in Arabic, to every
  active staff account within 1 minute. An email failure must **never** fail or roll back the order (NFR-009).
  It runs after the response (`runAfterResponse` in `src/lib/background.ts`, Next.js `after()`), with no retry.
  Email goes through Resend's HTTPS API (`src/lib/email.ts`, never SMTP); env vars `RESEND_API_KEY`, `EMAIL_FROM`.
  Without them nothing is sent and `email.not_configured` is logged. `NODE_ENV=test` never reaches the network.
- **Status changes** (FR-091). These are the only allowed transitions:
  - `new -> confirmed -> out_for_delivery -> delivered`
  - `new -> cancelled`, `confirmed -> cancelled`

  Anything else returns 409. Every change writes an `orderStatusHistory` row with the staff id and time.
  Keep the transition table in one pure function in `src/domain`.
- **Cancelling restocks the items exactly once** (FR-063): do it in the same transaction as the status
  change, and only when the order actually moves into `cancelled`.
- **Payment status** (`unpaid | paid`) is separate from the order status (FR-092). It can be set at any status
  except Cancelled (`409 ORDER_CANCELLED`). A Paid order cannot be cancelled (`409 ORDER_PAID`). A refused
  transition is `409 STATUS_CHANGE_NOT_ALLOWED`. Status and payment changes lock the order row (`lockById`).
- **Order id is a UUID** and appears only in admin URLs. Customers never track by id or by a link alone.
- **Tracking** (`POST /orders/track`): needs the order number and the phone used on the order (FR-058).
  A wrong number and a wrong phone return the **same** 404 (NFR-016). The response shows the status and the
  history with times (FR-059) and never the address or other customer data.
  10 lookups per IP per hour, counted for every lookup (`consume(RULES.orderTracking)`). An unreadable phone is
  the same 404. The confirmation's `tracking_url` is `/track?order_number=...` (never the phone).
- **Admin search** `q` (FR-089): part of the order number (any case) OR part of the phone digits (leading zeros
  dropped, at least 3 digits). Newest first.
- No public endpoint returns a customer's phone or address (NFR-017).

## Products and catalog
- The storefront shows only `published` products in **active** categories (FR-005), newest first (sorting is v1),
  with the price and an In stock / Out of stock label. Stock 0 disables Add to cart (FR-020). A hidden product's
  page is 404.
- Search `q` matches the name or the product code (FR-011) through `product.search_text`, built by
  `src/domain/arabicSearch.ts` on every save: diacritics/tatweel removed, أ/إ/آ -> ا, ة -> ه, ى -> ي, punctuation -> space.
  Always write `search_text` when `name_ar` or `product_code` changes.
- Categories are one level only (FR-004). Deleting a category with any product returns 409 (FR-068).
- New products start as `draft` (FR-067a). **Publish rules** (`publishProblems` in `src/domain/productRules.ts`):
  a main image, an active category and a price above 0, else `409 PUBLISH_REQUIREMENTS` with an `errors` list.
  An edit that would break these rules on a published product is refused the same way (unpublish first).
- `product_code`: letters/digits/`-`/`_`, saved upper-case, editable; a duplicate is 422 `{ product_code, TAKEN }`.
- Stock is a whole number >= 0. A unique piece has stock 1 (FR-070). JSON field `stock_qty` = column `stock_quantity`.
- Material, weight, dimensions and purity are all spec rows `{ label, value, verified }` (no columns; `material_id`
  and the `materials` table are kept unused for v1). The storefront returns only verified rows; admin gets all (FR-022).
- Money travels in JSON as numbers with 2 decimals (owner decision); convert with `money()` in `productDto.ts`
  and store with `Prisma.Decimal`, never do arithmetic on the numbers.
- Product page address (FR-N4): responses include `url_path` = `/products/<id>-<arabic-name>`; only the id is used.
- Images (FR-069, NFR-015, NFR-005): JPG, PNG or WebP, up to 5 MB, **checked by file content (magic bytes),
  not by extension**. Stored in Cloudflare R2 (`src/lib/storage.ts`, `@aws-sdk/client-s3`) as ONE WebP, max 1600 px,
  <= 300 KB, made by `sharp` (`src/lib/imageProcessing.ts`). Max 10 per product. The first image becomes main;
  setting `is_main` clears the others; deleting the main image promotes the next by `sort_order`; deleting the
  last image of a published product puts it back to Draft. Every image change locks the product row
  (`productRepository.lockForUpdate`).
- Env vars: `S3_ENDPOINT`, `S3_REGION` (optional, `auto`), `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`,
  `S3_PUBLIC_URL`. Without them uploads return `503 STORAGE_NOT_CONFIGURED`.

## Staff, auth and roles
- Admin login with email + password (FR-066). Passwords are **bcrypt with cost >= 10** (NFR-012):
  `bcryptjs`, cost 12, via `src/lib/passwords.ts`. Emails are stored and compared trimmed + lower-case (`src/domain/email.ts`).
- Sessions live in the database (`session` table): login creates a random 256-bit token, stores only its SHA-256
  hash, and sets it in the httpOnly cookie `admin_session` (Secure in production, SameSite=Strict, 12 hours, fixed).
  Never put the token in a response body or in JavaScript-readable storage. Logout deletes the row.
  Deactivating a staff member or resetting their password must delete all their sessions.
- `requireStaff(request)` (`src/lib/auth.ts`) loads the session and staff row on every request and returns the
  `StaffContext`; the route passes it to the service.
- Login failures (unknown email, wrong password, deactivated account) all return the same `401 INVALID_CREDENTIALS`
  with similar timing (`verifyPasswordOrDummy`).
- The first Owner is created with `npm run create-owner` (`OWNER_EMAIL`, `OWNER_PASSWORD` env vars); it refuses if an
  owner exists and never deletes anything.
- Every `/api/admin/*` endpoint checks the session first and returns 401 without one. An expired session
  sends the user back to the login page.
- Roles: `owner` and `staff`. Follow the documents exactly (FR-N3, FR-095):
  - Owner only: staff accounts (list, create, deactivate, reset password) (FR-N2, FR-N3).
  - Staff and Owner: products, categories, delivery areas, orders.
- **Authorization = one permission table**, `src/domain/permissions.ts` (`"staff.manage"`, `"categories.manage"`, ...).
  Every admin service function takes `staff: StaffContext` first and calls `requirePermission(staff, "<action>")`
  before anything else. Never check `role` anywhere else. Wrong role -> 403 `FORBIDDEN` (NFR-N1). A new admin
  action means a new entry in the table.
- Owner accounts: an owner may create other owners (`role` in createStaff). An owner cannot deactivate their own
  account (`409 CANNOT_DEACTIVATE_SELF`), so at least one active owner always remains.
- Staff accounts (`src/services/staffService.ts`): passwords 8 characters to 72 bytes (`src/domain/staffRules.ts`,
  also used by `create-owner`); a taken email is `422` with `{ field: "email", reason: "TAKEN" }`; deactivating ends
  all the account's sessions; a password reset ends all its sessions, except the current one when owners reset
  their own password.
- A deactivated account cannot log in, and its existing sessions stop working at once
  (load the staff row on every request; do not trust the role from the token).
- Rate limits (NFR-013): admin login is blocked for 15 minutes after 5 failed attempts from one IP;
  order tracking allows 10 lookups per IP per hour. Both return 429 `RATE_LIMITED` with `Retry-After`.
  Counters live in the `rateLimit` table (`src/lib/rateLimit.ts`, rules in `RULES`). The client IP comes from
  `src/lib/clientIp.ts`: the `X-Forwarded-For` entry `TRUSTED_PROXY_HOPS` places from the end (default 1;
  measure Railway's value before production).
- Logs carry a correlation id per request and never contain passwords, tokens, customer phones or
  addresses (NFR-033). No secrets in source control (NFR-011).

## Frontend
- Arabic, `dir="rtl"`, `lang="ar"` on the root layout. No English text visible to customers (NFR-N2).
- Mobile first: no clipped content and no horizontal scroll from 320 px to 1440 px (NFR-026). Touch targets >= 44 px.
- WCAG 2.1 AA on the product page, cart and checkout (NFR-027). Never show price, stock, purity or status
  by colour alone (NFR-029).
- Every storefront page links to the catalog and the cart (FR-003). Checkout links to the privacy, delivery
  and returns pages (FR-008). There is a FAQ page (FR-085) and a 404 page with a link to the catalog and no
  technical details (FR-009).
- Show the store phone, WhatsApp, Instagram and support hours only where the owner has supplied them (FR-007).
- The cart lives on the client. The server re-checks everything at submission.
- If order submission gets no answer within 10 seconds, show an error with a Retry button and never a
  confirmation (NFR-010).
- Performance: product images 300 KB or less, product page 2 MB or less on first load (NFR-005), and
  catalog API reads under 800 ms p95 (NFR-002). Keep the indexes in `schema.prisma` in mind when writing queries.

## Testing (NFR-034)
Automated tests are required for:
- pricing (subtotal, delivery fee, total, rounding, snapshots)
- the stock race (two concurrent orders for a stock-1 product -> exactly one succeeds)
- order status transitions (every allowed and every refused change, restock exactly once on cancel)
- staff roles (Staff gets 403 on owner-only endpoints)
- admin authentication (401 without a session, deactivated account blocked, login rate limit)

Integration tests call the route handlers directly against a **local or test** Postgres, never against
Railway. Tests create their own uniquely named data and clean it up.

Before finishing a task, run `npx tsc --noEmit` and `npm run lint` (and the tests once a test runner exists).

## Not in v0 (do not build unless asked)
- **v1:** catalog filters and sorting, variants/sizes, a cart that survives a refresh, duplicate-submit
  protection, pickup, Whish transfer, customer emails and notifications, customer cancellation,
  edit-conflict protection, audit trail.
- **v2:** weight-based silver pricing, certificates/hallmarks, engraving, made-to-order, banners and offers,
  dashboard, returns/refunds.
- **Not planned:** live silver rate, card payments, tax invoices, promotional messaging, customer accounts.

## Workflow
- Work on a branch, not `main`. Commit only when asked.
- An endpoint change updates the OpenAPI file in the same change. A schema change comes with a migration.
- Definition of done: code + Zod validation + role check in the service + tests + OpenAPI updated +
  Arabic RTL UI that works at 320 px (if it has UI).

## Open decisions (ask before assuming)
- Store settings (name, phone, WhatsApp, Instagram, support hours, FAQ text): config file or database table.
