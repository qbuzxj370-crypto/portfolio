import { describe, expect, it } from "vitest";
import { handle } from "../index.ts";
import { API, authed, DIR, env, githubWrites, repo, useFakeGitHub } from "../test/fake-github.ts";

/** 프로필·홈 섹션 API (DD-021). GitHub는 test/fake-github.ts의 모의 저장소 */
useFakeGitHub();

const profile = { name: "이름", headline: "한 줄", introduction: "소개", status: null, email: "me@example.com", github: null, notion: null, resume: null, blog: null };
const tech = { id: "stack", type: "tech", title: "기술", visible: true };
const projects = { id: "projects", type: "projects", title: "프로젝트", visible: true };
const contact = { id: "contact", type: "contact", title: "연락", visible: true };
const saved = (name: string) => JSON.parse(repo.files.get(`${DIR}/${name}.json`) as string);

describe("프로필", () => {
  it("조회: 현재 프로필과 ETag", async () => {
    const res = await authed("GET", "/api/profile");
    expect(res.status).toBe(200);
    expect(res.headers.get("ETag")).toBe('"head-1"');
    expect(((await res.json()) as { data: { name: string } }).data.name).toBe("n");
  });

  it("수정: 한 커밋, 스키마 필드 순서로 저장, 새 HEAD의 ETag", async () => {
    // 필드 순서를 섞어 보내도 저장은 스키마 순서
    const shuffled = Object.fromEntries(Object.entries(profile).reverse());
    const res = await authed("PUT", "/api/profile", { body: shuffled });
    expect(res.status).toBe(200);
    expect(res.headers.get("ETag")).toBe(`"${repo.head}"`);
    expect(repo.commits).toHaveLength(1);
    expect(repo.commits[0]?.message).toContain("profile 변경");
    expect(Object.keys(saved("profile"))).toEqual(Object.keys(profile));
    expect(repo.files.get(`${DIR}/profile.json`)).toMatch(/\n$/);
  });

  it("검증 실패(http 링크, 잘못된 이메일)는 422이고 GitHub를 부르지 않는다", async () => {
    expect((await authed("PUT", "/api/profile", { body: { ...profile, github: "http://example.com" } })).status).toBe(422);
    expect((await authed("PUT", "/api/profile", { body: { ...profile, email: "not-mail" } })).status).toBe(422);
    expect(repo.calls).toHaveLength(0);
  });

  it("바뀐 것이 없으면 422, 커밋 없음", async () => {
    const current = saved("profile");
    expect((await authed("PUT", "/api/profile", { body: current })).status).toBe(422);
    expect(repo.commits).toHaveLength(0);
  });
});

describe("홈 섹션", () => {
  it("순서 바꾸기·숨기기·여러 종류 추가가 한 커밋", async () => {
    const body = {
      sections: [
        { ...projects },
        { id: "awards", type: "timeline", title: "수상", visible: true, items: [{ title: "상", organization: null, label: null, period: { start: "2026-01", end: "2026-01" }, description: null }] },
        { ...tech, visible: false },
        { id: "about", type: "text", title: "소개", visible: true, paragraphs: ["문단"] },
        { id: "talks", type: "links", title: "발표", visible: true, items: [] },
        { ...contact },
      ],
    };
    const res = await authed("PUT", "/api/sections", { body });
    expect(res.status).toBe(200);
    expect(repo.commits).toHaveLength(1);
    expect(saved("sections").sections.map((s: { id: string }) => s.id)).toEqual(["projects", "awards", "stack", "about", "talks", "contact"]);
    expect(saved("sections").sections[2].visible).toBe(false);
  });

  it("하나만 둘 수 있는 종류 중복·ID 중복·모르는 종류는 422", async () => {
    for (const sections of [
      [tech, { ...tech, id: "stack2" }],
      [tech, { ...projects, id: "stack" }],
      [{ ...tech, type: "gallery" }],
    ]) {
      expect((await authed("PUT", "/api/sections", { body: { sections } })).status).toBe(422);
    }
    expect(githubWrites()).toEqual([]);
  });

  it("If-Match 없음 428, 다름 412", async () => {
    const body = { sections: [projects, tech, contact] };
    expect((await authed("PUT", "/api/sections", { body, ifMatch: null })).status).toBe(428);
    expect((await authed("PUT", "/api/sections", { body, ifMatch: "old-head" })).status).toBe(412);
    expect(repo.commits).toHaveLength(0);
  });

  it("로그인 없이 401", async () => {
    expect((await handle(new Request(`${API}/api/sections`), env)).status).toBe(401);
    expect((await handle(new Request(`${API}/api/profile`), env)).status).toBe(401);
  });
});
