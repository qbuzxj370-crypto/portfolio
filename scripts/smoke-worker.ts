/**
 * Worker 스모크 테스트 (TESTING 2.4, DD-020). 의존성 없음. deploy-worker.yml이 배포 직후 실행한다.
 *
 *   node scripts/smoke-worker.ts <Worker 주소> <기대 커밋 SHA>
 *
 * 1. /api/health의 commit이 이 배포의 커밋이 될 때까지 기다린다(전파 지연). 끝까지 다르면 실패.
 * 2. 관리자 화면: 200, 관리자 CSP(frame-ancestors 'none'), X-Frame-Options, nosniff, HSTS. 루트는 /admin/으로.
 * 3. API: CSP default-src 'none', 로그인 없이 /auth/me는 비인증 200, 프로젝트 API는 401, 다른 출처의 preflight는 허용 안 함.
 * Pages와 달리 Worker는 헤더를 직접 정하므로 보안 헤더를 여기서 본다.
 */
const [site, expected] = process.argv.slice(2);
if (!site || !expected) {
  console.error("사용법: node scripts/smoke-worker.ts <Worker 주소> <기대 커밋 SHA>");
  process.exit(2);
}
const base = site.replace(/\/$/, "");
const ATTEMPTS = Number(process.env.SMOKE_ATTEMPTS ?? 20);
const WAIT_MS = Number(process.env.SMOKE_WAIT_MS ?? 10_000);
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

let seen: string | null = null;
for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
  try {
    const res = await fetch(`${base}/api/health`, { headers: { "Cache-Control": "no-cache" } });
    seen = res.ok ? ((await res.json()) as { data: { commit: string } }).data.commit : `HTTP ${res.status}`;
  } catch (error) {
    seen = `연결 실패 (${(error as Error).message})`;
  }
  if (seen === expected) break;
  console.log(`[${attempt}/${ATTEMPTS}] 배포된 커밋 ${seen} ≠ ${expected}, ${WAIT_MS / 1000}초 뒤 다시 확인`);
  if (attempt < ATTEMPTS) await sleep(WAIT_MS);
}
if (seen !== expected) {
  console.error(`스모크 테스트 실패: ${base}의 커밋이 ${seen}이다. 기대값 ${expected}`);
  process.exit(1);
}

const problems: string[] = [];
const expect = (ok: boolean, message: string) => {
  if (!ok) problems.push(message);
};
const header = (res: Response, name: string) => res.headers.get(name) ?? "";

const root = await fetch(`${base}/`, { redirect: "manual" });
expect(root.status >= 300 && root.status < 400 && header(root, "Location").endsWith("/admin/"), `/ → /admin/ 이동이 아님 (${root.status})`);

const admin = await fetch(`${base}/admin/`);
expect(admin.status === 200, `/admin/ ${admin.status}`);
expect(header(admin, "Content-Security-Policy").includes("frame-ancestors 'none'"), "/admin/ CSP에 frame-ancestors 'none' 없음");
expect(header(admin, "Content-Security-Policy").includes("script-src 'self'"), "/admin/ CSP에 script-src 'self' 없음");
expect(header(admin, "X-Frame-Options") === "DENY", "/admin/ X-Frame-Options가 DENY가 아님");
expect(header(admin, "X-Content-Type-Options") === "nosniff", "/admin/ nosniff 없음");
expect(header(admin, "Strict-Transport-Security").includes("max-age="), "/admin/ HSTS 없음");

const me = await fetch(`${base}/api/auth/me`);
expect(me.status === 200, `/api/auth/me ${me.status}`);
if (me.ok) expect(((await me.json()) as { data: { authenticated: boolean } }).data.authenticated === false, "/api/auth/me가 로그인 없이 인증됨");
expect(header(me, "Content-Security-Policy").startsWith("default-src 'none'"), "API CSP가 default-src 'none'이 아님");

const projects = await fetch(`${base}/api/projects`);
expect(projects.status === 401, `로그인 없이 /api/projects ${projects.status} (401이어야 함)`);

const preflight = await fetch(`${base}/api/projects`, {
  method: "OPTIONS",
  headers: { Origin: "https://evil.example", "Access-Control-Request-Method": "PUT" },
});
expect(!header(preflight, "Access-Control-Allow-Origin"), "다른 출처의 preflight를 허용함");

if (problems.length) {
  console.error(`스모크 테스트 실패\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log(`Worker 스모크 테스트 통과: 커밋 ${expected}, 관리자 화면 보안 헤더, 비인증 차단, CORS`);
