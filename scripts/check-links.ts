/**
 * 외부 링크 점검. 의존성 없음. 콘텐츠 JSON(apps/web/src/content)의 모든 http(s) 주소를 열어 본다.
 *
 *   node scripts/check-links.ts
 *
 * 404·410과 연결 실패(주소 오류·DNS)는 깨진 링크로 보고 실패한다.
 * 401·403·429·5xx는 봇 차단이나 일시 장애일 수 있어 경고만 한다. HEAD를 막는 서버가 있어 실패하면 GET으로 다시 본다.
 * 외부 사이트 사정으로 흔들리므로 PR 검사(pnpm check)에는 넣지 않고 정기 실행한다(check-links.yml).
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("../apps/web/src/content/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const TIMEOUT_MS = 15_000;

function* jsonFiles(dir: string): Generator<string> {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, e.name);
    if (e.isDirectory()) yield* jsonFiles(path);
    else if (e.name.endsWith(".json")) yield path;
  }
}

/** 주소 → 그 주소가 나온 파일들 */
const urls = new Map<string, Set<string>>();
const collect = (value: unknown, file: string): void => {
  if (typeof value === "string" && /^https?:\/\//.test(value)) urls.set(value, (urls.get(value) ?? new Set()).add(file));
  else if (value && typeof value === "object") for (const v of Object.values(value)) collect(v, file);
};
for (const file of jsonFiles(root)) collect(JSON.parse(readFileSync(file, "utf8")), file.slice(root.length));

async function status(url: string): Promise<number | string> {
  for (const method of ["HEAD", "GET"]) {
    try {
      const res = await fetch(url, { method, redirect: "follow", signal: AbortSignal.timeout(TIMEOUT_MS) });
      await res.body?.cancel();
      if (res.ok || method === "GET") return res.status;
    } catch (error) {
      if (method === "GET") return error instanceof Error ? (error.cause instanceof Error ? error.cause.message : error.message) : String(error);
    }
  }
  return "unreachable";
}

let broken = 0;
const results = await Promise.all([...urls.keys()].map(async (url) => [url, await status(url)] as const));
for (const [url, result] of results) {
  const where = [...(urls.get(url) ?? [])].join(", ");
  if (typeof result === "number" && result < 400) continue;
  const fatal = typeof result === "string" || result === 404 || result === 410;
  if (fatal) broken++;
  console.log(`${fatal ? "깨짐" : "경고"} ${result} ${url} (${where})`);
}
console.log(`외부 링크 ${urls.size}개 중 깨진 링크 ${broken}개`);
if (broken) process.exit(1);
