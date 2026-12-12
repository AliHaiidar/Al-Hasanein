/**
 * Creates the first Owner account. There is no sign-up, so this is the only way in.
 *
 *   $env:OWNER_EMAIL="owner@example.com"; $env:OWNER_PASSWORD="..."; npm run create-owner
 *
 * - Refuses if an owner already exists or the email is taken. Never deletes anything,
 *   so it is safe to run against production.
 * - The password is never printed or logged.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { hashPassword } from "@/lib/passwords";
import { normaliseEmail } from "@/domain/email";
import { PASSWORD_MAX_BYTES, PASSWORD_MIN_LENGTH, passwordFitsBcrypt } from "@/domain/staffRules";

async function main(): Promise<void> {
  const email = normaliseEmail(process.env.OWNER_EMAIL ?? "");
  const password = process.env.OWNER_PASSWORD ?? "";

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 150) {
    fail("OWNER_EMAIL is missing or not a valid email (max 150 characters).");
  }
  if (password.length < PASSWORD_MIN_LENGTH || !passwordFitsBcrypt(password)) {
    fail(`OWNER_PASSWORD must be ${PASSWORD_MIN_LENGTH} to ${PASSWORD_MAX_BYTES} characters (bytes).`);
  }

  const url = process.env.DATABASE_URL;
  if (!url) fail("DATABASE_URL is not set.");
  console.log(`Database: ${new URL(url).host}`);

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  try {
    if ((await prisma.staff.count({ where: { role: "owner" } })) > 0) {
      fail("An owner account already exists. Nothing was changed.");
    }
    if (await prisma.staff.findUnique({ where: { email }, select: { id: true } })) {
      fail("A staff account with this email already exists. Nothing was changed.");
    }

    const owner = await prisma.staff.create({
      data: { email, password_hash: await hashPassword(password), role: "owner" },
      select: { id: true, email: true },
    });
    console.log(`Owner created: ${owner.email} (${owner.id})`);
  } finally {
    await prisma.$disconnect();
  }
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
