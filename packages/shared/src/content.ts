import type { z } from "zod";
import { optionListSchema, techStackListSchema } from "./schemas/option.ts";
import type { OptionList, TechStackList } from "./schemas/option.ts";
import { profileSchema } from "./schemas/profile.ts";
import type { Profile } from "./schemas/profile.ts";
import { sectionListSchema } from "./schemas/section.ts";
import type { SectionList } from "./schemas/section.ts";
import { projectSchema } from "./schemas/project.ts";
import type { Project } from "./schemas/project.ts";
import { type Application, applicationSchema } from "./schemas/application.ts";
import { type Track, trackSchema } from "./schemas/track.ts";

/** 검증 전 원본. 프로젝트는 파일명(확장자 제외)과 함께 받는다 */
export interface RawContent {
  projects: { file: string; data: unknown }[];
  categories: unknown;
  techStack: unknown;
  profile: unknown;
  sections: unknown;
}

export interface Content {
  projects: Project[];
  categories: OptionList;
  techStack: TechStackList;
  profile: Profile;
  sections: SectionList;
}

/** 콘텐츠 오류는 모아서 한 번에 보여 준다. 빌드는 이 오류로 실패해야 한다 */
export class ContentError extends Error {
  constructor(readonly issues: string[]) {
    super(`콘텐츠 검증 실패 (${issues.length}건)\n- ${issues.join("\n- ")}`);
    this.name = "ContentError";
  }
}

function parse<T>(schema: z.ZodType<T>, data: unknown, where: string, issues: string[]): T | null {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  for (const issue of result.error.issues) {
    issues.push(`${where}${issue.path.length ? ` > ${issue.path.join(".")}` : ""}: ${issue.message}`);
  }
  return null;
}

/**
 * 개별 스키마 검증 + 파일 간 참조 검증 (DATA_MODEL 6.5).
 * 이미지 파일 존재와 로고 slug 존재는 파일 시스템·패키지가 필요해 웹 앱의 로더가 검사한다.
 */
export function validateContent(raw: RawContent): Content {
  const issues: string[] = [];
  const categories = parse(optionListSchema, raw.categories, "options/categories.json", issues);
  const techStack = parse(techStackListSchema, raw.techStack, "options/tech-stack.json", issues);
  const profile = parse(profileSchema, raw.profile, "profile.json", issues);
  const sections = parse(sectionListSchema, raw.sections, "sections.json", issues);

  const projects: Project[] = [];
  for (const { file, data } of raw.projects) {
    const where = `projects/${file}.json`;
    const project = parse(projectSchema, data, where, issues);
    if (!project) continue;
    if (project.id !== file) issues.push(`${where}: id "${project.id}"가 파일명과 다릅니다.`);
    projects.push(project);
  }

  const ids = projects.map((p) => p.id);
  for (const id of new Set(ids)) {
    if (ids.filter((x) => x === id).length > 1) issues.push(`프로젝트 id "${id}"가 중복됩니다.`);
  }

  // order는 1부터 빈틈없이 이어져야 한다 (DATA_MODEL 8.3)
  const orders = projects.map((p) => p.order).sort((a, b) => a - b);
  if (orders.some((order, index) => order !== index + 1)) {
    issues.push(`프로젝트 order는 1부터 ${projects.length}까지 빈틈없이 겹치지 않아야 합니다. 현재: ${orders.join(", ")}`);
  }

  const categoryIds = new Set(categories?.items.map((x) => x.id));
  const techIds = new Set(techStack?.items.map((x) => x.id));
  for (const p of projects) {
    if (categories) {
      for (const id of p.categories) {
        if (!categoryIds.has(id)) issues.push(`projects/${p.id}.json: 없는 카테고리 "${id}"`);
      }
    }
    if (techStack) {
      for (const id of [...p.techStack, ...p.projectTech]) {
        if (!techIds.has(id)) issues.push(`projects/${p.id}.json: 없는 기술 "${id}"`);
      }
    }
  }

  if (issues.length || !categories || !techStack || !profile || !sections) throw new ContentError(issues);
  return {
    projects: projects.sort((a, b) => a.order - b.order),
    categories,
    techStack,
    profile,
    sections,
  };
}

/**
 * 직무별 화면 검증 (DD-025). 프로젝트·그림 참조는 여기서 막지 않는다: 관리자 화면에서 프로젝트를 숨기거나
 * 그림 제목을 고쳤을 때 배포가 멈추지 않도록, 웹 앱이 없는 참조를 화면에서 빼고 빌드 로그에 남긴다.
 */
export function validateTrack(file: string, data: unknown): Track {
  const issues: string[] = [];
  const track = parse(trackSchema, data, `tracks/${file}.json`, issues);
  if (track && track.id !== file) issues.push(`tracks/${file}.json: id "${track.id}"가 파일명과 다릅니다.`);
  if (issues.length || !track) throw new ContentError(issues);
  return track;
}

/** 지원 화면 검증 (DD-026). 직무별 화면과 주소가 겹치거나 기준 화면이 없으면 거부한다. 프로젝트 참조는 validateTrack과 같은 이유로 막지 않는다 */
export function validateApplication(file: string, data: unknown, trackIds: readonly string[]): Application {
  const where = `applications/${file}.json`;
  const issues: string[] = [];
  const application = parse(applicationSchema, data, where, issues);
  if (application) {
    if (application.id !== file) issues.push(`${where}: id "${application.id}"가 파일명과 다릅니다.`);
    if (trackIds.includes(application.id)) issues.push(`${where}: 직무별 화면이 쓰는 주소입니다.`);
    if (application.base !== null && !trackIds.includes(application.base)) issues.push(`${where}: 없는 기준 화면 "${application.base}"`);
  }
  if (issues.length || !application) throw new ContentError(issues);
  return application;
}
