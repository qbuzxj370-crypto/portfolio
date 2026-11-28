import type { Config } from "../lib/env.ts";

const ALLOW_METHODS = "GET, POST, PUT, DELETE, OPTIONS";
const ALLOW_HEADERS = "Content-Type, X-CSRF-Token, If-Match";

/** 허용 목록과 정확히 일치하는 Origin에만 CORS 헤더를 준다 (SECURITY 7장). 와일드카드는 쓰지 않는다 */
export function corsHeaders(request: Request, config: Config): Headers {
  const headers = new Headers({ Vary: "Origin" });
  const origin = request.headers.get("Origin");
  if (origin && config.allowedOrigins.has(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Credentials", "true");
    // ETag는 기본 노출 헤더가 아니다. 빠지면 관리자 화면이 If-Match 값을 얻지 못한다
    headers.set("Access-Control-Expose-Headers", "ETag");
  }
  return headers;
}

/** OPTIONS Preflight. 허용되지 않은 Origin에는 허용 헤더 없이 204를 돌려준다(브라우저가 막는다) */
export function preflightResponse(request: Request, config: Config): Response {
  const headers = corsHeaders(request, config);
  if (headers.has("Access-Control-Allow-Origin")) {
    headers.set("Access-Control-Allow-Methods", ALLOW_METHODS);
    headers.set("Access-Control-Allow-Headers", ALLOW_HEADERS);
    headers.set("Access-Control-Max-Age", "600");
  }
  return new Response(null, { status: 204, headers });
}

/** 응답에 CORS 헤더를 붙인다 */
export function withCors(response: Response, cors: Headers): Response {
  const result = new Response(response.body, response);
  cors.forEach((value, key) => {
    if (key.toLowerCase() === "vary") result.headers.append("Vary", value);
    else result.headers.set(key, value);
  });
  return result;
}
