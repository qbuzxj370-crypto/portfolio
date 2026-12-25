/**
 * 관리자 API 호출. 화면과 API가 동일 출처라(DD-017) 쿠키는 자동으로 실린다.
 * CSRF 토큰은 /auth/me에서 받아 메모리에만 둔다 (SECURITY 6.2). 저장소에 쓰지 않는다.
 *
 * 조건부 요청의 기준은 저장소 HEAD 하나다 (API_SPEC 11.1). 응답마다 ETag로 받은 HEAD를 기억해 두고
 * 다음 쓰기의 If-Match로 보낸다. 쓰기 응답의 ETag는 새 커밋이라, 이미지 업로드 직후 프로젝트 저장도 바로 된다.
 */
import type { Application, ApplicationNote, OptionList, Profile, Project, ProjectCreate, SectionList, TechStackList } from "@portfolio/shared";
import type { ApplicationBase } from "./applicationDraft";

export interface Me {
  authenticated: boolean;
  user: { id: number; login: string } | null;
  csrfToken: string | null;
  expiresAt: string | null;
}

export interface FieldError {
  path: string;
  message: string;
}

export class ApiFailure extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: unknown,
  ) {
    super(message);
    this.name = "ApiFailure";
  }

  /** 다른 곳에서 저장소가 바뀌어 쓰기가 거부됨 (412 HEAD 불일치, 409 ref 경쟁) */
  get conflict(): boolean {
    return this.status === 412 || this.status === 409;
  }

  /** 422의 필드 오류와 참조 검증 오류(경로 없음). 화면이 칸 옆과 위쪽 목록에 보인다 */
  get fields(): FieldError[] {
    const details = this.details as { fields?: FieldError[]; issues?: string[] } | null;
    const fields = Array.isArray(details?.fields) ? details.fields : [];
    const issues = Array.isArray(details?.issues) ? details.issues : [];
    return [...fields.map((f) => ({ path: f.path, message: translate(f.message) })), ...issues.map((message) => ({ path: "", message }))];
  }
}

/** 공유 스키마에 직접 쓴 영어 문장 → 화면 문장. 서버 422도 같은 스키마라 같은 문장이 온다 */
const MESSAGES: Record<string, string> = {
  "Invalid ID.": "영문 소문자·숫자·하이픈만 쓸 수 있습니다",
  "Invalid month.": "월을 고르세요",
  "End month must not precede start month.": "종료 월이 시작 월보다 앞섭니다",
  "URL must use HTTPS.": "https://로 시작해야 합니다",
  "Duplicate category.": "같은 카테고리가 두 번 있습니다",
  "Duplicate role.": "같은 역할이 두 번 있습니다",
  "Duplicate tech.": "같은 기술이 두 번 있습니다",
  "Invalid image path.": "이미지를 업로드하세요",
  "A tech cannot be both mine and project-only.": "내 기술과 함께 사용한 기술에 같은 기술이 있습니다",
  "Duplicate section.": "같은 섹션이 두 번 있습니다",
  "At most one node can be emphasized.": "강조는 하나만 할 수 있습니다",
  "teamSize must be null for personal projects.": "개인 프로젝트는 팀 인원을 비웁니다",
  "Invalid icon slug.": "아이콘은 Simple Icons slug(영문 소문자·숫자)입니다",
  "Unknown group.": "그룹을 고르세요",
  "Option IDs must be unique.": "같은 ID가 두 번 있습니다",
  "Option orders must be unique.": "순서가 겹칩니다",
  "Group IDs must be unique.": "같은 그룹 ID가 두 번 있습니다",
  "Application ID already exists.": "이미 쓰는 주소입니다",
  "Reserved track ID.": "쓸 수 없는 주소입니다",
  "Duplicate section ID.": "같은 섹션 ID가 두 번 있습니다",
  "Reserved section ID.": "쓸 수 없는 ID입니다(top)",
  "Only one tech section is allowed.": "기술 섹션은 하나만 둘 수 있습니다",
  "Only one projects section is allowed.": "프로젝트 섹션은 하나만 둘 수 있습니다",
  "Only one contact section is allowed.": "연락 섹션은 하나만 둘 수 있습니다",
};
export const translate = (message: string) => MESSAGES[message] ?? message;

let csrf: string | null = null;
let head: string | null = null;
/** 마지막으로 콘텐츠를 저장한 커밋과 시각. 공개 사이트 반영 확인의 기준이다 */
export interface Save {
  commit: string;
  at: number;
}
let saved: Save | null = null;
const saveListeners = new Set<() => void>();

async function request<T>(method: string, path: string, body?: BodyInit): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (method !== "GET") {
    if (csrf) headers["X-CSRF-Token"] = csrf;
    if (head) headers["If-Match"] = head;
  }
  if (typeof body === "string") headers["Content-Type"] = "application/json";
  const res = await fetch(`/api${path}`, { method, headers, body, credentials: "same-origin" });
  const before = head;
  // Cloudflare는 압축한 응답의 ETag를 약한 ETag(W/"…")로 바꾼다. 같은 커밋이므로 접두사를 뗀다
  head = res.headers.get("ETag")?.replace(/^W\//, "") ?? head;
  if (!res.ok) {
    const error = (await res.json().catch(() => null)) as { error?: { code: string; message: string; details: unknown } } | null;
    throw new ApiFailure(res.status, error?.error?.code ?? "UNKNOWN", error?.error?.message ?? res.statusText, error?.error?.details ?? null);
  }
  // HEAD가 그대로면 커밋이 없다(업체 메모만 저장). 이미지는 이어지는 프로젝트 저장이 공개 화면을 바꾸므로 세지 않는다
  if (method !== "GET" && head && head !== before && path !== "/images") {
    saved = { commit: head.replaceAll('"', ""), at: Date.now() };
    for (const notify of saveListeners) notify();
  }
  return (res.status === 204 ? null : ((await res.json()) as { data: T }).data) as T;
}

const json = (value: unknown) => JSON.stringify(value);

export const lastSave = () => saved;
export function subscribeSave(listener: () => void): () => void {
  saveListeners.add(listener);
  return () => saveListeners.delete(listener);
}

/** 공개 사이트. 관리자 CSP의 connect-src에도 같은 출처가 있다 (security-headers.ts) */
export const SITE_URL = "https://qbuzxj370-crypto.github.io/portfolio/";

/**
 * 공개 사이트에 배포된 커밋 (DD-020 version.json). Pages CDN 캐시(max-age=600)는 쿼리로 피한다.
 * 요청 헤더를 붙이면 CORS 사전 요청이 생겨 Pages가 거절하므로 cache 옵션만 쓴다. 실패는 null
 */
export async function deployedCommit(): Promise<string | null> {
  try {
    const res = await fetch(`${SITE_URL}version.json?t=${Date.now()}`, { cache: "no-store" });
    return res.ok ? (((await res.json()) as { commit?: string }).commit ?? null) : null;
  } catch {
    return null;
  }
}

export async function fetchMe(): Promise<Me> {
  const me = await request<Me>("GET", "/auth/me");
  csrf = me.csrfToken;
  return me;
}

export async function logout(): Promise<void> {
  await request("POST", "/auth/logout");
  csrf = null;
}

/** 로그인은 같은 창에서 이동한다. OAuth 상태 쿠키가 이 브라우저에만 있기 때문 (SECURITY 4.4) */
export const loginUrl = "/api/auth/login";

export const listProjects = () => request<{ items: Project[] }>("GET", "/projects").then((data) => data.items);
export const getProject = (id: string) => request<Project>("GET", `/projects/${encodeURIComponent(id)}`);
export const createProject = (project: ProjectCreate) => request<Project>("POST", "/projects", json(project));
export const updateProject = (project: ProjectCreate) => request<{ id: string }>("PUT", `/projects/${encodeURIComponent(project.id)}`, json(project));
export const deleteProject = (id: string) => request<null>("DELETE", `/projects/${encodeURIComponent(id)}`);
export const reorderProjects = (ids: string[]) =>
  request<{ updatedCount: number }>("PUT", "/projects/reorder", json({ items: ids.map((id, index) => ({ id, order: index + 1 })) }));

export interface Options {
  categories: OptionList;
  "tech-stack": TechStackList;
}
export type OptionType = keyof Options;

/** 응답의 type 필드는 요청 본문에 넣지 않는다 (서버가 URL로만 종류를 정한다) */
export const getOptions = <T extends OptionType>(type: T) =>
  request<Options[T] & { type?: T }>("GET", `/options/${type}`).then(({ type: _type, ...data }) => data as Options[T]);
export const putOptions = <T extends OptionType>(type: T, data: Options[T]) => request<{ updatedCount: number }>("PUT", `/options/${type}`, json(data));

/** 프로필·홈 섹션: 파일 전체 교체 (DD-021) */
export const getProfile = () => request<Profile>("GET", "/profile");
export const putProfile = (profile: Profile) => request<unknown>("PUT", "/profile", json(profile));
export const getSections = () => request<SectionList>("GET", "/sections");
export const putSections = (sections: SectionList) => request<unknown>("PUT", "/sections", json(sections));

/** 지원 화면 (DD-026). id는 지금 주소이고 application.id가 다르면 주소를 바꾼다. note는 저장소가 아니라 Worker의 KV에 저장된다 */
type ApplicationSave = Application & { note: ApplicationNote };
export const listApplications = () => request<{ items: Application[]; notes: Record<string, ApplicationNote>; bases: ApplicationBase[] }>("GET", "/applications");
export const createApplication = (application: ApplicationSave) => request<unknown>("POST", "/applications", json(application));
export const updateApplication = (id: string, application: ApplicationSave) => request<unknown>("PUT", `/applications/${encodeURIComponent(id)}`, json(application));
export const deleteApplication = (id: string) => request<null>("DELETE", `/applications/${encodeURIComponent(id)}`);

export function uploadImage(file: File, projectId: string): Promise<{ image: string }> {
  const form = new FormData();
  form.append("file", file);
  form.append("projectId", projectId);
  return request("POST", "/images", form);
}

/** 실패를 사람이 읽을 문장으로. 필드 오류는 화면이 따로 보인다 */
export function describeFailure(error: unknown): string {
  if (!(error instanceof ApiFailure)) return "서버에 연결하지 못했습니다. 입력은 그대로 있습니다.";
  if (error.conflict) return "다른 곳에서 저장소가 바뀌어 저장하지 않았습니다. 입력은 그대로 있습니다.";
  if (error.status === 401) return "로그인이 끝났습니다. 다른 탭에서 다시 로그인한 뒤 저장하세요. 입력은 그대로 있습니다.";
  if (error.status === 413) return "파일이 너무 큽니다(최대 2MB).";
  if (error.status === 415) return "JPEG, PNG, WebP만 업로드할 수 있습니다.";
  if (error.status === 422 && error.fields.length === 0) return `저장하지 않았습니다: ${error.message}`;
  if (error.status === 422) return "입력을 확인하세요.";
  return `저장하지 못했습니다 (${error.status} ${error.code}). 입력은 그대로 있습니다.`;
}
