import { projectCreateSchema, projectSchema } from "@portfolio/shared";
import { fixtureContent } from "@portfolio/shared/fixtures";
import { describe, expect, it } from "vitest";
import { emptyDraft, fromDraft, sameDraft, toDraft } from "./draft";

/** 팀 프로젝트(beta) */
const sampleProject = fixtureContent().projects[1]?.data as Record<string, unknown>;

describe("편집 폼 입력 상태", () => {
  it("저장된 프로젝트를 폼으로 바꿨다가 되돌리면 같다 (order 제외)", () => {
    const project = projectSchema.parse({
      ...sampleProject,
      problems: [{ title: "느린 조회", detail: "공고 상태를 직접 찾아야 했다" }],
      retrospective: { keep: ["표준 먼저"], problem: [], try: ["HTTPS"] },
      hiddenSections: ["problems"],
      links: { notion: null, github: null, demo: null, video: "https://youtu.be/x", extra: [{ label: "발표자료", url: "https://example.com/a.pdf" }] },
      decisions: [{ choice: "FastAPI", alternatives: ["Django", "Express"], reason: "비동기", evidence: "https://github.com/x/y/pull/1" }],
      results: [{ metric: "응답", before: null, after: "200ms", condition: "로컬 k6 50VU" }],
      diagram: { nodes: [{ label: "웹", sub: null, emphasis: false }, { label: "API", sub: "FastAPI", emphasis: true }] },
    });
    const { order: _order, ...expected } = project;
    expect(fromDraft(toDraft(project))).toEqual(expected);
  });

  it("빈 칸은 null, 여러 줄 칸은 빈 줄을 버리고 줄마다 하나", () => {
    const draft = { ...emptyDraft(), role: "  백엔드 \n\n배포\n", notion: " " };
    const body = fromDraft(draft);
    expect(body.role).toEqual(["백엔드", "배포"]);
    expect(body.links.notion).toBeNull();
    expect(body.diagram).toBeNull();
  });

  it("개인 프로젝트로 바꾸면 남아 있던 팀 인원을 버려 검증에 걸리지 않는다", () => {
    const draft = { ...toDraft(projectSchema.parse(sampleProject)), type: "personal" as const, teamSize: "4" };
    const body = fromDraft(draft);
    expect(body.teamSize).toBeNull();
    expect(projectCreateSchema.safeParse(body).success).toBe(true);
  });

  it("공백 차이만 있으면 바뀐 것으로 보지 않는다", () => {
    const a = toDraft(projectSchema.parse(sampleProject));
    expect(sameDraft(a, { ...a, title: `${a.title}  ` })).toBe(true);
    expect(sameDraft(a, { ...a, title: "다른 제목" })).toBe(false);
  });
});
