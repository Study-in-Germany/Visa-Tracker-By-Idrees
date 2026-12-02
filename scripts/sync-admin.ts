import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { passwordProblem } from "../lib/password";

/**
 * Keeps the admin account in step with SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD.
 * Runs during the build: creates the admin if missing, or resets its password when it differs.
 * It also guarantees the platform has a SUPER_ADMIN: when none exists, the oldest active administrator
 * is promoted so account management is never unreachable. Never fails the build.
 */
async function main() {
  // Preview/development builds must never rewrite the production admin account.
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") {
    console.log(`sync-admin: skipped (VERCEL_ENV=${process.env.VERCEL_ENV}).`);
    return;
  }
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;

  const prisma = new PrismaClient();
  try {
    if (email && password) {
      const problem = passwordProblem(password, email);
      if (problem) console.warn(`sync-admin: warning, password ${problem}.`);
      const user = await prisma.adminUser.findUnique({ where: { email } });
      if (user && (await bcrypt.compare(password, user.passwordHash))) {
        console.log(`sync-admin: ${email} already up to date.`);
      } else {
        const passwordHash = await bcrypt.hash(password, 12);
        if (user) await prisma.adminUser.update({ where: { email }, data: { passwordHash } });
        else
          await prisma.adminUser.create({
            data: { email, passwordHash, role: "SUPER_ADMIN", emailVerifiedAt: new Date() },
          });
        console.log(`sync-admin: ${user ? "password reset for" : "created"} ${email}.`);
      }
    } else {
      console.log("sync-admin: SEED_ADMIN_EMAIL/SEED_ADMIN_PASSWORD not set, skipping credential sync.");
    }

    const supers = await prisma.adminUser.count({ where: { role: "SUPER_ADMIN", disabledAt: null } });
    if (supers === 0) {
      const oldest = await prisma.adminUser.findFirst({
        where: { disabledAt: null },
        orderBy: { createdAt: "asc" },
        select: { id: true, email: true },
      });
      if (oldest) {
        await prisma.adminUser.update({ where: { id: oldest.id }, data: { role: "SUPER_ADMIN" } });
        console.log(`sync-admin: promoted ${oldest.email} to SUPER_ADMIN (none existed).`);
      }
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => console.error("sync-admin failed:", e.message || e));
