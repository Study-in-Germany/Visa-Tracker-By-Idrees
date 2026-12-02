import Image from "next/image";
import { teacherInitials, type TeacherProfile } from "../config/teacher-stories";

/** Real photograph when available; otherwise a typographic monogram — never a generated portrait. */
export default function TeacherPortrait({
  teacher,
  sizes,
  priority,
  className = "",
}: {
  teacher: Pick<TeacherProfile, "name" | "image" | "imageAlt">;
  sizes: string;
  priority?: boolean;
  className?: string;
}) {
  return (
    <div className={`relative aspect-[4/5] w-full overflow-hidden rounded-[8px] bg-[#E8E6E1] ${className}`}>
      {teacher.image ? (
        <Image
          src={teacher.image}
          alt={teacher.imageAlt ?? teacher.name}
          fill
          sizes={sizes}
          priority={priority}
          className="object-cover object-[50%_20%]"
        />
      ) : (
        <span
          aria-hidden="true"
          className="absolute inset-0 flex items-end p-5 text-[clamp(3rem,8vw,5.5rem)] font-semibold leading-none tracking-[-0.05em] text-[#151515]/25"
        >
          {teacherInitials(teacher.name)}
        </span>
      )}
    </div>
  );
}
