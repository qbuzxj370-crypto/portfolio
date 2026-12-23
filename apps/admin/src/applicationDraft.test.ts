import { applicationSchema, type Project } from "@portfolio/shared";
import { describe, expect, it } from "vitest";
import { fromApplicationDraft, suggestId, toApplicationDraft } from "./applicationDraft";

const project = (id: string, order: number, visible = true) => ({ id, title: id, order, visible }) as Project;
const projects = [project("a", 1), project("b", 2), project("hidden", 3, false), project("c", 4)];
const groups = [
  { id: "backend", label: "백엔드", order: 1 },
  { id: "infra", label: "배포·운영", order: 2 },
];
const base = { id: "system-engineer", headline: "소개", desiredRole: "직무", techGroups: ["infra"], projects: [{ id: "c", summary: "담당" }] };

describe("지원 화면 편집 상태", () => {
  it("고른 프로젝트와 기술 그룹을 앞에 두고, 저장할 때 고른 것만 그 순서로 보낸다", () => {
    const draft = toApplicationDraft("se-7k2m", base.id, base, projects, groups);
    expect(draft.projects.map((p) => p.id)).toEqual(["c", "a", "b"]);
    expect(draft.groups.map((g) => g.id)).toEqual(["infra", "backend"]);
    const saved = fromApplicationDraft({ ...draft, projects: draft.projects.map((p) => ({ ...p, picked: p.id !== "b" })) });
    expect(saved.projects).toEqual([{ id: "c", summary: "담당" }, { id: "a", summary: null }]);
    expect(applicationSchema.safeParse(saved).success).toBe(true);
  });

  it("이미 고른 프로젝트는 숨겨졌어도 남긴다", () => {
    const draft = toApplicationDraft("x", null, { ...base, projects: [{ id: "hidden", summary: null }] }, projects, groups);
    expect(draft.projects[0]).toMatchObject({ id: "hidden", picked: true, visible: false });
  });

  it("제안하는 주소는 형식에 맞는다", () => {
    expect(suggestId("system-engineer")).toMatch(/^se-[a-z2-9]{4}$/);
    expect(suggestId(null)).toMatch(/^be-[a-z2-9]{4}$/);
  });
});
