/**
 * GitHub App 사용자 인증 (Web Application Flow + PKCE, SECURITY 4.2~4.4).
 * User Access Token은 사용자 확인에만 쓰고 바로 폐기한다. 저장소 접근에는 쓰지 않는다.
 */

const USER_AGENT = "portfolio-api";

export interface GitHubUser {
  id: number;
  login: string;
}

export class GitHubAuthError extends Error {
  constructor(readonly reason: string) {
    super(reason);
    this.name = "GitHubAuthError";
  }
}

/** scope는 보내지 않는다. GitHub App은 권한을 App 설정으로 정한다 */
export function authorizeUrl(params: { clientId: string; redirectUri: string; state: string; codeChallenge: string }): string {
  const url = new URL("https://github.com/login/oauth/authorize");
  url.searchParams.set("client_id", params.clientId);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("state", params.state);
  url.searchParams.set("code_challenge", params.codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  return url.toString();
}

export async function exchangeCode(params: {
  clientId: string;
  clientSecret: string;
  code: string;
  redirectUri: string;
  codeVerifier: string;
}): Promise<string> {
  const response = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json", "User-Agent": USER_AGENT },
    body: JSON.stringify({
      client_id: params.clientId,
      client_secret: params.clientSecret,
      code: params.code,
      redirect_uri: params.redirectUri,
      code_verifier: params.codeVerifier,
    }),
  });
  // GitHub는 실패해도 200과 error 필드를 돌려준다
  const data = (await response.json().catch(() => ({}))) as { access_token?: string; error?: string };
  if (!response.ok || !data.access_token) throw new GitHubAuthError(`token_exchange:${data.error ?? response.status}`);
  return data.access_token;
}

export async function fetchUser(accessToken: string): Promise<GitHubUser> {
  const response = await fetch("https://api.github.com/user", {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${accessToken}`,
      "User-Agent": USER_AGENT,
      "X-GitHub-Api-Version": "2022-11-28",
    },
  });
  if (!response.ok) throw new GitHubAuthError(`user:${response.status}`);
  const data = (await response.json()) as { id?: unknown; login?: unknown };
  if (!Number.isSafeInteger(data.id) || typeof data.login !== "string") throw new GitHubAuthError("user:invalid");
  return { id: data.id as number, login: data.login };
}

/** 사용자 확인 직후 User Access Token 폐기. 실패해도 로그인은 막지 않는다(토큰은 만료된다) */
export async function revokeToken(params: { clientId: string; clientSecret: string; accessToken: string }): Promise<boolean> {
  const response = await fetch(`https://api.github.com/applications/${params.clientId}/token`, {
    method: "DELETE",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Basic ${btoa(`${params.clientId}:${params.clientSecret}`)}`,
      "Content-Type": "application/json",
      "User-Agent": USER_AGENT,
      "X-GitHub-Api-Version": "2022-11-28",
    },
    body: JSON.stringify({ access_token: params.accessToken }),
  });
  return response.status === 204;
}
