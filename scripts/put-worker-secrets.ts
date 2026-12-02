/**
 * 운영 시크릿 등록 (Phase 11, DEPLOYMENT 7.2). 값은 apps/worker/.dev.vars에서 변수명으로만 읽고,
 * 명령줄 인자·화면·로그에 내지 않는다. 표준 입력으로 넘긴다 (docs/dev-log/2026-12-01-private-key-exposed-in-session.md).
 *
 *   node scripts/put-worker-secrets.ts worker   # Cloudflare 운영 Worker(env.production)의 Secrets
 *   node scripts/put-worker-secrets.ts github   # GitHub Actions의 CLOUDFLARE_API_TOKEN(Secret)·CLOUDFLARE_ACCOUNT_ID(Variable)
 *   node scripts/put-worker-secrets.ts check    # 등록 전 형식만 검사 (네트워크 없음)
 *   node scripts/put-worker-secrets.ts info     # 계정의 workers.dev 하위 도메인과 운영 Worker 주소
 *   node scripts/put-worker-secrets.ts deploy   # 로컬에서 운영 Worker 배포 (첫 배포·비상용. 평소에는 deploy-worker.yml)
 *
 * Cloudflare 인증은 wrangler login이 아니라 .dev.vars의 CLOUDFLARE_API_TOKEN(Workers Scripts 편집 + Account Settings 읽기)이다.
 * 토큰은 자식 프로세스의 환경으로만 넘긴다.
 *
 * 출력은 변수 이름과 성공 여부뿐이다.
 */
import { spawnSync } from "node:child_process";
import { createPrivateKey } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const DEV_VARS = fileURLToPath(new URL("../apps/worker/.dev.vars", import.meta.url));

/** .dev.vars 읽기: KEY=VALUE, 따옴표로 감싼 여러 줄 값(PEM) 지원. 값은 이 함수 밖으로 출력하지 않는다 */
function readDevVars(): Map<string, string> {
  const vars = new Map<string, string>();
  const lines = readFileSync(DEV_VARS, "utf8").split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const match = /^([A-Z][A-Z0-9_]*)=(.*)$/.exec(lines[i] as string);
    if (!match) continue;
    let value = match[2] as string;
    if (value.startsWith('"')) {
      while (!/[^\\]"\s*$/.test(value) && i + 1 < lines.length) value += `\n${lines[++i]}`;
      value = value.trim().slice(1, -1);
    }
    vars.set(match[1] as string, value);
  }
  return vars;
}

/** 운영 이름 → .dev.vars 이름. 서명·암호화 키는 운영 전용(PROD_), GitHub App 값은 같은 App이라 로컬과 같다 */
const WORKER_SECRETS: Record<string, string> = {
  GITHUB_APP_ID: "GITHUB_APP_ID",
  GITHUB_CLIENT_ID: "GITHUB_CLIENT_ID",
  GITHUB_CLIENT_SECRET: "GITHUB_CLIENT_SECRET",
  GITHUB_APP_PRIVATE_KEY: "GITHUB_APP_PRIVATE_KEY",
  GITHUB_INSTALLATION_ID: "GITHUB_INSTALLATION_ID",
  ADMIN_USER_IDS: "ADMIN_USER_IDS",
  SESSION_SECRET: "PROD_SESSION_SECRET",
  OAUTH_TX_ENCRYPTION_KEY: "PROD_OAUTH_TX_ENCRYPTION_KEY",
  CSRF_SECRET: "PROD_CSRF_SECRET",
};

function pick(vars: Map<string, string>, names: string[]): void {
  const missing = names.filter((name) => !vars.get(name)?.trim());
  if (missing.length) {
    console.error(`.dev.vars에 값이 없는 이름: ${missing.join(", ")}`);
    process.exit(1);
  }
}

/** 출력에 시크릿이 섞여 있으면 가린다 (자식 프로세스 오류 메시지용) */
function scrub(text: string, vars: Map<string, string>): string {
  let out = text;
  for (const value of vars.values()) if (value.length >= 6) out = out.split(value).join("[숨김]");
  return out;
}

/** stdin으로만 값을 넘긴다. 실패하면 시크릿을 가린 오류만 보인다 */
function run(command: string, args: string[], input: string, cwd = ROOT, extraEnv: Record<string, string> = {}): boolean {
  const result = spawnSync(command, args, { cwd, input, encoding: "utf8", shell: process.platform === "win32", env: { ...process.env, ...extraEnv } });
  if (result.status !== 0) {
    console.error(`${command} ${args.join(" ")} 실패 (종료 코드 ${result.status})`);
    console.error(scrub(`${result.stderr ?? ""}${result.stdout ?? ""}`, vars).trim().split("\n").slice(-8).join("\n"));
  }
  return result.status === 0;
}

const target = process.argv[2];
const vars = readDevVars();

if (target === "check") {
  pick(vars, Object.values(WORKER_SECRETS));
  const problems: string[] = [];
  try {
    if (createPrivateKey(vars.get("GITHUB_APP_PRIVATE_KEY") as string).asymmetricKeyType !== "rsa") problems.push("GITHUB_APP_PRIVATE_KEY: RSA 키가 아님");
    if (!(vars.get("GITHUB_APP_PRIVATE_KEY") as string).includes("BEGIN PRIVATE KEY")) problems.push("GITHUB_APP_PRIVATE_KEY: PKCS#8 형식이 아님");
  } catch {
    problems.push("GITHUB_APP_PRIVATE_KEY: 키로 읽히지 않음");
  }
  for (const name of ["PROD_SESSION_SECRET", "PROD_OAUTH_TX_ENCRYPTION_KEY", "PROD_CSRF_SECRET"]) {
    if (Buffer.from(vars.get(name) as string, "base64").length !== 32) problems.push(`${name}: base64 32바이트가 아님`);
    if (vars.get(name) === vars.get(name.replace(/^PROD_/, ""))) problems.push(`${name}: 로컬 값과 같음`);
  }
  console.log(problems.length ? `형식 문제: ${problems.join("; ")}` : `형식 검사 통과: ${Object.keys(WORKER_SECRETS).length}개 (값은 출력하지 않음)`);
  process.exit(problems.length ? 1 : 0);
} else if (target === "info") {
  pick(vars, ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"]);
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${vars.get("CLOUDFLARE_ACCOUNT_ID")}/workers/subdomain`, {
    headers: { Authorization: `Bearer ${vars.get("CLOUDFLARE_API_TOKEN")}` },
  });
  const json = (await res.json().catch(() => null)) as { success?: boolean; result?: { subdomain?: string }; errors?: { message: string }[] } | null;
  if (!res.ok || !json?.result?.subdomain) {
    console.error(`하위 도메인을 읽지 못했습니다 (HTTP ${res.status}): ${scrub(json?.errors?.map((e) => e.message).join("; ") ?? "", vars)}`);
    console.error("대시보드 Workers & Pages에서 workers.dev 하위 도메인을 먼저 정했는지, 토큰 권한과 Account ID를 확인하세요.");
    process.exit(1);
  }
  console.log(`workers.dev 하위 도메인: ${json.result.subdomain}`);
  console.log(`운영 Worker 주소: https://portfolio-api.${json.result.subdomain}.workers.dev`);
} else if (target === "deploy") {
  pick(vars, ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"]);
  const cloudflare = { CLOUDFLARE_API_TOKEN: vars.get("CLOUDFLARE_API_TOKEN") as string, CLOUDFLARE_ACCOUNT_ID: vars.get("CLOUDFLARE_ACCOUNT_ID") as string };
  const ok = run("pnpm", ["build:admin"], "") && run("pnpm", ["--filter", "@portfolio/worker", "run", "deploy"], "", ROOT, cloudflare);
  console.log(ok ? "운영 Worker 배포 완료 (로컬 배포라 /api/health의 commit은 local)" : "배포하지 못했습니다.");
  process.exit(ok ? 0 : 1);
} else if (target === "worker") {
  pick(vars, [...Object.values(WORKER_SECRETS), "CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"]);
  const body = Object.fromEntries(Object.entries(WORKER_SECRETS).map(([prod, local]) => [prod, vars.get(local) as string]));
  const cloudflare = { CLOUDFLARE_API_TOKEN: vars.get("CLOUDFLARE_API_TOKEN") as string, CLOUDFLARE_ACCOUNT_ID: vars.get("CLOUDFLARE_ACCOUNT_ID") as string };
  const ok = run("pnpm", ["exec", "wrangler", "secret", "bulk", "--env", "production"], JSON.stringify(body), fileURLToPath(new URL("../apps/worker/", import.meta.url)), cloudflare);
  console.log(ok ? `운영 Worker Secrets 등록: ${Object.keys(body).join(", ")}` : "등록하지 못했습니다. .dev.vars의 Cloudflare 토큰·Account ID를 확인하세요.");
  process.exit(ok ? 0 : 1);
} else if (target === "github") {
  pick(vars, ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"]);
  const okToken = run("gh", ["secret", "set", "CLOUDFLARE_API_TOKEN"], vars.get("CLOUDFLARE_API_TOKEN") as string);
  const okAccount = run("gh", ["variable", "set", "CLOUDFLARE_ACCOUNT_ID"], vars.get("CLOUDFLARE_ACCOUNT_ID") as string);
  console.log(`GitHub Secret CLOUDFLARE_API_TOKEN: ${okToken ? "등록" : "실패"}, Variable CLOUDFLARE_ACCOUNT_ID: ${okAccount ? "등록" : "실패"}`);
  process.exit(okToken && okAccount ? 0 : 1);
} else {
  console.error("사용법: node scripts/put-worker-secrets.ts check|info|deploy|worker|github");
  process.exit(2);
}
