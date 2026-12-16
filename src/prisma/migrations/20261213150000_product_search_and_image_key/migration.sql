-- AlterTable
ALTER TABLE "product" ADD COLUMN     "search_text" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "productImage" ADD COLUMN     "storage_key" VARCHAR(255) NOT NULL;
