import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handle } from "../index.ts";
import { encryptJson, randomToken } from "../lib/crypto.ts";
import type { Env } from "../lib/env.ts";
import { decodeKey } from "../lib/crypto.ts";
import { issueSession, SESSION_TTL_SECONDS } from "../lib/session.ts";

/** 테스트 전용 테스트용 시크릿 (실제 값 아님) */
const key = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
const SITE = "http://localhost:5173";
const API = "http://localhost:8787";
const ADMIN = { id: 1001, login: "admin-user" };
const env: Env = {
  FRONTEND_ORIGIN: SITE,
  GITHUB_CLIENT_ID: "Iv1.testclient",
  GITHUB_CLIENT_SECRET: "test-secret",
  ADMIN_USER_IDS: String(ADMIN.id),
  SESSION_SECRET: key(),
  OAUTH_TX_ENCRYPTION_KEY: key(),
  CSRF_SECRET: key(),
};
const sessionKey = () => decodeKey(env.SESSION_SECRET as string, "s");
const oauthKey = () => decodeKey(env.OAUTH_TX_ENCRYPTION_KEY as string, "o");

const call = (path: string, init: RequestInit = {}) => handle(new Request(`${API}${path}`, init), env);
const cookiesOf = (res: Response) => res.headers.getSetCookie();
const cookieValue = (res: Response, name: string) =>
  cookiesOf(res)
    .find((c) => c.startsWith(`${name}=`))
    ?.split(";")[0]
    ?.slice(name.length + 1);

/** GitHub 응답 흉내. 호출 기록도 남긴다 */
let githubUser = ADMIN;
let tokenExchange: Record<string, unknown> = { access_token: "gho_fake" };
const calls: { url: string; body: unknown }[] = [];
beforeEach(() => {
  githubUser = ADMIN;
  tokenExchange = { access_token: "gho_fake" };
  calls.length = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: RequestInit) => {
      const body = init?.body ? JSON.parse(String(init.body)) : null;
      calls.push({ url: input, body });
      if (input.endsWith("/login/oauth/access_token")) return Response.json(tokenExchange);
      if (input.endsWith("/user")) return Response.json(githubUser);
      if (input.includes("/applications/")) return new Response(null, { status: 204 });
      return new Response(null, { status: 404 });
    }),
  );
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

/** 로그인 시작 → callback까지 한 번에 */
async function loginFlow(overrides: { state?: string; tx?: string | null } = {}) {
  const start = await call("/api/auth/login");
  const location = new URL(start.headers.get("Location") as string);
  const state = overrides.state ?? (location.searchParams.get("state") as string);
  const tx = overrides.tx === undefined ? cookieValue(start, "__Host-oauth_tx") : overrides.tx;
  const res = await call(`/api/auth/callback?code=abc&state=${state}`, {
    headers: tx ? { Cookie: `__Host-oauth_tx=${tx}` } : {},
  });
  return { start, location, res };
}

describe("GET /api/auth/login", () => {
  it("GitHub로 보내고 PKCE S256, state, 암호화된 OAuth 상태 쿠키를 준다", async () => {
    const { start, location } = await loginFlow();
    expect(start.status).toBe(302);
    expect(location.origin + location.pathname).toBe("https://github.com/login/oauth/authorize");
    expect(location.searchParams.get("code_challenge_method")).toBe("S256");
    expect(location.searchParams.get("redirect_uri")).toBe(`${API}/api/auth/callback`);
    expect(location.searchParams.has("scope")).toBe(false);
    const cookie = cookiesOf(start).find((c) => c.startsWith("__Host-oauth_tx="));
    expect(cookie).toMatch(/Secure; HttpOnly; SameSite=Lax; Max-Age=600/);
    // 쿠키에 state나 verifier가 평문으로 들어 있지 않다
    expect(cookie).not.toContain(location.searchParams.get("state"));
  });
});

describe("GET /api/auth/callback", () => {
  it("관리자: 세션 쿠키 발급, OAuth 상태 쿠키 만료, 관리자 화면으로", async () => {
    const { location, res } = await loginFlow();
    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toBe(`${SITE}/admin/`);
    expect(cookiesOf(res).some((c) => c.startsWith("__Host-oauth_tx=;") && c.includes("Max-Age=0"))).toBe(true);
    expect(cookiesOf(res).find((c) => c.startsWith("__Host-admin_session="))).toMatch(/HttpOnly/);
    // PKCE verifier를 보냈고, 그 해시가 login의 code_challenge와 같다
    const exchange = calls.find((c) => c.url.endsWith("/access_token"))?.body as { code_verifier: string };
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(exchange.code_verifier)));
    const challenge = btoa(String.fromCharCode(...digest)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
    expect(challenge).toBe(location.searchParams.get("code_challenge"));
    // User Access Token은 바로 폐기
    expect(calls.some((c) => c.url.includes("/applications/") && (c.body as { access_token: string }).access_token === "gho_fake")).toBe(true);
    // 응답 어디에도 토큰이 없다
    expect(JSON.stringify([...res.headers])).not.toContain("gho_fake");
  });

  it("allowlist에 없는 사용자는 not_allowed, 세션 없음", async () => {
    githubUser = { id: 2002, login: "stranger" };
    const { res } = await loginFlow();
    expect(res.headers.get("Location")).toBe(`${SITE}/admin/#/login?error=not_allowed`);
    expect(cookieValue(res, "__Host-admin_session")).toBeUndefined();
  });

  it.each([
    ["state 불일치", { state: "wrong" }],
    ["OAuth 상태 쿠키 없음", { tx: null }],
    ["OAuth 상태 쿠키 변조", { tx: `AAAA${randomToken(40)}` }],
  ])("%s → oauth_failed", async (_, overrides) => {
    const { res } = await loginFlow(overrides);
    expect(res.headers.get("Location")).toBe(`${SITE}/admin/#/login?error=oauth_failed`);
    expect(cookieValue(res, "__Host-admin_session")).toBeUndefined();
    expect(calls.some((c) => c.url.endsWith("/access_token"))).toBe(false);
  });

  it("10분 지난 OAuth 상태 쿠키 → oauth_failed", async () => {
    const tx = await encryptJson(oauthKey(), { state: "s1", verifier: "v1", iat: Math.floor(Date.now() / 1000) - 601 });
    const res = await call("/api/auth/callback?code=abc&state=s1", { headers: { Cookie: `__Host-oauth_tx=${tx}` } });
    expect(res.headers.get("Location")).toContain("error=oauth_failed");
  });

  // OAuth 상태 쿠키는 이 로그인 시도의 state·verifier를 AES-GCM으로 묶는다. 어느 하나라도 안 맞으면 GitHub에 코드를 교환하러 가지 않는다
  const tokenCalls = () => calls.filter((c) => c.url.endsWith("/access_token")).length;

  it("state 불일치 → oauth_failed, 코드 교환 안 함", async () => {
    const { res } = await loginFlow({ state: "attacker-state" });
    expect(res.headers.get("Location")).toContain("error=oauth_failed");
    expect(tokenCalls()).toBe(0);
  });

  it("다른 로그인 시도의 OAuth 상태 쿠키 재사용 → oauth_failed", async () => {
    const other = await call("/api/auth/login");
    const otherTx = cookieValue(other, "__Host-oauth_tx") as string;
    const { res } = await loginFlow({ tx: otherTx });
    expect(res.headers.get("Location")).toContain("error=oauth_failed");
    expect(tokenCalls()).toBe(0);
  });

  it("OAuth 상태 쿠키 없음·변조 → oauth_failed, 세션 없음", async () => {
    const start = await call("/api/auth/login");
    const tx = cookieValue(start, "__Host-oauth_tx") as string;
    const flipped = `${tx.slice(0, -2)}${tx.endsWith("AA") ? "BB" : "AA"}`;
    for (const cookie of [null, flipped, "not-base64!"]) {
      const { res } = await loginFlow({ tx: cookie });
      expect(res.headers.get("Location")).toContain("error=oauth_failed");
      expect(cookiesOf(res).some((c) => c.startsWith("__Host-admin_session=") && !c.includes("Max-Age=0"))).toBe(false);
    }
    expect(tokenCalls()).toBe(0);
  });

  it("코드 교환 실패 → oauth_failed", async () => {
    tokenExchange = { error: "bad_verification_code" };
    const { res } = await loginFlow();
    expect(res.headers.get("Location")).toContain("error=oauth_failed");
  });
});

describe("세션, /me, CSRF, 로그아웃", () => {
  const sessionCookie = async (user = ADMIN) => (await issueSession(sessionKey(), user)).cookie;
  const me = (cookie: string | null, origin: string | null = SITE) =>
    call("/api/auth/me", {
      headers: { ...(cookie ? { Cookie: `__Host-admin_session=${cookie}` } : {}), ...(origin ? { Origin: origin } : {}) },
    });

  it("세션 없음 → authenticated false (200)", async () => {
    const res = await me(null);
    expect(res.status).toBe(200);
    expect(((await res.json()) as { data: { authenticated: boolean } }).data.authenticated).toBe(false);
  });

  it("정상 세션 → 사용자, CSRF 토큰, 만료 시각", async () => {
    const res = await me(await sessionCookie());
    const { data } = (await res.json()) as { data: { authenticated: boolean; user: unknown; csrfToken: string } };
    expect(data.authenticated).toBe(true);
    expect(data.user).toEqual(ADMIN);
    expect(data.csrfToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("동일 출처 GET(Origin 없음, Sec-Fetch-Site: same-origin)에도 화면 출처로 CSRF 토큰을 준다", async () => {
    const cookie = await sessionCookie();
    const res = await call("/api/auth/me", { headers: { Cookie: `__Host-admin_session=${cookie}`, "Sec-Fetch-Site": "same-origin" } });
    const { data } = (await res.json()) as { data: { csrfToken: string | null } };
    const withOrigin = ((await (await me(cookie)).json()) as { data: { csrfToken: string } }).data.csrfToken;
    expect(data.csrfToken).toBe(withOrigin);
    // 출처를 알 수 없으면 주지 않는다
    expect(((await (await me(cookie, null)).json()) as { data: { csrfToken: string | null } }).data.csrfToken).toBeNull();
  });

  it("서명 위조·만료·allowlist 제외는 비인증", async () => {
    const cookie = await sessionCookie();
    const [payload] = cookie.split(".");
    const forgedPayload = btoa(JSON.stringify({ sub: 9999, login: "x", iat: 0, exp: 9e9, jti: "j" })).replace(/=+$/, "");
    for (const bad of [`${payload}.AAAA`, `${forgedPayload}.${cookie.split(".")[1]}`]) {
      expect(((await (await me(bad)).json()) as { data: { authenticated: boolean } }).data.authenticated).toBe(false);
    }
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + (SESSION_TTL_SECONDS + 1) * 1000);
    expect(((await (await me(cookie)).json()) as { data: { authenticated: boolean } }).data.authenticated).toBe(false);
    vi.useRealTimers();
    const stranger = await sessionCookie({ id: 2002, login: "stranger" });
    expect(((await (await me(stranger)).json()) as { data: { authenticated: boolean } }).data.authenticated).toBe(false);
  });

  it("로그아웃: CSRF 토큰이 있어야 하고, 쿠키를 만료시킨다", async () => {
    const cookie = await sessionCookie();
    const { data } = (await (await me(cookie)).json()) as { data: { csrfToken: string } };
    const logout = (headers: Record<string, string>) =>
      call("/api/auth/logout", { method: "POST", headers: { Origin: SITE, Cookie: `__Host-admin_session=${cookie}`, ...headers } });

    expect((await logout({})).status).toBe(403);
    expect((await logout({ "X-CSRF-Token": "wrong" })).status).toBe(403);
    const ok = await logout({ "X-CSRF-Token": data.csrfToken });
    expect(ok.status).toBe(204);
    expect(cookiesOf(ok)[0]).toMatch(/^__Host-admin_session=;.*Max-Age=0/);
  });

  it("다른 세션의 CSRF 토큰은 통하지 않는다", async () => {
    const other = (await (await me(await sessionCookie())).json()) as { data: { csrfToken: string } };
    const res = await call("/api/auth/logout", {
      method: "POST",
      headers: { Origin: SITE, Cookie: `__Host-admin_session=${await sessionCookie()}`, "X-CSRF-Token": other.data.csrfToken },
    });
    expect(res.status).toBe(403);
  });

  it("세션 없이 로그아웃 → 401", async () => {
    const res = await call("/api/auth/logout", { method: "POST", headers: { Origin: SITE } });
    expect(res.status).toBe(401);
  });
});

describe("설정", () => {
  it("allowlist가 비거나 형식이 틀리면 아무도 로그인할 수 없다", async () => {
    for (const ids of ["", "abc", "1001,x"]) {
      const res = await handle(new Request(`${API}/api/auth/login`), { ...env, ADMIN_USER_IDS: ids });
      const location = new URL(res.headers.get("Location") as string);
      const tx = cookieValue(res, "__Host-oauth_tx");
      const cb = await handle(
        new Request(`${API}/api/auth/callback?code=a&state=${location.searchParams.get("state")}`, { headers: { Cookie: `__Host-oauth_tx=${tx}` } }),
        { ...env, ADMIN_USER_IDS: ids },
      );
      expect(cb.headers.get("Location")).toContain("error=not_allowed");
    }
  });

  it("시크릿이 없으면 인증 경로는 500, 다른 경로는 정상", async () => {
    const bare: Env = { FRONTEND_ORIGIN: SITE };
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await handle(new Request(`${API}/api/auth/me`), bare)).status).toBe(500);
    expect((await handle(new Request(`${API}/api/health`), bare)).status).toBe(200);
  });
});
