/**
 * Worker 환경. 일반 설정은 wrangler.jsonc의 vars, 비밀값은 Secrets(로컬은 .dev.vars)에 둔다 (DEPLOYMENT 7장).
 * 비밀값은 Phase 6부터 쓰며, 그 전까지는 선택 값이다.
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
