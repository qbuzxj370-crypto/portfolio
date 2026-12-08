import { z } from "zod";
import { idSchema, periodSchema, textSchema, urlSchema } from "./common.ts";

/**
 * 홈 화면 섹션 목록 sections.json (DD-021). 배열 순서가 화면 순서이고, 머리글 메뉴도 이 목록으로 만든다.
 * 첫 화면(이름·페이지 소개)은 섹션이 아니라 맨 위에 고정이다(profile.json).
 *
 * - 하나만 둘 수 있는 종류: profile(내용은 섹션 안 items), tech, projects, contact(내용은 옵션·프로젝트·프로필에서 온다)
 * - 여러 개 만들 수 있는 종류: timeline(타임라인), text(글), links(링크)
 * 새 종류는 코드(스키마 + 화면 컴포넌트)로 더한다. 자유 배치는 하지 않는다(디자인 일관성).
 */
/** 모든 섹션의 공통 필드. 필드 순서 = 저장 순서 (id, type, title, visible, 내용) */
const head = <T extends string>(type: T) => ({
  /** 화면 주소의 앵커(#id)이자 메뉴 연결. 저장 후 바꾸지 않는 것을 권장 */
  id: idSchema,
  type: z.literal(type),
  /** 섹션 제목이자 메뉴 이름 */
  title: textSchema.max(20),
  visible: z.boolean(),
});

const techSection = z.object(head("tech")).strict();
const projectsSection = z.object(head("projects")).strict();
const contactSection = z.object(head("contact")).strict();

/** 프로필 항목 한 줄. 항목명은 자유(예: 학력, 희망 직무) */
export const profileItemSchema = z
  .object({
    label: textSchema.max(20),
    value: textSchema.max(100),
  })
  .strict();

const profileSection = z.object({ ...head("profile"), items: z.array(profileItemSchema).max(20) }).strict();

export const timelineItemSchema = z
  .object({
    title: textSchema.max(80),
    organization: textSchema.max(80).nullable(),
    /** 작은 표시. 예: "교육", "수상" */
    label: textSchema.max(20).nullable(),
    period: periodSchema,
    description: textSchema.max(300).nullable(),
  })
  .strict();

const timelineSection = z.object({ ...head("timeline"), items: z.array(timelineItemSchema).max(50) }).strict();

const textSection = z.object({ ...head("text"), paragraphs: z.array(textSchema.max(1000)).min(1).max(10) }).strict();

export const linkItemSchema = z
  .object({
    title: textSchema.max(80),
    url: urlSchema,
    description: textSchema.max(200).nullable(),
  })
  .strict();

const linksSection = z.object({ ...head("links"), items: z.array(linkItemSchema).max(50) }).strict();

export const sectionSchema = z.discriminatedUnion("type", [profileSection, techSection, projectsSection, contactSection, timelineSection, textSection, linksSection]);

/** 하나만 둘 수 있는 종류 */
export const SINGLE_SECTION_TYPES = ["profile", "tech", "projects", "contact"] as const;
/** 여러 개 만들 수 있는 종류 */
export const REPEATABLE_SECTION_TYPES = ["timeline", "text", "links"] as const;

/** 첫 화면 앵커와 겹치면 안 되는 ID */
const RESERVED_IDS = new Set(["top"]);

export const sectionListSchema = z
  .object({ sections: z.array(sectionSchema).max(20) })
  .strict()
  .superRefine(({ sections }, ctx) => {
    const ids = sections.map((s) => s.id);
    ids.forEach((id, index) => {
      if (ids.indexOf(id) !== index) ctx.addIssue({ code: "custom", path: ["sections", index, "id"], message: "Duplicate section ID." });
      if (RESERVED_IDS.has(id)) ctx.addIssue({ code: "custom", path: ["sections", index, "id"], message: "Reserved section ID." });
    });
    for (const type of SINGLE_SECTION_TYPES) {
      if (sections.filter((s) => s.type === type).length > 1) ctx.addIssue({ code: "custom", path: ["sections"], message: `Only one ${type} section is allowed.` });
    }
  });

export type Section = z.infer<typeof sectionSchema>;
export type SectionType = Section["type"];
export type SectionList = z.infer<typeof sectionListSchema>;
export type TimelineItem = z.infer<typeof timelineItemSchema>;
export type LinkItem = z.infer<typeof linkItemSchema>;
export type ProfileItem = z.infer<typeof profileItemSchema>;
