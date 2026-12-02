import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getAdminSession, getApplicantSession } from "@/lib/auth/authorization";

export const dynamic = "force-dynamic";

const FORMATS: Record<string, string> = {
  "application/pdf": "PDF document", "application/msword": "Word document", "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "Word document (.docx)",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "Excel spreadsheet", "application/vnd.openxmlformats-officedocument.presentationml.presentation": "PowerPoint presentation",
  "application/zip": "ZIP archive", "text/plain": "Text file", "text/markdown": "Markdown file", "text/csv": "CSV file",
};
const fmtBytes = (n: number) => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(2)} MB`);

async function load(slug: string) {
  return prisma.emailResource.findUnique({ where: { slug: slug.slice(0, 120) } });
}

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const r = await load(params.slug);
  if (!r) return { title: "Resource not found" };
  return { title: r.title, description: r.description || undefined, robots: { index: false } };
}

/** Dedicated landing page for a resource. Emails link here; the download starts only when the visitor presses the button. */
export default async function ResourcePage({ params }: { params: { slug: string } }) {
  const r = await load(params.slug);
  if (!r) notFound();
  const restricted = r.visibility === "RESTRICTED";
  const signedIn = restricted ? !!(await getApplicantSession({ touch: false })) || !!(await getAdminSession({ touch: false })) : true;
  const ext = r.originalName.split(".").pop()?.toUpperCase();
  const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(r.updatedAt);

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:py-12">
      <article className="rounded-2xl border border-line bg-paper-raised p-5 sm:p-8">
        <div className="flex flex-col gap-5 sm:flex-row">
          <div className="mx-auto w-40 shrink-0 sm:mx-0">
            {r.thumbnailUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={r.thumbnailUrl} alt={`Preview of ${r.title}`} className="aspect-[3/4] w-full rounded-lg border border-line bg-paper-sunk object-contain" />
            ) : (
              <div className="grid aspect-[3/4] w-full place-items-center rounded-lg border border-line bg-paper-sunk" aria-hidden="true">
                <span className="rounded-md bg-ink-800 px-2 py-1 text-sm font-bold text-paper-raised">{ext || "FILE"}</span>
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            {r.category && <p className="text-[11px] font-semibold uppercase tracking-wider text-mute">{r.category}</p>}
            <h1 className="mt-1 text-2xl font-semibold leading-tight tracking-tight">{r.title}</h1>
            {r.description && <p className="mt-2 text-[15px] leading-relaxed text-ink-700">{r.description}</p>}
            <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
              <div><dt className="text-xs text-mute">Format</dt><dd className="font-medium">{FORMATS[r.mime] ?? ext}</dd></div>
              <div><dt className="text-xs text-mute">Size</dt><dd className="font-medium tabular-nums">{fmtBytes(r.size)}</dd></div>
              <div><dt className="text-xs text-mute">Updated</dt><dd className="font-medium">{date}</dd></div>
            </dl>
            <div className="mt-6">
              {signedIn ? (
                <a href={`/api/resources/${r.slug}/download`} rel="nofollow" className="inline-flex min-h-[44px] w-full items-center justify-center rounded-lg bg-slate-900 px-6 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-[#FAFAFA] dark:text-[#0A0A0A] sm:w-auto">Download {ext}</a>
              ) : (
                <>
                  <p className="mb-2 text-sm text-ink-700">This file is available to signed-in users.</p>
                  <Link href={`/login?next=${encodeURIComponent(`/resources/${r.slug}`)}`} className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-slate-900 px-6 text-sm font-semibold text-white dark:bg-[#FAFAFA] dark:text-[#0A0A0A]">Sign in to download</Link>
                </>
              )}
            </div>
          </div>
        </div>
      </article>
    </div>
  );
}
