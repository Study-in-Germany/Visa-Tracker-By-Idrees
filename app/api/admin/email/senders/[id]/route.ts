import { z } from "zod";
import { prisma } from "@/lib/db";
import { run, ok, readJson, fail } from "@/lib/broadcast/http";
import { audit } from "@/lib/broadcast/config";
import { checkSenderDns } from "@/lib/broadcast/dns";
import { getTransport } from "@/lib/broadcast/transport";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const schema = z.object({
  action: z.enum(["check", "verify", "unverify", "default", "disable", "enable"]),
});

/**
 * check:  read-only DNS lookup (SPF, DMARC, optional DKIM selector) plus an SMTP login test.
 * verify: marks the identity usable. Requires SMTP to authenticate and SPF + DMARC to exist, so an unauthenticated domain can not be used for bulk mail.
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  return run(async (session) => {
    const { action } = schema.parse(await readJson(req));
    const s = await prisma.emailSenderIdentity.findUnique({ where: { id: params.id } });
    if (!s) return fail("Sender not found.", 404);
    if (action === "check" || action === "verify") {
      const [dns, smtp] = await Promise.all([checkSenderDns(s.fromEmail), getTransport().verify()]);
      if (action === "check") return ok({ dns, smtp });
      if (!smtp.ok) return fail(`SMTP login failed: ${smtp.error}`, 422);
      if (!dns.spf.found || !dns.dmarc.found) return fail(`Add ${!dns.spf.found ? "an SPF" : "a DMARC"} record for ${dns.domain} first. See EMAIL_BROADCAST_SETUP.md.`, 422);
      await prisma.emailSenderIdentity.update({ where: { id: s.id }, data: { verifiedAt: new Date() } });
      await audit(session.adminUserId, "sender.verify", "sender", s.id, { dkim: dns.dkim.found });
      return ok({ ok: true, dns });
    }
    if (action === "unverify") await prisma.emailSenderIdentity.update({ where: { id: s.id }, data: { verifiedAt: null } });
    if (action === "default") await prisma.$transaction([prisma.emailSenderIdentity.updateMany({ data: { isDefault: false } }), prisma.emailSenderIdentity.update({ where: { id: s.id }, data: { isDefault: true } })]);
    if (action === "disable") await prisma.emailSenderIdentity.update({ where: { id: s.id }, data: { active: false, isDefault: false } });
    if (action === "enable") await prisma.emailSenderIdentity.update({ where: { id: s.id }, data: { active: true } });
    await audit(session.adminUserId, `sender.${action}`, "sender", s.id);
    return ok({ ok: true });
  });
}
