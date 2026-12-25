import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * 관리자 화면과 Worker 사이의 경계 (TESTING 2.4, DD-020).
 * Worker 테스트는 서버가 거부하는지만 증명한다. 여기서는 화면이 요청을 제대로 싣고, 거부를 성공으로 오인하지 않고,
 * 충돌 뒤 예전 HEAD로 덮어쓰지 않는지를 모의 fetch로 확인한다.
 */

interface Call {
  method: string;
  path: string;
  headers: Record<string, string>;
}

let calls: Call[] = [];
let replies: Response[] = [];

const json = (status: number, body: unknown, etag?: string) =>
  new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...(etag ? { ETag: `"${etag}"` } : {}) },
  });
const ok = (data: unknown, etag?: string, status = 200) => json(status, { data }, etag);
const fail = (status: number, code: string, details: unknown = null) => json(status, { error: { code, message: code, details } });

/** api.ts는 CSRF 토큰과 HEAD를 모듈 안에 들고 있어서, 테스트마다 새로 읽는다 */
async function freshApi() {
  vi.resetModules();
  return import("./api");
}

beforeEach(() => {
  calls = [];
  replies = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init: RequestInit = {}) => {
      calls.push({ method: init.method ?? "GET", path: input, headers: (init.headers ?? {}) as Record<string, string> });
      const reply = replies.shift();
      if (!reply) throw new Error(`예상하지 못한 요청: ${init.method} ${input}`);
      return reply;
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

const PROJECT = { id: "alpha" } as never;
const lastCall = () => calls.at(-1) as Call;

describe("요청에 싣는 것", () => {
  it("쓰기에만 CSRF 토큰과 If-Match(마지막으로 받은 ETag)를 싣는다", async () => {
    const api = await freshApi();
    replies.push(ok({ authenticated: true, user: { id: 1, login: "a" }, csrfToken: "csrf-1", expiresAt: null }));
    await api.fetchMe();
    replies.push(ok({ items: [] }, "head-1"));
    await api.listProjects();
    expect(lastCall().headers["X-CSRF-Token"]).toBeUndefined();
    expect(lastCall().headers["If-Match"]).toBeUndefined();

    replies.push(ok({ id: "alpha" }, "head-2"));
    await api.updateProject(PROJECT);
    expect(lastCall()).toMatchObject({ method: "PUT", path: "/api/projects/alpha" });
    expect(lastCall().headers["X-CSRF-Token"]).toBe("csrf-1");
    expect(lastCall().headers["If-Match"]).toBe('"head-1"');
  });

  it("쓰기 응답의 ETag(새 커밋)를 다음 쓰기에 쓴다: 이미지 업로드 직후 저장", async () => {
    const api = await freshApi();
    replies.push(ok({ items: [] }, "head-1"), ok({ image: "/images/projects/alpha-abc123.png" }, "head-2", 201), ok({ id: "alpha" }, "head-3"));
    await api.listProjects();
    await api.uploadImage(new File(["x"], "a.png", { type: "image/png" }), "alpha");
    expect(lastCall().headers["If-Match"]).toBe('"head-1"');
    // 업로드는 multipart라 Content-Type을 브라우저가 정하게 둔다
    expect(lastCall().headers["Content-Type"]).toBeUndefined();
    await api.updateProject(PROJECT);
    expect(lastCall().headers["If-Match"]).toBe('"head-2"');
  });

  it("경로의 ID는 인코딩한다", async () => {
    const api = await freshApi();
    replies.push(ok({}));
    await api.getProject("../secret");
    expect(lastCall().path).toBe("/api/projects/..%2Fsecret");
  });
});

describe("거부를 성공으로 오인하지 않는다", () => {
  it.each([
    [412, "PRECONDITION_FAILED", true],
    [409, "CONFLICT", true],
    [401, "UNAUTHORIZED", false],
    [403, "FORBIDDEN", false],
    [502, "GITHUB_ERROR", false],
  ])("%i은 ApiFailure로 던진다 (충돌=%s)", async (status, code, conflict) => {
    const api = await freshApi();
    replies.push(fail(status, code));
    const error = await api.updateProject(PROJECT).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(api.ApiFailure);
    expect((error as InstanceType<typeof api.ApiFailure>).status).toBe(status);
    expect((error as InstanceType<typeof api.ApiFailure>).conflict).toBe(conflict);
    expect(api.describeFailure(error)).toContain(status === 401 ? "로그인" : status === 412 || status === 409 ? "저장하지 않았습니다" : "저장하지 못했습니다");
  });

  it("422의 필드 오류는 한국어로, 참조 검증 오류는 경로 없이 넘긴다", async () => {
    const api = await freshApi();
    replies.push(fail(422, "VALIDATION_ERROR", { fields: [{ path: "links.github", message: "URL must use HTTPS." }] }));
    const fields = ((await api.updateProject(PROJECT).catch((e: unknown) => e)) as InstanceType<typeof api.ApiFailure>).fields;
    expect(fields).toEqual([{ path: "links.github", message: "https://로 시작해야 합니다" }]);

    replies.push(fail(422, "VALIDATION_ERROR", { issues: ['projects/alpha.json: 없는 기술 "x"'] }));
    const issues = ((await api.updateProject(PROJECT).catch((e: unknown) => e)) as InstanceType<typeof api.ApiFailure>).fields;
    expect(issues).toEqual([{ path: "", message: 'projects/alpha.json: 없는 기술 "x"' }]);
  });

  it("서버에 닿지 못하면 ApiFailure가 아닌 오류이고, 입력이 그대로라고 안내한다", async () => {
    const api = await freshApi();
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
    const error = await api.updateProject(PROJECT).catch((e: unknown) => e);
    expect(error).not.toBeInstanceOf(api.ApiFailure);
    expect(api.describeFailure(error)).toContain("입력은 그대로");
  });
});

describe("충돌 뒤 복구", () => {
  it("412 뒤 그냥 다시 저장하면 예전 HEAD를 보내 다시 412: 자동으로 덮어쓰지 않는다", async () => {
    const api = await freshApi();
    replies.push(ok({ items: [] }, "head-1"));
    await api.listProjects();
    // 412 응답에는 ETag가 없다 (새 HEAD는 details에만 있다)
    replies.push(fail(412, "PRECONDITION_FAILED", { head: "head-9" }), fail(412, "PRECONDITION_FAILED", { head: "head-9" }));
    await expect(api.updateProject(PROJECT)).rejects.toMatchObject({ status: 412 });
    await expect(api.updateProject(PROJECT)).rejects.toMatchObject({ status: 412 });
    expect(calls.slice(-2).map((c) => c.headers["If-Match"])).toEqual(['"head-1"', '"head-1"']);
  });

  it("최신 내용을 다시 받은 뒤에만 새 HEAD로 저장한다 (\"최신 기준으로 다시 저장\")", async () => {
    const api = await freshApi();
    replies.push(ok({ items: [] }, "head-1"), fail(412, "PRECONDITION_FAILED"), ok(PROJECT, "head-9"), ok({ id: "alpha" }, "head-10"));
    await api.listProjects();
    await api.updateProject(PROJECT).catch(() => null);
    await api.getProject("alpha");
    await api.updateProject(PROJECT);
    expect(lastCall().headers["If-Match"]).toBe('"head-9"');
  });

  it("삭제 204는 본문 없이 성공하고 ETag를 이어받는다", async () => {
    const api = await freshApi();
    replies.push(ok({ items: [] }, "head-1"), json(204, null, "head-2"), ok({ updatedCount: 0 }, "head-2"));
    await api.listProjects();
    await expect(api.deleteProject("alpha")).resolves.toBeNull();
    await api.reorderProjects(["beta"]);
    expect(lastCall().headers["If-Match"]).toBe('"head-2"');
  });
});

describe("공개 사이트 반영 확인", () => {
  it("성공한 콘텐츠 커밋만 기억하고 알린다: 읽기, 실패한 쓰기, 커밋이 없는 저장, 이미지 업로드는 바꾸지 않는다", async () => {
    const api = await freshApi();
    replies.push(ok({ items: [] }, "head-1"));
    await api.listProjects();
    expect(api.lastSave()).toBeNull();
    const listener = vi.fn();
    api.subscribeSave(listener);
    replies.push(ok({ id: "alpha" }, "head-1")); // 업체 메모만 저장: HEAD가 그대로다
    await api.updateProject(PROJECT);
    expect(api.lastSave()).toBeNull();
    replies.push(ok({ id: "alpha" }, "head-2"), fail(412, "PRECONDITION_FAILED"));
    await api.updateProject(PROJECT);
    await api.updateProject(PROJECT).catch(() => null);
    replies.push(ok({ path: "/images/projects/a.png" }, "head-3", 201));
    await api.uploadImage(new File(["x"], "a.png"), "alpha");
    expect(api.lastSave()?.commit).toBe("head-2");
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("압축된 응답의 약한 ETag(W/)에서도 커밋만 꺼낸다", async () => {
    const api = await freshApi();
    const weak = (etag: string) => new Response(JSON.stringify({ data: {} }), { headers: { ETag: `W/"${etag}"` } });
    replies.push(ok({ items: [] }, "head-1"));
    await api.listProjects();
    replies.push(weak("head-1")); // 커밋이 없는 저장. 접두사만 다르다
    await api.updateProject(PROJECT);
    expect(api.lastSave()).toBeNull();
    replies.push(weak("head-2"));
    await api.updateProject(PROJECT);
    expect(api.lastSave()?.commit).toBe("head-2");
  });

  it("version.json을 캐시를 피하는 쿼리로 읽고, 실패는 null", async () => {
    const api = await freshApi();
    replies.push(new Response(JSON.stringify({ commit: "head-2" })));
    await expect(api.deployedCommit()).resolves.toBe("head-2");
    expect(lastCall().path).toMatch(/^https:\/\/qbuzxj370-crypto\.github\.io\/portfolio\/version\.json\?t=\d+$/);
    // CORS 사전 요청을 만들지 않도록 헤더를 싣지 않는다
    expect(lastCall().headers).toEqual({});
    replies.push(new Response("nope", { status: 404 }));
    await expect(api.deployedCommit()).resolves.toBeNull();
    await expect(api.deployedCommit()).resolves.toBeNull(); // fetch 예외
  });
});
