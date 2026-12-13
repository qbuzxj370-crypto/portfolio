/**
 * 프로젝트 콘텐츠 규칙 (API_SPEC 6~7장, DATA_MODEL 4·8장).
 * 저장소 호출 없이 스냅샷과 요청만으로 다음 상태와 바뀔 파일을 계산한다. 그래서 GitHub 없이 테스트할 수 있다.
 */
import { type Content, ContentError, type Project, projectImages, validateContent } from "@portfolio/shared";
import { ApiError } from "../lib/errors.ts";
import { type Change, IMAGES_DIR, PROJECTS_DIR, type Snapshot } from "./repository.service.ts";

const FIELD_ORDER: (keyof Project)[] = [
  "id",
  "title",
  "description",
  "flow",
  "glossary",
  "period",
  "type",
  "teamSize",
  "categories",
  "role",
  "techStack",
  "projectTech",
  "availability",
  "problems",
  "features",
  "highlights",
  "figures",
  "decisions",
  "troubleshooting",
  "results",
  "verification",
  "collaboration",
  "retrospective",
  "aiUsage",
  "recognition",
  "hiddenSections",
  "links",
  "image",
  "diagram",
  "visible",
  "featured",
  "order",
];

/** 저장 형식: 필드 순서 고정, 2칸 들여쓰기, 끝 줄바꿈. 같은 데이터면 같은 파일이 나온다 */
export function serializeProject(project: Project): string {
  const ordered = Object.fromEntries(FIELD_ORDER.map((key) => [key, project[key]]));
  return `${JSON.stringify(ordered, null, 2)}\n`;
}

export const projectPath = (id: string) => `${PROJECTS_DIR}/${id}.json`;

/** 스냅샷 + 바꿀 프로젝트 목록 → 전체 콘텐츠 검증. 파일 간 규칙(id·order·참조)은 shared의 validateContent를 그대로 쓴다 */
export function validateWith(snapshot: Snapshot, projects: { file: string; data: unknown }[]): Content {
  const parse = (text: string) => {
    try {
      return JSON.parse(text) as unknown;
    } catch {
      return null;
    }
  };
  try {
    return validateContent({
      projects,
      categories: parse(snapshot.categories),
      techStack: parse(snapshot.techStack),
      profile: parse(snapshot.profile),
      sections: parse(snapshot.sections),
    });
  } catch (error) {
    if (error instanceof ContentError) {
      throw new ApiError("VALIDATION_ERROR", "Content validation failed.", { issues: error.issues });
    }
    throw error;
  }
}

/** 스냅샷의 현재 프로젝트들 (검증 포함). 저장소 콘텐츠가 이미 깨져 있으면 쓰기를 막는다 */
export function currentProjects(snapshot: Snapshot): Project[] {
  const raw = [...snapshot.projects].map(([name, text]) => {
    let data: unknown = null;
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
    return { file: name.replace(/\.json$/, ""), data };
  });
  return validateWith(snapshot, raw).projects;
}

/** 대표 이미지·기능 화면·설계 문서가 참조하는 파일이 저장소에 있어야 한다 */
function assertImageExists(snapshot: Snapshot, project: Pick<Project, "image" | "features" | "figures">): void {
  const missing = projectImages(project)
    .map((path) => path.split("/").pop() ?? "")
    .filter((name) => !snapshot.images.has(name));
  if (missing.length) {
    throw new ApiError("VALIDATION_ERROR", "Image file does not exist.", {
      fields: missing.map((name) => ({ path: "image", message: `${IMAGES_DIR}/${name} not found` })),
    });
  }
}

export interface Plan {
  changes: Change[];
  projects: Project[];
}

/** 생성: order = 현재 최대 + 1 (API_SPEC 6.3) */
export function planCreate(snapshot: Snapshot, input: Omit<Project, "order">): Plan & { created: Project } {
  const projects = currentProjects(snapshot);
  if (projects.some((p) => p.id === input.id)) throw new ApiError("CONFLICT", "Project ID already exists.");
  const created = { ...input, order: Math.max(0, ...projects.map((p) => p.order)) + 1 } as Project;
  assertImageExists(snapshot, created);
  const next = validateWith(snapshot, [...projects, created].map((p) => ({ file: p.id, data: p }))).projects;
  return { changes: [{ path: projectPath(created.id), text: serializeProject(created) }], projects: next, created };
}

/** 수정: order는 읽기 전용. 다른 값이면 422 (API_SPEC 6.4) */
export function planUpdate(snapshot: Snapshot, id: string, input: Omit<Project, "order"> & { order?: number }): Plan & { updated: Project } {
  const projects = currentProjects(snapshot);
  const existing = projects.find((p) => p.id === id);
  if (!existing) throw new ApiError("NOT_FOUND", "Project does not exist.");
  if (input.order !== undefined && input.order !== existing.order) {
    throw new ApiError("VALIDATION_ERROR", "order is read-only. Use the reorder API.", {
      fields: [{ path: "order", message: "Must equal the current order." }],
    });
  }
  const updated = { ...input, order: existing.order } as Project;
  assertImageExists(snapshot, updated);
  const next = validateWith(
    snapshot,
    projects.map((p) => (p.id === id ? updated : p)).map((p) => ({ file: p.id, data: p })),
  ).projects;
  return { changes: [{ path: projectPath(id), text: serializeProject(updated) }], projects: next, updated };
}

/** 나머지 프로젝트의 order를 1부터 다시 매긴다. 실제로 바뀐 파일만 쓴다 */
function renumber(projects: Project[]): { projects: Project[]; changes: Change[] } {
  const sorted = [...projects].sort((a, b) => a.order - b.order);
  const changes: Change[] = [];
  const next = sorted.map((p, index) => {
    if (p.order === index + 1) return p;
    const moved = { ...p, order: index + 1 };
    changes.push({ path: projectPath(p.id), text: serializeProject(moved) });
    return moved;
  });
  return { projects: next, changes };
}

/** 삭제: 파일 삭제와 나머지 order 재정렬을 한 커밋으로 (API_SPEC 6.5). 이미지는 지우지 않는다 */
export function planDelete(snapshot: Snapshot, id: string): Plan {
  const projects = currentProjects(snapshot);
  if (!projects.some((p) => p.id === id)) throw new ApiError("NOT_FOUND", "Project does not exist.");
  const { projects: rest, changes } = renumber(projects.filter((p) => p.id !== id));
  validateWith(snapshot, rest.map((p) => ({ file: p.id, data: p })));
  return { changes: [{ path: projectPath(id), text: null }, ...changes], projects: rest };
}

/** 정렬: 요청 id 집합이 현재와 같고 order가 1..n이어야 한다 (API_SPEC 7.2) */
export function planReorder(snapshot: Snapshot, items: { id: string; order: number }[]): Plan {
  const projects = currentProjects(snapshot);
  const ids = items.map((i) => i.id);
  const orders = items.map((i) => i.order).sort((a, b) => a - b);
  const sameSet = ids.length === projects.length && new Set(ids).size === ids.length && ids.every((id) => projects.some((p) => p.id === id));
  if (!sameSet) throw new ApiError("VALIDATION_ERROR", "Items must list every project exactly once.");
  if (orders.some((order, index) => order !== index + 1)) throw new ApiError("VALIDATION_ERROR", "Orders must be 1..n without gaps.");

  const orderOf = new Map(items.map((i) => [i.id, i.order]));
  const changes: Change[] = [];
  const next = projects.map((p) => {
    const order = orderOf.get(p.id) as number;
    if (order === p.order) return p;
    const moved = { ...p, order };
    changes.push({ path: projectPath(p.id), text: serializeProject(moved) });
    return moved;
  });
  validateWith(snapshot, next.map((p) => ({ file: p.id, data: p })));
  return { changes, projects: next.sort((a, b) => a.order - b.order) };
}
