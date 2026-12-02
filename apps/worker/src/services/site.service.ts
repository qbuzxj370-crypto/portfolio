/**
 * 사이트 단일 파일(프로필, 홈 섹션 목록) 전체 교체 규칙 (DD-021, API_SPEC 8.3).
 * 옵션과 같은 방식: 바뀐 스냅샷으로 전체 콘텐츠를 다시 검증한 뒤 파일 하나를 바꾼다.
 */
import { type Profile, profileSchema, type SectionList, sectionListSchema } from "@portfolio/shared";
import { ApiError } from "../lib/errors.ts";
import { currentProjects, validateWith } from "./project.service.ts";
import { CONTENT_DIR, type Snapshot } from "./repository.service.ts";

/** 클라이언트가 경로를 정하지 못하게 서버가 정한 파일만 다룬다 (SECURITY 10.4) */
export const SITE_FILES = {
  profile: { path: `${CONTENT_DIR}/profile.json`, schema: profileSchema },
  sections: { path: `${CONTENT_DIR}/sections.json`, schema: sectionListSchema },
} as const;

export type SiteFile = keyof typeof SITE_FILES;
type SiteData = { profile: Profile; sections: SectionList };

/** 저장 형식: 스키마 필드 순서, 2칸 들여쓰기, 끝 줄바꿈 (스키마로 파싱한 값은 필드 순서가 스키마를 따른다) */
export const serializeSite = (data: unknown) => `${JSON.stringify(data, null, 2)}\n`;

export function currentSite<K extends SiteFile>(snapshot: Snapshot, kind: K): SiteData[K] {
  const content = validateWith(snapshot, currentProjects(snapshot).map((p) => ({ file: p.id, data: p })));
  return content[kind] as SiteData[K];
}

export function planSite<K extends SiteFile>(snapshot: Snapshot, kind: K, data: SiteData[K]): { path: string; text: string } {
  const text = serializeSite(data);
  // 내용이 같으면 커밋하지 않는다 (파일 서식만 다른 경우도 같은 것으로 본다)
  if (text === serializeSite(currentSite(snapshot, kind))) throw new ApiError("VALIDATION_ERROR", "Nothing changed.");
  const next: Snapshot = { ...snapshot, [kind]: text };
  validateWith(next, currentProjects(snapshot).map((p) => ({ file: p.id, data: p })));
  return { path: SITE_FILES[kind].path, text };
}
