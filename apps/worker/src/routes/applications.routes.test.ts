import { beforeEach, describe, expect, it } from "vitest";
import { handle } from "../index.ts";
import { API, authed, DIR, env, githubWrites, notes, project, repo, useFakeGitHub } from "../test/fake-github.ts";

/** 지원 화면 API (DD-026). GitHub는 test/fake-github.ts의 모의 저장소 */
useFakeGitHub();

const track = {
  id: "system-engineer",
  headline: "엔지니어 소개",
  desiredRole: "시스템 엔지니어",
  environment: { project: "alpha", figure: "그림", specs: [{ label: "서버", value: "1대" }] },
  results: [],
  deployment: { figure: "그림", steps: [{ title: "빌드", detail: "설명" }] },
  incidents: [],
  safeguards: [],
  techGroups: ["backend"],
  projects: [{ id: "alpha", summary: "담당" }],
};
const application = {
  id: "se-7k2m",
  base: "system-engineer" as string | null,
  headline: "소개",
  desiredRole: "직무",
  techGroups: ["backend"],
  projects: [{ id: "beta", summary: "배포" as string | null }],
};
const note = { company: "비밀업체", memo: "2차 면접" };
const file = (id: string) => repo.files.get(`${DIR}/applications/${id}.json`);
const post = (change: object = {}) => authed("POST", "/api/applications", { body: { ...application, note, ...change } });
const issues = async (res: Response) => JSON.stringify(((await res.json()) as { error: { details: unknown } }).error.details);

beforeEach(() => {
  repo.files.set(`${DIR}/tracks/system-engineer.json`, JSON.stringify(track));
});

describe("지원 화면", () => {
  it("조회: 지원 화면이 없으면 빈 목록, 기준은 메인 화면과 직무별 화면", async () => {
    const res = await authed("GET", "/api/applications");
    expect(res.headers.get("ETag")).toBe('"head-1"');
    const { data } = (await res.json()) as { data: { items: unknown[]; bases: { id: string | null; projects: { id: string }[] }[] } };
    expect(data.items).toEqual([]);
    expect(data.bases.map((b) => b.id)).toEqual([null, "system-engineer"]);
    expect(data.bases[0]?.projects.map((p) => p.id)).toEqual(["alpha", "beta", "gamma"]);
  });

  it("추가 → 수정 → 주소 변경 → 삭제가 각각 한 커밋이고, 커밋 메시지에는 주소만 있다", async () => {
    expect((await post()).status).toBe(201);
    expect(JSON.parse(file("se-7k2m") as string)).toEqual(application);

    expect((await authed("PUT", "/api/applications/se-7k2m", { body: { ...application, note, base: null } })).status).toBe(200);
    expect(JSON.parse(file("se-7k2m") as string).base).toBeNull();

    expect((await authed("PUT", "/api/applications/se-7k2m", { body: { ...application, note, id: "se-new" } })).status).toBe(200);
    expect(file("se-7k2m")).toBeUndefined();
    expect(file("se-new")).toBeDefined();

    expect((await authed("DELETE", "/api/applications/se-new")).status).toBe(204);
    expect(file("se-new")).toBeUndefined();
    expect(repo.commits.map((c) => c.message.split("\n")[0])).toEqual([
      "content(applications): se-7k2m 추가",
      "content(applications): se-7k2m 수정",
      "content(applications): se-7k2m 주소를 se-new로 변경",
      "content(applications): se-new 삭제",
    ]);
  });

  it("겹치는 주소, 직무별 화면의 주소, 예약된 주소는 422", async () => {
    await post();
    expect(await issues(await post())).toContain("already exists");
    await post({ id: "se-other" });
    expect((await authed("PUT", "/api/applications/se-other", { body: { ...application, note } })).status).toBe(422);
    expect((await post({ id: "system-engineer" })).status).toBe(422);
    expect((await post({ id: "projects" })).status).toBe(422);
    expect(repo.commits).toHaveLength(2);
  });

  it("없는 기준·프로젝트·기술 그룹, 숨긴 프로젝트만 고른 화면, 정의하지 않은 필드는 422", async () => {
    repo.files.set(`${DIR}/projects/beta.json`, JSON.stringify(project("beta", 2, { visible: false })));
    expect(await issues(await post({ base: "designer" }))).toContain("없는 기준 화면");
    expect(await issues(await post({ projects: [{ id: "none", summary: null }] }))).toContain("없는 프로젝트");
    expect(await issues(await post({ techGroups: ["none"] }))).toContain("없는 기술 그룹");
    expect(await issues(await post())).toContain("공개 중인 프로젝트");
    expect((await post({ company: "업체" })).status).toBe(422);
    expect(githubWrites()).toEqual([]);
  });

  it("바뀐 것이 없으면 커밋하지 않고, 없는 화면은 404, If-Match 없음 428·다름 412, 로그인 없이 401", async () => {
    await post();
    const put = (id: string, ifMatch?: string | null) => authed("PUT", `/api/applications/${id}`, { body: { ...application, note }, ifMatch });
    expect((await put("se-7k2m")).status).toBe(200);
    expect((await put("se-none")).status).toBe(404);
    expect((await authed("DELETE", "/api/applications/se-none")).status).toBe(404);
    expect((await put("se-7k2m", null)).status).toBe(428);
    expect((await put("se-7k2m", "old")).status).toBe(412);
    expect((await handle(new Request(`${API}/api/applications`), env)).status).toBe(401);
    expect(repo.commits).toHaveLength(1);
  });

  it("업체 메모: 저장소에 보내지 않고, 주소를 바꾸면 따라가며, 비우거나 삭제하면 없어진다", async () => {
    const listed = async () => ((await (await authed("GET", "/api/applications")).json()) as { data: { notes: unknown } }).data.notes;
    const put = (id: string, change: object) => authed("PUT", `/api/applications/${id}`, { body: { ...application, note, ...change } });
    await post();
    expect(await listed()).toEqual({ "se-7k2m": note });

    const res = await put("se-7k2m", { note: { ...note, memo: "합격" } });
    expect(((await res.json()) as { data: { commitSha: unknown } }).data.commitSha).toBeNull();
    expect(repo.commits).toHaveLength(1);

    await put("se-7k2m", { id: "se-new" });
    expect(await listed()).toEqual({ "se-new": note });
    expect([...notes.keys()]).toEqual(["se-new"]);
    expect(JSON.stringify([...repo.files, ...repo.commits])).not.toContain(note.company);

    await put("se-new", { id: "se-new", note: { company: " ", memo: "" } });
    expect([...notes]).toEqual([]);
    await put("se-new", { id: "se-new" });
    await authed("DELETE", "/api/applications/se-new");
    expect([...notes]).toEqual([]);
  });

  it("겹치는 주소로 저장하면 그 화면의 메모를 덮어쓰지 않는다", async () => {
    await post();
    expect((await post({ note: { company: "다른 업체", memo: "" } })).status).toBe(422);
    expect(JSON.parse(notes.get("se-7k2m") as string)).toEqual(note);
  });
});
