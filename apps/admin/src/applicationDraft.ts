import type { Application, Project, TechStackList } from "@portfolio/shared";

/** 기준으로 고를 수 있는 화면. id가 null이면 메인 화면 (API_SPEC 8.4) */
export type ApplicationBase = Omit<Application, "id" | "base"> & { id: string | null };

/** 지원 화면 편집 상태. 기술 그룹과 프로젝트는 고르지 않은 것까지 모두 화면 순서대로 둔다 */
export interface ApplicationDraft {
  id: string;
  base: string | null;
  headline: string;
  desiredRole: string;
  groups: { id: string; label: string }[];
  projects: { id: string; title: string; visible: boolean; picked: boolean; summary: string }[];
}

/** 저장된 화면 또는 기준 화면의 값으로 편집 상태를 만든다. 고른 것을 저장된 순서로 앞에, 나머지를 원래 순서로 뒤에 둔다 */
export function toApplicationDraft(id: string, base: string | null, from: ApplicationBase, projects: Project[], groups: TechStackList["groups"]): ApplicationDraft {
  const rank = (ids: string[], x: string) => (ids.includes(x) ? ids.indexOf(x) : ids.length);
  const groupIds = from.techGroups;
  const projectIds = from.projects.map((p) => p.id);
  return {
    id,
    base,
    headline: from.headline,
    desiredRole: from.desiredRole,
    groups: [...groups].sort((a, b) => rank(groupIds, a.id) - rank(groupIds, b.id) || a.order - b.order).map((g) => ({ id: g.id, label: g.label })),
    projects: projects
      .filter((p) => p.visible || projectIds.includes(p.id))
      .sort((a, b) => rank(projectIds, a.id) - rank(projectIds, b.id) || a.order - b.order)
      .map((p) => ({
        id: p.id,
        title: p.title,
        visible: p.visible,
        picked: projectIds.includes(p.id),
        summary: from.projects.find((x) => x.id === p.id)?.summary ?? "",
      })),
  };
}

export const fromApplicationDraft = (d: ApplicationDraft): Application => ({
  id: d.id.trim(),
  base: d.base,
  headline: d.headline.trim(),
  desiredRole: d.desiredRole.trim(),
  techGroups: d.groups.map((g) => g.id),
  projects: d.projects.filter((p) => p.picked).map((p) => ({ id: p.id, summary: p.summary.trim() || null })),
});

// 헷갈리는 0·o·1·l·i는 뺀다
const LETTERS = "abcdefghjkmnpqrstuvwxyz23456789";

/** 업체를 알 수 없는 주소: 기준 화면의 머리글자 + 임의의 네 글자. system-engineer → se-7k2m, 메인 화면 → be-7k2m */
export function suggestId(base: string | null): string {
  const prefix = base ? base.split("-").map((word) => word[0]).join("") : "be";
  return `${prefix}-${[...crypto.getRandomValues(new Uint8Array(4))].map((n) => LETTERS[n % LETTERS.length]).join("")}`;
}
