import { createBlock, DEFAULT_SETTINGS, DOC_VERSION, type BlockType, type EmailDoc } from "./blocks";

export const TEMPLATE_CATEGORIES = [
  "Personal emails", "University updates", "Deadline alerts", "Admission announcements", "Visa updates",
  "Educational resources", "Newsletters", "Course announcements", "Promotional campaigns", "Minimal text emails",
] as const;

export type SystemTemplate = {
  key: string;
  name: string;
  category: (typeof TEMPLATE_CATEGORIES)[number];
  description: string;
  subject: string;
  previewText: string;
  /** Rows used by the miniature layout thumbnail in the template library. */
  thumb: ("logo" | "hero" | "title" | "lines" | "button" | "cols" | "card" | "list" | "stat" | "sign")[];
  doc: EmailDoc;
};

type B = [BlockType, { style?: any; props?: Record<string, any> }?];
// Brand identity: warm paper canvas, serif reading type, restrained flag-red links (distinct from the app UI).
const BRAND: Partial<EmailDoc["settings"]> = {
  pageBackground: "#FBF7EE",
  contentBackground: "#FBF7EE",
  textColor: "#2A2622",
  linkColor: "#B3201A",
  fontFamily: "Georgia, 'Times New Roman', serif",
};
const doc = (blocks: B[], settings: Partial<EmailDoc["settings"]> = {}): EmailDoc => ({
  version: DOC_VERSION,
  settings: { ...DEFAULT_SETTINGS, ...BRAND, ...settings },
  blocks: blocks.map(([t, o]) => createBlock(t, o)),
});
const p = (html: string) => `<p>${html}</p>`;
const logo = (): B => ["logo", { props: { text: "VISA TRACKER BY IDREES" } }];
const sign = (): B => ["signature", { props: { prefix: "Here’s to your next chapter.", name: "Team Idrees", role: "Visa Tracker by Idrees" } }];

export const SYSTEM_TEMPLATES: SystemTemplate[] = [
  {
    key: "personal-letter", name: "Personal letter", category: "Personal emails",
    description: "A short, conversational note with an optional image and one call to action.",
    subject: "A quick note for you, {{firstName|there}}", previewText: "Something I prepared for your application.",
    thumb: ["logo", "hero", "title", "lines", "button", "sign"],
    doc: doc([
      logo(),
      ["image", { props: { alt: "Study in Germany" } }],
      ["heading", { props: { text: "{{firstName|Hi there}}, a quick note from me", level: 1 } }],
      ["richtext", { props: { html: p("I put something together that should save you a few evenings of work on your application.") + p("Take a look when you have a few minutes and let me know what you think by simply replying to this email.") } }],
      ["button", { props: { label: "Get the template", href: "https://" } }],
      ["richtext", { style: { fontSize: 14 }, props: { html: p("Prefer to read it online first? <a href=\"https://\">Open the page</a>.") } }],
      sign(),
      ["footer"],
    ]),
  },
  {
    key: "deadline-alert", name: "University deadline alert", category: "Deadline alerts",
    description: "Highlights a deadline, what to prepare and where to apply.",
    subject: "Deadline approaching: {{university|your university}} applications", previewText: "Here is what to prepare before the deadline.",
    thumb: ["logo", "title", "stat", "lines", "hero", "button"],
    doc: doc([
      logo(),
      ["heading", { props: { text: "Application deadline: 15 January", level: 1 } }],
      ["announcement", { props: { title: "Closes in 14 days", html: p("Applications for <b>{{university|your chosen university}}</b> close on 15 January. Submit early to leave time for corrections.") } }],
      ["richtext", { props: { html: p("Before you submit, make sure you have:") } }],
      ["list", { props: { ordered: false, items: ["Certified academic transcripts", "Language certificate", "Motivation letter and CV", "Passport copy"] } }],
      ["image", { props: { alt: "University campus" } }],
      ["button", { props: { label: "Open the application portal", href: "https://" } }],
      sign(), ["footer"],
    ]),
  },
  {
    key: "free-resource", name: "Free educational resource", category: "Educational resources",
    description: "Promote a free guide or template with a download page button.",
    subject: "Free: motivation letter template", previewText: "Download the template and start today.",
    thumb: ["logo", "card", "title", "list", "button"],
    doc: doc([
      logo(),
      ["heading", { props: { text: "Something useful for your application", level: 1 } }],
      ["resourceCard", { props: { title: "Motivation letter template", description: "A clear structure with examples you can adapt, used by successful applicants.", buttonLabel: "Get the template", href: "https://" } }],
      ["richtext", { props: { html: p("<b>What you get</b>") } }],
      ["list", { props: { ordered: false, items: ["Editable Word document", "Section-by-section guidance", "Common mistakes to avoid"] } }],
      ["button", { props: { label: "Go to the download page", href: "https://" } }],
      sign(), ["footer"],
    ]),
  },
  {
    key: "visa-update", name: "Where the queue stands this week", category: "Visa updates",
    description: "An announcement with current queue statistics and a link to the tracker.",
    subject: "Visa update for {{embassy|your embassy}}", previewText: "Latest movement in the queue.",
    thumb: ["logo", "title", "stat", "lines", "button"],
    doc: doc([
      logo(),
      ["heading", { props: { text: "Where the queue stands this week", level: 1 } }],
      ["announcement", { props: { title: "What changed", html: p("Appointment invitations for {{embassy|your embassy}} moved forward this week.") } }],
      ["columns", { props: { columns: [{ heading: "Waiting list", html: p("Latest date invited: 12 Mar") }, { heading: "Submissions", html: p("Latest date invited: 02 Feb") }] } }],
      ["richtext", { props: { html: p("These dates come from applicants who shared their progress, so treat them as estimates rather than guarantees.") } }],
      ["button", { props: { label: "Open the tracker", href: "https://" } }],
      sign(), ["footer"],
    ]),
  },
  {
    key: "weekly-newsletter", name: "Weekly newsletter", category: "Newsletters",
    description: "Featured story, editorial sections, images and useful links.",
    subject: "This week in your Germany journey", previewText: "Featured story, updates and links.",
    thumb: ["logo", "hero", "title", "lines", "cols", "list", "sign"],
    doc: doc([
      logo(),
      ["image", { props: { alt: "Featured story" } }],
      ["heading", { props: { text: "Featured: how to prepare for your interview", level: 1 } }],
      ["richtext", { props: { html: p("Our main story this week walks through the questions applicants are asked most.") } }],
      ["link", { props: { label: "Read the full story", href: "https://" } }],
      ["divider"],
      ["heading", { props: { text: "More this week", level: 2 } }],
      ["columns", { props: { columns: [{ heading: "University news", html: p("One short summary of a development.") }, { heading: "Tips", html: p("One practical tip you can use today.") }] } }],
      ["list", { props: { ordered: false, items: ["Useful link one", "Useful link two", "Useful link three"] } }],
      sign(), ["footer"],
    ]),
  },
  {
    key: "course-announcement", name: "Course announcement", category: "Course announcements",
    description: "Course details, schedule, instructor and registration link.",
    subject: "New German course starting soon", previewText: "Schedule, instructor and how to register.",
    thumb: ["logo", "hero", "title", "cols", "list", "button"],
    doc: doc([
      logo(),
      ["image", { props: { alt: "Course" } }],
      ["heading", { props: { text: "German A1 starts in March", level: 1 } }],
      ["richtext", { props: { html: p("A practical course designed for applicants preparing for Germany.") } }],
      ["columns", { props: { columns: [{ heading: "Schedule", html: p("Mon and Wed, 7 pm") }, { heading: "Instructor", html: p("Your instructor's name and background") }] } }],
      ["list", { props: { ordered: false, items: ["Small online groups", "Weekly speaking practice", "Exam preparation"] } }],
      ["button", { props: { label: "Register now", href: "https://" } }],
      sign(), ["footer"],
    ]),
  },
  {
    key: "university-spotlight", name: "University spotlight", category: "University updates",
    description: "Introduce a university with programme, eligibility and deadlines.",
    subject: "University spotlight: {{university|a German university}}", previewText: "Programmes, eligibility and deadlines.",
    thumb: ["logo", "hero", "title", "stat", "list", "button"],
    doc: doc([
      logo(),
      ["image", { props: { alt: "University" } }],
      ["heading", { props: { text: "University spotlight", level: 1 } }],
      ["richtext", { props: { html: p("A short introduction to the university and what makes it a good fit.") } }],
      ["announcement", { props: { title: "Key deadline", html: p("Winter intake applications close on 15 July.") } }],
      ["heading", { props: { text: "Eligibility", level: 2 } }],
      ["list", { props: { ordered: false, items: ["Bachelor's degree in a related field", "German or English proficiency", "Motivation letter"] } }],
      ["resourceCard", { props: { title: "Application checklist", description: "Everything you need to apply, in one page.", buttonLabel: "Open checklist", href: "https://" } }],
      ["button", { props: { label: "View the programme", href: "https://" } }],
      sign(), ["footer"],
    ]),
  },
  {
    key: "lom-cv-templates", name: "Free LOM and CV templates", category: "Educational resources",
    description: "Offer the motivation letter (LOM) and CV templates with a download page button.",
    subject: "Free: motivation letter and CV templates", previewText: "Both templates, ready to adapt.",
    thumb: ["logo", "title", "card", "card", "list", "button"],
    doc: doc([
      logo(),
      ["heading", { props: { text: "Your LOM and CV, minus the blank page.", level: 1 } }],
      ["richtext", { props: { html: p("Starting from nothing is the hardest part. These two templates give you a structure, worked examples and the mistakes to avoid.") } }],
      ["resourceCard", { props: { title: "Motivation letter (LOM) template", description: "Section by section, with an example you can adapt.", buttonLabel: "Get the LOM template", href: "https://" } }],
      ["resourceCard", { props: { title: "German-style CV template", description: "A clean, one-to-two page layout universities expect.", buttonLabel: "Get the CV template", href: "https://" } }],
      ["list", { props: { ordered: false, items: ["Editable Word files", "Examples for common programmes", "A short checklist before you send"] } }],
      ["button", { props: { label: "Go to the download page", href: "https://" } }],
      sign(), ["footer"],
    ]),
  },
  {
    key: "german-course", name: "German language course", category: "Course announcements",
    description: "A calm course announcement: level, rhythm, who it is for and how to join.",
    subject: "German {{level|A1}} starts soon", previewText: "Small groups, speaking from day one.",
    thumb: ["logo", "title", "stat", "cols", "button"],
    doc: doc([
      logo(),
      ["heading", { props: { text: "Learn German in a way that sticks.", level: 1 } }],
      ["announcement", { props: { title: "Next group starts in March", html: p("Small online classes, two evenings a week, with speaking practice every session.") } }],
      ["columns", { props: { columns: [{ heading: "Who it is for", html: p("Applicants preparing for a German university or visa interview.") }, { heading: "What you will do", html: p("Speak early, practise real situations, finish with exam preparation.") }] } }],
      ["button", { props: { label: "Reserve my seat", href: "https://" } }],
      sign(), ["footer"],
    ]),
  },
  {
    key: "educational-announcement", name: "Educational announcement", category: "University updates",
    description: "A clear, editorial update about a policy, webinar or guide students should know about.",
    subject: "Worth knowing: {{topic|a change for applicants}}", previewText: "What changed and what to do about it.",
    thumb: ["logo", "title", "lines", "list", "button"],
    doc: doc([
      logo(),
      ["heading", { props: { text: "What this means for you", level: 1 } }],
      ["richtext", { props: { html: p("Start with the one-sentence summary, then explain who is affected and why it matters.") } }],
      ["heading", { props: { text: "What to do next", level: 2 } }],
      ["list", { props: { ordered: true, items: ["Check whether it applies to you", "Update your documents if needed", "Reply with any questions"] } }],
      ["button", { props: { label: "Read the full guide", href: "https://" } }],
      sign(), ["footer"],
    ]),
  },
  {
    key: "minimal-announcement", name: "Minimal announcement", category: "Minimal text emails",
    description: "Plain, text-focused update with no heavy graphics. Best for engagement.",
    subject: "A short update", previewText: "One thing worth knowing.",
    thumb: ["title", "lines", "sign"],
    doc: doc([
      ["richtext", { props: { html: p("Hi {{firstName|there}},") + p("A short update for you: write the one thing readers need to know here.") + p("If you have questions, just reply to this email.") } }],
      sign(), ["footer"],
    ], { pageBackground: "#ffffff", contentBackground: "#ffffff" }),
  },
  {
    key: "admission-announcement", name: "Admission announcement", category: "Admission announcements",
    description: "Share admission news, intake dates and next steps.",
    subject: "Admissions are open for {{intake|the next intake}}", previewText: "Dates and next steps.",
    thumb: ["logo", "title", "stat", "list", "button"],
    doc: doc([
      logo(),
      ["heading", { props: { text: "Admissions are open. Here’s how to start.", level: 1 } }],
      ["announcement", { props: { title: "{{intake|Upcoming intake}}", html: p("Applications open now. Prepare your documents early.") } }],
      ["list", { props: { ordered: true, items: ["Check eligibility", "Prepare documents", "Submit your application", "Track your visa journey"] } }],
      ["button", { props: { label: "See how to apply", href: "https://" } }],
      sign(), ["footer"],
    ]),
  },
  {
    key: "promo-offer", name: "Promotional campaign", category: "Promotional campaigns",
    description: "A clear offer with benefits and a single action.",
    subject: "Something new for your Germany plans", previewText: "A clear offer, no pressure.",
    thumb: ["logo", "hero", "title", "list", "button"],
    doc: doc([
      logo(),
      ["image", { props: { alt: "Offer" } }],
      ["heading", { props: { text: "Your headline offer", level: 1 } }],
      ["richtext", { props: { html: p("Describe the offer honestly and clearly, including any limits or dates.") } }],
      ["list", { props: { ordered: false, items: ["Benefit one", "Benefit two", "Benefit three"] } }],
      ["button", { props: { label: "Learn more", href: "https://" } }],
      ["footer"],
    ]),
  },
  {
    key: "blank", name: "Blank", category: "Minimal text emails",
    description: "Start from an empty email with only the required footer.",
    subject: "", previewText: "",
    thumb: ["lines"],
    doc: doc([["richtext", { props: { html: p("") } }], ["footer"]]),
  },
];

export function getSystemTemplate(key: string): SystemTemplate | undefined {
  return SYSTEM_TEMPLATES.find((t) => t.key === key);
}
