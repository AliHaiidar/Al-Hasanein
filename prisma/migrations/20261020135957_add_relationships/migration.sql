/*
  Warnings:

  - You are about to alter the column `name_ar` on the `category` table. The data in that column could be lost. The data in that column will be cast from `Text` to `VarChar(100)`.
  - You are about to alter the column `name_ar` on the `deliveryAreas` table. The data in that column could be lost. The data in that column will be cast from `Text` to `VarChar(100)`.
  - You are about to alter the column `fee_usd` on the `deliveryAreas` table. The data in that column could be lost. The data in that column will be cast from `DoublePrecision` to `Decimal(10,2)`.
  - You are about to alter the column `order_number` on the `order` table. The data in that column could be lost. The data in that column will be cast from `Text` to `VarChar(30)`.
  - You are about to alter the column `customer_name` on the `order` table. The data in that column could be lost. The data in that column will be cast from `Text` to `VarChar(100)`.
  - You are about to alter the column `customer_phone` on the `order` table. The data in that column could be lost. The data in that column will be cast from `Text` to `VarChar(30)`.
  - You are about to alter the column `customer_city` on the `order` table. The data in that column could be lost. The data in that column will be cast from `Text` to `VarChar(100)`.
  - You are about to alter the column `customer_street_address` on the `order` table. The data in that column could be lost. The data in that column will be cast from `Text` to `VarChar(300)`.
  - You are about to alter the column `delivery_fee_usd` on the `order` table. The data in that column could be lost. The data in that column will be cast from `DoublePrecision` to `Decimal(10,2)`.
  - You are about to alter the column `subtotal_usd` on the `order` table. The data in that column could be lost. The data in that column will be cast from `DoublePrecision` to `Decimal(10,2)`.
  - You are about to alter the column `total_usd` on the `order` table. The data in that column could be lost. The data in that column will be cast from `DoublePrecision` to `Decimal(10,2)`.
  - You are about to alter the column `product_name` on the `orderItem` table. The data in that column could be lost. The data in that column will be cast from `Text` to `VarChar(200)`.
  - You are about to alter the column `unit_price_usd` on the `orderItem` table. The data in that column could be lost. The data in that column will be cast from `DoublePrecision` to `Decimal(10,2)`.
  - You are about to alter the column `name_ar` on the `product` table. The data in that column could be lost. The data in that column will be cast from `Text` to `VarChar(200)`.
  - You are about to alter the column `product_code` on the `product` table. The data in that column could be lost. The data in that column will be cast from `Text` to `VarChar(50)`.
  - You are about to alter the column `price_usd` on the `product` table. The data in that column could be lost. The data in that column will be cast from `DoublePrecision` to `Decimal(10,2)`.
  - You are about to alter the column `image_url` on the `productImage` table. The data in that column could be lost. The data in that column will be cast from `Text` to `VarChar(255)`.
  - You are about to alter the column `email` on the `staff` table. The data in that column could be lost. The data in that column will be cast from `Text` to `VarChar(150)`.
  - You are about to alter the column `password_hash` on the `staff` table. The data in that column could be lost. The data in that column will be cast from `Text` to `VarChar(255)`.

*/
-- AlterTable
ALTER TABLE "category" ALTER COLUMN "name_ar" SET DATA TYPE VARCHAR(100);

-- AlterTable
ALTER TABLE "deliveryAreas" ALTER COLUMN "name_ar" SET DATA TYPE VARCHAR(100),
ALTER COLUMN "fee_usd" SET DATA TYPE DECIMAL(10,2);

-- AlterTable
ALTER TABLE "order" ALTER COLUMN "order_number" SET DATA TYPE VARCHAR(30),
ALTER COLUMN "customer_name" SET DATA TYPE VARCHAR(100),
ALTER COLUMN "customer_phone" SET DATA TYPE VARCHAR(30),
ALTER COLUMN "customer_city" SET DATA TYPE VARCHAR(100),
ALTER COLUMN "customer_street_address" SET DATA TYPE VARCHAR(300),
ALTER COLUMN "delivery_fee_usd" SET DATA TYPE DECIMAL(10,2),
ALTER COLUMN "subtotal_usd" SET DATA TYPE DECIMAL(10,2),
ALTER COLUMN "total_usd" SET DATA TYPE DECIMAL(10,2);

-- AlterTable
ALTER TABLE "orderItem" ALTER COLUMN "product_name" SET DATA TYPE VARCHAR(200),
ALTER COLUMN "unit_price_usd" SET DATA TYPE DECIMAL(10,2);

-- AlterTable
ALTER TABLE "orderStatusHistory" ALTER COLUMN "changed_by_staff_id" DROP NOT NULL;

-- AlterTable
ALTER TABLE "product" ALTER COLUMN "name_ar" SET DATA TYPE VARCHAR(200),
ALTER COLUMN "product_code" SET DATA TYPE VARCHAR(50),
ALTER COLUMN "description_ar" DROP NOT NULL,
ALTER COLUMN "price_usd" SET DATA TYPE DECIMAL(10,2),
ALTER COLUMN "specs" DROP NOT NULL,
ALTER COLUMN "updated_at" DROP NOT NULL;

-- AlterTable
ALTER TABLE "productImage" ALTER COLUMN "image_url" SET DATA TYPE VARCHAR(255);

-- AlterTable
ALTER TABLE "staff" ALTER COLUMN "email" SET DATA TYPE VARCHAR(150),
ALTER COLUMN "password_hash" SET DATA TYPE VARCHAR(255);

-- AddForeignKey
ALTER TABLE "product" ADD CONSTRAINT "product_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "category"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "productImage" ADD CONSTRAINT "productImage_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order" ADD CONSTRAINT "order_delivery_area_id_fkey" FOREIGN KEY ("delivery_area_id") REFERENCES "deliveryAreas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orderItem" ADD CONSTRAINT "orderItem_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orderItem" ADD CONSTRAINT "orderItem_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orderStatusHistory" ADD CONSTRAINT "orderStatusHistory_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orderStatusHistory" ADD CONSTRAINT "orderStatusHistory_changed_by_staff_id_fkey" FOREIGN KEY ("changed_by_staff_id") REFERENCES "staff"("id") ON DELETE SET NULL ON UPDATE CASCADE;
