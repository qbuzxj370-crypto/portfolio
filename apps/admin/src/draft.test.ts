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

  it("상세 섹션 필드도 폼으로 바꿨다가 되돌리면 같다 (DD-022)", () => {
    const project = projectSchema.parse({
      ...sampleProject,
      flow: ["안내문을 올린다", "AI가 계획을 제안하고 팀이 채택한다"],
      glossary: [{ term: "제안 카드", meaning: "AI 도우미가 만든 제안" }],
      projectTech: ["java"],
      availability: { state: "offline", note: "시연 영상 참고" },
      features: [{ title: "목록", description: "설명", image: "/images/projects/a.png", evidence: null }],
      figures: [{ title: "ERD", description: null, image: "/images/projects/b.png" }],
      troubleshooting: [
        { title: "느림", symptom: "10초", cause: "전체 조회", solution: "번호 조회", result: null, evidence: null },
        {
          title: "끊김",
          symptom: "타임아웃",
          cause: "10초 제한",
          solution: "20초와 재시도",
          result: { metric: "수집 시간", before: "10.2초", after: "1.9초", condition: "실측 80건" },
          evidence: "https://github.com/x/y/pull/2",
        },
      ],
      verification: ["단위 테스트"],
      collaboration: ["PR 리뷰"],
      aiUsage: [{ tool: "Claude", usage: "초안", verification: "테스트" }],
      recognition: ["우수상"],
    });
    const { order: _order, ...expected } = project;
    expect(fromDraft(toDraft(project))).toEqual(expected);
  });

  it("트러블슈팅의 결과 칸을 모두 비우면 결과 없음, 설계 문서 이미지가 없으면 스키마가 막는다", () => {
    const trouble = { title: "t", symptom: "s", cause: "c", solution: "x", evidence: "", metric: " ", before: "", after: "", condition: "" };
    const body = fromDraft({ ...emptyDraft(), troubleshooting: [trouble], figures: [{ title: "ERD", description: "", image: null }] });
    expect(body.troubleshooting[0]?.result).toBeNull();
    expect(body.figures[0]?.description).toBeNull();
    expect(projectCreateSchema.safeParse({ ...body, id: "a", title: "a", description: "a", period: { start: "2026-01", end: null } }).success).toBe(false);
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
