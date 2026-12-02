import { NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { emailIdentityWhere } from "@/lib/identity/lookup";
import { TEAM_PUBLIC_ID } from "@/lib/listings";
import { rateLimitPersistent } from "@/lib/rate-limit";
import { otpRequestSchema } from "@/lib/validations";
import { invalidateOtpById, issueOtp, normalizeOtpEmail } from "@/lib/otp";
import { getRequestIp, getRequestUserAgent, logAuthEvent } from "@/lib/auth/audit-log";
import {
  isSmtpConfigured,
  loginOtpEmail,
  recoveryOtpEmail,
  sendMailWithRetry,
} from "@/lib/email";
import { privateJson } from "@/lib/security/cache-policy";

// Recovery keeps a generic response; LOGIN returns explicit states (product decision: clarity over enumeration protection).
const GENERIC_OK = {
  ok: true,
  message: "If an eligible account matches your details, a 6-digit verification code has been sent to its registered email address.",
};
const NO_MATCH_MESSAGE = "No matching applicant found. Please enter the correct email address or applicant ID.";

export async function POST(req: NextRequest) {
  const ip = getRequestIp(req);
  const userAgent = getRequestUserAgent(req);

  const ipLimit = await rateLimitPersistent(`otp-req-ip:${ip}`, 12, 10 * 60_000);
  if (!ipLimit.ok) {
    await logAuthEvent({
      eventType: "OTP_RATE_LIMITED",
      actorType: "GUEST",
      ip,
      userAgent,
      metadata: { scope: "ip" },
    });
    return privateJson(
      { error: "Too many verification requests. Please wait a few minutes before trying again." },
      { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSeconds ?? 60) } }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = otpRequestSchema.safeParse(body);
  if (!parsed.success) {
    return privateJson(
      { error: parsed.error.issues[0]?.message || "Invalid input" },
      { status: 400 }
    );
  }

  const raw = parsed.data.identifier.trim();
  if (raw.includes("@") && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(raw)) {
    return privateJson({ error: "Enter a valid email address, e.g. you@example.com." }, { status: 400 });
  }
  const normalized = normalizeOtpEmail(raw);
  const purpose = parsed.data.purpose;

  if (process.env.NODE_ENV === "production" && !raw.includes("@") && raw.toUpperCase().startsWith("DEMO-")) {
    return purpose === "LOGIN"
      ? privateJson({ ok: false, code: "NO_MATCH", error: NO_MATCH_MESSAGE }, { status: 404 })
      : privateJson(GENERIC_OK);
  }

  const idLimit = await rateLimitPersistent(`otp-req-id:${purpose}:${normalized}`, 6, 15 * 60_000);
  if (!idLimit.ok) {
    await logAuthEvent({
      eventType: "OTP_RATE_LIMITED",
      actorType: "GUEST",
      ip,
      userAgent,
      metadata: { scope: "identifier", purpose },
    });
    return privateJson(
      { error: "Too many requests for this account. Please wait a few minutes before trying again." },
      { status: 429, headers: { "Retry-After": String(idLimit.retryAfterSeconds ?? 60) } }
    );
  }

  if (!isSmtpConfigured()) {
    return privateJson(
      { error: "Email verification is temporarily unavailable. Use your Tracking ID and access code instead." },
      { status: 503 }
    );
  }

  // Resolve either by email or by exact uppercase publicId (excluding TEAM_PUBLIC_ID). Disabled accounts are
  // selected (not filtered) so "ineligible" can be told apart from "not found".
  const isEmail = raw.includes("@");
  const matches = isEmail
    ? await prisma.applicant.findMany({
        where: {
          publicId: { not: TEAM_PUBLIC_ID },
          ...emailIdentityWhere(normalized),
        },
        select: { id: true, email: true, disabledAt: true },
        take: 10,
      })
    : await prisma.applicant.findMany({
        where: {
          publicId: raw.toUpperCase(),
          NOT: { publicId: TEAM_PUBLIC_ID },
        },
        select: { id: true, email: true, disabledAt: true },
        take: 1,
      });

  const eligible = matches.filter((m) => !m.disabledAt);
  const target = eligible.find((m) => !!m.email?.trim());
  if (!target || !target.email) {
    const ineligible = matches.length > 0;
    await logAuthEvent({
      eventType: "OTP_REQUESTED_NO_MATCH",
      actorType: "GUEST",
      ip,
      userAgent,
      metadata: { purpose, ineligible },
    });
    if (purpose !== "LOGIN") return privateJson(GENERIC_OK);

    // Progressive abuse control: repeated misses from one IP lock out faster than normal requests.
    const missLimit = await rateLimitPersistent(`otp-miss-ip:${ip}`, 6, 15 * 60_000);
    if (!missLimit.ok) {
      return privateJson(
        { ok: false, code: "RATE_LIMITED", error: "Too many unmatched attempts. Please wait a few minutes before trying again." },
        { status: 429, headers: { "Retry-After": String(missLimit.retryAfterSeconds ?? 60) } }
      );
    }
    if (ineligible) {
      return privateJson(
        {
          ok: false,
          code: "INELIGIBLE",
          error: "This entry can't sign in with an email code. Use your Tracking ID and access code, or contact support.",
        },
        { status: 422 }
      );
    }
    return privateJson({ ok: false, code: "NO_MATCH", error: NO_MATCH_MESSAGE }, { status: 404 });
  }

  const resolvedEmail = normalizeOtpEmail(target.email);
  const issued = await issueOtp({
    email: resolvedEmail,
    purpose,
    applicantId: eligible.length === 1 ? target.id : null,
    requestIp: ip,
  });

  if (!issued.ok) {
    if (issued.reason === "COOLDOWN") {
      return privateJson(
        {
          error: `Please wait ${issued.retryAfterSeconds}s before requesting another code.`,
          retryAfterSeconds: issued.retryAfterSeconds,
        },
        { status: 429, headers: { "Retry-After": String(issued.retryAfterSeconds ?? 60) } }
      );
    }
    return privateJson(
      { error: "Too many verification code requests. Please wait 15 minutes before trying again." },
      { status: 429 }
    );
  }

  const template =
    purpose === "RECOVERY"
      ? recoveryOtpEmail({ code: issued.code, expiresMinutes: 5 })
      : loginOtpEmail({ code: issued.code, expiresMinutes: 5 });

  // Send OTP directly over TLS SMTP without persisting plaintext OTPs in EmailJob
  try {
    const sent = await sendMailWithRetry({
      to: resolvedEmail,
      subject: template.subject,
      html: template.html,
      text: template.text,
    });
    if (!sent.messageId || sent.accepted.length === 0 || sent.rejected.length > 0) {
      throw new Error("SMTP provider did not accept the recipient.");
    }
    await logAuthEvent({
      eventType: purpose === "RECOVERY" ? "RECOVERY_OTP_SENT" : "LOGIN_OTP_SENT",
      actorType: "APPLICANT",
      actorId: eligible.length === 1 ? target.id : null,
      ip,
      userAgent,
      metadata: { purpose, matchCount: eligible.length },
    });
  } catch (err) {
    // Invalidate the challenge immediately if delivery fails so an undelivered OTP cannot linger
    await invalidateOtpById(issued.otpId);
    console.error("[otp] immediate SMTP delivery failed:", err instanceof Error ? err.message : "unknown");
    await logAuthEvent({
      eventType: "OTP_DELIVERY_FAILED",
      actorType: "SYSTEM",
      actorId: eligible.length === 1 ? target.id : null,
      ip,
      userAgent,
      metadata: { purpose },
    });
    // Delivery failures are a service fault, not an account-state signal: tell the user so they can retry
    // or use their access code instead of waiting for a code that will never arrive.
    return privateJson(
      { ok: false, code: "SEND_FAILED", error: "We couldn't send your verification code. Please try again." },
      { status: 503 }
    );
  }

  return privateJson({ ok: true, sent: true, message: "Verification code sent. Please check your email." });
}
