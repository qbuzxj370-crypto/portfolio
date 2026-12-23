import { describe, expect, it } from "vitest";
import { ContentError, validateApplication, validateContent, validateTrack } from "./content.ts";
import { buildFacets, chipCount, displayOrder, matchesPicked, projectImages, projectsByTech, sectionStates, techGroupOf, typeLabel, visibleSections } from "./derive.ts";
import { fixtureContent } from "./fixtures.ts";
import { urlSchema } from "./schemas/common.ts";
import { sectionListSchema } from "./schemas/section.ts";
import { projectSchema } from "./schemas/project.ts";

const issuesOf = (mutate: (raw: ReturnType<typeof fixtureContent>) => void) => {
  const raw = fixtureContent();
  mutate(raw);
  try {
    validateContent(raw);
  } catch (error) {
    if (error instanceof ContentError) return error.issues.join("\n");
    throw error;
  }
  return "";
};

const projectData = (raw: ReturnType<typeof fixtureContent>, index: number) =>
  raw.projects[index]?.data as Record<string, unknown>;

describe("validateTrack", () => {
  const track = {
    id: "system-engineer",
    headline: "소개",
    desiredRole: "직무",
    environment: { project: "alpha", figure: "그림", specs: [{ label: "서버", value: "1대" }] },
    results: [],
    deployment: { figure: "그림", steps: [{ title: "빌드", detail: "설명" }] },
    incidents: [],
    safeguards: [],
    techGroups: ["backend"],
    projects: [{ id: "alpha", summary: "담당" }],
  };

  it("정상 데이터를 돌려준다", () => {
    expect(validateTrack("system-engineer", track).id).toBe("system-engineer");
  });

  it("파일명과 다른 id, 다른 화면이 쓰는 주소, 조건 없는 수치를 거부한다", () => {
    expect(() => validateTrack("other", track)).toThrow(/파일명과 다릅니다/);
    expect(() => validateTrack("pdf", { ...track, id: "pdf" })).toThrow(/Reserved/);
    expect(() => validateTrack("system-engineer", { ...track, results: [{ metric: "시간", before: null, after: "1초" }] })).toThrow(/condition/);
  });
});

describe("validateApplication", () => {
  const application = {
    id: "se-7k2m",
    base: "system-engineer",
    headline: "소개",
    desiredRole: "직무",
    techGroups: [],
    projects: [{ id: "alpha", summary: null }],
  };
  const check = (file: string, change: object) => validateApplication(file, { ...application, ...change }, ["system-engineer"]);

  it("직무별 화면이나 메인 화면을 기준으로 쓴다", () => {
    expect(check("se-7k2m", {}).base).toBe("system-engineer");
    expect(check("se-7k2m", { base: null }).base).toBeNull();
  });

  it("다른 화면이 쓰는 주소, 없는 기준 화면, 정의하지 않은 필드를 거부한다", () => {
    expect(() => check("projects", { id: "projects" })).toThrow(/Reserved/);
    expect(() => check("system-engineer", { id: "system-engineer" })).toThrow(/직무별 화면이 쓰는 주소/);
    expect(() => check("se-7k2m", { base: "designer" })).toThrow(/없는 기준 화면/);
    // 업체 이름 같은 비공개 정보가 공개 저장소에 저장되지 않게 한다
    expect(() => check("se-7k2m", { company: "업체" })).toThrow(/company/);
  });
});

describe("validateContent", () => {
  it("정상 콘텐츠를 order 순으로 돌려준다", () => {
    const content = validateContent(fixtureContent());
    expect(content.projects.map((p) => p.id)).toEqual(["alpha", "beta", "gamma"]);
  });

  it("파일명과 id가 다르면 거부한다", () => {
    expect(issuesOf((raw) => Object.assign(raw.projects[0] ?? {}, { file: "other" }))).toMatch(/파일명과 다릅니다/);
  });

  it("order가 겹치거나 비면 거부한다", () => {
    expect(issuesOf((raw) => Object.assign(projectData(raw, 2), { order: 5 }))).toMatch(/빈틈없이/);
    expect(issuesOf((raw) => Object.assign(projectData(raw, 2), { order: 1 }))).toMatch(/빈틈없이/);
  });

  it("없는 카테고리·기술 참조를 거부한다", () => {
    expect(issuesOf((raw) => Object.assign(projectData(raw, 0), { categories: ["nope"] }))).toMatch(/없는 카테고리/);
    expect(issuesOf((raw) => Object.assign(projectData(raw, 0), { techStack: ["nope"] }))).toMatch(/없는 기술/);
  });

  it("오류를 한 번에 모아서 보여 준다", () => {
    const issues = issuesOf((raw) => {
      Object.assign(projectData(raw, 0), { techStack: ["nope"] });
      Object.assign(projectData(raw, 1), { title: "   " });
    });
    expect(issues.split("\n").length).toBeGreaterThanOrEqual(2);
  });
});

describe("projectSchema", () => {
  const base = () => projectData(fixtureContent(), 0);

  it("개인 프로젝트에 teamSize가 있으면 거부한다", () => {
    expect(projectSchema.safeParse({ ...base(), teamSize: 3 }).success).toBe(false);
  });

  it("종료 월이 시작 월보다 빠르면 거부한다", () => {
    expect(projectSchema.safeParse({ ...base(), period: { start: "2026-05", end: "2026-01" } }).success).toBe(false);
  });

  it("HTTPS가 아닌 링크를 거부한다", () => {
    const links = { notion: null, github: "http://github.com/x", demo: null, video: null, extra: [] };
    expect(projectSchema.safeParse({ ...base(), links }).success).toBe(false);
  });

  it("강조 노드는 최대 하나", () => {
    const node = { label: "A", sub: null, emphasis: true };
    expect(projectSchema.safeParse({ ...base(), diagram: { nodes: [node, node] } }).success).toBe(false);
  });

  it("잘못된 id 형식을 거부한다", () => {
    expect(projectSchema.safeParse({ ...base(), id: "Bad--id" }).success).toBe(false);
  });
});

describe("계산 값", () => {
  const content = validateContent(fixtureContent());
  const labels = new Map(content.techStack.items.map((t) => [t.id, t.label]));

  it("기술별 사용 프로젝트", () => {
    expect(projectsByTech(content.projects).get("fastapi")?.map((p) => p.id)).toEqual(["alpha", "beta"]);
  });

  it("필터 순서는 기술 분야 → 카테고리 → 유형 → 상태, 쓰인 값만", () => {
    const facets = buildFacets(content.projects, content.categories, content.techStack);
    expect(facets.map((f) => f.label)).toEqual(["기술 분야", "카테고리", "유형", "상태"]);
    expect(facets[0]?.options.map((o) => o.id)).toEqual(["backend", "data"]);
    expect(facets[1]?.options.map((o) => o.id)).toEqual(["side", "contest"]);
  });

  it("기술 분야를 고르면 바로 뒤에 그 분야의 세부 기술 행이 온다", () => {
    const facets = buildFacets(content.projects, content.categories, content.techStack, "backend");
    expect(facets.map((f) => f.label).slice(0, 2)).toEqual(["기술 분야", "백엔드 기술"]);
    expect(facets[1]?.options.map((o) => o.id)).toEqual(["fastapi"]);
  });

  it("기술 분야 조건은 그 분야의 기술을 하나라도 쓴 프로젝트를 남긴다", () => {
    const groupOf = techGroupOf(content.techStack);
    const backend = content.projects.filter((p) => p.techStack.some((id) => groupOf.get(id) === "backend"));
    expect(chipCount(content.projects, {}, "", labels, "group", "backend", groupOf)).toBe(backend.length);
  });

  it("기술 분야 칩의 수는 고른 세부 기술을 빼고 센다(분야를 바꾸면 세부 기술이 풀리므로)", () => {
    const groupOf = techGroupOf(content.techStack);
    const picked = { group: "data", tech: "postgresql" };
    expect(chipCount(content.projects, picked, "", labels, "group", "backend", groupOf)).toBe(
      chipCount(content.projects, {}, "", labels, "group", "backend", groupOf),
    );
  });

  it("모든 프로젝트가 같은 값 하나뿐인 조건은 거르는 효과가 없어 빠진다", () => {
    const team = content.projects.filter((p) => p.type === "team");
    const labelsOf = (projects: typeof content.projects) => buildFacets(projects, content.categories, content.techStack).map((f) => f.label);
    expect(team.length).toBeGreaterThan(0);
    expect(labelsOf(team)).not.toContain("유형");
    expect(labelsOf(content.projects)).toContain("유형");
  });

  it("칩의 수는 다른 조건을 유지한 채 계산한다", () => {
    const picked = { type: "team" };
    expect(chipCount(content.projects, picked, "", labels, "tech", "fastapi")).toBe(1);
    expect(chipCount(content.projects, picked, "", labels, "type", "personal")).toBe(1);
    expect(content.projects.filter((p) => matchesPicked(p, { type: "team", status: "done" }))).toHaveLength(1);
  });

  it("검색어는 기술 이름에도 걸린다", () => {
    expect(chipCount(content.projects, {}, "postgres", labels, "type", "team")).toBe(1);
  });

  it("유형 표기", () => {
    expect(typeLabel({ type: "team", teamSize: 4 })).toBe("팀 4명");
    expect(typeLabel({ type: "personal", teamSize: null })).toBe("개인");
  });
});

describe("대표 프로젝트와 상세 필드 (DD-018)", () => {
  it("조건이 없으면 대표 프로젝트(최대 3)를 맨 앞에, 조건이 있으면 order 순", () => {
    const raw = fixtureContent();
    for (const id of [1, 2]) Object.assign(projectData(raw, id), { featured: true });
    const projects = validateContent(raw).projects;
    expect(displayOrder(projects, false).map((x) => `${x.project.id}:${x.featured}`)).toEqual(["beta:true", "gamma:true", "alpha:false"]);
    expect(displayOrder(projects, true).map((x) => x.project.id)).toEqual(["alpha", "beta", "gamma"]);
  });

  it("측정 결과는 조건이 없으면 거부한다", () => {
    const base = projectData(fixtureContent(), 0);
    const result = { metric: "응답 시간", before: "1.2s", after: "200ms", condition: "로컬, 동시 사용자 10명, k6 1분" };
    expect(projectSchema.safeParse({ ...base, results: [result] }).success).toBe(true);
    expect(projectSchema.safeParse({ ...base, results: [{ ...result, condition: "" }] }).success).toBe(false);
  });

  it("한 줄 소개는 40자, 사용 흐름과 핵심 용어는 5개까지", () => {
    const base = projectData(fixtureContent(), 0);
    const term = { term: "회차", meaning: "검토 한 차례" };
    expect(projectSchema.safeParse({ ...base, description: "가".repeat(40), flow: Array(5).fill("나".repeat(100)), glossary: Array(5).fill(term) }).success).toBe(true);
    expect(projectSchema.safeParse({ ...base, description: "가".repeat(41) }).success).toBe(false);
    expect(projectSchema.safeParse({ ...base, flow: Array(6).fill("나") }).success).toBe(false);
    expect(projectSchema.safeParse({ ...base, flow: ["나".repeat(101)] }).success).toBe(false);
    expect(projectSchema.safeParse({ ...base, glossary: Array(6).fill(term) }).success).toBe(false);
  });

  it("기술적 의사결정은 이유가 필수", () => {
    const base = projectData(fixtureContent(), 0);
    const decision = { choice: "PostgreSQL", alternatives: ["MongoDB"], reason: "관계형 조회가 많다", evidence: null };
    expect(projectSchema.safeParse({ ...base, decisions: [decision] }).success).toBe(true);
    expect(projectSchema.safeParse({ ...base, decisions: [{ ...decision, reason: " " }] }).success).toBe(false);
  });
});

describe("상세 섹션과 함께 사용한 기술 (DD-022)", () => {
  const base = () => projectData(fixtureContent(), 0);

  it("함께 사용한 기술도 없는 기술 참조를 거부하고, 내 기술과 겹치면 거부한다", () => {
    expect(issuesOf((raw) => Object.assign(projectData(raw, 0), { projectTech: ["nope"] }))).toMatch(/없는 기술/);
    expect(projectSchema.safeParse({ ...base(), projectTech: ["java"] }).success).toBe(true);
    expect(projectSchema.safeParse({ ...base(), projectTech: ["fastapi"] }).success).toBe(false);
  });

  it("섹션은 내용이 있고 꺼져 있지 않을 때만 보인다", () => {
    const p = projectSchema.parse({
      ...base(),
      highlights: ["API 설계"],
      verification: ["단위 테스트"],
      retrospective: { keep: [], problem: ["일정"], try: [] },
      hiddenSections: ["verification", "problems"],
    });
    expect([...visibleSections(p)]).toEqual(["highlights", "retrospective"]);
    const states = Object.fromEntries(sectionStates(p).map((s) => [s.key, s.state]));
    expect(states).toMatchObject({ highlights: "shown", verification: "hidden", problems: "empty" });
  });

  it("없는 섹션 이름은 거부한다", () => {
    expect(projectSchema.safeParse({ ...base(), hiddenSections: ["nope"] }).success).toBe(false);
  });

  it("트러블슈팅의 결과 수치도 측정 조건이 필수", () => {
    const item = { title: "느린 수집", symptom: "10초", cause: "목록 전체 조회", solution: "번호로 조회", evidence: null };
    const result = { metric: "수집 시간", before: "10.2초", after: "1.9초", condition: "" };
    expect(projectSchema.safeParse({ ...base(), troubleshooting: [{ ...item, result: null }] }).success).toBe(true);
    expect(projectSchema.safeParse({ ...base(), troubleshooting: [{ ...item, result }] }).success).toBe(false);
  });

  it("참조하는 이미지를 모두 모은다", () => {
    const p = projectSchema.parse({
      ...base(),
      image: "/images/projects/a.png",
      features: [{ title: "목록", description: "설명", image: "/images/projects/b.png", evidence: null }],
      figures: [
        { title: "ERD", description: null, image: "/images/projects/c.png" },
        { title: "중복", description: null, image: "/images/projects/a.png" },
      ],
    });
    expect(projectImages(p)).toEqual(["/images/projects/a.png", "/images/projects/b.png", "/images/projects/c.png"]);
  });
});

describe("위험한 링크 (TESTING 2.4)", () => {
  // 링크는 화면에서 <a href>가 된다. https만 받아 스크립트 실행·평문 전송 링크를 저장 단계에서 막는다
  it.each([
    "javascript:alert(1)",
    "JavaScript:alert(1)",
    " javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:msgbox(1)",
    "http://example.com",
    "//example.com",
    "/relative",
  ])("%s 거부", (value) => {
    expect(urlSchema.safeParse(value).success).toBe(false);
  });

  it("https는 통과", () => {
    expect(urlSchema.safeParse("https://github.com/example").success).toBe(true);
  });
});

describe("홈 섹션 목록 (DD-021)", () => {
  const ok = (sections: unknown[]) => sectionListSchema.safeParse({ sections }).success;
  const tech = { id: "stack", type: "tech", title: "기술", visible: true };

  it("fixture 콘텐츠는 통과하고, 배열 순서를 그대로 지킨다", () => {
    const content = validateContent(fixtureContent());
    expect(content.sections.sections.map((s) => s.id)).toEqual(["stack", "projects", "contact"]);
  });

  it("하나만 둘 수 있는 종류는 두 번 넣을 수 없다", () => {
    expect(ok([tech])).toBe(true);
    expect(ok([tech, { ...tech, id: "stack-2" }])).toBe(false);
  });

  it("ID 중복과 예약된 ID(top)는 거부", () => {
    expect(ok([tech, { id: "stack", type: "text", title: "글", visible: true, paragraphs: ["a"] }])).toBe(false);
    expect(ok([{ ...tech, id: "top" }])).toBe(false);
  });

  it("여러 개 만들 수 있는 종류는 여러 번 넣을 수 있다", () => {
    const timeline = (id: string) => ({ id, type: "timeline", title: id, visible: true, items: [] });
    expect(ok([timeline("awards"), timeline("activities")])).toBe(true);
  });

  it("텍스트 섹션은 문단이 하나 이상, 링크 섹션은 https만", () => {
    expect(ok([{ id: "about", type: "text", title: "소개", visible: true, paragraphs: [] }])).toBe(false);
    const links = (url: string) => [{ id: "talks", type: "links", title: "발표", visible: true, items: [{ title: "a", url, description: null }] }];
    expect(ok(links("https://example.com"))).toBe(true);
    expect(ok(links("javascript:alert(1)"))).toBe(false);
  });

  it("프로필 섹션은 하나만, 항목명 20자·내용 100자까지", () => {
    const profile = (label: string, value: string) => ({ id: "profile", type: "profile", title: "프로필", visible: true, items: [{ label, value }] });
    expect(ok([profile("학력", "컴퓨터공학 전공")])).toBe(true);
    expect(ok([profile("학력", "a"), { ...profile("학력", "a"), id: "profile-2" }])).toBe(false);
    expect(ok([profile("가".repeat(21), "a")])).toBe(false);
    expect(ok([profile("학력", "가".repeat(101))])).toBe(false);
  });

  it("모르는 종류와 종류에 없는 필드는 거부", () => {
    expect(ok([{ ...tech, type: "gallery" }])).toBe(false);
    expect(ok([{ ...tech, items: [] }])).toBe(false);
  });
});
