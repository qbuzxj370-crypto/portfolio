/** Web Crypto 기반 공통 암호 유틸. Worker와 Node(테스트) 모두에서 동작한다 */

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

export function base64UrlDecode(text: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) throw new Error("Invalid base64url.");
  const padded = text.replaceAll("-", "+").replaceAll("_", "/").padEnd(Math.ceil(text.length / 4) * 4, "=");
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}

/** 32바이트 키 (Secrets에는 base64로 저장한다) */
export function decodeKey(base64: string, name: string): Uint8Array<ArrayBuffer> {
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    bytes = Uint8Array.from(atob(base64.trim()), (c) => c.charCodeAt(0));
  } catch {
    throw new Error(`${name} is not valid base64.`);
  }
  if (bytes.length !== 32) throw new Error(`${name} must be 32 bytes.`);
  return bytes;
}

/** 암호학적으로 안전한 난수 문자열 (기본 32바이트 = 256비트) */
export function randomToken(bytes = 32): string {
  return base64UrlEncode(crypto.getRandomValues(new Uint8Array(bytes)));
}

export async function sha256Base64Url(text: string): Promise<string> {
  return base64UrlEncode(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(text))));
}

const hmacKey = (key: Uint8Array<ArrayBuffer>) =>
  crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);

export async function hmacSign(key: Uint8Array<ArrayBuffer>, message: string): Promise<string> {
  const signature = await crypto.subtle.sign("HMAC", await hmacKey(key), encoder.encode(message));
  return base64UrlEncode(new Uint8Array(signature));
}

/** subtle.verify는 비교를 상수 시간에 한다 (timing-safe, SECURITY 6.2) */
export async function hmacVerify(key: Uint8Array<ArrayBuffer>, message: string, signature: string): Promise<boolean> {
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    bytes = base64UrlDecode(signature) as Uint8Array<ArrayBuffer>;
  } catch {
    return false;
  }
  return crypto.subtle.verify("HMAC", await hmacKey(key), bytes, encoder.encode(message));
}

/** AES-256-GCM. 결과는 base64url(nonce 12바이트 + 암호문). nonce는 매번 새로 만든다 */
export async function encryptJson(key: Uint8Array<ArrayBuffer>, value: unknown): Promise<string> {
  const aes = await crypto.subtle.importKey("raw", key, "AES-GCM", false, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, aes, encoder.encode(JSON.stringify(value))));
  const out = new Uint8Array(iv.length + cipher.length);
  out.set(iv);
  out.set(cipher, iv.length);
  return base64UrlEncode(out);
}

/** 변조·다른 키·형식 오류는 모두 null */
export async function decryptJson(key: Uint8Array<ArrayBuffer>, token: string): Promise<unknown> {
  try {
    const bytes = base64UrlDecode(token);
    if (bytes.length < 13) return null;
    const aes = await crypto.subtle.importKey("raw", key, "AES-GCM", false, ["decrypt"]);
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, aes, bytes.slice(12));
    return JSON.parse(decoder.decode(plain));
  } catch {
    return null;
  }
}
