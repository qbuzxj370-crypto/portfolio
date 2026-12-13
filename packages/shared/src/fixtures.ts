import type { RawContent } from "./content.ts";

/** 테스트용 가상 콘텐츠. 실제 포트폴리오 내용이 아니다 */
export function fixtureContent(): RawContent {
  const project = (id: string, order: number, extra: Record<string, unknown> = {}) => ({
    id,
    title: `Project ${id}`,
    description: "설명",
    flow: [],
    glossary: [],
    period: { start: "2026-01", end: null },
    type: "personal",
    teamSize: null,
    categories: [],
    role: ["백엔드 개발"],
    techStack: [],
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
    retrospective: { keep: [], problem: [], try: [] },
    aiUsage: [],
    recognition: [],
    hiddenSections: [],
    links: { notion: null, github: null, demo: null, video: null, extra: [] },
    image: null,
    diagram: null,
    visible: true,
    featured: false,
    order,
    ...extra,
  });
  return {
    projects: [
      { file: "alpha", data: project("alpha", 1, { categories: ["side"], techStack: ["fastapi", "postgresql"] }) },
      {
        file: "beta",
        data: project("beta", 2, {
          type: "team",
          teamSize: 4,
          categories: ["contest"],
          techStack: ["fastapi"],
          period: { start: "2025-03", end: "2025-06" },
        }),
      },
      { file: "gamma", data: project("gamma", 3, { type: "team", techStack: ["postgresql"] }) },
    ],
    categories: {
      items: [
        { id: "side", label: "사이드 프로젝트", active: true, order: 1 },
        { id: "contest", label: "공모전·해커톤", active: true, order: 2 },
        { id: "course", label: "수업·교육과정", active: true, order: 3 },
      ],
    },
    techStack: {
      groups: [
        { id: "backend", label: "백엔드", order: 1 },
        { id: "data", label: "데이터", order: 2 },
      ],
      items: [
        { id: "fastapi", label: "FastAPI", icon: "fastapi", group: "backend", active: true, order: 1, summary: [] },
        { id: "java", label: "Java", icon: "openjdk", group: "backend", active: true, order: 2, summary: [] },
        { id: "postgresql", label: "PostgreSQL", icon: "postgresql", group: "data", active: true, order: 1, summary: [] },
      ],
    },
    profile: {
      name: "테스트",
      headline: "백엔드 개발자",
      status: null,
      email: null,
      github: null,
      notion: null,
      resume: null,
      blog: null,
    },
    sections: {
      sections: [
        { id: "stack", type: "tech", title: "기술", visible: true },
        { id: "projects", type: "projects", title: "프로젝트", visible: true },
        { id: "contact", type: "contact", title: "연락", visible: true },
      ],
    },
  };
}
