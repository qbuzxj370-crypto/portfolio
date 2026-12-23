import { z } from "zod";
import { idSchema, textSchema, uniqueIds } from "./common.ts";
import { trackSchema } from "./track.ts";

/**
 * 지원 화면 applications/{id}.json (DD-026). 파일명 = id = 주소(/{id}/).
 * 기준 화면에서 바꾸는 값만 둔다. 저장소가 공개이므로 업체 이름은 넣지 않는다.
 */
export const applicationSchema = z
  .object({
    id: trackSchema.shape.id,
    /** 기준 화면: 직무별 화면(tracks)의 id. null이면 메인 화면 */
    base: idSchema.nullable(),
    headline: trackSchema.shape.headline,
    /** PDF 표지의 큰 제목이기도 하다. 길면 표지가 한 페이지를 넘쳐 배포가 실패한다 */
    desiredRole: textSchema.max(40),
    techGroups: trackSchema.shape.techGroups,
    /** 보일 프로젝트와 순서. summary는 이 직무와 관련된 담당 업무이고 null이면 표시하지 않는다 */
    projects: z
      .array(z.object({ id: idSchema, summary: textSchema.max(120).nullable() }).strict())
      .min(1)
      .refine((items) => uniqueIds(items.map((x) => x.id)), "Duplicate project."),
  })
  .strict();

export type Application = z.infer<typeof applicationSchema>;

/** 업체 메모. 공개 저장소에 두지 않고 관리자 API만 읽는 Cloudflare KV에 둔다 (DD-026) */
export const applicationNoteSchema = z.object({ company: z.string().trim().max(60), memo: z.string().trim().max(1000) }).strict();

export type ApplicationNote = z.infer<typeof applicationNoteSchema>;

/** 저장 요청: 지원 화면과 업체 메모를 함께 보낸다. note는 커밋에 들어가지 않는다 */
export const applicationSaveSchema = applicationSchema.extend({ note: applicationNoteSchema }).strict();
