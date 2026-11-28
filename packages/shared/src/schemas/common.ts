import { z } from "zod";

/** 프로젝트·옵션 ID. 소문자 영문·숫자·하이픈, 연속 하이픈 금지 (DATA_MODEL 3.1) */
export const idSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Invalid ID.");

/** YYYY-MM, 월은 01~12 (DATA_MODEL 3.3) */
export const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Invalid month.");

/** HTTPS URL만 허용 */
export const urlSchema = z
  .url()
  .refine((value) => value.startsWith("https://"), "URL must use HTTPS.");

/** 필수 문자열: 공백만 있는 값 거부 */
export const textSchema = z.string().trim().min(1);

export const periodSchema = z
  .object({
    start: monthSchema,
    end: monthSchema.nullable(),
  })
  .strict()
  .refine(({ start, end }) => end === null || end >= start, {
    message: "End month must not precede start month.",
    path: ["end"],
  });

export type Period = z.infer<typeof periodSchema>;

/** 배열 안 중복 금지 */
export const uniqueIds = (items: readonly string[]) => new Set(items).size === items.length;
