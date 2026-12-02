import { clearCookie, OAUTH_COOKIE, readCookie, SESSION_COOKIE, setCookie } from "../lib/cookies.ts";
import { decryptJson, encryptJson, randomToken, sha256Base64Url } from "../lib/crypto.ts";
import { readAuthConfig } from "../lib/env.ts";
import { csrfToken, issueSession, SESSION_TTL_SECONDS, verifySession } from "../lib/session.ts";
import { requireAdmin } from "../middleware/authentication.ts";
import type { Router } from "../router.ts";
import type { Context } from "../router.ts";
import { authorizeUrl, exchangeCode, fetchUser, GitHubAuthError, revokeToken } from "../services/github-auth.service.ts";

/** OAuth 상태 쿠키 유효 시간 10분 (SECURITY 4.3) */
const OAUTH_TTL_SECONDS = 600;

interface OAuthTransaction {
  state: string;
  verifier: string;
  iat: number;
}

const noStore = { "Cache-Control": "no-store" };

/** GitHub에 등록한 Redirect URI와 같아야 한다: {Worker origin}/api/auth/callback */
const callbackUrl = (request: Request) => `${new URL(request.url).origin}/api/auth/callback`;

/** 로그인 후 돌아갈 관리자 화면. 허용 Origin 중 첫 번째 */
const adminUrl = (ctx: Context) => `${[...ctx.config.allowedOrigins][0]}/admin/`;

function redirect(location: string, cookies: string[]): Response {
  const headers = new Headers({ Location: location, ...noStore });
  for (const cookie of cookies) headers.append("Set-Cookie", cookie);
  return new Response(null, { status: 302, headers });
}

/** GET /api/auth/login: state·PKCE verifier를 AES-GCM 쿠키에 담고 GitHub로 보낸다 (API_SPEC 5.2) */
async function login(ctx: Context): Promise<Response> {
  const auth = readAuthConfig(ctx.env);
  const tx: OAuthTransaction = { state: randomToken(), verifier: randomToken(), iat: Math.floor(Date.now() / 1000) };
  const location = authorizeUrl({
    clientId: auth.clientId,
    redirectUri: callbackUrl(ctx.request),
    state: tx.state,
    codeChallenge: await sha256Base64Url(tx.verifier),
  });
  return redirect(location, [setCookie(OAUTH_COOKIE, await encryptJson(auth.oauthKey, tx), OAUTH_TTL_SECONDS)]);
}

/**
 * GET /api/auth/callback (API_SPEC 5.3, SECURITY 4.4).
 * 성공이든 실패든 OAuth 상태 쿠키를 지우고 관리자 화면으로 보낸다. 실패 원인은 응답에 넣지 않고 로그에만 남긴다.
 */
async function callback(ctx: Context): Promise<Response> {
  const auth = readAuthConfig(ctx.env);
  const url = new URL(ctx.request.url);
  const fail = (error: "oauth_failed" | "not_allowed", reason: string) => {
    console.warn(`[${ctx.requestId}] auth callback failed: ${reason}`);
    return redirect(`${adminUrl(ctx)}#/login?error=${error}`, [clearCookie(OAUTH_COOKIE)]);
  };

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state) return fail("oauth_failed", "missing_code_or_state");

  const cookie = readCookie(ctx.request, OAUTH_COOKIE);
  const tx = cookie ? ((await decryptJson(auth.oauthKey, cookie)) as OAuthTransaction | null) : null;
  if (!tx || typeof tx.state !== "string" || typeof tx.verifier !== "string") return fail("oauth_failed", "missing_or_tampered_tx");
  if (tx.state !== state) return fail("oauth_failed", "state_mismatch");
  if (!Number.isSafeInteger(tx.iat) || Math.floor(Date.now() / 1000) - tx.iat > OAUTH_TTL_SECONDS) return fail("oauth_failed", "tx_expired");

  let user: Awaited<ReturnType<typeof fetchUser>>;
  try {
    const accessToken = await exchangeCode({
      clientId: auth.clientId,
      clientSecret: auth.clientSecret,
      code,
      redirectUri: callbackUrl(ctx.request),
      codeVerifier: tx.verifier,
    });
    try {
      user = await fetchUser(accessToken);
    } finally {
      // 사용자 확인이 끝나면 토큰은 필요 없다
      await revokeToken({ clientId: auth.clientId, clientSecret: auth.clientSecret, accessToken }).catch(() => false);
    }
  } catch (error) {
    return fail("oauth_failed", error instanceof GitHubAuthError ? error.reason : "github_unreachable");
  }

  if (!auth.adminIds.has(user.id)) return fail("not_allowed", `user ${user.id} not in allowlist`);

  const { cookie: sessionCookie } = await issueSession(auth.sessionKey, user);
  console.info(`[${ctx.requestId}] admin login: ${user.id}`);
  return redirect(adminUrl(ctx), [clearCookie(OAUTH_COOKIE), setCookie(SESSION_COOKIE, sessionCookie, SESSION_TTL_SECONDS)]);
}

/**
 * GET /api/auth/me (API_SPEC 5.1). 인증되지 않아도 200.
 * CSRF 토큰은 허용된 Origin에서 온 요청에만 준다(토큰이 Origin에 묶이기 때문).
 */
async function me(ctx: Context): Promise<Response> {
  const auth = readAuthConfig(ctx.env);
  const session = await verifySession(auth.sessionKey, readCookie(ctx.request, SESSION_COOKIE));
  if (!session || !auth.adminIds.has(session.sub)) {
    return Response.json({ data: { authenticated: false, user: null, csrfToken: null, expiresAt: null } }, { headers: noStore });
  }
  // 동일 출처 GET에는 브라우저가 Origin을 붙이지 않는다(DD-017로 관리자 화면이 동일 출처).
  // 그때는 브라우저가 정하는 Sec-Fetch-Site(스크립트가 바꿀 수 없음)로 동일 출처임을 확인하고 화면 출처로 토큰을 만든다
  const sameOrigin = ctx.request.headers.get("Sec-Fetch-Site") === "same-origin";
  const origin = ctx.request.headers.get("Origin") ?? (sameOrigin ? [...ctx.config.allowedOrigins][0] : null);
  const token = origin && ctx.config.allowedOrigins.has(origin) ? await csrfToken(auth.csrfKey, session, origin) : null;
  return Response.json(
    {
      data: {
        authenticated: true,
        user: { id: session.sub, login: session.login },
        csrfToken: token,
        expiresAt: new Date(session.exp * 1000).toISOString(),
      },
    },
    { headers: noStore },
  );
}

/** POST /api/auth/logout (API_SPEC 5.4): 세션·CSRF 확인 후 쿠키 만료 */
async function logout(ctx: Context): Promise<Response> {
  await requireAdmin(ctx);
  return new Response(null, { status: 204, headers: { "Set-Cookie": clearCookie(SESSION_COOKIE), ...noStore } });
}

export function authRoutes(router: Router): Router {
  return router
    .on("GET", "/api/auth/login", login)
    .on("GET", "/api/auth/callback", callback)
    .on("GET", "/api/auth/me", me)
    .on("POST", "/api/auth/logout", logout);
}
