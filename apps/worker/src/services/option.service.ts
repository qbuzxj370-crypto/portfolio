/**
 * 옵션(카테고리, 기술 스택) 전체 교체 규칙 (API_SPEC 8장, DATA_MODEL 5.3~5.4).
 * 저장소 호출 없이 스냅샷과 요청만으로 바뀔 파일을 계산한다.
 */
import { type OptionList, optionListSchema, type TechStackList, techStackListSchema } from "@portfolio/shared";
import { ApiError } from "../lib/errors.ts";
import { currentProjects, validateWith } from "./project.service.ts";
import { CONTENT_DIR, type Snapshot } from "./repository.service.ts";

/** 클라이언트가 경로를 정하지 못하게 종류를 서버 allowlist로 제한한다 (SECURITY 10.4) */
export const OPTION_TYPES = {
  categories: { path: `${CONTENT_DIR}/options/categories.json`, schema: optionListSchema },
  "tech-stack": { path: `${CONTENT_DIR}/options/tech-stack.json`, schema: techStackListSchema },
} as const;

export type OptionType = keyof typeof OPTION_TYPES;

export function optionType(value: string | undefined): OptionType {
  if (value === "categories" || value === "tech-stack") return value;
  throw new ApiError("NOT_FOUND", "Unsupported option type.");
}

export function serializeOptions(data: OptionList | TechStackList): string {
  return `${JSON.stringify(data, null, 2)}\n`;
}

export function currentOptions(snapshot: Snapshot, type: OptionType): OptionList | TechStackList {
  const content = validateWith(
    snapshot,
    [...snapshot.projects].map(([name, text]) => ({ file: name.replace(/\.json$/, ""), data: JSON.parse(text) as unknown })),
  );
  return type === "categories" ? content.categories : content.techStack;
}

/**
 * 전체 교체. 프로젝트가 참조하는 옵션은 삭제할 수 없고(비활성화는 가능), 기술 항목이 쓰는 그룹도 삭제할 수 없다.
 * 옵션 ID를 바꾸는 것은 "삭제 + 추가"라 참조 중이면 같은 이유로 거부된다.
 */
export function planOptions(
  snapshot: Snapshot,
  type: OptionType,
  data: OptionList | TechStackList,
): { change: { path: string; text: string }; updatedCount: number } {
  const projects = currentProjects(snapshot);
  const text = serializeOptions(data);

  // 바뀐 스냅샷으로 전체 콘텐츠를 다시 검증한다: 프로젝트의 참조, 그룹 참조, ID·order 규칙
  const next: Snapshot = { ...snapshot, [type === "categories" ? "categories" : "techStack"]: text };
  try {
    validateWith(next, projects.map((p) => ({ file: p.id, data: p })));
  } catch (error) {
    if (error instanceof ApiError && error.code === "VALIDATION_ERROR") {
      throw new ApiError("VALIDATION_ERROR", "Options are in use or invalid.", error.details);
    }
    throw error;
  }
  return { change: { path: OPTION_TYPES[type].path, text }, updatedCount: data.items.length };
}
