import { base64UrlDecode, base64UrlEncode, hmacSign, hmacVerify, randomToken } from "./crypto.ts";

/** 세션 유효 시간 8시간 (SECURITY 5.4) */
export const SESSION_TTL_SECONDS = 8 * 60 * 60;

export interface Session {
  /** GitHub 사용자 ID */
  sub: number;
  /** GitHub 로그인 이름 (표시용. 권한 판단에는 쓰지 않는다) */
  login: string;
  iat: number;
  exp: number;
  /** 세션 식별 난수. CSRF 토큰이 여기에 묶인다 */
  jti: string;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const now = () => Math.floor(Date.now() / 1000);

/** Stateless Session: base64url(payload).base64url(HMAC-SHA256). payload에 비밀값은 넣지 않는다 (SECURITY 5.1) */
export async function issueSession(key: Uint8Array<ArrayBuffer>, user: { id: number; login: string }): Promise<{ cookie: string; session: Session }> {
  const iat = now();
  const session: Session = { sub: user.id, login: user.login, iat, exp: iat + SESSION_TTL_SECONDS, jti: randomToken(16) };
  const payload = base64UrlEncode(encoder.encode(JSON.stringify(session)));
  return { cookie: `${payload}.${await hmacSign(key, payload)}`, session };
}

/** 서명, 만료, 발급 시각, 형태를 검증한다. 실패하면 null (SECURITY 5.3) */
export async function verifySession(key: Uint8Array<ArrayBuffer>, cookie: string | null): Promise<Session | null> {
  if (!cookie) return null;
  const [payload, signature, extra] = cookie.split(".");
  if (!payload || !signature || extra !== undefined) return null;
  if (!(await hmacVerify(key, payload, signature))) return null;
  let session: Session;
  try {
    session = JSON.parse(decoder.decode(base64UrlDecode(payload))) as Session;
  } catch {
    return null;
  }
  const t = now();
  const valid =
    Number.isSafeInteger(session.sub) &&
    typeof session.login === "string" &&
    typeof session.jti === "string" &&
    Number.isSafeInteger(session.iat) &&
    Number.isSafeInteger(session.exp) &&
    session.iat <= t + 60 && // 시계 오차 1분 허용
    session.exp > t &&
    session.exp - session.iat <= SESSION_TTL_SECONDS;
  return valid ? session : null;
}

/** CSRF 토큰: HMAC(세션 jti + 요청 Origin). 세션 없이는 유효하지 않다 (SECURITY 6.2) */
export const csrfToken = (key: Uint8Array<ArrayBuffer>, session: Session, origin: string) =>
  hmacSign(key, `${session.jti}|${origin}`);

export const verifyCsrfToken = (key: Uint8Array<ArrayBuffer>, session: Session, origin: string, token: string) =>
  hmacVerify(key, `${session.jti}|${origin}`, token);
