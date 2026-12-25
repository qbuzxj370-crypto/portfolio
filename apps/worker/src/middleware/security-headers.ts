/**
 * 보안 헤더 (SECURITY 12.3~12.4, DD-017). Worker가 API와 관리자 화면을 모두 내보내므로 헤더를 직접 정한다.
 */

/** 관리자 화면 CSP. Vite 빌드는 인라인 스크립트·스타일이 없어 'self'만으로 동작한다 */
const ADMIN_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  // 저장 뒤 공개 사이트의 version.json으로 배포 반영을(admin api.ts), GitHub Actions 기록으로 배포 단계를 확인한다(admin deploy.ts)
  "connect-src 'self' https://qbuzxj370-crypto.github.io https://api.github.com",
  "object-src 'none'",
  "base-uri 'self'",
  // 로그인 버튼은 /api/auth/login → github.com으로 이동한다
  "form-action 'self' https://github.com",
  // 클릭재킹 방어: 다른 사이트가 iframe으로 가져갈 수 없다
  "frame-ancestors 'none'",
].join("; ");

/** API 응답(JSON)은 문서로 렌더링될 일이 없으므로 모두 막는다 */
const API_CSP = "default-src 'none'; frame-ancestors 'none'";

export function withSecurityHeaders(response: Response, request: Request, kind: "api" | "admin"): Response {
  const result = new Response(response.body, response);
  const h = result.headers;
  h.set("Content-Security-Policy", kind === "admin" ? ADMIN_CSP : API_CSP);
  h.set("X-Content-Type-Options", "nosniff");
  h.set("X-Frame-Options", "DENY");
  h.set("Referrer-Policy", "strict-origin-when-cross-origin");
  h.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  if (new URL(request.url).protocol === "https:") h.set("Strict-Transport-Security", "max-age=31536000");
  return result;
}
