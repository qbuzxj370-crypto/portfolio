/**
 * 관리자 API 호출. 화면과 API가 같은 출처라(DD-017) 쿠키는 자동으로 실린다.
 * CSRF 토큰은 /auth/me에서 받아 메모리에만 둔다 (SECURITY 6.2). 저장소에 쓰지 않는다.
 */

export interface Me {
  authenticated: boolean;
  user: { id: number; login: string } | null;
  csrfToken: string | null;
  expiresAt: string | null;
}

export class ApiFailure extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: unknown,
  ) {
    super(message);
    this.name = "ApiFailure";
  }
}

let csrf: string | null = null;

async function request<T>(method: string, path: string, init: { body?: BodyInit; ifMatch?: string } = {}): Promise<{ data: T; etag: string | null }> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (method !== "GET" && csrf) headers["X-CSRF-Token"] = csrf;
  if (init.ifMatch) headers["If-Match"] = init.ifMatch;
  if (typeof init.body === "string") headers["Content-Type"] = "application/json";
  const res = await fetch(`/api${path}`, { method, headers, body: init.body, credentials: "same-origin" });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: { code: string; message: string; details: unknown } } | null;
    throw new ApiFailure(res.status, body?.error?.code ?? "UNKNOWN", body?.error?.message ?? res.statusText, body?.error?.details ?? null);
  }
  const data = (res.status === 204 ? null : ((await res.json()) as { data: T }).data) as T;
  return { data, etag: res.headers.get("ETag") };
}

export async function fetchMe(): Promise<Me> {
  const { data } = await request<Me>("GET", "/auth/me");
  csrf = data.csrfToken;
  return data;
}

export async function logout(): Promise<void> {
  await request("POST", "/auth/logout");
  csrf = null;
}

/** 로그인은 같은 창에서 이동한다. 임시 쿠키가 이 브라우저에만 있기 때문 (SECURITY 4.4) */
export const loginUrl = "/api/auth/login";
