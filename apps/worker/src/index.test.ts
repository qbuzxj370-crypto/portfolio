import { z } from "zod";
import { describe, expect, it } from "vitest";
import { handle, router } from "./index.ts";
import type { Env } from "./lib/env.ts";
import { readConfig } from "./lib/env.ts";
import { readJson } from "./lib/validation.ts";

/**
 * Worker 요청 처리 테스트. 핸들러가 Request → Response 순수 함수라 Node의 fetch API로 바로 시험한다.
 * KV 같은 Cloudflare 바인딩을 쓰게 되면 Cloudflare Vitest 통합으로 옮긴다 (TESTING 3장).
 */
const SITE = "https://portfolio.example.com";
const env: Env = { FRONTEND_ORIGIN: `${SITE},http://localhost:5173` };
const API = "https://api.example.com/api";

// 쓰기 요청 검증용 시험 경로 (실제 API에는 없다)
router.on("POST", "/api/__echo", async ({ request }) =>
  Response.json({ data: await readJson(request, z.object({ title: z.string().min(1) }).strict()) }),
);

const call = (path: string, init: RequestInit = {}) => handle(new Request(`${API}${path}`, init), env);

describe("라우팅과 공통 응답", () => {
  it("인증이 필요 없는 경로", async () => {
    const res = await call("/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: { status: "ok", service: "portfolio-api", commit: "local" } });
  });

  it("모든 응답에 Request ID", async () => {
    const res = await call("/health");
    expect(res.headers.get("X-Request-Id")).toMatch(/^req_[0-9a-f]{32}$/);
  });

  it("없는 경로는 공통 오류 형식의 404", async () => {
    const res = await call("/nope");
    expect(res.status).toBe(404);
    const body = (await res.json()) as { error: Record<string, unknown> };
    expect(body.error).toMatchObject({ code: "NOT_FOUND", details: null });
    expect(body.error.requestId).toBe(res.headers.get("X-Request-Id"));
  });

  it("경로는 맞고 메서드가 다르면 405", async () => {
    const res = await call("/health", { method: "DELETE", headers: { Origin: SITE } });
    expect(res.status).toBe(405);
  });
});

describe("CORS", () => {
  it("허용 Origin에만 허용 헤더", async () => {
    const ok = await call("/health", { headers: { Origin: SITE } });
    expect(ok.headers.get("Access-Control-Allow-Origin")).toBe(SITE);
    expect(ok.headers.get("Access-Control-Allow-Credentials")).toBe("true");
    expect(ok.headers.get("Access-Control-Expose-Headers")).toBe("ETag");
    expect(ok.headers.get("Vary")).toContain("Origin");

    const bad = await call("/health", { headers: { Origin: `${SITE}.attacker.com` } });
    expect(bad.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });

  it("Preflight", async () => {
    const res = await call("/projects", {
      method: "OPTIONS",
      headers: { Origin: SITE, "Access-Control-Request-Method": "PUT" },
    });
    expect(res.status).toBe(204);
    expect(res.headers.get("Access-Control-Allow-Methods")).toContain("PUT");
    expect(res.headers.get("Access-Control-Allow-Headers")).toContain("If-Match");
  });
});

describe("상태 변경 요청의 출처 검증", () => {
  const post = (headers: Record<string, string>) =>
    call("/__echo", { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: '{"title":"a"}' });

  it("허용 Origin은 통과", async () => {
    expect((await post({ Origin: SITE })).status).toBe(200);
  });

  it.each([
    ["부분 일치 도메인", { Origin: `${SITE}.attacker.com` }],
    ["http", { Origin: "http://portfolio.example.com" }],
    ["null", { Origin: "null" }],
    ["Origin·Referer 없음", {}],
    ["cross-site", { Origin: SITE, "Sec-Fetch-Site": "cross-site" }],
  ])("%s는 403", async (_, headers) => {
    expect((await post(headers)).status).toBe(403);
  });

  it("Origin이 없으면 Referer로 확인", async () => {
    expect((await post({ Referer: `${SITE}/admin/` })).status).toBe(200);
  });
});

describe("입력 검증", () => {
  const post = (body: string, headers: Record<string, string> = {}) =>
    call("/__echo", { method: "POST", headers: { Origin: SITE, "Content-Type": "application/json", ...headers }, body });

  it("Content-Type이 JSON이 아니면 415", async () => {
    expect((await post("{}", { "Content-Type": "text/plain" })).status).toBe(415);
  });

  it("JSON이 깨지면 400", async () => {
    expect((await post("{"))).toHaveProperty("status", 400);
  });

  it("너무 크면 413", async () => {
    expect((await post(JSON.stringify({ title: "a".repeat(70_000) }))).status).toBe(413);
  });

  it("스키마 위반은 422와 필드 목록", async () => {
    const res = await post('{"title":"","extra":1}');
    expect(res.status).toBe(422);
    const body = (await res.json()) as { error: { details: { fields: { path: string }[] } } };
    expect(body.error.details.fields.map((f) => f.path)).toContain("title");
  });
});

describe("설정", () => {
  it("허용 Origin은 정확한 origin만", () => {
    expect(() => readConfig({ FRONTEND_ORIGIN: "" })).toThrow();
    expect(() => readConfig({ FRONTEND_ORIGIN: "https://a.com/" })).toThrow();
    expect(() => readConfig({ FRONTEND_ORIGIN: "*" })).toThrow();
    expect([...readConfig({ FRONTEND_ORIGIN: "https://a.com, https://b.com" }).allowedOrigins]).toEqual([
      "https://a.com",
      "https://b.com",
    ]);
  });
});

describe("관리자 화면 에셋과 보안 헤더 (DD-017)", () => {
  const assets = { fetch: async (req: Request) => new Response(`asset ${new URL(req.url).pathname}`, { headers: { "Content-Type": "text/html" } }) } as unknown as Fetcher;
  const withAssets: Env = { ...env, ASSETS: assets };

  it("/api가 아니면 에셋을 내보내고 관리자 CSP를 붙인다", async () => {
    const res = await handle(new Request("https://api.example.com/admin/index.html"), withAssets);
    expect(await res.text()).toBe("asset /admin/index.html");
    expect(res.headers.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
    expect(res.headers.get("Content-Security-Policy")).toContain("script-src 'self'");
    expect(res.headers.get("Content-Security-Policy")).toContain("connect-src 'self' https://qbuzxj370-crypto.github.io https://api.github.com;");
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
    expect(res.headers.get("Strict-Transport-Security")).toContain("max-age=");
  });

  it("루트와 /admin은 /admin/으로", async () => {
    for (const path of ["/", "/admin"]) {
      const res = await handle(new Request(`https://api.example.com${path}`), withAssets);
      expect(res.status).toBe(302);
      expect(res.headers.get("Location")).toBe("/admin/");
    }
  });

  it("API 응답에도 보안 헤더", async () => {
    const res = await call("/health");
    expect(res.headers.get("Content-Security-Policy")).toBe("default-src 'none'; frame-ancestors 'none'");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });
});
