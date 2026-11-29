/**
 * GitHub App으로 저장소에 접근하는 토큰 (SECURITY 8.3).
 * App JWT(RS256, 10분 이내) → Installation Access Token(1시간). 토큰은 브라우저에 주지 않고 로그에도 쓰지 않는다.
 */
import { base64UrlEncode } from "../lib/crypto.ts";
import { ApiError } from "../lib/errors.ts";

export const GITHUB_API = "https://api.github.com";
const USER_AGENT = "portfolio-api";

export interface AppCredentials {
  appId: string;
  privateKeyPem: string;
  installationId: string;
  owner: string;
  repository: string;
}

export function githubHeaders(token: string, scheme: "Bearer" | "token" = "Bearer"): Record<string, string> {
  return {
    Accept: "application/vnd.github+json",
    Authorization: `${scheme} ${token}`,
    "User-Agent": USER_AGENT,
    "X-GitHub-Api-Version": "2022-11-28",
  };
}

/** PKCS#8 PEM만 받는다. GitHub가 주는 PKCS#1은 변환해서 넣는다 (가이드: openssl pkcs8 -topk8) */
async function importPrivateKey(pem: string): Promise<CryptoKey> {
  if (pem.includes("BEGIN RSA PRIVATE KEY")) throw new Error("GITHUB_APP_PRIVATE_KEY must be PKCS#8, not PKCS#1.");
  const base64 = pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  return crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
}

/** App JWT. 시계 오차를 감안해 iat는 60초 앞당기고, 유효 시간은 9분 */
export async function appJwt(appId: string, privateKeyPem: string): Promise<string> {
  const encode = (value: unknown) => base64UrlEncode(new TextEncoder().encode(JSON.stringify(value)));
  const now = Math.floor(Date.now() / 1000);
  const body = `${encode({ alg: "RS256", typ: "JWT" })}.${encode({ iat: now - 60, exp: now + 540, iss: appId })}`;
  const key = await importPrivateKey(privateKeyPem);
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(body));
  return `${body}.${base64UrlEncode(new Uint8Array(signature))}`;
}

// ponytail: isolate 메모리 캐시. Worker 인스턴스가 바뀌면 새로 발급한다(발급 1회 = 호출 1회라 충분)
let cached: { key: string; token: string; expiresAt: number } | null = null;

/** 대상 저장소 하나와 contents 권한으로 범위를 좁혀 발급한다. 만료 5분 전이면 새로 받는다 */
export async function installationToken(creds: AppCredentials): Promise<string> {
  const cacheKey = `${creds.appId}/${creds.installationId}/${creds.repository}`;
  if (cached && cached.key === cacheKey && cached.expiresAt - Date.now() > 5 * 60 * 1000) return cached.token;

  const response = await fetch(`${GITHUB_API}/app/installations/${creds.installationId}/access_tokens`, {
    method: "POST",
    headers: { ...githubHeaders(await appJwt(creds.appId, creds.privateKeyPem)), "Content-Type": "application/json" },
    body: JSON.stringify({ repositories: [creds.repository], permissions: { contents: "write" } }),
  });
  if (!response.ok) {
    console.error(`installation token request failed: ${response.status}`);
    throw new ApiError("UPSTREAM_ERROR", "GitHub authentication failed.");
  }
  const data = (await response.json()) as { token: string; expires_at: string };
  cached = { key: cacheKey, token: data.token, expiresAt: Date.parse(data.expires_at) };
  return data.token;
}

/** 테스트용: 캐시 비우기 */
export function clearTokenCache(): void {
  cached = null;
}
