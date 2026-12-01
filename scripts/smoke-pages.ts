/**
 * 배포 후 확인 (TESTING 2.4, DD-020). 의존성 없음. 배포 워크플로가 Pages 배포 직후 실행한다.
 *
 *   node scripts/smoke-pages.ts <사이트 주소> <기대 커밋 SHA>
 *
 * 1. version.json의 커밋이 이 배포의 커밋과 같아질 때까지 기다린다(예전 캐시·배포 지연). 끝까지 다르면 실패.
 *    캐시를 피하려고 매번 다른 쿼리를 붙인다. 판정의 기준은 쿼리가 아니라 커밋 비교다.
 * 2. 첫 화면, 첫 화면이 부르는 CSS·JS, 첫 화면이 링크하는 프로젝트 상세가 모두 200이다.
 * Pages는 응답 헤더를 정할 수 없어 보안 헤더는 여기서 보지 않는다(Worker 배포 후 확인에서 본다).
 */
const [site, expected] = process.argv.slice(2);
if (!site || !expected) {
  console.error("사용법: node scripts/smoke-pages.ts <사이트 주소> <기대 커밋 SHA>");
  process.exit(2);
}
const base = site.endsWith("/") ? site : `${site}/`;
const ATTEMPTS = Number(process.env.SMOKE_ATTEMPTS ?? 20);
const WAIT_MS = Number(process.env.SMOKE_WAIT_MS ?? 15_000);

const fresh = (url: string) => `${url}${url.includes("?") ? "&" : "?"}smoke=${Date.now()}`;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function deployedCommit(): Promise<string | null> {
  try {
    const res = await fetch(fresh(new URL("version.json", base).href), { headers: { "Cache-Control": "no-cache" } });
    return res.ok ? (((await res.json()) as { commit?: string }).commit ?? null) : null;
  } catch {
    return null;
  }
}

let seen: string | null = null;
for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
  seen = await deployedCommit();
  if (seen === expected) break;
  console.log(`[${attempt}/${ATTEMPTS}] 배포된 커밋 ${seen ?? "(응답 없음)"} ≠ ${expected}, ${WAIT_MS / 1000}초 뒤 다시 확인`);
  if (attempt < ATTEMPTS) await sleep(WAIT_MS);
}
if (seen !== expected) {
  console.error(`배포 후 확인 실패: ${base}의 커밋이 ${seen ?? "(없음)"}이다. 기대값 ${expected}`);
  process.exit(1);
}

const problems: string[] = [];
async function expectOk(url: string): Promise<string> {
  const res = await fetch(fresh(url));
  if (!res.ok) problems.push(`${res.status} ${url}`);
  return res.ok ? res.text() : "";
}

const home = await expectOk(base);
const refs = [...home.matchAll(/\s(?:src|href)="([^"#]+)"/g)].map((m) => new URL(m[1] as string, base).href).filter((u) => u.startsWith(base));
const assets = [...new Set(refs.filter((u) => /\.(?:css|js)(?:\?|$)/.test(u)))];
const projects = [...new Set(refs.filter((u) => /\/projects\/[a-z0-9-]+\/$/.test(u)))];
await Promise.all([...assets, ...projects].map(expectOk));

if (problems.length) {
  console.error(`배포 후 확인 실패\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log(`배포 후 확인 통과: 커밋 ${expected}, 에셋 ${assets.length}개, 프로젝트 상세 ${projects.length}개`);
