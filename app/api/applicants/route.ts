import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { submitApplicantSchema } from "@/lib/validations";
import { getSession } from "@/lib/auth";
import { deriveInitialVisaStatus, generateAccessCode } from "@/lib/ids";
import { createApplicantWithTrackingId, SubmissionReplayError } from "@/lib/create-applicant";
import { EmailAlreadyRegisteredError } from "@/lib/identity/email";
import bcrypt from "bcryptjs";
import { waitingListWhere } from "@/lib/period";
import { TEAM_PUBLIC_ID } from "@/lib/listings";
import { VISA_STATUS_LABELS, CONSULATES } from "@/lib/constants";
import { notifyApplicantSubmission } from "@/lib/email";
import { limitOr429, rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/security/client-ip";
import { logger } from "@/lib/logger";
import { invalidateForecastCache } from "@/lib/forecasting/forecast-service";

const DATE_FIELDS = ["waitingListDate", "submissionInviteDate", "documentSubmissionDate", "correctionRequestDate", "correctionSubmittedDate", "appointmentDate", "interviewDate", "decisionDate"] as const;

// Accepts 2026-03-05, 05/03/2026 and 05-03-2026 (day first). Returns the UTC day range, or null.
function parseDayRange(q: string): { gte: Date; lt: Date } | null {
  let y: number, m: number, d: number;
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(q);
  if (match) { y = +match[1]; m = +match[2]; d = +match[3]; }
  else if ((match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(q))) { d = +match[1]; m = +match[2]; y = +match[3]; }
  else return null;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const start = new Date(Date.UTC(y, m - 1, d));
  return { gte: start, lt: new Date(start.getTime() + 86400000) };
}

const SORTABLE = new Set(["publicId", "university", "intake", "consulate", "waitingListDate", "documentSubmissionDate", "appointmentDate", "visaStatus", "createdAt"]);

// GET /api/applicants — public dashboard data (approved only, unless admin)
export async function GET(req: NextRequest) {
  // Public, DB-backed search: generous per-instance throttle to blunt scraping / scan abuse.
  if (!rateLimit(`applicants-list:${getClientIp(req)}`, 120, 60_000)) {
    return tooManyRequests("Too many requests. Please slow down.", 60);
  }
  const session = await getSession();
  const { searchParams } = new URL(req.url);

  const university = searchParams.get("university")?.trim().slice(0, 120) || undefined;
  const visaStatus = searchParams.get("visaStatus") || undefined;
  const consulate = searchParams.get("consulate") || undefined;
  const intake = searchParams.get("intake")?.trim().slice(0, 40) || undefined; // "Winter", "Summer 2026", …
  const q = searchParams.get("q")?.trim().slice(0, 100) || undefined;
  const approvalParam = searchParams.get("approval") || undefined;
  const month = searchParams.get("month")?.slice(0, 7) || undefined; // format: YYYY-MM, filters by waiting-list join month
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  const page = Math.max(1, parseInt(searchParams.get("page") || "", 10) || 0);
  const pageSize = Math.min(100, Math.max(1, parseInt(searchParams.get("pageSize") || "", 10) || 25));
  const sortParam = searchParams.get("sort") || "";
  const dir = searchParams.get("dir") === "desc" ? "desc" : "asc";

  const bad = (field: string) => NextResponse.json({ error: `Invalid ${field} filter` }, { status: 400 });
  if (visaStatus && !(visaStatus in VISA_STATUS_LABELS)) return bad("visaStatus");
  if (consulate && !CONSULATES.includes(consulate)) return bad("consulate");
  if (approvalParam && !["PENDING_REVIEW", "APPROVED", "REJECTED"].includes(approvalParam)) return bad("approval");

  const where: any = { publicId: { not: TEAM_PUBLIC_ID } };

  if (session) {
    if (approvalParam) where.approval = approvalParam;
  } else {
    where.approval = "APPROVED";
  }

  if (university) where.university = { contains: university, mode: "insensitive" };
  if (consulate) where.consulate = consulate;
  if (intake) where.intake = { contains: intake, mode: "insensitive" };
  if (visaStatus) where.visaStatus = visaStatus;
  if (month) {
    const [yearStr, monthStr] = month.split("-");
    const year = parseInt(yearStr, 10);
    const monthIdx = parseInt(monthStr, 10) - 1;
    if (!isNaN(year) && !isNaN(monthIdx)) {
      const start = new Date(Date.UTC(year, monthIdx, 1));
      const end = new Date(Date.UTC(year, monthIdx + 1, 1));
      where.waitingListDate = { gte: start, lt: end };
    }
  }
  const range = waitingListWhere(from, to);
  if (range) where.waitingListDate = { ...(where.waitingListDate || {}), ...range };
  if (q) {
    const ci = { contains: q, mode: "insensitive" as const };
    const statuses = Object.entries(VISA_STATUS_LABELS)
      .filter(([k, label]) => label.toLowerCase().includes(q.toLowerCase()) || k.toLowerCase().includes(q.toLowerCase().replace(/\s+/g, "_")))
      .map(([k]) => k);
    const day = parseDayRange(q.trim());
    where.OR = [
      { publicId: ci },
      { university: ci },
      { program: ci },
      { consulate: ci },
      { intake: ci },
      ...(statuses.length ? [{ visaStatus: { in: statuses as any } }] : []),
      ...(day ? DATE_FIELDS.map((f) => ({ [f]: day })) : []),
      ...(session ? [{ name: ci }, { city: ci }] : []),
    ];
  }

  const orderBy: any[] = SORTABLE.has(sortParam)
    ? [{ [sortParam]: dir }, { createdAt: "asc" }]
    : [{ waitingListDate: "asc" }, { createdAt: "asc" }];

  const [total, applicants] = await Promise.all([
    prisma.applicant.count({ where }),
    prisma.applicant.findMany({
      where,
      orderBy,
      ...(page ? { skip: (page - 1) * pageSize, take: pageSize } : {}),
      select: {
        id: true,
        publicId: true,
        name: true,
        university: true,
        program: true,
        intake: true,
        consulate: true,
        waitingListDate: true,
        submissionInviteDate: true,
        documentSubmissionDate: true,
        correctionRequestDate: true,
        correctionSubmittedDate: true,
        appointmentDate: true,
        interviewDate: true,
        decisionDate: true,
        visaStatus: true,
        approval: true,
        isAnonymous: true,
        createdAt: true,
      },
    }),
  ]);

  // Applicants who chose to stay anonymous keep their name hidden on the public view.
  const display = applicants.map((a) => ({
    ...a,
    name: !session && a.isAnonymous ? null : a.name,
  }));

  return NextResponse.json({
    applicants: display,
    count: total,
    page: page || 1,
    pageSize: page ? pageSize : total,
    pageCount: page ? Math.max(1, Math.ceil(total / pageSize)) : 1,
  });
}

// POST /api/applicants — student self-submission. Valid entries are active immediately (approval=APPROVED);
// admins keep moderation control (edit, suspend via REJECTED, delete).
// Returns the new public tracking ID + a private access code (shown once)
// so the applicant can log in later to manage their own entry.
//
// Duplicate safety is enforced by the database (UNIQUE emailKey, UNIQUE submissionKey) inside
// createApplicantWithTrackingId, not by checks here, so concurrent requests and multiple instances are safe.
const IDEMPOTENCY_KEY = /^[A-Za-z0-9_-]{16,80}$/;

function replayResponse(entry: { id: string; publicId: string; email: string | null }) {
  return NextResponse.json(
    {
      id: entry.id,
      publicId: entry.publicId,
      duplicate: true,
      emailConfirmationSent: false,
      message: entry.email
        ? "Your entry was already recorded. Sign in with the one-time code sent to your email to open it."
        : "Your entry was already recorded under this Tracking ID.",
    },
    { status: 200, headers: { "Cache-Control": "private, no-store" } }
  );
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rawKey = req.headers.get("idempotency-key")?.trim() ?? "";
  const submissionKey = IDEMPOTENCY_KEY.test(rawKey) ? rawKey : null;

  // Shared across instances (Postgres-backed) so a burst can't be spread over serverless workers.
  const limited = await limitOr429(`submit-applicant-ip:${ip}`, 10, 10 * 60_000, "Too many submissions from your network. Please wait a few minutes.");
  if (limited) return limited;

  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });

  const parsed = submitApplicantSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }
  const data = parsed.data;

  // Retry of a submission that already succeeded (lost response, double tap, second tab): same entry, no secrets.
  if (submissionKey) {
    const prior = await prisma.applicant.findUnique({ where: { submissionKey }, select: { id: true, publicId: true, email: true } });
    if (prior) return replayResponse(prior);
  }

  const initialStatus = deriveInitialVisaStatus(data);
  const accessCode = generateAccessCode();
  const accessCodeHash = await bcrypt.hash(accessCode, 12);

  let applicant;
  try {
    applicant = await createApplicantWithTrackingId({
      accessCodeHash,
      name: data.name,
      email: data.email || null,
      submissionKey,
      gender: (data.gender as any) || null,
      city: data.city || null,
      province: data.province || null,
      university: data.university || null,
      program: data.program || null,
      intake: data.intake || null,
      visaType: data.visaType || null,
      consulate: data.consulate,
      waitingListCategory: data.waitingListCategory || null,
      sourceOfInformation: data.sourceOfInformation || null,
      additionalDocuments: data.additionalDocuments || null,
      waitingListDate: data.waitingListDate ? new Date(data.waitingListDate) : null,
      submissionInviteDate: data.submissionInviteDate ? new Date(data.submissionInviteDate) : null,
      documentSubmissionDate: data.documentSubmissionDate ? new Date(data.documentSubmissionDate) : null,
      correctionRequestDate: data.correctionRequestDate ? new Date(data.correctionRequestDate) : null,
      correctionSubmittedDate: data.correctionSubmittedDate ? new Date(data.correctionSubmittedDate) : null,
      appointmentDate: data.appointmentDate ? new Date(data.appointmentDate) : null,
      interviewDate: data.interviewDate ? new Date(data.interviewDate) : null,
      decisionDate: data.decisionDate ? new Date(data.decisionDate) : null,
      isAnonymous: data.isAnonymous ?? false,
      approval: "APPROVED",
      visaStatus: initialStatus,
      history: {
        create: [{ visaStatus: initialStatus, note: "Entry submitted by applicant" }],
      },
    });
  } catch (err) {
    // A parallel twin of this very request may have won (the loser can trip either unique index first).
    if ((err instanceof SubmissionReplayError || err instanceof EmailAlreadyRegisteredError) && submissionKey) {
      const prior = await prisma.applicant.findUnique({ where: { submissionKey }, select: { id: true, publicId: true, email: true } });
      if (prior) return replayResponse(prior);
    }
    if (err instanceof EmailAlreadyRegisteredError) {
      // Deliberately reveals nothing about the existing entry (no Tracking ID, name, embassy or university).
      return NextResponse.json(
        {
          code: "EMAIL_ALREADY_REGISTERED",
          error: "This email address is already registered. Sign in with a one-time code sent to it to open your existing entry instead of submitting again.",
        },
        { status: 409, headers: { "Cache-Control": "private, no-store" } }
      );
    }
    logger.error("applicant.submit_failed", err);
    return NextResponse.json({ error: "We could not save your entry right now. Please try again in a moment." }, { status: 500 });
  }

  let emailConfirmationSent = false;
  if (applicant.email) {
    const res = await notifyApplicantSubmission({
      id: applicant.id,
      publicId: applicant.publicId,
      name: applicant.name,
      email: applicant.email,
      consulate: applicant.consulate,
    });
    emailConfirmationSent = res.delivered;
  }

  invalidateForecastCache();
  revalidatePath("/admin");
  revalidatePath("/admin/applicants");
  revalidatePath("/tracker");
  revalidatePath("/overview");

  return NextResponse.json(
    {
      id: applicant.id,
      applicant: (({ accessCodeHash: _hash, unsubscribeToken: _unsub, sessionVersion: _sv, emailKey: _ek, submissionKey: _sk, disabledAt: _da, ...safe }) => safe)(applicant),
      publicId: applicant.publicId,
      accessCode,
      emailConfirmationSent,
      message:
        "Save your Tracking ID and Access Code — you'll need both to log in and manage this entry later. They will not be shown again.",
    },
    { status: 201 }
  );
}
