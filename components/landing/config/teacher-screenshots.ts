/**
 * Original student messages (WhatsApp screenshots) shown on a teacher's profile, keyed by teacher slug.
 * Files live in /public/landing/teachers/<teacher>/ as optimised WebP. Before adding one, crop or blur
 * anything that identifies someone who has not agreed to be named (contact headers, phone numbers, files).
 */
export interface TeacherScreenshot {
  src: string;
  width: number;
  height: number;
}

const saad = (n: number, width: number, height: number): TeacherScreenshot => ({
  src: `/landing/teachers/saad/review-${String(n).padStart(2, "0")}.webp`,
  width,
  height,
});

export const TEACHER_SCREENSHOTS: Record<string, TeacherScreenshot[]> = {
  "saad-hamayun-butt": [
    saad(1, 960, 1263),
    saad(2, 921, 1173),
    saad(3, 960, 1046),
    saad(4, 960, 716),
    saad(5, 960, 951),
    saad(6, 960, 808),
    saad(7, 960, 761),
    saad(8, 960, 919),
    saad(9, 960, 545),
    saad(10, 960, 565),
    saad(11, 960, 394),
    saad(12, 960, 743),
    saad(13, 960, 810),
  ],
};

/**
 * Screenshots attached to a specific review record (keyed by review id). A screenshot is another view of the same
 * review, never a separate review, so counts always come from reviews. Files are cropped to the message only:
 * no phone numbers, meeting links, contact headers or profile photographs. Unsanitised originals stay out of /public.
 */
export interface ReviewScreenshot extends TeacherScreenshot {
  alt: string;
}

const kainat = (file: string, width: number, height: number, alt: string): ReviewScreenshot => ({
  src: `/landing/teachers/kainat/${file}.webp`,
  width,
  height,
  alt,
});

export const REVIEW_SCREENSHOTS: Record<string, ReviewScreenshot[]> = {
  "kainat-iftikhar-001": [kainat("r01", 570, 608, "WhatsApp message thanking Miss Kainat for her kindness and for explaining missed lessons before class")],
  "kainat-iftikhar-002": [kainat("r02", 570, 550, "WhatsApp message from an A1 student about daily speaking practice and real-life vocabulary")],
  "kainat-iftikhar-003": [kainat("r03", 467, 417, "WhatsApp message from Adil, A1 Batch 2, appreciating Miss Kainat's teaching strategies")],
  "kainat-iftikhar-004": [kainat("r04", 570, 755, "WhatsApp message thanking Miss Kainat and suggesting more speaking drills and roleplays")],
  "kainat-iftikhar-005": [kainat("r05", 570, 674, "WhatsApp message from an A1 student about interactive sessions and patient explanations")],
  "kainat-iftikhar-006": [kainat("r06", 570, 547, "WhatsApp message from Muhammad Hayat, A1 November 2026 batch, about understanding German properly")],
  "kainat-iftikhar-007": [kainat("r07", 570, 600, "WhatsApp message from a B1 student about worksheets, notes and Schreiben and Sprechen")],
  "kainat-iftikhar-008": [kainat("r08", 570, 590, "WhatsApp feedback for A1 classes about professional teaching and time management")],
  "kainat-iftikhar-009": [kainat("r09", 570, 410, "WhatsApp feedback from a B1 student about gaining confidence")],
  "kainat-iftikhar-010": [kainat("r10", 570, 1000, "WhatsApp message from a beginner describing the course as good but fast-paced")],
  "kainat-iftikhar-011": [kainat("r11", 570, 715, "WhatsApp A1 feedback with a suggestion to practise all four exam modules")],
  "kainat-iftikhar-012": [
    kainat("r12-a", 570, 925, "WhatsApp feedback from Mazhar Ali, part 1: extra class time and teaching style"),
    kainat("r12-b", 570, 995, "WhatsApp feedback from Mazhar Ali, part 2: notes, assignments and feedback"),
  ],
  "kainat-iftikhar-013": [kainat("r13", 570, 308, "WhatsApp message from Saith Assadullah recommending Miss Kainat's classes")],
};

const sameer = (n: number, width: number, height: number, alt: string): ReviewScreenshot => ({
  src: `/landing/teachers/sameer/r${n}.webp`,
  width,
  height,
  alt,
});

Object.assign(REVIEW_SCREENSHOTS, {
  "sameer-001": [sameer(1, 540, 650, "WhatsApp message from Ismail Khan, A2, about well-organised lessons")],
  "sameer-002": [sameer(2, 540, 682, "WhatsApp message from an A2 student about engaging, step-by-step teaching")],
  "sameer-003": [sameer(3, 540, 795, "WhatsApp message from an A2 student praising the material and suggesting a weekly reading day")],
  "sameer-004": [sameer(4, 540, 375, "WhatsApp message from Muhammad Imran, A2 Batch 1, about practice sessions and organised slides")],
  "sameer-005": [sameer(5, 540, 664, "WhatsApp message from Saif Khan, A2, about structured classes and study material")],
  "sameer-006": [sameer(6, 540, 631, "WhatsApp message from Muhammad Waseem, A2 Batch 1, about clear, well-prepared teaching")],
});
