import { z } from "zod";
import { idSchema, periodSchema, textSchema, urlSchema } from "./common.ts";

/** profile.json (DATA_MODEL 10.1) */
export const profileSchema = z
  .object({
    name: textSchema,
    headline: textSchema,
    introduction: textSchema,
    status: textSchema.nullable(),
    email: z.email().nullable(),
    github: urlSchema.nullable(),
    notion: urlSchema.nullable(),
    resume: urlSchema.nullable(),
    /** 직접 쓴 기술 글 모음(블로그 등). 없으면 연락 구역에서 숨긴다 */
    blog: urlSchema.nullable(),
  })
  .strict();

/** experiences.json (DATA_MODEL 10.2) */
export const experienceSchema = z
  .object({
    id: idSchema,
    type: z.enum(["education", "work", "activity"]),
    title: textSchema,
    organization: textSchema.nullable(),
    period: periodSchema,
    description: textSchema.nullable(),
    order: z.number().int().positive(),
  })
  .strict();

export const experienceListSchema = z
  .object({ items: z.array(experienceSchema) })
  .strict()
  .refine(({ items }) => new Set(items.map((item) => item.id)).size === items.length, {
    message: "Experience IDs must be unique.",
  });

export type Profile = z.infer<typeof profileSchema>;
export type Experience = z.infer<typeof experienceSchema>;
export type ExperienceList = z.infer<typeof experienceListSchema>;
