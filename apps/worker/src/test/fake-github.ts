import { afterEach, beforeAll, beforeEach, vi } from "vitest";
import { handle } from "../index.ts";
import { decodeKey } from "../lib/crypto.ts";
import type { Env } from "../lib/env.ts";
import { csrfToken, issueSession } from "../lib/session.ts";
import { clearTokenCache } from "../services/github-app.service.ts";

/**
 * 관리자 API 테스트 공용: GitHub를 메모리 속 모의 저장소로 흉내 낸다.
 * GraphQL 읽기, Git Data API(blob·commit·tree·ref), 설치 액세스 토큰 발급.
 * 테스트 파일에서 useFakeGitHub()를 한 번 부르면 beforeAll/beforeEach가 등록된다.
 */
export const SITE = "http://localhost:5173";
export const API = "http://localhost:8787";
export const ADMIN = { id: 1001, login: "admin-user" };
const key = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
export const DIR = "apps/web/src/content";

export let env: Env;

/** 모의 KV: 업체 메모 */
export const notes = new Map<string, string>();
const fakeKv = {
  get: async (id: string) => JSON.parse(notes.get(id) ?? "null"),
  put: async (id: string, value: string) => void notes.set(id, value),
  delete: async (id: string) => void notes.delete(id),
} as unknown as KVNamespace;

async function initEnv(): Promise<void> {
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
    APPLICATION_NOTES: fakeKv,
  };
}

export const project = (id: string, order: number, extra: Record<string, unknown> = {}) => ({
  id,
  title: `Project ${id}`,
  description: "설명",
  flow: [],
  glossary: [],
  period: { start: "2026-01", end: null },
  type: "personal",
  teamSize: null,
  categories: [],
  role: [],
  techStack: ["fastapi"],
  projectTech: [],
  availability: null,
  problems: [],
  features: [],
  highlights: [],
  figures: [],
  decisions: [],
  troubleshooting: [],
  results: [],
  verification: [],
  collaboration: [],
  aiUsage: [],
  recognition: [],
  hiddenSections: [],
  retrospective: { keep: [], problem: [], try: [] },
  links: { notion: null, github: null, demo: null, video: null, extra: [] },
  image: null,
  diagram: null,
  visible: true,
  featured: false,
  order,
  ...extra,
});

/** 모의 저장소: 경로 → 내용, HEAD, 커밋 기록 */
export interface FakeRepo {
  files: Map<string, string>;
  head: string;
  commits: { message: string; changes: { path: string; content?: string; sha?: string | null; blobSha?: string }[] }[];
  /** 만든 Blob: sha → base64 */
  blobs: Map<string, string>;
  calls: string[];
  /** Reference 갱신 직전에 다른 커밋이 끼어든 상황 */
  raceOnRefUpdate: boolean;
}
export let repo: FakeRepo;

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
      items: [{ id: "fastapi", label: "FastAPI", icon: null, group: "backend", active: true, order: 1 }],
    }),
  );
  files.set(`${DIR}/profile.json`, JSON.stringify({ name: "n", headline: "h", status: null, email: null, github: null, notion: null, resume: null, blog: null }));
  files.set(
    `${DIR}/sections.json`,
    JSON.stringify({
      sections: [
        { id: "stack", type: "tech", title: "기술", visible: true },
        { id: "projects", type: "projects", title: "프로젝트", visible: true },
        { id: "contact", type: "contact", title: "연락", visible: true },
      ],
    }),
  );
  files.set("apps/web/public/images/projects/shot.webp", "binary");
  repo = { files, head: "head-1", commits: [], calls: [], raceOnRefUpdate: false, blobs: new Map() };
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
    // 파일이 없는 폴더는 Git에 없어 null이다
    const tree = (expr: string) => (entries(strip(expr)).length ? { entries: entries(strip(expr)) } : null);
    return Response.json({
      data: {
        repository: {
          ref: { target: { oid: repo.head } },
          projects: { entries: entries(strip(v.projects)) },
          categories: text(v.categories),
          techStack: text(v.techStack),
          profile: text(v.profile),
          sections: text(v.sections),
          tracks: tree(v.tracks),
          applications: tree(v.applications),
          images: { entries: entries(strip(v.images)) },
        },
      },
    });
  }
  if (method === "POST" && url.pathname.endsWith("/git/blobs")) {
    repo.blobs.set(`blob-${repo.blobs.size + 1}`, body.content);
    return Response.json({ sha: `blob-${repo.blobs.size}` });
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
      else repo.files.set(change.path, change.content ?? `<binary ${repo.blobs.get(change.blobSha ?? change.sha as string)}>`);
    }
    repo.head = body.sha;
    return Response.json({ object: { sha: body.sha } });
  }
  return new Response("not found", { status: 404 });
}

function resetRepo(): void {
  seed();
  notes.clear();
  clearTokenCache();
  vi.stubGlobal("fetch", vi.fn(async (input: string, init?: RequestInit) => fakeGitHub(input, init)));
  vi.spyOn(console, "error").mockImplementation(() => {});
}



export async function authed(method: string, path: string, options: { body?: unknown; ifMatch?: string | null } = {}) {
  const sessionKey = decodeKey(env.SESSION_SECRET as string, "s");
  const { cookie, session } = await issueSession(sessionKey, ADMIN);
  const csrf = await csrfToken(decodeKey(env.CSRF_SECRET as string, "c"), session, SITE);
  const headers: Record<string, string> = { Origin: SITE, Cookie: `__Host-admin_session=${cookie}`, "X-CSRF-Token": csrf };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (options.ifMatch !== null && method !== "GET") headers["If-Match"] = `"${options.ifMatch ?? repo.head}"`;
  return handle(new Request(`${API}${path}`, { method, headers, body: options.body === undefined ? undefined : JSON.stringify(options.body) }), env);
}
export const fileOf = (id: string) => repo.files.get(`${DIR}/projects/${id}.json`);
export const orderOf = (id: string) => JSON.parse(fileOf(id) as string).order;
export const githubWrites = () => repo.calls.filter((c) => !c.startsWith("POST /graphql") && !c.endsWith("/access_tokens"));

/** 테스트 파일 맨 위에서 한 번 부른다 */
export function useFakeGitHub(): void {
  beforeAll(initEnv);
  beforeEach(resetRepo);
  afterEach(() => vi.restoreAllMocks());
}
