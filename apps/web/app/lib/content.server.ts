import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { type Content, ContentError, projectImages, validateContent } from "@portfolio/shared";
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
