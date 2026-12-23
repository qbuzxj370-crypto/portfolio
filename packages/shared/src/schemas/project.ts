import { z } from "zod";
import { idSchema, periodSchema, textSchema, uniqueIds, urlSchema } from "./common.ts";

const diagramNodeSchema = z
  .object({
    label: textSchema.max(24),
    sub: textSchema.max(24).nullable(),
    emphasis: z.boolean(),
  })
  .strict();

export const diagramSchema = z
  .object({
    nodes: z
      .array(diagramNodeSchema)
      .min(2)
      .max(6)
      .refine((nodes) => nodes.filter((node) => node.emphasis).length <= 1, {
        message: "At most one node can be emphasized.",
      }),
  })
  .strict();

/** 프로젝트 이미지 경로. 대표 이미지·기능 화면·설계 문서가 같은 규칙을 쓴다 */
const imagePathSchema = z
  .string()
  .regex(/^\/images\/projects\/[a-z0-9][a-z0-9-]*\.(?:jpg|jpeg|png|webp)$/, "Invalid image path.");

/** 근거 링크: 그 항목을 구현한 코드·PR·커밋 (DD-022) */
const evidenceSchema = urlSchema.nullable();

/** 기술적 의사결정: 무엇을 골랐고, 무엇과 비교했고, 왜 골랐는가 (DD-018) */
const decisionSchema = z
  .object({
    choice: textSchema.max(80),
    alternatives: z.array(textSchema.max(80)).max(5),
    reason: textSchema.max(300),
    evidence: evidenceSchema,
  })
  .strict();

/**
 * 측정 결과. 측정 조건은 필수다: 조건 없는 숫자를 스키마가 막는다 (DD-018, "측정하지 않은 수치는 쓰지 않는다")
 * before가 없으면 전후 비교가 아닌 단일 측정값이다.
 */
export const resultSchema = z
  .object({
    metric: textSchema.max(60),
    before: textSchema.max(40).nullable(),
    after: textSchema.max(40),
    condition: textSchema.max(200),
  })
  .strict();

/** 배경과 목표: 누가 무엇이 불편했고 무엇을 목표로 했는가 */
const problemSchema = z.object({ title: textSchema.max(60), detail: textSchema.max(200) }).strict();

/** 주요 기능: 사용자에게 보이는 기능과 화면 */
const featureSchema = z
  .object({
    title: textSchema.max(60),
    description: textSchema.max(200),
    image: imagePathSchema.nullable(),
    evidence: evidenceSchema,
  })
  .strict();

/** 설계 자료: 아키텍처·배포·ERD·유즈케이스 등 그림 */
const figureSchema = z
  .object({
    title: textSchema.max(60),
    description: textSchema.max(200).nullable(),
    image: imagePathSchema,
  })
  .strict();

/** 문제 해결: 증상 → 원인 → 해결 → (측정한) 결과 */
export const troubleshootingSchema = z
  .object({
    title: textSchema.max(80),
    symptom: textSchema.max(300),
    cause: textSchema.max(300),
    solution: textSchema.max(300),
    result: resultSchema.nullable(),
    evidence: evidenceSchema,
  })
  .strict();

/** 회고: Keep(유지할 점) / Problem(문제점) / Try(시도할 점). 모두 비면 섹션을 숨긴다 */
const retrospectiveSchema = z
  .object({
    keep: z.array(textSchema.max(200)).max(5),
    problem: z.array(textSchema.max(200)).max(5),
    try: z.array(textSchema.max(200)).max(5),
  })
  .strict();

/** AI 활용: 어떤 도구를 어디에 썼고 결과를 어떻게 검증했는가 */
const aiUsageSchema = z
  .object({ tool: textSchema.max(40), usage: textSchema.max(200), verification: textSchema.max(200) })
  .strict();

/** 핵심 용어: 처음 보는 사람이 주요 기능을 읽기 전에 알아야 할 서비스 고유 용어 */
const termSchema = z.object({ term: textSchema.max(20), meaning: textSchema.max(100) }).strict();

/** 서비스 상태. null이면 표시하지 않는다. 진행 중/완료(기간에서 계산)와 다른 값이다 */
const availabilitySchema = z
  .object({ state: z.enum(["live", "offline", "archived"]), note: textSchema.max(120).nullable() })
  .strict();

/**
 * 켜고 끌 수 있는 상세 섹션 (화면 순서). 내용이 있고 hiddenSections에 없을 때만 보인다 (DD-022).
 * 개요·대표 화면·다음 프로젝트는 항상 보인다.
 */
export const PROJECT_SECTIONS = [
  { key: "problems", label: "배경과 목표" },
  { key: "features", label: "주요 기능" },
  { key: "highlights", label: "담당 업무" },
  { key: "figures", label: "설계 문서" },
  { key: "decisions", label: "기술적 의사결정" },
  { key: "troubleshooting", label: "트러블슈팅" },
  { key: "results", label: "성과 지표" },
  { key: "verification", label: "테스트·검증" },
  { key: "collaboration", label: "협업" },
  { key: "retrospective", label: "회고" },
  { key: "aiUsage", label: "AI 활용" },
  { key: "recognition", label: "수상·외부 평가" },
] as const;

export type ProjectSectionKey = (typeof PROJECT_SECTIONS)[number]["key"];
const sectionKeys = PROJECT_SECTIONS.map((s) => s.key) as [ProjectSectionKey, ...ProjectSectionKey[]];

/** 프로젝트 객체 (refine 전). 생성 스키마가 order를 빼려면 refine 전 객체가 필요하다 */
const projectObject = z
  .object({
    id: idSchema,
    title: textSchema,
    /** 한 줄 소개: 무엇인지 명사구로. 카드·상세 제목 아래·공유 미리보기에 쓴다 */
    description: textSchema.max(40),
    /** 사용 흐름: 사용자가 하는 일을 순서대로 한 문장씩. 상세 개요에 번호 목록으로 보인다 */
    flow: z.array(textSchema.max(100)).max(5),
    /** 핵심 용어와 풀이. 상세 개요에 보인다 */
    glossary: z.array(termSchema).max(5),
    period: periodSchema,
    type: z.enum(["personal", "team"]),
    teamSize: z.number().int().min(2).nullable(),
    categories: z.array(idSchema).refine(uniqueIds, "Duplicate category."),
    role: z.array(textSchema).refine(uniqueIds, "Duplicate role."),
    /** 내가 직접 쓴 기술. 홈 기술 섹션·필터·카드가 쓴다 */
    techStack: z.array(idSchema).refine(uniqueIds, "Duplicate tech."),
    /** 프로젝트에서 쓰였지만 내가 다루지 않은 기술. 상세 개요에만 보인다 (DD-022) */
    projectTech: z.array(idSchema).refine(uniqueIds, "Duplicate tech."),
    availability: availabilitySchema.nullable(),
    problems: z.array(problemSchema).max(3),
    features: z.array(featureSchema).max(8),
    /** 내가 맡은 일. 팀 프로젝트에서는 본인이 구현한 범위 */
    highlights: z.array(textSchema),
    figures: z.array(figureSchema).max(12),
    decisions: z.array(decisionSchema).max(6),
    troubleshooting: z.array(troubleshootingSchema).max(6),
    results: z.array(resultSchema).max(6),
    verification: z.array(textSchema.max(200)).max(8),
    collaboration: z.array(textSchema.max(200)).max(6),
    retrospective: retrospectiveSchema,
    aiUsage: z.array(aiUsageSchema).max(6),
    recognition: z.array(textSchema.max(120)).max(5),
    hiddenSections: z.array(z.enum(sectionKeys)).refine(uniqueIds, "Duplicate section."),
    links: z
      .object({
        notion: urlSchema.nullable(),
        github: urlSchema.nullable(),
        demo: urlSchema.nullable(),
        video: urlSchema.nullable(),
        /** 발표자료·보고서·기술 글 등 */
        extra: z.array(z.object({ label: textSchema.max(30), url: urlSchema }).strict()).max(6),
      })
      .strict(),
    image: imagePathSchema.nullable(),
    diagram: diagramSchema.nullable(),
    /** 공개 사이트 표시 여부. false면 목록·상세 페이지·기술 섹션에서 모두 빠진다. 내용은 저장소에 남는다 */
    visible: z.boolean(),
    featured: z.boolean(),
    order: z.number().int().positive(),
  })
  .strict();

const teamSizeRule = (project: { type: "personal" | "team"; teamSize: number | null }) =>
  project.type === "team" || project.teamSize === null;
const teamSizeIssue = { message: "teamSize must be null for personal projects.", path: ["teamSize"] };
const techOverlapRule = (project: { techStack: string[]; projectTech: string[] }) =>
  project.projectTech.every((id) => !project.techStack.includes(id));
const techOverlapIssue = { message: "A tech cannot be both mine and project-only.", path: ["projectTech"] };

export const projectSchema = projectObject.refine(teamSizeRule, teamSizeIssue).refine(techOverlapRule, techOverlapIssue);

/** 생성 요청: order는 Worker가 현재 최대값 + 1로 할당한다 */
export const projectCreateSchema = projectObject
  .omit({ order: true })
  .refine(teamSizeRule, teamSizeIssue)
  .refine(techOverlapRule, techOverlapIssue);

export type Project = z.infer<typeof projectSchema>;
export type ProjectCreate = z.infer<typeof projectCreateSchema>;
export type DiagramNode = z.infer<typeof diagramNodeSchema>;
export type Decision = z.infer<typeof decisionSchema>;
export type Result = z.infer<typeof resultSchema>;
export type Feature = z.infer<typeof featureSchema>;
export type Figure = z.infer<typeof figureSchema>;
export type Troubleshooting = z.infer<typeof troubleshootingSchema>;
