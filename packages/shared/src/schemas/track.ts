import { z } from "zod";
import { idSchema, textSchema, uniqueIds, urlSchema } from "./common.ts";
import { resultSchema, troubleshootingSchema } from "./project.ts";

/** 프로필 섹션에서 직무별 화면과 지원 화면이 바꿔 쓰는 항목 */
export const DESIRED_ROLE_LABEL = "희망 직무";

/** 설계 그림 참조: 프로젝트의 설계 문서 제목. 이미지 파일은 프로젝트가 관리한다 */
const figureTitleSchema = textSchema.max(60);

/**
 * 직무별 화면 tracks/{id}.json (DD-025). 파일명 = id = 주소(/{id}/).
 * 이름·연락처·기술·프로젝트 상세는 원래 파일을 같이 쓰고, 그 직무에서만 필요한 내용만 둔다.
 */
export const trackSchema = z
  .object({
    id: idSchema.refine((id) => !["projects", "pdf", "404", "assets", "images", "new"].includes(id), "Reserved track ID."),
    /** 첫 화면 소개. profile.headline 대신 쓴다 */
    headline: textSchema.max(40),
    /** 프로필 섹션의 "희망 직무" 값 대신 쓴다 */
    desiredRole: textSchema.max(100),
    /** 운영 환경을 설명하는 프로젝트 */
    environment: z
      .object({
        project: idSchema,
        figure: figureTitleSchema,
        specs: z.array(z.object({ label: textSchema.max(20), value: textSchema.max(120) }).strict()).min(1).max(10),
      })
      .strict(),
    results: z.array(resultSchema).max(6),
    deployment: z
      .object({
        figure: figureTitleSchema,
        steps: z.array(z.object({ title: textSchema.max(40), detail: textSchema.max(200) }).strict()).min(1).max(8),
      })
      .strict(),
    incidents: z.array(troubleshootingSchema.extend({ project: idSchema }).strict()).max(8),
    safeguards: z.array(z.object({ title: textSchema.max(60), detail: textSchema.max(200), evidence: urlSchema.nullable() }).strict()).max(8),
    /** 앞에 보일 기술 그룹. 적지 않은 그룹은 원래 순서로 뒤에 온다 */
    techGroups: z.array(idSchema).refine(uniqueIds, "Duplicate group."),
    /** 보일 프로젝트와 순서, 이 직무와 관련된 담당 업무 */
    projects: z
      .array(z.object({ id: idSchema, summary: textSchema.max(120) }).strict())
      .min(1)
      .refine((items) => uniqueIds(items.map((x) => x.id)), "Duplicate project."),
  })
  .strict();

export type Track = z.infer<typeof trackSchema>;
