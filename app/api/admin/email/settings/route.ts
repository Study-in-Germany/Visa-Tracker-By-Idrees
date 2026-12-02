import { prisma } from "@/lib/db";
import { run, ok, readJson } from "@/lib/broadcast/http";
import { audit, defaultLimits, getLimits, pickLimits } from "@/lib/broadcast/config";
import { getTransport } from "@/lib/broadcast/transport";
import { objectStorageConfigured, privateBucketConfigured, usingLocalStorage } from "@/lib/broadcast/objects";

export const dynamic = "force-dynamic";

export async function GET() {
  return run(async () => {
    const t = getTransport();
    return ok({
      limits: await getLimits(),
      defaults: defaultLimits(),
      status: {
        transport: t.name,
        smtpConfigured: t.isConfigured(),
        objectStorage: objectStorageConfigured() ? "s3" : usingLocalStorage() ? "local-dev" : "missing",
        privateBucket: privateBucketConfigured(),
        cronSecretSet: (process.env.CRON_SECRET || "").length >= 16,
        dkimSelector: process.env.BROADCAST_DKIM_SELECTOR || null,
        siteUrl: process.env.SITE_URL || null,
      },
    });
  });
}

/** Limits and tracking are stored in the database. Credentials are environment-only and never readable or writable from here. */
export async function PUT(req: Request) {
  return run(async (session) => {
    const body = await readJson(req);
    const limits = pickLimits(body?.limits ?? {});
    await prisma.emailSetting.upsert({ where: { key: "limits" }, create: { key: "limits", value: limits as any }, update: { value: limits as any } });
    await audit(session.adminUserId, "settings.update", "settings", "limits", limits as Record<string, unknown>);
    return ok({ limits: await getLimits() });
  });
}

export async function POST() {
  return run(async () => {
    const t = getTransport();
    return ok({ smtp: await t.verify() });
  });
}
