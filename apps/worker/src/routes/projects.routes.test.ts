import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { handle } from "../index.ts";
import { decodeKey } from "../lib/crypto.ts";
import type { Env } from "../lib/env.ts";
import { csrfToken, issueSession } from "../lib/session.ts";
import { clearTokenCache } from "../services/github-app.service.ts";

/**
 * 프로젝트 API 테스트. GitHub는 메모리 속 가짜 저장소로 흉내 낸다:
 * GraphQL 읽기, Git Data API(commit·tree·ref), 설치 토큰 발급.
 */
const SITE = "http://localhost:5173";
const API = "http://localhost:8787";
const ADMIN = { id: 1001, login: "admin-user" };
const key = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
const DIR = "apps/web/src/content";

let env: Env;
beforeAll(async () => {
  const pair = (await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"],
  )) as CryptoKeyPair;
  const der = new Uint8Array((await crypto.subtle.exportKey("pkcs8", pair.privateKey)) as ArrayBuffer);
  const pem = `-----BEGIN PRIVATE KEY-----\n${btoa(String.fromCharCode(...der))}\n-----END PRIVATE KEY-----`;
  env = {
    FRONTEND_ORIGIN: SITE,
    GITHUB_CLIENT_ID: "Iv1.test",
    GITHUB_CLIENT_SECRET: "secret",
    ADMIN_USER_IDS: String(ADMIN.id),
    SESSION_SECRET: key(),
    OAUTH_TX_ENCRYPTION_KEY: key(),
    CSRF_SECRET: key(),
    GITHUB_APP_ID: "123",
    GITHUB_APP_PRIVATE_KEY: pem,
    GITHUB_INSTALLATION_ID: "456",
    GITHUB_OWNER: "owner",
    GITHUB_REPOSITORY: "portfolio",
    GITHUB_BRANCH: "main",
  };
});

const project = (id: string, order: number, extra: Record<string, unknown> = {}) => ({
  id,
  title: `Project ${id}`,
  description: "설명",
  context: null,
  period: { start: "2026-01", end: null },
  type: "personal",
  teamSize: null,
  categories: [],
  role: [],
  techStack: ["fastapi"],
  highlights: [],
  links: { notion: null, github: null, demo: null },
  image: null,
  diagram: null,
  featured: false,
  order,
  ...extra,
});

/** 가짜 저장소: 경로 → 내용, HEAD, 커밋 기록 */
interface FakeRepo {
  files: Map<string, string>;
  head: string;
  commits: { message: string; changes: { path: string; content?: string; sha?: null }[] }[];
  calls: string[];
  /** Reference 갱신 직전에 다른 커밋이 끼어든 상황 */
  raceOnRefUpdate: boolean;
}
let repo: FakeRepo;

function seed() {
  const files = new Map<string, string>();
  files.set(`${DIR}/projects/alpha.json`, JSON.stringify(project("alpha", 1)));
  files.set(`${DIR}/projects/beta.json`, JSON.stringify(project("beta", 2)));
  files.set(`${DIR}/projects/gamma.json`, JSON.stringify(project("gamma", 3)));
  files.set(`${DIR}/options/categories.json`, JSON.stringify({ items: [{ id: "side", label: "사이드", active: true, order: 1 }] }));
  files.set(
    `${DIR}/options/tech-stack.json`,
    JSON.stringify({
      groups: [{ id: "backend", label: "백엔드", order: 1 }],
      items: [{ id: "fastapi", label: "FastAPI", icon: null, group: "backend", active: true, order: 1, summary: [] }],
    }),
  );
  files.set(`${DIR}/profile.json`, JSON.stringify({ name: "n", headline: "h", introduction: "i", status: null, email: null, github: null, notion: null, resume: null }));
  files.set(`${DIR}/experiences.json`, JSON.stringify({ items: [] }));
  files.set("apps/web/public/images/projects/shot.webp", "binary");
  repo = { files, head: "head-1", commits: [], calls: [], raceOnRefUpdate: false };
}

function fakeGitHub(input: string, init?: RequestInit): Response {
  const url = new URL(input);
  const method = init?.method ?? "GET";
  const body = init?.body ? JSON.parse(String(init.body)) : null;
  repo.calls.push(`${method} ${url.pathname}`);

  if (url.pathname.endsWith("/access_tokens")) return Response.json({ token: "ghs_fake", expires_at: new Date(Date.now() + 3600e3).toISOString() });
  if (url.pathname === "/graphql") {
    const v = body.variables;
    const strip = (expr: string) => expr.replace(/^main:/, "");
    const text = (expr: string) => (repo.files.has(strip(expr)) ? { text: repo.files.get(strip(expr)) } : null);
    const entries = (dir: string) =>
      [...repo.files.keys()].filter((p) => p.startsWith(`${dir}/`) && !p.slice(dir.length + 1).includes("/")).map((p) => ({
        name: p.slice(dir.length + 1),
        object: { text: repo.files.get(p) },
      }));
    return Response.json({
      data: {
        repository: {
          ref: { target: { oid: repo.head } },
          projects: { entries: entries(strip(v.projects)) },
          categories: text(v.categories),
          techStack: text(v.techStack),
          profile: text(v.profile),
          experiences: text(v.experiences),
          images: { entries: entries(strip(v.images)) },
        },
      },
    });
  }
  if (method === "GET" && url.pathname.includes("/git/commits/")) return Response.json({ tree: { sha: `tree-of-${repo.head}` } });
  if (method === "POST" && url.pathname.endsWith("/git/trees")) {
    repo.commits.push({ message: "", changes: body.tree });
    return Response.json({ sha: "new-tree" });
  }
  if (method === "POST" && url.pathname.endsWith("/git/commits")) {
    const last = repo.commits.at(-1);
    if (last) last.message = body.message;
    return Response.json({ sha: `commit-${repo.commits.length + 1}`, html_url: "https://github.com/owner/portfolio/commit/x", parents: body.parents });
  }
  if (method === "PATCH" && url.pathname.includes("/git/refs/heads/main")) {
    if (repo.raceOnRefUpdate || body.force !== false) return Response.json({ message: "Update is not a fast forward" }, { status: 422 });
    // 커밋 반영: 트리 변경을 파일에 적용
    for (const change of repo.commits.at(-1)?.changes ?? []) {
      if (change.sha === null) repo.files.delete(change.path);
      else repo.files.set(change.path, change.content as string);
    }
    repo.head = body.sha;
    return Response.json({ object: { sha: body.sha } });
  }
  return new Response("not found", { status: 404 });
}

beforeEach(() => {
  seed();
  clearTokenCache();
  vi.stubGlobal("fetch", vi.fn(async (input: string, init?: RequestInit) => fakeGitHub(input, init)));
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

async function authed(method: string, path: string, options: { body?: unknown; ifMatch?: string | null } = {}) {
  const sessionKey = decodeKey(env.SESSION_SECRET as string, "s");
  const { cookie, session } = await issueSession(sessionKey, ADMIN);
  const csrf = await csrfToken(decodeKey(env.CSRF_SECRET as string, "c"), session, SITE);
  const headers: Record<string, string> = { Origin: SITE, Cookie: `__Host-admin_session=${cookie}`, "X-CSRF-Token": csrf };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (options.ifMatch !== null && method !== "GET") headers["If-Match"] = `"${options.ifMatch ?? repo.head}"`;
  return handle(new Request(`${API}${path}`, { method, headers, body: options.body === undefined ? undefined : JSON.stringify(options.body) }), env);
}
const fileOf = (id: string) => repo.files.get(`${DIR}/projects/${id}.json`);
const orderOf = (id: string) => JSON.parse(fileOf(id) as string).order;
const githubWrites = () => repo.calls.filter((c) => !c.startsWith("POST /graphql") && !c.endsWith("/access_tokens"));

describe("조회", () => {
  it("목록: order 순, ETag = HEAD, GitHub 읽기는 GraphQL 1회", async () => {
    const res = await authed("GET", "/api/projects");
    expect(res.status).toBe(200);
    expect(res.headers.get("ETag")).toBe('"head-1"');
    expect(res.headers.get("Access-Control-Expose-Headers")).toBe("ETag");
    const { data } = (await res.json()) as { data: { items: { id: string }[] } };
    expect(data.items.map((p) => p.id)).toEqual(["alpha", "beta", "gamma"]);
    expect(repo.calls.filter((c) => c === "POST /graphql")).toHaveLength(1);
  });

  it("상세와 없는 ID", async () => {
    expect((await authed("GET", "/api/projects/beta")).status).toBe(200);
    expect((await authed("GET", "/api/projects/nope")).status).toBe(404);
  });

  it("로그인 없이 401", async () => {
    const res = await handle(new Request(`${API}/api/projects`), env);
    expect(res.status).toBe(401);
  });
});

describe("생성", () => {
  const input = () => {
    const { order: _, ...rest } = project("delta", 99);
    return rest;
  };

  it("order는 서버가 max+1로, 201과 새 HEAD의 ETag", async () => {
    const res = await authed("POST", "/api/projects", { body: input() });
    expect(res.status).toBe(201);
    expect(orderOf("delta")).toBe(4);
    expect(res.headers.get("ETag")).toBe(`"${repo.head}"`);
    expect(repo.commits).toHaveLength(1);
    expect(repo.commits[0]?.message).toContain("delta 추가");
    // 저장 형식: 2칸 들여쓰기, 끝 줄바꿈
    expect(fileOf("delta")).toMatch(/^\{\n {2}"id": "delta",[\s\S]*\n\}\n$/);
  });

  it("If-Match 없음 428, 다름 412 (커밋 없음)", async () => {
    expect((await authed("POST", "/api/projects", { body: input(), ifMatch: null })).status).toBe(428);
    expect((await authed("POST", "/api/projects", { body: input(), ifMatch: "old-head" })).status).toBe(412);
    expect(repo.commits).toHaveLength(0);
  });

  it("본문 검증 실패는 422이고 GitHub를 부르지 않는다", async () => {
    const res = await authed("POST", "/api/projects", { body: { ...input(), title: "" } });
    expect(res.status).toBe(422);
    expect(repo.calls).toHaveLength(0);
  });

  it("이미 있는 ID는 409, 없는 기술 참조와 없는 이미지는 422", async () => {
    expect((await authed("POST", "/api/projects", { body: { ...input(), id: "alpha" } })).status).toBe(409);
    expect((await authed("POST", "/api/projects", { body: { ...input(), techStack: ["nope"] } })).status).toBe(422);
    expect((await authed("POST", "/api/projects", { body: { ...input(), image: "/images/projects/missing.webp" } })).status).toBe(422);
    expect((await authed("POST", "/api/projects", { body: { ...input(), image: "/images/projects/shot.webp" } })).status).toBe(201);
  });

  it("Reference 갱신이 fast-forward가 아니면 409, 덮어쓰지 않는다", async () => {
    repo.raceOnRefUpdate = true;
    const res = await authed("POST", "/api/projects", { body: input() });
    expect(res.status).toBe(409);
    expect(fileOf("delta")).toBeUndefined();
    // force=false로 요청했는지
    expect(githubWrites()).toContain("PATCH /repos/owner/portfolio/git/refs/heads/main");
  });

  it("CSRF 토큰이 없으면 403", async () => {
    const { cookie } = await issueSession(decodeKey(env.SESSION_SECRET as string, "s"), ADMIN);
    const res = await handle(
      new Request(`${API}/api/projects`, {
        method: "POST",
        headers: { Origin: SITE, Cookie: `__Host-admin_session=${cookie}`, "Content-Type": "application/json", "If-Match": '"head-1"' },
        body: JSON.stringify(input()),
      }),
      env,
    );
    expect(res.status).toBe(403);
  });
});

describe("수정", () => {
  it("정상 수정, order는 그대로", async () => {
    const res = await authed("PUT", "/api/projects/beta", { body: { ...project("beta", 2), title: "바뀐 제목" } });
    expect(res.status).toBe(200);
    expect(JSON.parse(fileOf("beta") as string)).toMatchObject({ title: "바뀐 제목", order: 2 });
  });

  it("order를 바꾸려 하면 422, URL과 본문 ID가 다르면 400, 없는 ID는 404", async () => {
    expect((await authed("PUT", "/api/projects/beta", { body: project("beta", 1) })).status).toBe(422);
    expect((await authed("PUT", "/api/projects/beta", { body: project("gamma", 3) })).status).toBe(400);
    expect((await authed("PUT", "/api/projects/nope", { body: project("nope", 1) })).status).toBe(404);
  });
});

describe("삭제와 정렬", () => {
  it("삭제: 파일 삭제와 나머지 order 재정렬이 커밋 하나", async () => {
    const res = await authed("DELETE", "/api/projects/alpha");
    expect(res.status).toBe(204);
    expect(repo.commits).toHaveLength(1);
    expect(fileOf("alpha")).toBeUndefined();
    expect([orderOf("beta"), orderOf("gamma")]).toEqual([1, 2]);
  });

  it("정렬: 바뀐 파일만, 커밋 하나", async () => {
    const res = await authed("PUT", "/api/projects/reorder", {
      body: { items: [{ id: "gamma", order: 1 }, { id: "alpha", order: 2 }, { id: "beta", order: 3 }] },
    });
    expect(res.status).toBe(200);
    expect(((await res.json()) as { data: { updatedCount: number } }).data.updatedCount).toBe(3);
    expect([orderOf("gamma"), orderOf("alpha"), orderOf("beta")]).toEqual([1, 2, 3]);
    expect(repo.commits).toHaveLength(1);
  });

  it.each([
    ["빠진 ID", [{ id: "alpha", order: 1 }, { id: "beta", order: 2 }]],
    ["중복 ID", [{ id: "alpha", order: 1 }, { id: "alpha", order: 2 }, { id: "beta", order: 3 }]],
    ["order 빈틈", [{ id: "alpha", order: 1 }, { id: "beta", order: 2 }, { id: "gamma", order: 4 }]],
  ])("정렬 %s → 422", async (_, items) => {
    expect((await authed("PUT", "/api/projects/reorder", { body: { items } })).status).toBe(422);
    expect(repo.commits).toHaveLength(0);
  });

  it("정렬이 그대로면 커밋하지 않는다", async () => {
    const res = await authed("PUT", "/api/projects/reorder", {
      body: { items: [{ id: "alpha", order: 1 }, { id: "beta", order: 2 }, { id: "gamma", order: 3 }] },
    });
    expect(res.status).toBe(200);
    expect(repo.commits).toHaveLength(0);
  });
});

describe("GitHub 오류", () => {
  it("GitHub가 실패하면 502이고 원인은 응답에 없다", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("boom", { status: 500 })));
    const res = await authed("GET", "/api/projects");
    expect(res.status).toBe(502);
    expect(await res.text()).not.toContain("boom");
  });
});
