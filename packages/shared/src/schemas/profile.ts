import { z } from "zod";
import { textSchema, urlSchema } from "./common.ts";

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
    /** 직접 쓴 기술 글 모음(블로그 등). 없으면 연락 섹션에서 숨긴다 */
    blog: urlSchema.nullable(),
  })
  .strict();

export type Profile = z.infer<typeof profileSchema>;
