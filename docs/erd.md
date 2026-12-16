# Al-Hasanein store: ERD (v0)

Source of truth: `src/prisma/schema.prisma`. This diagram mirrors it; update both in the same change.
GitHub renders the Mermaid diagram below.

```mermaid
erDiagram
    category ||--o{ product : "contains"
    materials |o--o{ product : "unused in v0"
    product ||--o{ productImage : "has"
    product ||--o{ orderItem : "sold as"
    deliveryAreas ||--o{ order : "delivers"
    order ||--|{ orderItem : "contains"
    order ||--|{ orderStatusHistory : "status changes"
    staff |o--o{ orderStatusHistory : "changed by"
    staff ||--o{ session : "logged in with"

    category {
        int id PK
        varchar name_ar
        boolean is_active
        timestamp created_at
    }
    product {
        int id PK
        int category_id FK
        varchar name_ar
        varchar product_code UK
        text description_ar "nullable"
        decimal price_usd "10,2"
        int stock_quantity
        enum status "draft | published"
        json specs "label, value, verified rows"
        text search_text "normalised name + code"
        int material_id FK "nullable, unused in v0"
        timestamp created_at
        timestamp updated_at
    }
    productImage {
        int id PK
        int product_id FK
        varchar image_url
        varchar storage_key "R2 object key"
        boolean is_main
        int sort_order
        timestamp created_at
    }
    materials {
        int id PK
        varchar name_ar UK
        boolean is_active
        timestamp created_at
    }
    deliveryAreas {
        int id PK
        varchar name_ar UK
        decimal fee_usd "10,2"
        boolean is_active
        timestamp created_at
    }
    order {
        uuid id PK
        varchar order_number UK "HS-XXXXXX"
        varchar customer_name
        varchar customer_phone "E.164"
        varchar customer_city
        varchar customer_street_address
        int delivery_area_id FK
        decimal delivery_fee_usd "snapshot"
        decimal subtotal_usd
        decimal total_usd
        enum status "new | confirmed | out_for_delivery | delivered | cancelled"
        enum payment_status "unpaid | paid"
        timestamp created_at
    }
    orderItem {
        int id PK
        uuid order_id FK
        int product_id FK
        varchar product_name "snapshot"
        int quantity
        decimal unit_price_usd "snapshot"
        timestamp created_at
    }
    orderStatusHistory {
        int id PK
        uuid order_id FK
        enum status
        uuid changed_by_staff_id FK "null for the first New row"
        timestamp changed_at
    }
    staff {
        uuid id PK
        varchar email UK
        varchar password_hash "bcrypt"
        enum role "owner | staff"
        boolean is_active
        timestamp created_at
    }
    session {
        uuid id PK
        char token_hash UK "SHA-256 of the cookie token"
        uuid staff_id FK "cascade delete"
        timestamp created_at
        timestamp expires_at
    }
    rateLimit {
        varchar key PK
        int count
        timestamp reset_at
    }
```

## Notes
- `rateLimit` has no relations: it holds login-failure and order-tracking counters keyed by IP.
- `materials` and `product.material_id` exist but are not used in v0; material, weight, dimensions and purity are
  `specs` rows.
- Order rows copy the product name, unit price and delivery fee when the order is placed (FR-065), so later price
  changes never alter an existing order.
