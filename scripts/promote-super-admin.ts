import { PrismaClient } from "@prisma/client";

/** Usage: npm run admin:promote -- someone@example.com   (grants SUPER_ADMIN to an existing, active administrator) */
async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email) {
    console.error("Usage: npm run admin:promote -- <email>");
    process.exit(1);
  }
  const prisma = new PrismaClient();
  try {
    const user = await prisma.adminUser.findFirst({ where: { email: { equals: email, mode: "insensitive" } } });
    if (!user || user.disabledAt) {
      console.error("No active administrator with that email.");
      process.exit(1);
    }
    await prisma.adminUser.update({ where: { id: user.id }, data: { role: "SUPER_ADMIN", permissions: [] } });
    await prisma.authSession.updateMany({
      where: { adminUserId: user.id, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: "ROLE_CHANGED" },
    });
    console.log(`${user.email} is now SUPER_ADMIN (existing sessions were signed out).`);
  } finally {
    await prisma.$disconnect();
  }
}

main();
