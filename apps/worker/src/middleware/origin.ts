import { ApiError } from "../lib/errors.ts";
import type { Config } from "../lib/env.ts";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * 상태 변경 요청의 출처 검증 (SECURITY 6.3, 6.4).
 * - Origin이 있으면 정확히 일치해야 한다. "null"은 거부
 * - Origin이 없으면 Referer의 origin으로 확인한다. 둘 다 없으면 거부
 * - Sec-Fetch-Site: cross-site 는 거부 (보조 방어)
 * CSRF 토큰 검증은 세션이 생기는 Phase 6에서 더한다.
 */
export function verifyOrigin(request: Request, config: Config): void {
  if (SAFE_METHODS.has(request.method)) return;

  if (request.headers.get("Sec-Fetch-Site") === "cross-site") {
    throw new ApiError("FORBIDDEN", "Cross-site request is not allowed.");
  }

  const origin = request.headers.get("Origin");
  if (origin !== null) {
    if (!config.allowedOrigins.has(origin)) throw new ApiError("FORBIDDEN", "Origin is not allowed.");
    return;
  }

  const referer = request.headers.get("Referer");
  let refererOrigin: string | null = null;
  try {
    refererOrigin = referer ? new URL(referer).origin : null;
  } catch {
    refererOrigin = null;
  }
  if (!refererOrigin || !config.allowedOrigins.has(refererOrigin)) {
    throw new ApiError("FORBIDDEN", "Request origin could not be verified.");
  }
}
