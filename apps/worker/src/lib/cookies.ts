/** 쿠키 읽기·쓰기. 이름 앞의 __Host-는 Secure, Path=/, Domain 미지정을 강제한다 (SECURITY 5.2) */

export const SESSION_COOKIE = "__Host-admin_session";
export const OAUTH_COOKIE = "__Host-oauth_tx";

export function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("Cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    if (part.slice(0, index).trim() === name) return part.slice(index + 1).trim();
  }
  return null;
}

export function setCookie(name: string, value: string, maxAge: number): string {
  return `${name}=${value}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;
}

export function clearCookie(name: string): string {
  return `${name}=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0`;
}
