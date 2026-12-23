import { decodeKey } from "./crypto.ts";

/**
 * Worker 환경. 일반 설정은 wrangler.jsonc의 vars, 시크릿은 Secrets(로컬은 .dev.vars)에 둔다 (DEPLOYMENT 7장).
 * 시크릿은 Phase 6부터 쓰며, 그 전까지는 선택 값이다.
 */
export interface Env {
  /** 허용 Origin (DEPLOYMENT 7.3). 여러 개면 쉼표로 구분. 예: "https://portfolio.example.com" */
  FRONTEND_ORIGIN: string;

  GITHUB_APP_ID?: string;
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  GITHUB_APP_PRIVATE_KEY?: string;
  GITHUB_INSTALLATION_ID?: string;
  ADMIN_USER_IDS?: string;
  SESSION_SECRET?: string;
  OAUTH_TX_ENCRYPTION_KEY?: string;
  CSRF_SECRET?: string;

  /** 관리자 화면 정적 에셋 (wrangler assets binding, DD-017) */
  ASSETS?: Fetcher;

  /** 지원 화면의 업체 메모: 주소 → { company, memo } (KV 바인딩, DD-026) */
  APPLICATION_NOTES?: KVNamespace;

  /** 콘텐츠 저장소 (vars) */
  GITHUB_OWNER?: string;
  GITHUB_REPOSITORY?: string;
  GITHUB_BRANCH?: string;

  /** 배포한 커밋 SHA (배포 워크플로의 wrangler deploy --var). 시크릿이 아니다 */
  COMMIT_SHA?: string;
}

export interface Config {
  allowedOrigins: ReadonlySet<string>;
}

/**
 * 허용 Origin은 scheme + host(+ port)만 정확히 적는다. 경로·와일드카드·끝 슬래시는 설정 오류로 본다 (SECURITY 7.1).
 * 설정이 잘못되면 요청마다 조용히 막히는 대신 즉시 실패시킨다.
 */
export function readConfig(env: Env): Config {
  const origins = (env.FRONTEND_ORIGIN ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  if (origins.length === 0) throw new Error("FRONTEND_ORIGIN is empty.");
  for (const origin of origins) {
    let parsed: URL;
    try {
      parsed = new URL(origin);
    } catch {
      throw new Error(`FRONTEND_ORIGIN has an invalid origin: ${origin}`);
    }
    if (parsed.origin !== origin) throw new Error(`FRONTEND_ORIGIN must be an exact origin: ${origin}`);
  }
  return { allowedOrigins: new Set(origins) };
}

export interface AuthConfig {
  clientId: string;
  clientSecret: string;
  /** 비어 있거나 형식이 틀리면 빈 집합 = 모든 로그인 거부 (SECURITY 4.5) */
  adminIds: ReadonlySet<number>;
  sessionKey: Uint8Array<ArrayBuffer>;
  oauthKey: Uint8Array<ArrayBuffer>;
  csrfKey: Uint8Array<ArrayBuffer>;
}

/** 인증용 설정. 시크릿이 없거나 형식이 틀리면 인증 경로만 500으로 실패한다 */
export function readAuthConfig(env: Env): AuthConfig {
  const missing = (["GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET", "SESSION_SECRET", "OAUTH_TX_ENCRYPTION_KEY", "CSRF_SECRET"] as const).filter(
    (key) => !env[key],
  );
  if (missing.length) throw new Error(`Auth is not configured: ${missing.join(", ")}`);
  const ids = (env.ADMIN_USER_IDS ?? "").split(",").map((value) => value.trim());
  const adminIds = ids.every((id) => /^\d+$/.test(id)) ? new Set(ids.map(Number)) : new Set<number>();
  return {
    clientId: env.GITHUB_CLIENT_ID as string,
    clientSecret: env.GITHUB_CLIENT_SECRET as string,
    adminIds,
    sessionKey: decodeKey(env.SESSION_SECRET as string, "SESSION_SECRET"),
    oauthKey: decodeKey(env.OAUTH_TX_ENCRYPTION_KEY as string, "OAUTH_TX_ENCRYPTION_KEY"),
    csrfKey: decodeKey(env.CSRF_SECRET as string, "CSRF_SECRET"),
  };
}

export interface RepoConfig {
  appId: string;
  privateKeyPem: string;
  installationId: string;
  owner: string;
  repository: string;
  branch: string;
}

/** 저장소 쓰기 설정. 로컬에서는 .dev.vars의 GITHUB_BRANCH로 운영 브랜치가 아닌 곳을 가리킬 수 있다 */
export function readRepoConfig(env: Env): RepoConfig {
  const missing = (["GITHUB_APP_ID", "GITHUB_APP_PRIVATE_KEY", "GITHUB_INSTALLATION_ID", "GITHUB_OWNER", "GITHUB_REPOSITORY", "GITHUB_BRANCH"] as const).filter(
    (key) => !env[key],
  );
  if (missing.length) throw new Error(`Repository is not configured: ${missing.join(", ")}`);
  return {
    appId: env.GITHUB_APP_ID as string,
    privateKeyPem: env.GITHUB_APP_PRIVATE_KEY as string,
    installationId: env.GITHUB_INSTALLATION_ID as string,
    owner: env.GITHUB_OWNER as string,
    repository: env.GITHUB_REPOSITORY as string,
    branch: env.GITHUB_BRANCH as string,
  };
}
