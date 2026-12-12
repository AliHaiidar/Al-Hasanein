import "dotenv/config";
import { PrismaClient } from "@/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const demoPasswordHash =
  "$2b$12$C6UzMDM.H6dfI/f/IKcEe.9ZcG3SPo3rKHvCz9mZ8KZQfKj3Kikvu";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

async function main() {
  await prisma.$transaction(
    async (tx) => {
      await tx.orderStatusHistory.deleteMany();
      await tx.orderItem.deleteMany();
      await tx.order.deleteMany();
      await tx.productImage.deleteMany();
      await tx.product.deleteMany();
      await tx.category.deleteMany();
      await tx.deliveryAreas.deleteMany();
      await tx.staff.deleteMany();

      const owner = await tx.staff.create({
        data: {
          email: "owner@example.com",
          password_hash: demoPasswordHash,
          role: "owner",
        },
      });
      const staffMember = await tx.staff.create({
        data: {
          email: "staff@example.com",
          password_hash: demoPasswordHash,
        },
      });
      await tx.staff.create({
        data: {
          email: "inactive.staff@example.com",
          password_hash: demoPasswordHash,
          is_active: false,
        },
      });

      const silver = await tx.category.create({
        data: { name_ar: "فضة", is_active: true },
      });
      const gold = await tx.category.create({
        data: { name_ar: "ذهب", is_active: true },
      });
      const accessories = await tx.category.create({
        data: { name_ar: "إكسسوارات", is_active: true },
      });
      const archived = await tx.category.create({
        data: { name_ar: "تشكيلة قديمة", is_active: false },
      });

      const beirut = await tx.deliveryAreas.create({
        data: { name_ar: "بيروت", fee_usd: 3.5, is_active: true },
      });
      const saida = await tx.deliveryAreas.create({
        data: { name_ar: "صيدا", fee_usd: 5, is_active: true },
      });
      const tripoli = await tx.deliveryAreas.create({
        data: { name_ar: "طرابلس", fee_usd: 6.5, is_active: true },
      });
      await tx.deliveryAreas.create({
        data: { name_ar: "منطقة غير متاحة", fee_usd: 8, is_active: false },
      });

      const necklace = await tx.product.create({
        data: {
          category_id: silver.id,
          name_ar: "قلادة فضة ناعمة",
          product_code: "SIL-NECK-001",
          description_ar: "قلادة فضة عيار 925 بتصميم يومي أنيق.",
          price_usd: 48.5,
          stock_quantity: 8,
          status: "published",
          specs: { material: "925 silver", length_cm: 45, finish: "polished" },
          productImages: {
            create: [
              {
                image_url: "https://placehold.co/800x800/png?text=SIL-NECK-001",
                storage_key: "seed/sil-neck-001.png",
                is_main: true,
                sort_order: 0,
              },
              {
                image_url: "https://placehold.co/800x800/png?text=Necklace+Detail",
                storage_key: "seed/necklace-detail.png",
                sort_order: 1,
              },
            ],
          },
        },
      });
      const ring = await tx.product.create({
        data: {
          category_id: silver.id,
          name_ar: "خاتم فضة كلاسيكي",
          product_code: "SIL-RING-001",
          description_ar: "خاتم فضة بسيط متوفر بمقاسات محدودة.",
          price_usd: 22,
          stock_quantity: 2,
          status: "published",
          specs: { material: "925 silver", sizes: [6, 7, 8] },
          productImages: {
            create: [
              {
                image_url: "https://placehold.co/800x800/png?text=SIL-RING-001",
                storage_key: "seed/sil-ring-001.png",
                is_main: true,
                sort_order: 0,
              },
            ],
          },
        },
      });
      await tx.product.create({
        data: {
          category_id: gold.id,
          name_ar: "سوار ذهبي",
          product_code: "GLD-BRAC-001",
          description_ar: "سوار ذهبي أنيق، غير متوفر حالياً.",
          price_usd: 135,
          stock_quantity: 0,
          status: "published",
          specs: { material: "18k gold", adjustable: true },
          productImages: {
            create: [
              {
                image_url: "https://placehold.co/800x800/png?text=GLD-BRAC-001",
                storage_key: "seed/gld-brac-001.png",
                is_main: true,
                sort_order: 0,
              },
            ],
          },
        },
      });
      const earrings = await tx.product.create({
        data: {
          category_id: silver.id,
          name_ar: "أقراط فضية",
          product_code: "SIL-EARR-001",
          description_ar: "أقراط فضة خفيفة للاستخدام اليومي.",
          price_usd: 36.5,
          stock_quantity: 20,
          status: "published",
          specs: { material: "925 silver", closure: "push back" },
          productImages: {
            create: [
              {
                image_url: "https://placehold.co/800x800/png?text=SIL-EARR-001",
                storage_key: "seed/sil-earr-001.png",
                is_main: true,
                sort_order: 0,
              },
            ],
          },
        },
      });
      await tx.product.create({
        data: {
          category_id: silver.id,
          name_ar: "قلادة حسب الطلب",
          product_code: "SIL-CUSTOM-001",
          description_ar: "تصميم جديد قيد التجهيز ولم يُنشر بعد.",
          price_usd: 65,
          stock_quantity: 1,
          status: "draft",
          specs: { material: "925 silver", customization: "engraving" },
        },
      });
      const polishingCloth = await tx.product.create({
        data: {
          category_id: accessories.id,
          name_ar: "قطعة تلميع",
          product_code: "ACC-CLOTH-001",
          description_ar: null,
          price_usd: 4.5,
          stock_quantity: 50,
          status: "published",
        },
      });
      await tx.product.create({
        data: {
          category_id: archived.id,
          name_ar: "قطعة من تشكيلة قديمة",
          product_code: "OLD-ITEM-001",
          description_ar: "منتج ضمن فئة مؤرشفة.",
          price_usd: 18,
          stock_quantity: 0,
          status: "draft",
        },
      });

      const orders = [
        {
          order_number: "AH-2026-001",
          customer_name: "ليلى أحمد",
          customer_phone: "+96170123456",
          customer_city: "بيروت",
          customer_street_address: "شارع الحمرا، بناية 12",
          deliveryAreaId: beirut.id,
          deliveryFee: 3.5,
          status: "new" as const,
          payment_status: "unpaid" as const,
          created_at: new Date("2026-10-10T09:00:00Z"),
          items: [
            { product: necklace, quantity: 1 },
            { product: polishingCloth, quantity: 1 },
          ],
          history: [
            {
              status: "new" as const,
              changed_at: new Date("2026-10-10T09:00:00Z"),
              staffId: null,
            },
          ],
        },
        {
          order_number: "AH-2026-002",
          customer_name: "كريم منصور",
          customer_phone: "+96171123456",
          customer_city: "صيدا",
          customer_street_address: "شارع رياض الصلح، بناية 4",
          deliveryAreaId: saida.id,
          deliveryFee: 5,
          status: "confirmed" as const,
          payment_status: "paid" as const,
          created_at: new Date("2026-10-13T11:30:00Z"),
          items: [{ product: ring, quantity: 1 }],
          history: [
            {
              status: "new" as const,
              changed_at: new Date("2026-10-13T11:30:00Z"),
              staffId: null,
            },
            {
              status: "confirmed" as const,
              changed_at: new Date("2026-10-13T12:00:00Z"),
              staffId: owner.id,
            },
          ],
        },
        {
          order_number: "AH-2026-003",
          customer_name: "نور حداد",
          customer_phone: "+96176123456",
          customer_city: "طرابلس",
          customer_street_address: "الميناء، شارع المرفأ، بناية 8",
          deliveryAreaId: tripoli.id,
          deliveryFee: 6.5,
          status: "out_for_delivery" as const,
          payment_status: "unpaid" as const,
          created_at: new Date("2026-10-15T08:15:00Z"),
          items: [{ product: earrings, quantity: 2 }],
          history: [
            {
              status: "new" as const,
              changed_at: new Date("2026-10-15T08:15:00Z"),
              staffId: null,
            },
            {
              status: "confirmed" as const,
              changed_at: new Date("2026-10-15T09:00:00Z"),
              staffId: owner.id,
            },
            {
              status: "out_for_delivery" as const,
              changed_at: new Date("2026-10-16T07:30:00Z"),
              staffId: staffMember.id,
            },
          ],
        },
        {
          order_number: "AH-2026-004",
          customer_name: "جاد خوري",
          customer_phone: "+96179123456",
          customer_city: "بيروت",
          customer_street_address: "الأشرفية، شارع الاستقلال، بناية 3",
          deliveryAreaId: beirut.id,
          deliveryFee: 3.5,
          status: "delivered" as const,
          payment_status: "paid" as const,
          created_at: new Date("2026-10-16T14:00:00Z"),
          items: [
            { product: necklace, quantity: 1 },
            { product: ring, quantity: 1 },
          ],
          history: [
            {
              status: "new" as const,
              changed_at: new Date("2026-10-16T14:00:00Z"),
              staffId: null,
            },
            {
              status: "confirmed" as const,
              changed_at: new Date("2026-10-16T14:20:00Z"),
              staffId: owner.id,
            },
            {
              status: "out_for_delivery" as const,
              changed_at: new Date("2026-10-17T08:00:00Z"),
              staffId: staffMember.id,
            },
            {
              status: "delivered" as const,
              changed_at: new Date("2026-10-17T12:45:00Z"),
              staffId: staffMember.id,
            },
          ],
        },
        {
          order_number: "AH-2026-005",
          customer_name: "ميرا يوسف",
          customer_phone: "+96170111222",
          customer_city: "صيدا",
          customer_street_address: "الوسط التجاري، شارع السوق، بناية 6",
          deliveryAreaId: saida.id,
          deliveryFee: 5,
          status: "delivered" as const,
          payment_status: "unpaid" as const,
          created_at: new Date("2026-10-18T10:10:00Z"),
          items: [{ product: polishingCloth, quantity: 2 }],
          history: [
            {
              status: "new" as const,
              changed_at: new Date("2026-10-18T10:10:00Z"),
              staffId: null,
            },
            {
              status: "confirmed" as const,
              changed_at: new Date("2026-10-18T10:30:00Z"),
              staffId: owner.id,
            },
            {
              status: "out_for_delivery" as const,
              changed_at: new Date("2026-10-19T08:00:00Z"),
              staffId: staffMember.id,
            },
            {
              status: "delivered" as const,
              changed_at: new Date("2026-10-19T11:20:00Z"),
              staffId: staffMember.id,
            },
          ],
        },
        {
          order_number: "AH-2026-006",
          customer_name: "رامي ناصر",
          customer_phone: "+96176111222",
          customer_city: "طرابلس",
          customer_street_address: "شارع عزمي، بناية 15",
          deliveryAreaId: tripoli.id,
          deliveryFee: 6.5,
          status: "cancelled" as const,
          payment_status: "unpaid" as const,
          created_at: new Date("2026-10-19T16:40:00Z"),
          items: [{ product: necklace, quantity: 1 }],
          history: [
            {
              status: "new" as const,
              changed_at: new Date("2026-10-19T16:40:00Z"),
              staffId: null,
            },
            {
              status: "cancelled" as const,
              changed_at: new Date("2026-10-19T17:05:00Z"),
              staffId: owner.id,
            },
          ],
        },
      ];

      for (const order of orders) {
        const subtotal = order.items.reduce(
          (sum, item) => sum + Number(item.product.price_usd) * item.quantity,
          0,
        );

        await tx.order.create({
          data: {
            order_number: order.order_number,
            customer_name: order.customer_name,
            customer_phone: order.customer_phone,
            customer_city: order.customer_city,
            customer_street_address: order.customer_street_address,
            delivery_area_id: order.deliveryAreaId,
            delivery_fee_usd: order.deliveryFee,
            subtotal_usd: subtotal,
            total_usd: subtotal + order.deliveryFee,
            status: order.status,
            payment_status: order.payment_status,
            created_at: order.created_at,
            OrderItems: {
              create: order.items.map(({ product, quantity }) => ({
                product_id: product.id,
                product_name: product.name_ar,
                quantity,
                unit_price_usd: product.price_usd,
              })),
            },
            orderStatusHistories: {
              create: order.history.map(({ status, changed_at, staffId }) => ({
                status,
                changed_at,
                changed_by_staff_id: staffId,
              })),
            },
          },
        });
      }

      console.log(
        `Seeded ${orders.length} orders, 7 products, 4 categories, 4 delivery areas, and 3 staff accounts.`,
      );
    },
    { timeout: 20_000 },
  );
}

main()
  .catch((error: unknown) => {
    console.error("Failed to seed the database:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
