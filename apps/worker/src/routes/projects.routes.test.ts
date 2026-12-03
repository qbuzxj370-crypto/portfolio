import { describe, expect, it, vi } from "vitest";
import { handle } from "../index.ts";
import { decodeKey } from "../lib/crypto.ts";
import { issueSession } from "../lib/session.ts";
import { ADMIN, API, authed, env, fileOf, githubWrites, orderOf, project, repo, SITE, useFakeGitHub } from "../test/fake-github.ts";

/** 프로젝트 API 테스트. GitHub는 test/fake-github.ts의 모의 저장소 */
useFakeGitHub();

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
    // 기능 화면·설계 자료의 이미지도 저장소에 있어야 한다 (DD-022)
    const figure = { title: "ERD", description: null, image: "/images/projects/missing.webp" };
    expect((await authed("POST", "/api/projects", { body: { ...input(), id: "fig", figures: [figure] } })).status).toBe(422);
    const feature = { title: "목록", description: "설명", image: "/images/projects/missing.webp", evidence: null };
    expect((await authed("POST", "/api/projects", { body: { ...input(), id: "feat", features: [feature] } })).status).toBe(422);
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

describe("경로 조작 (TESTING 2.4)", () => {
  // URL 정규화(.. 제거)나 라우터의 디코딩을 거쳐도 프로젝트 파일 밖에 닿지 않고, GitHub에 쓰지 않는다
  const tricks = ["..%2F..%2Fpackage.json", "..%2fsecret", "%2e%2e%2Fsecret", "..%5C..%5Csecret", "alpha%2F..%2F..%2Fsecret", "%2e%2e"];

  it.each(tricks)("%s: 조회·수정·삭제 모두 거부, 쓰기 없음", async (trick) => {
    const path = `/api/projects/${trick}`;
    for (const method of ["GET", "PUT", "DELETE"]) {
      const res = await authed(method, path, method === "PUT" ? { body: { ...project("alpha", 1), id: "alpha" } } : {});
      expect(res.status, `${method} ${path}`).toBeGreaterThanOrEqual(400);
      expect(res.status).toBeLessThan(500);
      expect(await res.text()).not.toMatch(/apps\/web|content\/projects/);
    }
    expect(githubWrites()).toEqual([]);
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
