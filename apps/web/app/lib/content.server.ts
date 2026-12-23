import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { type Content, ContentError, projectImages, type Section, type Track, validateApplication, validateContent, validateTrack } from "@portfolio/shared";
import * as simpleIcons from "simple-icons";
import categories from "../../src/content/options/categories.json";
import techStack from "../../src/content/options/tech-stack.json";
import profile from "../../src/content/profile.json";
import sections from "../../src/content/sections.json";

/**
 * 콘텐츠 읽기는 빌드(프리렌더) 때만 일어난다. 검증에 실패하면 빌드가 실패한다.
 * 새 프로젝트 JSON을 넣으면 코드 수정 없이 자동으로 포함된다 (DATA_MODEL 7.1).
 */
const projectModules = import.meta.glob<unknown>("../../src/content/projects/*.json", {
  eager: true,
  import: "default",
});

const publicDir = fileURLToPath(new URL("../../public", import.meta.url));

/** 화면이 쓰는 이미지 정보: 원본 크기와 파생 이미지 목록 (scripts/images.ts가 만든 매니페스트) */
export interface ImageInfo {
  width: number;
  height: number;
  variants: number[];
}

export interface SiteContent extends Content {
  /** 로고 slug → SVG path. 쓰는 로고만 담는다 */
  icons: Record<string, string>;
  /** 원본 공개 경로 → 이미지 정보 */
  images: Record<string, ImageInfo>;
}

/** 공유 미리보기(og:image)는 절대 주소가 필요하다. 배포 워크플로가 SITE_ORIGIN을 넣고, 없으면 이미지만 뺀다 */
export const absoluteUrl = (path: string) => {
  const origin = process.env.SITE_ORIGIN?.replace(/\/$/, "");
  return origin ? `${origin}${import.meta.env.BASE_URL}${path.replace(/^\//, "")}` : null;
};

/** 매니페스트가 없으면(개발 서버에서 images를 돌리지 않은 경우) 원본만 쓴다 */
function readImageManifest(): Record<string, ImageInfo> {
  const path = `${publicDir}/images/projects/generated/manifest.json`;
  return existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as Record<string, ImageInfo>) : {};
}

function iconPaths(content: Content): Record<string, string> {
  const bySlug = new Map<string, string>();
  for (const icon of Object.values(simpleIcons)) {
    if (icon && typeof icon === "object" && "slug" in icon) bySlug.set(icon.slug, icon.path);
  }
  const issues: string[] = [];
  const icons: Record<string, string> = {};
  for (const item of content.techStack.items) {
    if (!item.icon) continue;
    const path = bySlug.get(item.icon);
    if (path) icons[item.icon] = path;
    else issues.push(`options/tech-stack.json: simple-icons에 없는 로고 "${item.icon}" (${item.id})`);
  }
  for (const p of content.projects) {
    for (const image of projectImages(p)) {
      if (!existsSync(`${publicDir}${image}`)) issues.push(`projects/${p.id}.json: 이미지 파일이 없습니다 ${image}`);
    }
  }
  if (issues.length) throw new ContentError(issues);
  return icons;
}

let cached: SiteContent | null = null;

export function loadContent(): SiteContent {
  if (cached) return cached;
  const content = validateContent({
    projects: Object.entries(projectModules).map(([path, data]) => ({
      file: path.split("/").pop()?.replace(/\.json$/, "") ?? path,
      data,
    })),
    categories,
    techStack,
    profile,
    sections,
  });
  // 검증(ID·order·참조)은 숨긴 프로젝트까지 포함한 전체로 하고 화면에는 표시하는 것만 넘긴다
  const shown = { ...content, projects: content.projects.filter((p) => p.visible) };
  cached = { ...shown, icons: iconPaths(shown), images: readImageManifest() };
  return cached;
}

/** 머리글 메뉴: 보이는 섹션의 순서와 제목 (DD-021) */
export function menuOf(content: Content): { id: string; label: string }[] {
  return content.sections.sections.filter((s) => s.visible).map((s) => ({ id: s.id, label: s.title }));
}

const trackModules = import.meta.glob<unknown>("../../src/content/tracks/*.json", { eager: true, import: "default" });

/** 프로필 섹션에서 직무별 화면이 바꿔 쓰는 항목 */
const ROLE_LABEL = "희망 직무";

/** 직무별 화면의 메뉴이자 섹션 제목. 프로필·기술·연락처는 sections.json의 제목과 표시 여부를 따른다 */
const TRACK_SECTIONS = [
  { id: "environment", title: "운영 환경" },
  { id: "deployment", title: "배포 자동화" },
  { id: "incidents", title: "트러블슈팅" },
  { id: "safeguards", title: "백업·보안" },
];

const applicationModules = import.meta.glob<unknown>("../../src/content/applications/*.json", { eager: true, import: "default" });

/** 메인 화면의 직무. 메인 화면과 이를 기준으로 한 지원 화면의 PDF 파일 이름에 쓴다 (DD-024) */
export const MAIN_PDF_ROLE = "Backend";

const trackIds = Object.keys(trackModules).map((path) => path.split("/").pop()?.replace(/\.json$/, "") ?? path);

/**
 * 메인 화면 대신 링크로 전달하는 화면. 공통 콘텐츠에서 소개·희망 직무·기술 그룹 순서·프로젝트 목록만 바꾼다.
 * - 직무별 화면 (DD-025): tracks/{id}.json
 * - 지원 화면 (DD-026): applications/{id}.json. 기준 화면(직무별 화면 또는 메인 화면)의 구성을 그대로 쓴다. 메인 화면이 기준이면 track이 null이다
 * 숨기거나 지운 프로젝트와 없는 그림은 빼고 빌드 로그에 남긴다. 관리자 화면의 저장이 배포를 막지 않게 하기 위해서다.
 */
export function loadTrack(id: string) {
  const applicationData = applicationModules[`../../src/content/applications/${id}.json`];
  const application = applicationData ? validateApplication(id, applicationData, trackIds) : null;
  const trackId = application ? application.base : id;
  const trackData = trackId && trackModules[`../../src/content/tracks/${trackId}.json`];
  const track: Track | null = trackId && trackData ? validateTrack(trackId, trackData) : null;
  const own = application ?? track;
  if (!own) return null;

  const base = loadContent();
  const warn = (message: string) => console.warn(`${application ? "applications" : "tracks"}/${id}.json: ${message}`);
  const rank = (groupId: string) => {
    const at = own.techGroups.indexOf(groupId);
    return at < 0 ? own.techGroups.length : at;
  };
  const content: SiteContent = {
    ...base,
    profile: { ...base.profile, headline: own.headline },
    // 목록의 순서가 표시 순서이고 첫 번째가 대표 프로젝트다
    projects: own.projects
      .flatMap((x) => {
        const found = base.projects.find((p) => p.id === x.id);
        if (!found) warn(`표시하는 프로젝트가 아니어서 뺍니다 "${x.id}"`);
        return found ?? [];
      })
      .map((p, i) => ({ ...p, order: i + 1, featured: i === 0 })),
    techStack: {
      ...base.techStack,
      groups: [...base.techStack.groups]
        .sort((a, b) => rank(a.id) - rank(b.id) || a.order - b.order)
        .map((g, index) => ({ ...g, order: index + 1 })),
    },
    sections: {
      sections: base.sections.sections.map((s) =>
        s.type === "profile" ? { ...s, items: s.items.map((x) => (x.label === ROLE_LABEL ? { ...x, value: own.desiredRole } : x)) } : s,
      ),
    },
  };
  const common = {
    id,
    desiredRole: own.desiredRole,
    // system-engineer → System_Engineer
    pdfRole: trackId ? trackId.replace(/(^|-)([a-z])/g, (_, dash: string, c: string) => (dash && "_") + c.toUpperCase()) : MAIN_PDF_ROLE,
    /** 프로젝트 id → 이 직무와 관련된 담당 업무 */
    duties: Object.fromEntries(own.projects.flatMap((x) => (x.summary ? [[x.id, x.summary]] : []))),
    content,
  };
  if (!track) return { ...common, track, menu: menuOf(content) };

  const figure = (title: string) => {
    const found = base.projects.find((p) => p.id === track.environment.project)?.figures.find((f) => f.title === title);
    if (!found) warn(`설계 그림이 없어 뺍니다 "${title}"`);
    return found ?? null;
  };
  const shared = (type: Section["type"]) => content.sections.sections.find((s) => s.type === type && s.visible) ?? null;
  const sections = { profile: shared("profile"), tech: shared("tech"), contact: shared("contact") };
  const menu = [sections.profile, ...TRACK_SECTIONS, sections.tech, { id: "projects", title: "프로젝트" }, sections.contact].flatMap((s) =>
    s ? [{ id: s.id, label: s.title }] : [],
  );
  // 이 화면에 없는 프로젝트의 문제 해결 사례도 함께 뺀다
  const incidents = track.incidents.filter((x) => content.projects.some((p) => p.id === x.project));
  return {
    ...common,
    track: { ...track, incidents },
    menu,
    sections,
    figures: { environment: figure(track.environment.figure), deployment: figure(track.deployment.figure) },
  };
}

const projectsDir = fileURLToPath(new URL("../../src/content/projects", import.meta.url));

/**
 * 최종 수정일(YYYY-MM-DD): 프로젝트 JSON 파일의 최종 커밋 일자.
 * 커밋 기록이 없거나(얕은 클론의 일부, Git 없음) 실패하면 null이고 화면에 표시하지 않는다.
 */
export function lastUpdated(id: string): string | null {
  try {
    const out = execFileSync("git", ["log", "-1", "--format=%cs", "--", `${id}.json`], { cwd: projectsDir, encoding: "utf8" });
    return /^\d{4}-\d{2}-\d{2}$/.test(out.trim()) ? out.trim() : null;
  } catch {
    return null;
  }
}
