/**
 * 빌드 산출물 검사 (TESTING 2.4, DD-020). 빌드가 끝난 뒤 실행한다. 의존성 없음.
 *
 *   node scripts/check-artifacts.ts            # 웹·관리자·Worker 산출물 전부 (없는 것은 건너뛰지 않고 실패)
 *   node scripts/check-artifacts.ts web        # 공개 사이트만 (배포 워크플로)
 *   BASE_PATH=/portfolio node scripts/check-artifacts.ts
 *
 * 1. 공개 사이트: 표시하는 프로젝트마다 상세 HTML이 있고 숨긴 프로젝트의 상세 HTML은 없으며 HTML·CSS가 참조하는 로컬 파일이 기본 경로(BASE_PATH) 기준으로 실제로 있다
 *    (지난 기본 경로 CSS 404 같은 사고). version.json과 공유 이미지 og-image.png·제출용 portfolio.pdf(pnpm pdf가 만든다), 직무별 화면·지원 화면(content/tracks, applications)과 그 공유 이미지·PDF가 있다.
 * 2. 모든 산출물: 시크릿 형식(개인 키, GitHub 토큰)이 없다. 로컬에 apps/worker/.dev.vars가 있으면 그 실제 값도 찾는다(값은 출력하지 않는다).
 *    소스맵·.env·.dev.vars·테스트 파일이 섞이지 않았다.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { linkPages } from "../apps/web/link-pages.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const WEB = join(ROOT, "apps/web/build/client");
const ADMIN = join(ROOT, "apps/admin/dist");
const WORKER = join(ROOT, "apps/worker/dist");
const raw = process.env.BASE_PATH?.trim() || "/";
const BASE = `/${raw.replace(/^\/+|\/+$/g, "")}/`.replace(/^\/\/$/, "/");

const problems: string[] = [];
const fail = (message: string) => problems.push(message);

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });
}

// ---------- 1. 공개 사이트 ----------

function checkWeb() {
  if (!existsSync(WEB)) return fail(`공개 사이트 산출물이 없습니다: ${relative(ROOT, WEB)} (pnpm build 먼저)`);
  const files = walk(WEB);
  const projectsDir = join(ROOT, "apps/web/src/content/projects");
  const projects = readdirSync(projectsDir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => ({ id: f.slice(0, -5), visible: (JSON.parse(readFileSync(join(projectsDir, f), "utf8")) as { visible?: boolean }).visible !== false }));
  const shown = projects.filter((p) => p.visible).map((p) => `projects/${p.id}/index.html`);
  const tracks = linkPages.map((page) => page.id);
  const trackPages = tracks.flatMap((id) => [`${id}/index.html`, `${id}/og-image.png`, `${id}/portfolio.pdf`]);
  for (const page of ["index.html", "404.html", "version.json", "og-image.png", "portfolio.pdf", ...shown, ...trackPages]) {
    if (!existsSync(join(WEB, page))) fail(`공개 사이트: ${page}가 없습니다`);
  }
  // 숨긴 프로젝트(visible: false)는 상세 페이지가 만들어지면 안 된다
  for (const p of projects.filter((p) => !p.visible)) {
    if (existsSync(join(WEB, `projects/${p.id}`))) fail(`공개 사이트: 숨긴 프로젝트의 상세 페이지 projects/${p.id}/가 있습니다`);
    for (const id of tracks) if (existsSync(join(WEB, `${id}/projects/${p.id}`))) fail(`공개 사이트: 숨긴 프로젝트의 상세 페이지 ${id}/projects/${p.id}/가 있습니다`);
  }

  /** 사이트 안 절대 경로가 기본 경로 밑에 있고 실제 파일로 풀리는지 */
  const resolveLocal = (from: string, ref: string) => {
    const path = ref.split(/[?#]/)[0] ?? "";
    if (!path || /^(?:[a-z]+:|\/\/|#|data:)/i.test(ref)) return; // 외부·앵커·data URI
    if (!path.startsWith("/")) return; // 상대 경로는 빌드가 만들지 않는다. 만들면 아래 존재 검사가 필요해진다
    if (!path.startsWith(BASE)) return fail(`${from}: "${ref}"가 기본 경로 ${BASE} 밖을 가리킵니다`);
    const target = join(WEB, decodeURIComponent(path.slice(BASE.length)));
    const exists = existsSync(target) && (statSync(target).isFile() || existsSync(join(target, "index.html")));
    if (!exists) fail(`${from}: "${ref}" 파일이 없습니다`);
  };

  for (const file of files) {
    const rel = relative(WEB, file).replaceAll("\\", "/");
    if (file.endsWith(".html")) {
      const html = readFileSync(file, "utf8");
      for (const [, ref] of html.matchAll(/\s(?:src|href)="([^"]+)"/g)) resolveLocal(rel, ref as string);
      for (const [, set] of html.matchAll(/\ssrcset="([^"]+)"/g)) {
        for (const part of (set as string).split(",")) resolveLocal(rel, part.trim().split(/\s+/)[0] as string);
      }
    } else if (file.endsWith(".css")) {
      const css = readFileSync(file, "utf8");
      for (const [, ref] of css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) resolveLocal(rel, ref as string);
    }
  }
}

// ---------- 2. 모든 산출물: 시크릿과 섞이면 안 되는 파일 ----------

const SECRET_PATTERNS: [string, RegExp][] = [
  ["개인 키", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["GitHub 토큰", /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})\b/],
];
const FORBIDDEN_FILES = /(?:\.map|\.env(?:\..*)?|\.dev\.vars|\.test\.[jt]sx?|\.spec\.[jt]sx?|\.pem)$/;

/** 로컬에만 있는 실제 시크릿. 값은 비교만 하고 출력하지 않는다 */
function localSecrets(): { name: string; value: string }[] {
  const file = join(ROOT, "apps/worker/.dev.vars");
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8")
    .split(/\r?\n/)
    .map((line) => /^([A-Z0-9_]+)\s*=\s*"?(.*?)"?\s*$/.exec(line))
    .filter((m): m is RegExpExecArray => !!m && (m[2]?.length ?? 0) >= 16)
    .map((m) => ({ name: m[1] as string, value: m[2] as string }));
}

/** allowMaps: Worker 번들은 공개로 내보내지 않아 소스맵이 있어도 된다(시크릿 검색은 한다) */
function checkSecrets(label: string, dir: string, allowMaps = false) {
  if (!existsSync(dir)) return fail(`${label} 산출물이 없습니다: ${relative(ROOT, dir)}`);
  const secrets = localSecrets();
  for (const file of walk(dir)) {
    const rel = `${label}/${relative(dir, file).replaceAll("\\", "/")}`;
    if (FORBIDDEN_FILES.test(file) && !(allowMaps && file.endsWith(".map"))) fail(`${rel}: 산출물에 있으면 안 되는 파일`);
    if (!/\.(?:html|js|mjs|cjs|css|json|svg|txt|map)$/.test(file)) continue;
    const text = readFileSync(file, "utf8");
    for (const [name, pattern] of SECRET_PATTERNS) if (pattern.test(text)) fail(`${rel}: ${name} 형식의 문자열`);
    for (const secret of secrets) if (text.includes(secret.value)) fail(`${rel}: .dev.vars의 ${secret.name} 값`);
  }
}

const targets = process.argv.slice(2).length ? process.argv.slice(2) : ["web", "admin", "worker"];
if (targets.includes("web")) {
  checkWeb();
  checkSecrets("web", WEB);
}
if (targets.includes("admin")) checkSecrets("admin", ADMIN);
if (targets.includes("worker")) checkSecrets("worker", WORKER, true);

if (problems.length) {
  const shown = problems.slice(0, 30);
  const more = problems.length > shown.length ? `\n… 외 ${problems.length - shown.length}건` : "";
  console.error(`빌드 산출물 검사 실패 (${problems.length}건)\n- ${shown.join("\n- ")}${more}`);
  process.exit(1);
}
console.log(`빌드 산출물 검사 통과 (BASE_PATH=${BASE}${localSecrets().length ? ", 로컬 시크릿 대조 포함" : ""})`);
