import Link from "next/link";
import { reviewerLabel, reviewerMeta, reviewTitle, teacherHref, type TeacherReview } from "../config/teacher-stories";

export interface WallItem {
  review: TeacherReview;
  /** Set on combined walls so every review is attributed to the right teacher. */
  teacher?: { name: string; slug: string };
}

/**
 * Directly readable testimonial wall: complete original reviews in variable-height cards,
 * flowing in CSS columns (1 / 2 / 3 as space allows). Nothing is truncated, selected or animated.
 */
export default function TestimonialWall({ items, id, className = "md:columns-2 xl:columns-3" }: { items: WallItem[]; id?: string; className?: string }) {
  return (
    <ul id={id} className={`columns-1 gap-x-10 ${className} [&>li]:break-inside-avoid`}>
      {items.map(({ review: r, teacher }) => {
        const title = reviewTitle(r);
        const meta = reviewerMeta(r);
        return (
          <li key={r.id} data-reveal className="mb-10 border-t border-[#151515]/15 pt-5">
            <figure>
              <span aria-hidden="true" className="block h-5 text-[34px] font-semibold leading-none text-[#C83228]">
                &ldquo;
              </span>
              {title ? <p className="mt-2 text-[17px] font-semibold leading-[1.3] tracking-[-0.015em] text-[#151515]">{title}</p> : null}
              <blockquote className="mt-3 whitespace-pre-line text-[15px] leading-[1.65] text-[#2a2a29]">{r.content}</blockquote>
              <figcaption className="mt-4 text-[13px] leading-[1.5] text-[#686866]">
                <span className="font-semibold text-[#151515]">{reviewerLabel(r)}</span>
                {meta ? <span> · {meta}</span> : null}
                {teacher ? (
                  <span className="block">
                    About{" "}
                    <Link href={teacherHref(teacher.slug)} className="font-semibold text-[#151515] underline decoration-[#151515]/25 underline-offset-4 hover:decoration-[#151515]">
                      {teacher.name}
                    </Link>
                  </span>
                ) : null}
              </figcaption>
            </figure>
          </li>
        );
      })}
    </ul>
  );
}
