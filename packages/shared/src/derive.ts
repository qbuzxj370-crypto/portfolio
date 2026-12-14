import type { OptionList, TechStackList } from "./schemas/option.ts";
import type { Period } from "./schemas/common.ts";
import { PROJECT_SECTIONS, type Project, type ProjectSectionKey } from "./schemas/project.ts";

/**
 * 콘텐츠에서 계산하는 값 (DATA_MODEL 7.4). JSON에 저장하지 않는다.
 * 웹 화면과 테스트가 같은 함수를 쓴다.
 */

export const PAGE_SIZE = 6;

export type ProjectStatus = "ongoing" | "done";

/** 종료 월이 없으면 진행 중 */
export const projectStatus = (period: Period): ProjectStatus => (period.end ? "done" : "ongoing");

/** 기술 ID → 그 기술을 쓴 프로젝트(order 순) */
export function projectsByTech(projects: readonly Project[]): Map<string, Project[]> {
  const map = new Map<string, Project[]>();
  for (const p of [...projects].sort((a, b) => a.order - b.order)) {
    for (const id of p.techStack) map.set(id, [...(map.get(id) ?? []), p]);
  }
  return map;
}

export type FacetKey = "group" | "category" | "type" | "status" | "tech";
export type Picked = Partial<Record<FacetKey, string | null>>;

export interface FacetOption {
  id: string;
  label: string;
}

export interface Facet {
  key: FacetKey;
  label: string;
  options: FacetOption[];
}

/** 기술 ID → 기술 그룹 ID. 기술 분야(group) 조건 판정에 쓴다 */
export const techGroupOf = (techStack: TechStackList): Map<string, string> =>
  new Map(techStack.items.map((t) => [t.id, t.group]));

const NO_GROUPS: ReadonlyMap<string, string> = new Map();

const facetTests: Record<FacetKey, (p: Project, value: string, groupOf: ReadonlyMap<string, string>) => boolean> = {
  group: (p, v, groupOf) => p.techStack.some((id) => groupOf.get(id) === v),
  category: (p, v) => p.categories.includes(v),
  type: (p, v) => p.type === v,
  status: (p, v) => projectStatus(p.period) === v,
  tech: (p, v) => p.techStack.includes(v),
};

/**
 * 필터 조건과 순서: 기술 분야 → (고른 분야의) 세부 기술 → 카테고리 → 유형 → 상태.
 * 세부 기술 행은 기술 분야를 골랐을 때만 그 분야의 기술로 만든다.
 * 쓰인 적 없는 값과 비활성 옵션은 빼고, 값이 하나도 없는 조건은 뺀다.
 */
export function buildFacets(
  projects: readonly Project[],
  categories: OptionList,
  techStack: TechStackList,
  pickedGroup?: string | null,
): Facet[] {
  const groupOf = techGroupOf(techStack);
  const activeTech = techStack.items.filter((t) => t.active);
  const used = (key: FacetKey, id: string) => projects.some((p) => facetTests[key](p, id, groupOf));
  const byOrder = <T extends { order: number }>(a: T, b: T) => a.order - b.order;
  const groups = [...techStack.groups].sort(byOrder);
  const detailGroup = groups.find((g) => g.id === pickedGroup);
  const facets: Facet[] = [
    {
      key: "group",
      label: "기술 분야",
      // 활성 기술을 하나라도 쓴 분야만
      options: groups.filter((g) => activeTech.some((t) => t.group === g.id && used("tech", t.id))),
    },
    ...(detailGroup
      ? [
          {
            key: "tech" as const,
            label: `${detailGroup.label} 기술`,
            options: activeTech.filter((t) => t.group === detailGroup.id).sort(byOrder),
          },
        ]
      : []),
    {
      key: "category",
      label: "카테고리",
      options: categories.items.filter((x) => x.active).sort(byOrder),
    },
    {
      key: "type",
      label: "유형",
      options: [
        { id: "personal", label: "개인" },
        { id: "team", label: "팀" },
      ],
    },
    {
      key: "status",
      label: "상태",
      options: [
        { id: "ongoing", label: "진행 중" },
        { id: "done", label: "완료" },
      ],
    },
  ];
  return facets
    .map((f) => ({
      ...f,
      options: f.options.filter((o) => used(f.key, o.id)).map(({ id, label }) => ({ id, label })),
    }))
    // 어떤 선택지를 골라도 모든 프로젝트가 남는 조건(예: 전부 팀 프로젝트인 "유형")은 거르는 효과가 없어 숨긴다.
    // 기술 분야는 세부 기술을 여는 입구이기도 해서 값이 있으면 남긴다
    .filter(
      (f) =>
        (f.key === "group" && f.options.length > 0) ||
        f.options.some((o) => !projects.every((p) => facetTests[f.key](p, o.id, groupOf))),
    );
}

/** 검색어: 제목·설명·기술 이름. 대소문자 무시 */
export function matchesQuery(p: Project, query: string, techLabels: ReadonlyMap<string, string>): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const text = [p.title, p.description, ...p.techStack.map((id) => techLabels.get(id) ?? id)].join(" ").toLowerCase();
  return text.includes(q);
}

/** 모든 조건을 함께(AND) 적용. override로 조건 하나만 바꿔 볼 수 있다 */
export function matchesPicked(
  p: Project,
  picked: Picked,
  override?: { key: FacetKey; value: string },
  groupOf: ReadonlyMap<string, string> = NO_GROUPS,
): boolean {
  return (Object.keys(facetTests) as FacetKey[]).every((key) => {
    const value = override?.key === key ? override.value : picked[key];
    return !value || facetTests[key](p, value, groupOf);
  });
}

/**
 * 칩의 수: 다른 조건은 그대로 두고 이 칩을 골랐을 때의 결과 수.
 * 기술 분야를 바꾸면 세부 기술 선택이 풀리므로 분야 칩은 세부 기술 조건을 빼고 센다
 */
export function chipCount(
  projects: readonly Project[],
  picked: Picked,
  query: string,
  techLabels: ReadonlyMap<string, string>,
  key: FacetKey,
  value: string,
  groupOf: ReadonlyMap<string, string> = NO_GROUPS,
): number {
  const base = key === "group" ? { ...picked, tech: null } : picked;
  return projects.filter((p) => matchesQuery(p, query, techLabels) && matchesPicked(p, base, { key, value }, groupOf))
    .length;
}

/** 기간 표기: 2026.01 — 진행 중 */
export function formatPeriod(period: Period, ongoingLabel = "진행 중"): string {
  const f = (ym: string) => ym.replace("-", ".");
  return `${f(period.start)} — ${period.end ? f(period.end) : ongoingLabel}`;
}

/** 유형 표기: 개인 / 팀 4명 / 팀 */
export function typeLabel(p: Pick<Project, "type" | "teamSize">): string {
  if (p.type === "personal") return "개인";
  return p.teamSize ? `팀 ${p.teamSize}명` : "팀";
}

/** 섹션별 내용 유무. 비어 있는 섹션은 켜져 있어도 숨긴다 (DD-022) */
/** 저장 전 입력(order 없음)에도 쓸 수 있게 order를 뺀 형태를 받는다 */
type ProjectBody = Omit<Project, "order">;

const sectionHasContent: Record<ProjectSectionKey, (p: ProjectBody) => boolean> = {
  problems: (p) => p.problems.length > 0,
  features: (p) => p.features.length > 0,
  highlights: (p) => p.highlights.length > 0,
  figures: (p) => p.figures.length > 0,
  decisions: (p) => p.decisions.length > 0,
  troubleshooting: (p) => p.troubleshooting.length > 0,
  results: (p) => p.results.length > 0,
  verification: (p) => p.verification.length > 0,
  collaboration: (p) => p.collaboration.length > 0,
  retrospective: (p) => p.retrospective.keep.length + p.retrospective.problem.length + p.retrospective.try.length > 0,
  aiUsage: (p) => p.aiUsage.length > 0,
  recognition: (p) => p.recognition.length > 0,
};

export type SectionState = "shown" | "hidden" | "empty";

/** 관리자 화면 표시용: 표시 중 / 꺼짐(내용 있음) / 비어 있음 */
export function sectionStates(p: ProjectBody): { key: ProjectSectionKey; label: string; state: SectionState }[] {
  return PROJECT_SECTIONS.map(({ key, label }) => ({
    key,
    label,
    state: !sectionHasContent[key](p) ? "empty" : p.hiddenSections.includes(key) ? "hidden" : "shown",
  }));
}

/** 상세 페이지에 보일 섹션: 내용이 있고 꺼져 있지 않은 것 */
export function visibleSections(p: ProjectBody): Set<ProjectSectionKey> {
  return new Set(sectionStates(p).filter((s) => s.state === "shown").map((s) => s.key));
}

/** 프로젝트가 참조하는 이미지 경로 전부: 대표 이미지, 기능 화면, 설계 문서 (중복 제거) */
export function projectImages(p: Pick<Project, "image" | "features" | "figures">): string[] {
  const paths = [p.image, ...p.features.map((f) => f.image), ...p.figures.map((f) => f.image)];
  return [...new Set(paths.filter((x): x is string => x !== null))];
}

/** 대표 프로젝트 최대 개수 (DD-018) */
export const FEATURED_LIMIT = 3;

/**
 * 프로젝트 섹션의 표시 순서. 조건이 없을 때는 대표(featured) 프로젝트를 order 순으로 최대 3개 맨 앞에 두고
 * 나머지를 order 순으로 잇는다. 조건이 있으면 order 순 그대로(대표 표시 없음).
 * 목록·필터는 그대로 두고 앞자리만 바꾼다: 프로젝트 수를 줄이지 않는다.
 */
export function displayOrder(projects: readonly Project[], filtered: boolean): { project: Project; featured: boolean }[] {
  const sorted = [...projects].sort((a, b) => a.order - b.order);
  if (filtered) return sorted.map((project) => ({ project, featured: false }));
  const featured = sorted.filter((p) => p.featured).slice(0, FEATURED_LIMIT);
  const ids = new Set(featured.map((p) => p.id));
  return [
    ...featured.map((project) => ({ project, featured: true })),
    ...sorted.filter((p) => !ids.has(p.id)).map((project) => ({ project, featured: false })),
  ];
}
