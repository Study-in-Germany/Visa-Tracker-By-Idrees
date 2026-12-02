import { z } from "zod";
import { prisma } from "@/lib/db";
import { run, ok, readJson, fail } from "@/lib/broadcast/http";
import { audit } from "@/lib/broadcast/config";
import { normalizeEmail } from "@/lib/broadcast/recipients";
import { smtpAccountDomain } from "@/lib/broadcast/transport";

export const dynamic = "force-dynamic";

export async function GET() {
  return run(async () => {
    const items = await prisma.emailSenderIdentity.findMany({ orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] });
    return ok({ items, smtpDomain: smtpAccountDomain(), allowedDomains: allowedDomains() });
  });
}

function allowedDomains(): string[] {
  const set = new Set((process.env.BROADCAST_ALLOWED_SENDER_DOMAINS || "").split(/[\s,;]+/).map((d) => d.toLowerCase()).filter(Boolean));
  const smtp = smtpAccountDomain();
  if (smtp) set.add(smtp);
  return [...set];
}

const schema = z.object({ label: z.string().trim().min(1).max(60), fromName: z.string().trim().min(1).max(80), fromEmail: z.string().max(254), replyTo: z.string().max(254).nullable().optional() });

/** Sender identities can only use domains the SMTP account is entitled to send as, so From addresses can not be spoofed. */
export async function POST(req: Request) {
  return run(async (session) => {
    const body = schema.parse(await readJson(req));
    const fromEmail = normalizeEmail(body.fromEmail);
    if (!fromEmail) return fail("Enter a valid sender email address.");
    const replyTo = body.replyTo ? normalizeEmail(body.replyTo) : "";
    if (body.replyTo && !replyTo) return fail("Reply-to is not a valid email address.");
    if (/[\r\n]/.test(body.fromName)) return fail("Sender name contains invalid characters.");
    const domain = fromEmail.split("@")[1];
    const allowed = allowedDomains();
    if (!allowed.includes(domain)) return fail(`${domain} is not an approved sender domain. Approved: ${allowed.join(", ") || "none configured (set BROADCAST_ALLOWED_SENDER_DOMAINS)"}.`, 403);
    const exists = await prisma.emailSenderIdentity.findUnique({ where: { fromEmail } });
    if (exists) return fail("This sender already exists.", 409);
    const first = (await prisma.emailSenderIdentity.count()) === 0;
    const s = await prisma.emailSenderIdentity.create({ data: { label: body.label, fromName: body.fromName, fromEmail, replyTo: replyTo || null, isDefault: first } });
    await audit(session.adminUserId, "sender.create", "sender", s.id, { domain });
    return ok({ id: s.id });
  });
}
