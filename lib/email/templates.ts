import {
  C,
  SANS,
  callout,
  editorial,
  escapeHtml,
  factRows,
  footer,
  getSiteUrl,
  greeting,
  hero,
  journeyReference,
  paragraph,
  primaryButton,
  quietTop,
  resourceThumb,
  secondaryLink,
  sectionTitle,
  securityFooter,
  shell,
  signature,
  verificationCode,
} from "./design";

export { escapeHtml };

export type EmailPayload = {
  subject: string;
  html: string;
  text: string;
};

const firstName = (name: string) => name.trim().split(/\s+/)[0] || "there";
const loginUrl = (base: string, next = "/dashboard") => `${base}/login?next=${encodeURIComponent(next)}`;

/* ───────────────────────── Security mail: light, fast, focused ───────────────────────── */

function otpEmail(opts: {
  subject: string;
  preheader: string;
  headline: string;
  lead: string;
  code: string;
  expiresMinutes: number;
  closing: string;
  text: string;
  footerNote: string;
}): EmailPayload {
  const body = `
    <h1 style="margin:24px 0 8px;font-family:Georgia,'Times New Roman',serif;font-weight:400;font-size:32px;line-height:1.12;letter-spacing:-.4px;color:${C.ink};" class="ink">${escapeHtml(opts.headline)}</h1>
    ${paragraph(escapeHtml(opts.lead), { mute: true })}
    ${verificationCode(opts.code)}
    ${paragraph(`It works once and expires in <strong>${opts.expiresMinutes} minutes</strong>. ${escapeHtml(opts.closing)}`, { size: 14, mute: true })}
  `;
  return {
    subject: opts.subject,
    text: opts.text,
    html: shell({
      title: opts.headline,
      preheader: opts.preheader,
      top: quietTop(),
      body,
      footer: securityFooter(opts.footerNote),
      background: C.paper,
      width: 480,
    }),
  };
}

export function loginOtpEmail(opts: { code: string; expiresMinutes: number }): EmailPayload {
  return otpEmail({
    subject: `${opts.code} is your Visa Tracker sign-in code`,
    preheader: `Your sign-in code is ${opts.code}`,
    headline: "Let’s get you signed in.",
    lead: "Here’s your verification code.",
    code: opts.code,
    expiresMinutes: opts.expiresMinutes,
    closing: "Please don’t share it, not even with us.",
    text: `Let's get you signed in.\n\nYour verification code: ${opts.code}\n\nIt works once and expires in ${opts.expiresMinutes} minutes. Please don't share it with anyone.\n\nDidn't ask for this? You can ignore this email.`,
    footerNote: "Didn’t ask for this? Ignore it and nothing changes.",
  });
}

export function recoveryOtpEmail(opts: { code: string; expiresMinutes: number }): EmailPayload {
  return otpEmail({
    subject: `${opts.code} — reset your Visa Tracker access code`,
    preheader: `Your reset code is ${opts.code}`,
    headline: "A fresh start.",
    lead: "Enter this code to choose a new access code for your entry.",
    code: opts.code,
    expiresMinutes: opts.expiresMinutes,
    closing: "If you didn’t request a reset, your current access code stays exactly as it is.",
    text: `A fresh start.\n\nYour reset code: ${opts.code}\n\nIt works once and expires in ${opts.expiresMinutes} minutes. If you didn't request a reset, your access code stays as it is.`,
    footerNote: "Security message from Visa Tracker. We never ask for your access code by email.",
  });
}

export function emailVerificationOtpEmail(opts: { code: string; expiresMinutes: number }): EmailPayload {
  return otpEmail({
    subject: `${opts.code} — confirm your email address`,
    preheader: `Your confirmation code is ${opts.code}`,
    headline: "Confirm it’s you.",
    lead: "Enter this code in your settings to link this email to your entry.",
    code: opts.code,
    expiresMinutes: opts.expiresMinutes,
    closing: "If this wasn’t you, just ignore this message.",
    text: `Confirm it's you.\n\nYour confirmation code: ${opts.code}\n\nIt works once and expires in ${opts.expiresMinutes} minutes.`,
    footerNote: "You asked to link this address to a Visa Tracker entry.",
  });
}

function securityNotice(opts: {
  subject: string;
  preheader: string;
  headline: string;
  paragraphs: string[];
  cta: { label: string; href: string };
  text: string;
}): EmailPayload {
  const body = `
    <h1 style="margin:24px 0 12px;font-family:Georgia,'Times New Roman',serif;font-weight:400;font-size:30px;line-height:1.15;letter-spacing:-.3px;color:${C.ink};" class="ink">${escapeHtml(opts.headline)}</h1>
    ${opts.paragraphs.map((x) => paragraph(x)).join("")}
    ${primaryButton(opts.cta.label, opts.cta.href)}
  `;
  return {
    subject: opts.subject,
    text: opts.text,
    html: shell({
      title: opts.headline,
      preheader: opts.preheader,
      top: quietTop(),
      body,
      footer: securityFooter("Security message from Visa Tracker."),
      width: 480,
    }),
  };
}

export function accessCodeResetConfirmationEmail(opts: { publicId: string; siteUrl?: string }): EmailPayload {
  const base = opts.siteUrl || getSiteUrl();
  return securityNotice({
    subject: `Your access code was changed (${opts.publicId})`,
    preheader: `The access code for ${opts.publicId} was just changed`,
    headline: "Your access code was changed.",
    paragraphs: [
      `The access code for <strong>${escapeHtml(opts.publicId)}</strong> was just updated. You can sign in with the new one right away.`,
      "If that wasn’t you, contact an administrator now and we’ll lock things down.",
    ],
    cta: { label: "Sign in", href: loginUrl(base) },
    text: `Your access code for ${opts.publicId} was just changed.\n\nSign in: ${loginUrl(base)}\n\nIf that wasn't you, contact an administrator right away.`,
  });
}

export function emailChangedSecurityAlertEmail(opts: { publicId: string; siteUrl?: string }): EmailPayload {
  const base = opts.siteUrl || getSiteUrl();
  return securityNotice({
    subject: `Email address changed on ${opts.publicId}`,
    preheader: `The email on ${opts.publicId} was just changed`,
    headline: "Your email address was changed.",
    paragraphs: [
      `The email on entry <strong>${escapeHtml(opts.publicId)}</strong> was just updated and verified.`,
      "If you didn’t make this change, sign in with your access code and review your account, or contact an administrator.",
    ],
    cta: { label: "Review my account", href: loginUrl(base, "/dashboard") },
    text: `The email on entry ${opts.publicId} was just changed.\n\nIf that wasn't you, sign in with your access code at ${loginUrl(base)} or contact an administrator.`,
  });
}

/* ───────────────────────── Journey mail: warmer, more expressive ───────────────────────── */

export function submissionConfirmationEmail(opts: {
  name: string;
  publicId: string;
  consulate: string;
  siteUrl?: string;
}): EmailPayload {
  const base = opts.siteUrl || getSiteUrl();
  const first = firstName(opts.name);
  const dash = loginUrl(base);
  const body = `
    ${greeting(first)}
    ${paragraph("Your journey is officially underway. We’ve added your entry to the tracker, so you can follow your progress from today.")}
    ${journeyReference({ passenger: opts.name, trackingId: opts.publicId, embassy: opts.consulate, status: "Active" })}
    ${primaryButton("Follow my journey", dash)}
    ${sectionTitle("Signing in")}
    ${paragraph("Use your email and a 6-digit code, or your Tracking ID with the access code you saved when you submitted. For your safety, we never send access codes by email.", { mute: true, size: 15 })}
    ${secondaryLink("See the public tracker", `${base}/tracker`)}
    ${signature()}
  `;
  return {
    subject: `Welcome aboard, ${first}! \u{1F1E9}\u{1F1EA}`,
    text: `Welcome aboard, ${first}!\n\nYour journey starts today. We've added your entry to the tracker.\n\nTracking ID: ${opts.publicId}\nEmbassy: ${opts.consulate}\nStatus: Active\n\nFollow my journey: ${dash}\n\nSign in with your email and a 6-digit code, or with your Tracking ID and the access code you saved when you submitted. We never send access codes by email.\n\nHere's to your next chapter.\nTeam Idrees`,
    html: shell({
      title: "Your journey starts today.",
      preheader: `Tracking ID ${opts.publicId} — you're officially on the tracker.`,
      top: hero({
        eyebrow: "One step closer to Germany \u{1F1E9}\u{1F1EA}",
        headline: `Your journey<br />starts today.`,
        sub: `Welcome aboard, ${escapeHtml(first)}!`,
        celebrate: true,
        route: opts.consulate,
      }),
      body: `<div style="padding-top:30px;">${body}</div>`,
      footer: footer({ note: "You’re receiving this because you submitted an entry on Visa Tracker." }),
    }),
  };
}

export function approvalNotificationEmail(opts: {
  name: string;
  publicId: string;
  approved: boolean;
  siteUrl?: string;
}): EmailPayload {
  const base = opts.siteUrl || getSiteUrl();
  const first = firstName(opts.name);
  if (opts.approved) {
    const url = `${base}/tracker/${encodeURIComponent(opts.publicId)}`;
    const body = `
      ${greeting(first)}
      ${paragraph(`Your journey is now officially part of our student community. Entry <strong>${escapeHtml(opts.publicId)}</strong> is live on the tracker and counts toward the queue everyone is following.`)}
      ${primaryButton("Open my dashboard", loginUrl(base))}
      ${secondaryLink("See my public page", url)}
      ${signature()}
    `;
    return {
      subject: `You’re on the tracker, ${first}`,
      text: `You're on the tracker!\n\nHi ${first}, your entry ${opts.publicId} is live and part of our student community.\n\nDashboard: ${loginUrl(base)}\nPublic page: ${url}\n\nTeam Idrees`,
      html: shell({
        title: "You’re on the tracker!",
        preheader: `Entry ${opts.publicId} is live.`,
        top: hero({ eyebrow: "Welcome to the community", headline: "You’re on<br />the tracker!", sub: "Your journey is now officially part of our student community.", celebrate: true }),
        body: `<div style="padding-top:30px;">${body}</div>`,
        footer: footer({ note: "You’re receiving this about your Visa Tracker entry." }),
      }),
    };
  }
  const body = `
    ${greeting(first)}
    ${paragraph(`An administrator paused entry <strong>${escapeHtml(opts.publicId)}</strong>, so it’s hidden from the public tracker for now. This is about the tracker listing only; it has nothing to do with your visa application itself.`)}
    ${paragraph("Sign in to review your details. If something looks wrong, reply to the team and we’ll sort it out.", { mute: true })}
    ${primaryButton("Review my entry", loginUrl(base))}
    ${signature({ line: "Thanks for your patience." })}
  `;
  return {
    subject: `A note about your tracker entry (${opts.publicId})`,
    text: `Hi ${first},\n\nAn administrator paused entry ${opts.publicId}, so it's hidden from the public tracker for now. This is about the tracker listing only, not your visa application.\n\nReview your entry: ${loginUrl(base)}\n\nTeam Idrees`,
    html: shell({
      title: "Your entry is paused",
      preheader: `Entry ${opts.publicId} is hidden from the public tracker for now.`,
      top: hero({ dark: false, headline: "Your entry<br />is paused." }),
      body: `<div style="padding-top:8px;">${body}</div>`,
      footer: footer({ note: "You’re receiving this about your Visa Tracker entry." }),
    }),
  };
}

export function statusUpdateEmail(opts: {
  name: string;
  publicId: string;
  visaStatusLabel: string;
  note?: string | null;
  siteUrl?: string;
  unsubscribeUrl?: string;
}): EmailPayload {
  const base = opts.siteUrl || getSiteUrl();
  const first = firstName(opts.name);
  const body = `
    ${greeting(first)}
    ${paragraph("Something moved on your entry. Here’s what changed.")}
    ${callout("Now", opts.visaStatusLabel)}
    ${factRows([
      { label: "Entry", value: opts.publicId },
      ...(opts.note ? [{ label: "Note from the team", value: opts.note }] : []),
    ])}
    ${primaryButton("See my journey", `${base}/dashboard`)}
    ${signature({ line: "Keep going." })}
  `;
  return {
    subject: `${opts.visaStatusLabel}: an update on ${opts.publicId}`,
    text: `A little progress goes a long way.\n\nHi ${first}, your entry ${opts.publicId} now shows: ${opts.visaStatusLabel}.${opts.note ? `\nNote from the team: ${opts.note}` : ""}\n\nSee my journey: ${base}/dashboard\n\nTeam Idrees`,
    html: shell({
      title: "A little progress goes a long way.",
      preheader: `${opts.publicId} now shows: ${opts.visaStatusLabel}`,
      top: hero({ dark: false, eyebrow: "Journey update", headline: "A little progress<br />goes a long way." }),
      body: `<div style="padding-top:6px;">${body}</div>`,
      footer: footer({ note: "You’re receiving this because you follow this entry.", unsubscribeUrl: opts.unsubscribeUrl, unsubscribeLabel: "Stop status emails" }),
    }),
  };
}

export function appointmentUpdateEmail(opts: {
  name: string;
  publicId: string;
  appointmentDate?: string | null;
  note?: string | null;
  siteUrl?: string;
  unsubscribeUrl?: string;
}): EmailPayload {
  const base = opts.siteUrl || getSiteUrl();
  const first = firstName(opts.name);
  const when = opts.appointmentDate || "Date to be confirmed";
  const body = `
    ${greeting(first)}
    ${paragraph("An appointment is now on your entry. This is a step in the process, not a decision on your visa.")}
    ${callout("Appointment", when, opts.note ? escapeHtml(opts.note) : undefined)}
    ${sectionTitle("Before the day")}
    ${paragraph("Check the original invitation for the exact time and venue, and bring every document it lists. Arrive early and keep your passport with you.", { mute: true, size: 15 })}
    ${primaryButton("See my journey", `${base}/dashboard`)}
    ${signature({ line: "Wishing you a calm, well-prepared day." })}
  `;
  return {
    subject: `One step closer: appointment on ${when}`,
    text: `One step closer.\n\nHi ${first}, an appointment is now on your entry ${opts.publicId}: ${when}.${opts.note ? `\n${opts.note}` : ""}\n\nThis is a step in the process, not a decision on your visa. Check your invitation for the exact time and venue.\n\n${base}/dashboard\n\nTeam Idrees`,
    html: shell({
      title: "One step closer.",
      preheader: `Appointment: ${when}`,
      top: hero({ eyebrow: "Appointment", headline: "One step<br />closer." }),
      body: `<div style="padding-top:28px;">${body}</div>`,
      footer: footer({ note: "You’re receiving this because you follow this entry.", unsubscribeUrl: opts.unsubscribeUrl, unsubscribeLabel: "Stop status emails" }),
    }),
  };
}

/* ───────────────────────── Announcements & resources ───────────────────────── */

export function announcementEmail(opts: {
  title: string;
  body: string;
  consulate?: string | null;
  siteUrl?: string;
  unsubscribeUrl?: string;
}): EmailPayload {
  const base = opts.siteUrl || getSiteUrl();
  const scopeLabel = opts.consulate ? `${opts.consulate} embassy` : "All embassies";
  const formattedBody = escapeHtml(opts.body)
    .split(/\r?\n\r?\n/)
    .map((para) => `<p style="margin:0 0 16px;">${para.replace(/\r?\n/g, "<br />")}</p>`)
    .join("");
  const body = `
    ${editorial({ kicker: `Community update · ${scopeLabel}`, title: opts.title, bodyHtml: formattedBody })}
    ${paragraph("Shared by the community team. This isn’t an official embassy notice.", { mute: true, size: 13 })}
    ${primaryButton("Read it on Visa Tracker", `${base}/announcements`)}
    ${signature()}
  `;
  return {
    subject: opts.title,
    text: `[${scopeLabel}] ${opts.title}\n\n${opts.body}\n\nShared by the community team, not an official embassy notice.\n\nRead on Visa Tracker: ${base}/announcements${opts.unsubscribeUrl ? `\nUnsubscribe: ${opts.unsubscribeUrl}` : ""}`,
    html: shell({
      title: opts.title,
      preheader: `${scopeLabel}: ${opts.title}`,
      top: quietTop(),
      body: `<div style="padding-top:22px;">${body}</div>`,
      footer: footer({ note: "You’re subscribed to Visa Tracker community announcements.", unsubscribeUrl: opts.unsubscribeUrl, unsubscribeLabel: "Unsubscribe from announcements" }),
      width: 560,
    }),
  };
}

export function resourceAnnouncementEmail(opts: {
  name?: string | null;
  title: string;
  summary: string;
  kind?: string;
  href: string;
  unsubscribeUrl?: string;
}): EmailPayload {
  const first = opts.name ? firstName(opts.name) : "";
  const body = `
    ${first ? greeting(first) : ""}
    ${paragraph("We put this together with your next step in mind.")}
    ${resourceThumb({ title: opts.title, kind: opts.kind ?? "Free resource" })}
    ${paragraph(escapeHtml(opts.summary))}
    ${primaryButton("Open the resource", opts.href)}
    ${signature({ line: "Hope it saves you some time." })}
  `;
  return {
    subject: `Something useful for your journey: ${opts.title}`,
    text: `Something useful for your journey.\n\n${opts.title}\n${opts.summary}\n\nOpen the resource: ${opts.href}\n\nTeam Idrees${opts.unsubscribeUrl ? `\nUnsubscribe: ${opts.unsubscribeUrl}` : ""}`,
    html: shell({
      title: "Something useful for your journey.",
      preheader: opts.title,
      top: hero({ dark: false, eyebrow: "New resource", headline: "Something useful<br />for your journey." }),
      body: `<div style="padding-top:6px;">${body}</div>`,
      footer: footer({ note: "You’re receiving this because you follow Visa Tracker.", unsubscribeUrl: opts.unsubscribeUrl }),
    }),
  };
}

/* ───────────────────────── Administrator mail: compact and security-focused ───────────────────────── */

export function adminLinkEmail(opts: {
  name?: string | null;
  kind: "verify-email" | "reset-password";
  link: string;
  expiresMinutes: number;
}): EmailPayload {
  const verify = opts.kind === "verify-email";
  const headline = verify ? "Confirm your admin email." : "Choose a new password.";
  const lead = verify
    ? "An administrator account was created for this address. Confirm it to activate the account."
    : "We got a request to reset the password for this administrator account.";
  const action = verify ? "Verify email" : "Choose a new password";
  const body = `
    <h1 class="ink" style="margin:24px 0 12px;font-family:Georgia,serif;font-weight:400;font-size:28px;line-height:1.15;color:${C.ink};">${headline}</h1>
    ${opts.name ? greeting(opts.name) : ""}
    ${paragraph(escapeHtml(lead))}
    ${primaryButton(action, opts.link)}
    ${paragraph(`The link works once and expires in ${opts.expiresMinutes} minutes. If you weren’t expecting this, ignore it.`, { mute: true, size: 13 })}
  `;
  return {
    subject: verify ? "Verify your Visa Tracker administrator email" : "Reset your Visa Tracker administrator password",
    text: `${opts.name ? `Hi ${opts.name},\n\n` : ""}${lead}\n\n${action}: ${opts.link}\n\nThe link works once and expires in ${opts.expiresMinutes} minutes. If you weren't expecting this, ignore it.`,
    html: shell({ title: headline, preheader: lead, top: quietTop(), body, footer: securityFooter("Administrator security message from Visa Tracker."), width: 480 }),
  };
}

export function adminNoticeEmail(opts: { name?: string | null; subject: string; body: string }): EmailPayload {
  const tail = "If you didn’t expect this, contact a super administrator immediately.";
  const body = `
    <h1 class="ink" style="margin:24px 0 12px;font-family:Georgia,serif;font-weight:400;font-size:26px;line-height:1.2;color:${C.ink};">${escapeHtml(opts.subject)}</h1>
    ${opts.name ? greeting(opts.name) : ""}
    ${paragraph(escapeHtml(opts.body))}
    <p style="margin:0;font-family:${SANS};font-size:13px;line-height:1.6;color:${C.red};">${escapeHtml(tail)}</p>
  `;
  return {
    subject: opts.subject,
    text: `${opts.name ? `Hi ${opts.name},\n\n` : ""}${opts.body}\n\n${tail}`,
    html: shell({ title: opts.subject, preheader: opts.body, top: quietTop(), body, footer: securityFooter("Administrator security message from Visa Tracker."), width: 480 }),
  };
}
