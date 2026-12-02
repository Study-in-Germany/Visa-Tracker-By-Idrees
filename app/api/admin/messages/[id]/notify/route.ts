import { NextRequest } from "next/server";
import { privateJson } from "@/lib/security/cache-policy";
import { limitOr429 } from "@/lib/rate-limit";
import { audit, guardAdmin } from "@/lib/german/admin";
import { notifyAdminOfContact } from "@/lib/contact/service";

type Ctx = { params: { id: string } };

/** Retries the email notification for a stored inquiry (used when the first attempt failed or was skipped). */
export async function POST(req: NextRequest, { params }: Ctx) {
  const guard = await guardAdmin(req);
  if (!guard.ok) return guard.response;
  const limited = await limitOr429(`contact-notify:${guard.session.adminUserId}`, 30, 60 * 60_000, "Too many retries. Please wait a little.");
  if (limited) return limited;

  try {
    const notifyStatus = await notifyAdminOfContact(params.id);
    await audit(req, guard.session.adminUserId, "CONTACT_MESSAGE_NOTIFY_RETRY", params.id, { notifyStatus });
    return privateJson({ notifyStatus });
  } catch (e) {
    if (e instanceof Error && e.message === "Message not found.") return privateJson({ error: e.message }, { status: 404 });
    throw e;
  }
}
