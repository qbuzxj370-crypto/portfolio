import { readCookie, SESSION_COOKIE } from "../lib/cookies.ts";
import { readAuthConfig } from "../lib/env.ts";
import { ApiError } from "../lib/errors.ts";
import { type Session, verifyCsrfToken, verifySession } from "../lib/session.ts";
import type { Context } from "../router.ts";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * 관리자 API 보호: 세션 → allowlist → (상태 변경이면) CSRF (SECURITY 9.3).
 * 세션이 없거나 위조·만료면 401, allowlist에서 빠졌으면 403, CSRF 실패면 403.
 */
export async function requireAdmin(ctx: Context): Promise<Session> {
  const auth = readAuthConfig(ctx.env);
  const session = await verifySession(auth.sessionKey, readCookie(ctx.request, SESSION_COOKIE));
  if (!session) throw new ApiError("UNAUTHORIZED", "Authentication required.");
  // 세션 발급 뒤 allowlist에서 빠진 계정도 막는다 (SECURITY 5.3)
  if (!auth.adminIds.has(session.sub)) throw new ApiError("FORBIDDEN", "Not an administrator.");

  if (!SAFE_METHODS.has(ctx.request.method)) {
    const origin = ctx.request.headers.get("Origin");
    const token = ctx.request.headers.get("X-CSRF-Token");
    const valid = !!origin && !!token && ctx.config.allowedOrigins.has(origin) && (await verifyCsrfToken(auth.csrfKey, session, origin, token));
    if (!valid) throw new ApiError("FORBIDDEN", "CSRF token is missing or invalid.");
  }
  return session;
}
