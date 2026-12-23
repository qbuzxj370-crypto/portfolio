/**
 * 지원 화면 규칙 (DD-026, API_SPEC 8.4). 저장소 호출 없이 스냅샷과 요청만으로 바뀔 파일을 계산한다.
 */
import { type Application, ContentError, DESIRED_ROLE_LABEL, displayOrder, type Track, validateApplication, validateTrack } from "@portfolio/shared";
import { ApiError } from "../lib/errors.ts";
import { currentProjects, validateWith } from "./project.service.ts";
import { type Change, CONTENT_DIR, type Snapshot } from "./repository.service.ts";
import { serializeSite } from "./site.service.ts";

const pathOf = (id: string) => `${CONTENT_DIR}/applications/${id}.json`;

/** 새 지원 화면의 시작값이 되는 기준 화면. id가 null이면 메인 화면 */
export interface ApplicationBase extends Omit<Application, "id" | "base"> {
  id: string | null;
}

/** shared의 검증 오류를 422로 바꾼다 */
function checked<T>(run: () => T): T {
  try {
    return run();
  } catch (error) {
    if (error instanceof ContentError) throw new ApiError("VALIDATION_ERROR", "Content validation failed.", { issues: error.issues });
    throw error;
  }
}

function parseAll<T>(files: Map<string, string>, validate: (file: string, data: unknown) => T): T[] {
  return [...files].map(([name, text]) => {
    let data: unknown = null;
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
    return checked(() => validate(name.replace(/\.json$/, ""), data));
  });
}

const currentTracks = (snapshot: Snapshot): Track[] => parseAll(snapshot.tracks, validateTrack);

const contentOf = (snapshot: Snapshot) => validateWith(snapshot, currentProjects(snapshot).map((p) => ({ file: p.id, data: p })));

export function currentApplications(snapshot: Snapshot): Application[] {
  const trackIds = currentTracks(snapshot).map((t) => t.id);
  return parseAll(snapshot.applications, (file, data) => validateApplication(file, data, trackIds));
}

/** 기준으로 고를 수 있는 화면: 메인 화면, 직무별 화면 전부 */
export function applicationBases(snapshot: Snapshot): ApplicationBase[] {
  const { profile, sections, projects } = contentOf(snapshot);
  const items = sections.sections.find((s) => s.type === "profile")?.items ?? [];
  return [
    {
      id: null,
      headline: profile.headline,
      desiredRole: items.find((x) => x.label === DESIRED_ROLE_LABEL)?.value ?? "",
      techGroups: [],
      projects: displayOrder(projects.filter((p) => p.visible), false).map(({ project }) => ({ id: project.id, summary: null })),
    },
    ...currentTracks(snapshot).map(({ id, headline, desiredRole, techGroups, projects }) => ({ id, headline, desiredRole, techGroups, projects })),
  ];
}

/**
 * 추가(id 없음)·수정. 주소를 바꾸면 이전 파일 삭제와 새 파일 추가가 한 커밋이다.
 * 빌드는 없는 프로젝트를 빼고 넘어가지만, 저장할 때는 잘못 고른 것이므로 거부한다.
 */
export function planApplication(snapshot: Snapshot, id: string | null, input: Application): Change[] {
  const applications = currentApplications(snapshot);
  if (id !== null && !applications.some((a) => a.id === id)) throw new ApiError("NOT_FOUND", "Application does not exist.");
  // 409는 저장소 충돌이라 화면이 다시 저장을 권한다. 겹친 주소는 입력 오류로 돌려준다
  if (input.id !== id && applications.some((a) => a.id === input.id)) {
    throw new ApiError("VALIDATION_ERROR", "Application ID already exists.", { fields: [{ path: "id", message: "Application ID already exists." }] });
  }
  checked(() => validateApplication(input.id, input, currentTracks(snapshot).map((t) => t.id)));

  const { projects, techStack } = contentOf(snapshot);
  const issues = [
    ...input.projects.filter((x) => !projects.some((p) => p.id === x.id)).map((x) => `없는 프로젝트 "${x.id}"`),
    ...input.techGroups.filter((g) => !techStack.groups.some((x) => x.id === g)).map((g) => `없는 기술 그룹 "${g}"`),
    ...(input.projects.some((x) => projects.some((p) => p.id === x.id && p.visible)) ? [] : ["공개 중인 프로젝트를 하나 이상 고르세요."]),
  ];
  if (issues.length) throw new ApiError("VALIDATION_ERROR", "Content validation failed.", { issues });

  const text = serializeSite(input);
  if (id === input.id && text === serializeSite(applications.find((a) => a.id === id))) throw new ApiError("VALIDATION_ERROR", "Nothing changed.");
  return [{ path: pathOf(input.id), text }, ...(id !== null && id !== input.id ? [{ path: pathOf(id), text: null }] : [])];
}

export function planApplicationDelete(snapshot: Snapshot, id: string): Change[] {
  if (!currentApplications(snapshot).some((a) => a.id === id)) throw new ApiError("NOT_FOUND", "Application does not exist.");
  return [{ path: pathOf(id), text: null }];
}
