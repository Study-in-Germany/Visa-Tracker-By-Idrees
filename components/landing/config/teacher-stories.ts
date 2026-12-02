/**
 * Teacher spotlights & student stories — single content source.
 *
 * To add a teacher: append to TEACHER_PROFILES.
 * To add a review: append to TEACHER_REVIEWS with the teacher's `teacherId`.
 * Nothing else needs to change; the UI derives counts, chapters, featured
 * stories and navigation from this data.
 *
 * Rules: never edit `content` for marketing purposes, never invent names or
 * photos, never include phone numbers or chat excerpts. Set `studentName` to
 * null unless the student has given permission to be named.
 */

export interface TeacherReview {
  id: string;
  teacherId: string;
  /** null → rendered as "Anonymous student". */
  studentName: string | null;
  /** Optional, only with consent. Never fabricate. */
  studentImage?: string;
  courseLevel?: string;
  batch?: string;
  /** Editorial label added by us — kept separate from the student's words. */
  topic?: string;
  /** Editorial headline for the story reader; never presented as the student's words. */
  editorialTitle?: string;
  /** Title written by the student when submitting through the platform. */
  studentTitle?: string;
  /** IMPORTED = collected elsewhere and entered by an admin; PLATFORM = submitted through an invitation. */
  source?: "IMPORTED" | "PLATFORM";
  /** True only when tied to a redeemed review invitation. */
  verified?: boolean;
  /** Original student text, untouched. Paragraphs are separated by blank lines. */
  content: string;
  /** A verbatim sentence from `content`. */
  featuredQuote?: string;
  isFeatured?: boolean;
  published: boolean;
}

export interface TeacherProfile {
  id: string;
  slug: string;
  name: string;
  image?: string;
  imageAlt?: string;
  courseLevels?: string[];
  tagline?: string;
  /** Everything below is optional and only rendered when genuinely provided. */
  headline?: string;
  intro?: string;
  philosophy?: string;
  academicBackground?: string;
  qualifications?: string[];
  experience?: string;
  approach?: string;
  specializations?: string[];
  /** Short facts taken from the teacher's own profile text, shown identically for every teacher. */
  experienceLabel?: string;
  germanLevel?: string;
}

export interface Teacher extends TeacherProfile {
  reviews: TeacherReview[];
  reviewCount: number;
}

const TEACHER_FACTS: Record<string, Pick<TeacherProfile, "experienceLabel" | "germanLevel">> = {
  "saad-hamayun-butt": { experienceLabel: "10 years", germanLevel: "B2" },
  kainat: { experienceLabel: "4 years", germanLevel: "C1" },
  sameer: { experienceLabel: "2 years", germanLevel: "B1" },
};

export const TEACHER_PROFILES: TeacherProfile[] = [
  {
    id: "saad-hamayun-butt",
    slug: "saad-hamayun-butt",
    name: "Mr. Saad Hamyaun Butt",
    image: "/landing/teachers/saad-hamayun-butt.png",
    imageAlt: "Portrait of Mr. Saad Hamyaun Butt",
    courseLevels: ["A1"],
    tagline: "Through the eyes of his students.",
    headline: "Senior German Language Instructor",
    intro:
      `With 10 years of teaching experience and German Language Level B2, Sir Saad is a senior and highly experienced instructor. He has successfully taught hundreds of students and is known for his structured teaching style, clear concepts, and student-friendly approach.

He is currently teaching A1 batches in our community and has played a key role in building a strong foundation for beginners in the German language.`,
  },
  {
    id: "kainat-iftikhar",
    slug: "kainat",
    name: "Miss Kainat",
    image: "/landing/teachers/kainat-iftikhar.png",
    imageAlt: "Portrait of Miss Kainat",
    courseLevels: ["A2", "B1"],
    tagline: "In their own words.",
    headline: "Your German Teacher in Germany 🇩🇪",
    intro: `Learn German with Miss Kainat, a C1-certified German language teacher based in Germany with four years of teaching experience. Her classes focus on structured learning, daily speaking practice and 100% practical learning for real-life situations.

She is currently teaching the A2 and B1 batches; the reviews below also include her earlier A1 batches.`,
    philosophy: "Learn Real German, Not Just Book German.",
  },
  {
    id: "sameer",
    slug: "sameer",
    name: "Mr. Sameer",
    image: "/landing/teachers/sameer.webp",
    imageAlt: "Portrait of Mr. Sameer",
    courseLevels: ["A2"],
    tagline: "Through the eyes of his students.",
    headline: "German Language Instructor",
    intro: `With two years of teaching experience and German language proficiency at the B1 level, Mr. Sameer is a dedicated instructor currently preparing for his B2 examination. He is known for his commitment to his students and his clear, effective teaching style.

He is currently teaching the A2 batch in our community, helping students develop strong German language skills for their academic and professional journeys.`,
  },
];

export const TEACHER_REVIEWS: TeacherReview[] = [
  {
    id: "saad-hamayun-butt-001",
    teacherId: "saad-hamayun-butt",
    editorialTitle: "A classroom where everyone is heard.",
    source: "IMPORTED",
    studentName: null,
    topic: "Speaking & Classroom Engagement",
    featuredQuote: "Yesterday the speaking session was very fruitful.",
    content: `Aoa sir

Yesterday the speaking session was very fruitful. The way you interact with every single student is quiet impressive and really appreciating.

The way you teach is very attractive and the good thing you listen everyone in the class.

The most attractive thing are the techniques and tricks about learning is very good. I really like the teaching method

Good work sir 💕`,
    published: true,
  },
  {
    id: "saad-hamayun-butt-002",
    teacherId: "saad-hamayun-butt",
    editorialTitle: "Easy to understand, hard to find.",
    source: "IMPORTED",
    studentName: null,
    topic: "Teaching Methodology",
    featuredQuote: "You make everything so easy to understand.",
    content: `Sir, the way you teach is really amazing. You make everything so easy to understand. It’s hard to find this kind of teaching, especially in an almost free course. Really appreciate your efforts!`,
    published: true,
  },
  {
    id: "saad-hamayun-butt-003",
    teacherId: "saad-hamayun-butt",
    editorialTitle: "Finally understanding the language.",
    source: "IMPORTED",
    studentName: "Minahil Mudusar",
    courseLevel: "Intensive German A1",
    batch: "1",
    topic: "Learning Experience & Progress",
    featuredQuote: "After learning from sir, I finally understand the language.",
    content: `I joined an Intensive German A1 course four weeks ago with Sir Saad, and it has been an excellent experience. The syllabus was covered in a short time with a very clear and well-structured outline.

Our queries are always welcomed and resolved immediately, and the class timing decided through polling made it very comfortable for me to join. Sor's grip on pronunciation, reading, writing, and listening is outstanding.

I had previously taken A1 from NUML ISLAM, but it was not fruitful. After learning from sir, I finally understand the language. Whatever progress I have made is because of your efforts and patience sir.

Highly recommended. Thank you, Sir!

Warm regards,
Minahil Mudusar`,
    published: true,
  },
  {
    id: "saad-hamayun-butt-004",
    teacherId: "saad-hamayun-butt",
    editorialTitle: "Learning that starts at the beginning.",
    source: "IMPORTED",
    studentName: "Arfa",
    courseLevel: "German A1",
    batch: "1",
    topic: "Beginner-Friendly Learning",
    featuredQuote: "Sir Saad is a wonderful teacher who makes learning simple and engaging.",
    isFeatured: true,
    content: `I've been attending Sir Saad's A1 German classes since 1st November, and my overall experience has been excellent. Before joining, I tried learning German on my own through YouTube lectures, but most of them were quite advanced and often left me confused. What makes this class different is that everything is taught strictly at the A1 level, keeping beginners in mind, so we can build our understanding step by step without feeling overwhelmed.

Sir Saad is a wonderful teacher who makes learning simple and engaging. He patiently addresses every query, takes a pause whenever someone needs clarification, and makes sure everyone understands before moving forward.

The classes are also well-paced, neither too lengthy nor overwhelming, which makes learning enjoyable. I genuinely appreciate his teaching style and the effort he puts into making German easy for beginners. Highly recommended for anyone starting their German language journey!`,
    published: true,
  },
  {
    id: "saad-hamayun-butt-005",
    teacherId: "saad-hamayun-butt",
    studentName: null,
    source: "IMPORTED",
    topic: "Motivation, Structure & Consistency",
    editorialTitle: "Finding motivation again.",
    featuredQuote: "What I appreciate most is the motivation and consistency this experience has brought back.",
    content: `Honestly, I started off feeling quite demotivated. There are so many learning resources available online, but I felt like I needed something more — a proper structure, regular guidance, and that little push to stay consistent, just like we get in a university environment.

I wasn't really expecting much at first, but the experience turned out to be amazing. Everything has been so smooth and well-organised. The punctuality, attention to detail, and overall way of managing things have been excellent.

What I appreciate most is the motivation and consistency this experience has brought back. Overall, it's been a really great experience, and I'm genuinely happy with how everything has turned out.

Highly recommended!`,
    published: true,
  },
  {
    id: "saad-hamayun-butt-006",
    teacherId: "saad-hamayun-butt",
    studentName: "Syed Sibtain",
    source: "IMPORTED",
    courseLevel: "German A1",
    batch: "1",
    topic: "Grammar & Teaching Methodology",
    editorialTitle: "Making difficult German feel simple.",
    featuredQuote: "You explain difficult German sentences and verb forms in easy steps, and that has helped me learn a lot.",
    content: `Aoa Sir

I am very happy with how you teach. You explain difficult German sentences and verb forms in easy steps, and that has helped me learn a lot. Thank you for being patient with me. I wish you great success in your career. 💕✨`,
    published: true,
  },
  {
    id: "saad-hamayun-butt-007",
    teacherId: "saad-hamayun-butt",
    studentName: null,
    source: "IMPORTED",
    topic: "Online Classes & Supportive Environment",
    editorialTitle: "Friendly, clear and well organised.",
    featuredQuote: "The teaching method is excellent, and the instructor explains everything in a clear, simple, and effective way.",
    content: `I am really satisfied with my experience of taking online German language classes. The teaching method is excellent, and the instructor explains everything in a clear, simple, and effective way. The classes are interactive, well-organized, and very helpful in improving my German language skills. I especially appreciate the teacher's patience, cooperation, and dedication to helping students learn. I highly recommend these classes to anyone who wants to learn German in a friendly and supportive environment.`,
    published: true,
  },
  {
    id: "kainat-iftikhar-001",
    teacherId: "kainat-iftikhar",
    source: "IMPORTED",
    studentName: null,
    topic: "Teaching Commitment",
    editorialTitle: "Commitment beyond the schedule.",
    featuredQuote: "What I appreciate most is your commitment to the students.",
    content: `Madam you are very polite, kind, and dedicated teacher. Your teaching techniques are excellent and the way you explains every topic is easy-to-understand. What I appreciate most is your commitment to the students. Even if someone misses a class, you take an extra 20 minutes before the scheduled class to explain the missed lesson and make sure they don't fall behind. This shows how responsible, supportive, and passionate you are about teaching. Thank you 😊`,
    published: true,
  },
  {
    id: "kainat-iftikhar-002",
    teacherId: "kainat-iftikhar",
    source: "IMPORTED",
    studentName: null,
    courseLevel: "A1",
    topic: "Daily Speaking Practice",
    editorialTitle: "Daily speaking practice.",
    featuredQuote: "I have improved a lot in my A1 batch.",
    isFeatured: true,
    content: `I am really grateful to Miss Kainat for her amazing support and guidance. The way she explains every topic makes German feel so easy and interesting.

What I like the most is her focus on daily speaking practice and real-life vocabulary. I have improved a lot in my A1 batch.

Thank you Miss Kainat, you are a wonderful teacher! 🇩🇪✨`,
    published: true,
  },
  {
    id: "kainat-iftikhar-003",
    teacherId: "kainat-iftikhar",
    source: "IMPORTED",
    studentName: "Adil",
    courseLevel: "A1",
    batch: "2",
    topic: "Teaching Strategies",
    featuredQuote: "I can genuinely appreciate your effort, dedication, and teaching strategies.",
    content: `A1:

I recently joined this class, and even in just 3 4 days, I can genuinely appreciate your effort, dedication, and teaching strategies. Your way of explaining things makes learning easier and more interesting. Looking forward to learning more from you. Thank you for your hard work!`,
    published: true,
  },
  {
    id: "kainat-iftikhar-004",
    teacherId: "kainat-iftikhar",
    source: "IMPORTED",
    studentName: null,
    topic: "Practical Vocabulary & Constructive Feedback",
    featuredQuote: "I truly appreciate how you prioritize daily speaking and practical vocabulary over just textbook work",
    content: `Thank you so much for your effort and guidance, Miss Kainat! Your teaching experience really shows in how smoothly you run the classes, and I truly appreciate how you prioritize daily speaking and practical vocabulary over just textbook work which makes the language feel much more approachable. As we progress, I’d love to do even more interactive speaking drills or quick everyday roleplays so we can practice thinking on our feet. My main goal is to be able to hold basic conversations by the end of these classes, and I’m very hopeful we’ll get there, InshAllah!`,
    published: true,
  },
  {
    id: "kainat-iftikhar-005",
    teacherId: "kainat-iftikhar",
    source: "IMPORTED",
    studentName: null,
    courseLevel: "A1",
    topic: "Interactive Classes",
    featuredQuote: "Everyone gets encouraged to participate during class, which helps us catch our mistakes early and build confidence.",
    content: `Hallo, I am sharing my feedback for Miss Kainat.

She is a great teacher and explains learning techniques really clearly. She has made picking up German much easier, and I really enjoy the interactive sessions. Everyone gets encouraged to participate during class, which helps us catch our mistakes early and build confidence. Even when something doesn’t click on the first try, she patiently explains it multiple times. I am looking forward to learning more from her!

Ciao!`,
    published: true,
  },
  {
    id: "kainat-iftikhar-006",
    teacherId: "kainat-iftikhar",
    source: "IMPORTED",
    studentName: "Muhammad Hayat",
    courseLevel: "A1",
    batch: "Nov 2026",
    topic: "Genuine Understanding",
    editorialTitle: "Teaching for genuine understanding.",
    featuredQuote: "What I like most about your teaching is that you don't just teach us German; you make sure we actually understand it.",
    isFeatured: true,
    content: `A1 New Batch Nov2026.

AOA!!

What I like most about your teaching is that you don't just teach us German; you make sure we actually understand it. Every lesson is well explained, organized, and delivered with dedication. Your efforts and encouragement motivate us to keep improving. Thank you so much "Miss Kainat Iftikhar" for your encouragement and support!!!!`,
    published: true,
  },
  {
    id: "kainat-iftikhar-007",
    teacherId: "kainat-iftikhar",
    source: "IMPORTED",
    studentName: null,
    courseLevel: "B1",
    batch: "1",
    topic: "B1 Skills & Materials",
    featuredQuote: "After every lecture, she shares worksheets and notes from the daily lessons",
    content: `I am a B1 student, and I am attending B1 classes with Mam Kainat. Her teaching style is really good and different from others, especially when it comes to Schreiben, Sprechen, and grammar structures.

After every lecture, she shares worksheets and notes from the daily lessons, which help us practice and improve our German.

Thank you so much, Mam Kainat, for your valuable time, effort, and support.`,
    published: true,
  },
  {
    id: "kainat-iftikhar-008",
    teacherId: "kainat-iftikhar",
    source: "IMPORTED",
    studentName: null,
    courseLevel: "A1",
    topic: "Structure & Time Management",
    featuredQuote: "Every session runs on schedule with strong time management",
    content: `Feedback for A1 German classes by Miss Kainat.

I really enjoyed learning German A1 with Miss Kainat. Her teaching style is professional, patient, and very accommodating to different learning paces. Every session runs on schedule with strong time management, and the syllabus is thoughtfully composed to build a solid foundation step by step. A great choice for anyone starting out with German.`,
    published: true,
  },
  {
    id: "kainat-iftikhar-009",
    teacherId: "kainat-iftikhar",
    source: "IMPORTED",
    studentName: null,
    courseLevel: "B1",
    topic: "Confidence",
    editorialTitle: "Confidence and practical learning.",
    featuredQuote: "I lacked confidence when we started, but your effective methods have helped me believe that I can successfully learn German.",
    isFeatured: true,
    content: `Feedback for B1 classes conducted by Miss kainat iftikhar

I wanted to thank you for your wonderful teaching in our B1 course. I lacked confidence when we started, but your effective methods have helped me believe that I can successfully learn German. 😊`,
    published: true,
  },
  {
    id: "kainat-iftikhar-010",
    teacherId: "kainat-iftikhar",
    source: "IMPORTED",
    studentName: null,
    topic: "Pace & Honest Feedback",
    featuredQuote: "The instructor is kind, explains everything clearly, and doesn't mind when anyone asks for further clarification.",
    content: `Overall, my experience of learning German has been very good. The instructor is kind, explains everything clearly, and doesn't mind when anyone asks for further clarification.

However, as a total beginner in German and handling a bunch of tasks simultaneously, I found the pace of the course fast. I think this is partly because I haven't given it enough time, and the pace of learning varies from person to person. I had never learned from intensive courses before; I usually follow recorded lectures, which is why it felt a little fast to me.

In conclusion, I would say that if a person attends lectures consistently and also gives 1-2 hours separately on a regular basis, this is the best resource to learn German.`,
    published: true,
  },
  {
    id: "kainat-iftikhar-011",
    teacherId: "kainat-iftikhar",
    source: "IMPORTED",
    studentName: null,
    courseLevel: "A1",
    topic: "Exam-Style Practice",
    featuredQuote: "Your teaching method is very good and very easy to understand.",
    content: `Feedback about A1 Class

Hello Mam,

Your teaching method is very good and very easy to understand. I am happy and satisfied by choosing class with you.

One suggestion, if we are trained based on real A1 like all 4 modules, Hören, Lesen, Schreiben, Sprechen, then it will be much good. But maybe with the passage of time we will cover it.

Thank you so much`,
    published: true,
  },
  {
    id: "kainat-iftikhar-012",
    teacherId: "kainat-iftikhar",
    source: "IMPORTED",
    studentName: "Mazhar Ali",
    courseLevel: "A1",
    topic: "Extra Support & Feedback",
    editorialTitle: "Extra support and detailed feedback.",
    featuredQuote: "Creates a friendly and comfortable class environment, explains everything step by step, appreciates students' questions, and provides extra examples.",
    isFeatured: true,
    content: `Feedback for the A1 classes conducted by Miss Kainat Iftikhar

Extra support in Class Duration:

The class duration is one hour, but still maam start it 20 mins earler to revise the last lecture and address the students qs, moreover she also teacher for extra time after the class to deliver the lecture with full explanations.

Class Environment & Teaching Style: Creates a friendly and comfortable class environment, explains everything step by step, appreciates students' questions, and provides extra examples.

Notes Sharing & Guidelines:

Teaxher share well-organized class notes along with additional detailed notes and guidelines covering all important topics.

Assignments & Feedback: she gives regular assignments and homework, and she followed it timely and she give very detailed feedback highlighting strengths, weaknesses, and areas for improvement.

Regards Mazhar Ali, A1 Student`,
    published: true,
  },
  {
    id: "kainat-iftikhar-013",
    teacherId: "kainat-iftikhar",
    source: "IMPORTED",
    studentName: "Saith Assadullah",
    topic: "Speaking Confidence",
    editorialTitle: "Speaking confidently.",
    featuredQuote: "She always motivates us to speak confidently.",
    isFeatured: true,
    content: `Learning German with Miss Kainat has been the best decision!

Her classes are clear, friendly and full of speaking practice.

She always motivates us to speak confidently.

Highly recommended! 🇩🇪`,
    published: true,
  },
  {
    id: "sameer-001",
    teacherId: "sameer",
    source: "IMPORTED",
    studentName: "Ismail Khan",
    courseLevel: "A2",
    topic: "Structured Lessons & Teaching Effectiveness",
    featuredQuote: "Your classes were the right pick.",
    content: `Asalam u alikum Sir.
Hope you are doing great.

Honestly sir your lectures are well organised and you teach them so well that I can confidently say that I never thought that I have to go through that topic again.

Sir before starting this course I was very confused about that where should I start my A2 course. And honestly Your classes were the right pick.

Thank you again for all your effort, patience, and encouragement, it truly means a lot. Looking forward to continuing our lessons and learning even more!

May Allah bless you with good health and happiness. 🙌🏻❤️

Viele Grüße
Ismail khan`,
    published: true,
  },
  {
    id: "sameer-002",
    teacherId: "sameer",
    source: "IMPORTED",
    studentName: null,
    topic: "Beginner-Friendly & Engaging Teaching",
    featuredQuote: "Your teaching style is quite engaging and the way you break down concepts and explain things step by step makes it much easier to understand especially for beginners.",
    content: `Salam sir. Hope all is good.

I would say these past two weeks have been a really good learning experience. I genuinely appreciate the effort and dedication you put into each class. Your teaching style is quite engaging and the way you break down concepts and explain things step by step makes it much easier to understand especially for beginners.

I also like that you make sure everyone is following along instead of simply rushing through the topics. Looking forward to the upcoming classes and hopefully becoming more confident in speaking and understanding German. Thank you for all your efforts🌸😊`,
    published: true,
  },
  {
    id: "sameer-003",
    teacherId: "sameer",
    source: "IMPORTED",
    studentName: null,
    topic: "Course Material, Vocabulary & Constructive Feedback",
    featuredQuote: "The course content is good and engaging and course material is also very good.",
    content: `Aoa. The course content is good and engaging and course material is also very good. The idea of tests and marking is also very nice cz it tells k mistakes kai hui.

There is just one improvement that I think will help a lot. Jesay hmre courses mn englihs or urdu ka literature hota tha it used to help us remember vocabulary with full sentences and repeated patterns. Tou if we can include one reading day in our class jis mn koi choti si story ho per week that would be great. Schools mn hm sb bari bari kuch sentences parha krtay thay then th eteacher would repeat with correct pronunciation and then translate it tou hm un words k meanings likh lia krtay thay and thats how hmra vocabulary ka bank automatically aik story say link ho k bnta jata tha. Im using anki but i feel k jb tk mn story mn na parhun mjhy woh words esay yad nhi rehtay.`,
    published: true,
  },
  {
    id: "sameer-004",
    teacherId: "sameer",
    source: "IMPORTED",
    studentName: "Muhammad Imran",
    courseLevel: "A2",
    batch: "1",
    topic: "Teaching Dedication & Practice Sessions",
    featuredQuote: "Your slides are very well organized and easy to understand.",
    content: `Dear Sir, My experience regarding learning German A2 level so far is superb. I really like your teaching and dedication for us to learn. The tips and tricks you share on the board are very helpful, especially the practice sessions engaging all of us is worth appreciating. Your slides are very well organized and easy to understand. Thank you for your continued support and excellent teaching.`,
    published: true,
  },
  {
    id: "sameer-005",
    teacherId: "sameer",
    source: "IMPORTED",
    studentName: "Saif Khan",
    courseLevel: "A2",
    topic: "Course Structure & Learning Resources",
    featuredQuote: "The study material is well-prepared, well-organized, and highly relevant to both the exam level and daily German conversation.",
    content: `have been attending the A2 classes for the last 2 weeks and my experience has been excellent.

1) The classes are always on time and well-structured within their scheduled limits.

2) The study material is well-prepared, well-organized, and highly relevant to both the exam level and daily German conversation.

3) The practice materials and exercises, especially the reading exercises, are also very helpful.

4) One suggestion for improvement would be to introduce a more structured participation strategy so that all students can actively participate in exercises, homework, and worksheets.

Regards Saif Khan..`,
    published: true,
  },
  {
    id: "sameer-006",
    teacherId: "sameer",
    source: "IMPORTED",
    studentName: "Muhammad Waseem",
    courseLevel: "A2",
    batch: "1",
    topic: "Teaching Methodology & Preparation",
    featuredQuote: "The best thing about you is that you always come well prepared and present everything to us in a very clear and organized way.",
    content: `For Sir Sameer

Sir you teach very well. You are very hardworking and your way of teaching is truly unique.

I have also learned German from other teachers but your teaching style is the best. You repeat things again and again so that we can understand them properly and during the lecture you always ask us if there is anything we did not understand.

The best thing about you is that you always come well prepared and present everything to us in a very clear and organized way.

Thank you so much for your efforts Sir.`,
    published: true,
  },
];

/** Reviews longer than this open in the reader instead of showing inline. */
export const INLINE_REVIEW_MAX_CHARS = 280;

export const reviewNeedsReader = (r: TeacherReview) => r.content.length > INLINE_REVIEW_MAX_CHARS;

export const reviewerLabel = (r: TeacherReview) => r.studentName?.trim() || "Anonymous student";

export const reviewerMeta = (r: TeacherReview) =>
  [r.courseLevel, r.batch ? `Batch ${r.batch}` : null].filter(Boolean).join(" · ");

/**
 * Joins reviews to teachers. Drops unpublished reviews, reviews whose teacher
 * does not exist, and duplicate ids; teachers with no published reviews are
 * omitted from story chapters unless `includeEmpty` (profiles still list them).
 */
export function getTeachers(
  profiles: TeacherProfile[] = TEACHER_PROFILES,
  reviews: TeacherReview[] = TEACHER_REVIEWS,
  opts: { includeEmpty?: boolean } = {}
): Teacher[] {
  const seen = new Set<string>();
  const byTeacher = new Map<string, TeacherReview[]>();
  for (const r of reviews) {
    if (!r.published || seen.has(r.id)) continue;
    seen.add(r.id);
    const list = byTeacher.get(r.teacherId) ?? [];
    list.push(r);
    byTeacher.set(r.teacherId, list);
  }
  return profiles
    .map((p) => {
      const list = byTeacher.get(p.id) ?? [];
      return { ...TEACHER_FACTS[p.slug], ...p, image: p.image ?? TEACHER_PROFILES.find((x) => x.slug === p.slug)?.image, imageAlt: p.imageAlt ?? TEACHER_PROFILES.find((x) => x.slug === p.slug)?.imageAlt, reviews: list, reviewCount: list.length };
    })
    .filter((t) => opts.includeEmpty || t.reviewCount > 0);
}

/** Featured story first, remaining stories in source order. */
export function orderReviews(reviews: TeacherReview[]): TeacherReview[] {
  const featured =
    reviews.find((r) => r.isFeatured) ??
    [...reviews].sort((a, b) => b.content.length - a.content.length)[0];
  return featured ? [featured, ...reviews.filter((r) => r.id !== featured.id)] : reviews;
}

/** Short verbatim quote for previews: the editorial pick, else the first sentence(s) of the original text. */
export function quoteOf(r: TeacherReview, max = 150): string {
  if (r.featuredQuote) return r.featuredQuote;
  const flat = r.content.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const sentence = flat.match(/^.{20,}?[.!?](?=\s|$)/)?.[0];
  if (sentence && sentence.length <= max) return sentence;
  return `${flat.slice(0, max).replace(/\s+\S*$/, "")}…`;
}

export const reviewTitle = (r: TeacherReview) => r.editorialTitle ?? r.studentTitle ?? null;

/** Facts derived only from published reviews — never invented. */
export function reviewFacts(reviews: TeacherReview[]) {
  const uniq = (xs: (string | undefined)[]) => Array.from(new Set(xs.filter((x): x is string => !!x)));
  return {
    count: reviews.length,
    levels: uniq(reviews.map((r) => r.courseLevel)),
    batches: uniq(reviews.map((r) => r.batch)),
    topics: uniq(reviews.map((r) => r.topic)),
  };
}

export const teacherHref = (slug: string) => `/german-classes/teachers/${slug}`;
export const reviewHref = (slug: string) => `${teacherHref(slug)}/review`;

export function teacherInitials(name: string) {
  return name
    .replace(/^(sir|miss|ms|mr|mrs)\.?\s+/i, "")
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

/** "6 student stories · German A1 · Batch 1" — built only from real published data. */
export function factsLine(t: Teacher) {
  const f = reviewFacts(t.reviews);
  const parts = [`${f.count} student ${f.count === 1 ? "story" : "stories"}`];
  const levels = t.courseLevels?.length ? t.courseLevels : f.levels;
  if (levels.length) parts.push(`German ${levels.join(", ").replace(/German\s+/g, "")}`);
  if (f.batches.length) parts.push(f.batches.length === 1 ? `Batch ${f.batches[0]}` : `${f.batches.length} batches`);
  return parts.join(" · ");
}

/** Splits a profile intro into paragraphs (blank-line separated). */
export const introParagraphs = (intro: string) =>
  intro.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

/**
 * A short, hand-picked set for the interactive switcher. Every review stays reachable in the full reader.
 * Used only once at least three reviews are featured; a new submission arriving via ?r= is always included.
 */
export function featuredSubset(reviews: TeacherReview[], alsoId?: string): TeacherReview[] {
  const feat = reviews.filter((r) => r.isFeatured || r.id === alsoId);
  return feat.length >= 3 ? feat : reviews;
}
