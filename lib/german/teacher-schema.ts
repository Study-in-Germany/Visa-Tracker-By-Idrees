import { z } from "zod";
import { SLUG_RE } from "./admin";

const text = (max: number) =>
  z.string().trim().max(max).transform((v) => v || null).nullable().optional();
const list = z.array(z.string().trim().min(1).max(120)).max(30).optional();

export const teacherFields = {
  name: z.string().trim().min(2).max(120),
  imageUrl: z
    .string()
    .trim()
    .max(500)
    .refine((v) => v === "" || /^(\/|https:\/\/)/.test(v), "Use a /path or https:// URL")
    .transform((v) => v || null)
    .nullable()
    .optional(),
  imageAlt: text(160),
  headline: text(160),
  tagline: text(160),
  intro: text(1200),
  philosophy: text(2000),
  academicBackground: text(1200),
  experience: text(1200),
  approach: text(2000),
  qualifications: list,
  specializations: list,
  levels: list,
  active: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(1000).optional(),
};

export const teacherCreateSchema = z.object({
  slug: z.string().trim().min(2).max(80).regex(SLUG_RE, "Lowercase letters, numbers and hyphens only"),
  ...teacherFields,
});

export const teacherPatchSchema = z.object(teacherFields).partial();
