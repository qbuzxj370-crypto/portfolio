import { type Project, PROJECT_SECTIONS, projectSchema } from "@portfolio/shared";
import { renderToString } from "react-dom/server";
import { createRoutesStub, MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { ProjectCard } from "./components/ProjectCard";
import Home from "./routes/home";
import ProjectDetail from "./routes/project";
import TrackHome from "./routes/track";

/**
 * 관리자 입력이 Worker 검증(스키마)을 통과해도 공개 화면에서 HTML로 해석되지 않는지 (TESTING 2.4, DD-020).
 * 스키마는 글자 내용을 막지 않는다. 막는 것은 React의 이스케이프이고, 그걸 렌더링 결과로 확인한다.
 */
const PAYLOADS = ["<script>alert(1)</script>", "<img src=x onerror=alert(1)>", '"><svg onload=alert(1)>'];
const evil = PAYLOADS.join(" ");

const project: Project = projectSchema.parse({
  id: "evil",
  title: evil,
  description: PAYLOADS[1],
  flow: [evil.slice(0, 100)],
  glossary: [{ term: evil.slice(0, 20), meaning: evil.slice(0, 100) }],
  period: { start: "2026-01", end: null },
  type: "team",
  teamSize: 3,
  categories: ["side"],
  role: [evil],
  techStack: ["fastapi"],
  projectTech: ["java"],
  availability: { state: "offline", note: evil.slice(0, 120) },
  problems: [{ title: evil.slice(0, 60), detail: evil }],
  features: [{ title: evil.slice(0, 60), description: evil, image: null, evidence: "https://github.com/example/evil?q=<script>" }],
  highlights: [evil],
  figures: [],
  decisions: [{ choice: "<script>x</script>", alternatives: [evil.slice(0, 80)], reason: evil, evidence: null }],
  troubleshooting: [
    {
      title: evil.slice(0, 80),
      symptom: evil,
      cause: evil,
      solution: evil,
      result: { metric: "<svg onload=1>", before: null, after: "<b>1</b>", condition: evil },
      evidence: null,
    },
  ],
  results: [{ metric: "<img src=x onerror=1>", before: "<b>1</b>", after: "<i>2</i>", condition: evil }],
  verification: [evil],
  collaboration: [evil],
  retrospective: { keep: [evil], problem: [evil], try: [evil] },
  aiUsage: [{ tool: evil.slice(0, 40), usage: evil, verification: evil }],
  recognition: [evil.slice(0, 120)],
  hiddenSections: [],
  links: {
    notion: null,
    github: "https://github.com/example/evil?q=<script>",
    demo: null,
    video: null,
    extra: [{ label: evil.slice(0, 30), url: "https://example.com/?q=<script>" }],
  },
  image: null,
  diagram: { nodes: [{ label: "<script>", sub: "<img src=x>", emphasis: true }, { label: "b", sub: null, emphasis: false }] },
  visible: true,
  featured: true,
  order: 1,
});

/**
 * 실제 태그나 속성 탈출로 해석될 조각. 이스케이프되면 &lt;·&quot; 로 바뀌어 나타나지 않는다
 * (글자로 남은 "onerror=" 자체는 무해하다)
 */
const dangerous = /<script|<img src=x|<svg onload|href="javascript:/i;

const render = (node: React.ReactNode) => renderToString(<MemoryRouter>{node}</MemoryRouter>);

describe("저장된 문자열은 공개 화면에서 글자로만 나온다", () => {
  it("프로젝트 카드", () => {
    const html = render(
      <ProjectCard project={project} techLabels={new Map([["fastapi", evil]])} categoryLabels={new Map([["side", evil]])} images={{}} featured />,
    );
    expect(html).not.toMatch(dangerous);
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  });

  it("홈의 섹션 종류 전부 (profile·timeline·text·links와 메뉴)", () => {
    const profile = { name: evil, headline: evil, status: evil, email: null, github: null, notion: null, resume: null, blog: null };
    const sections = {
      sections: [
        { id: "profile", type: "profile", title: "profile", visible: true, items: [{ label: "<i>l</i>", value: evil }] },
        { id: "timeline", type: "timeline", title: "<script>t</script>", visible: true, items: [{ title: evil, organization: evil, label: "<b>x</b>", period: { start: "2026-01", end: null }, description: evil }] },
        { id: "about", type: "text", title: "<img src=x>", visible: true, paragraphs: [evil] },
        { id: "links", type: "links", title: "links", visible: true, items: [{ title: evil, url: "https://example.com/?q=<script>", description: evil }] },
      ],
    };
    const loaderData = { profile, sections, menu: [{ id: "about", label: evil }], projects: [], categories: { items: [] }, techStack: { groups: [], items: [] }, icons: {}, images: {} };
    const Stub = createRoutesStub([{ id: "home", path: "/", Component: Home as never, loader: () => loaderData }]);
    const html = renderToString(<Stub initialEntries={["/"]} hydrationData={{ loaderData: { home: loaderData } }} />);
    expect(html).not.toMatch(dangerous);
    for (const text of ["&lt;script&gt;t&lt;/script&gt;", "&lt;img src=x&gt;", "&lt;b&gt;x&lt;/b&gt;", "&lt;i&gt;l&lt;/i&gt;"]) expect(html).toContain(text);
  });

  it("직무별 화면", () => {
    const profile = { name: evil, headline: evil, status: null, email: null, github: null, notion: null, resume: null, blog: null };
    const loaderData = {
      track: {
        id: "evil-track",
        headline: evil,
        desiredRole: evil,
        environment: { project: "evil", figure: evil, specs: [{ label: "<i>l</i>", value: evil }] },
        results: project.results,
        deployment: { figure: evil, steps: [{ title: "<b>s</b>", detail: evil }] },
        incidents: [{ ...project.troubleshooting[0], project: "evil" }],
        safeguards: [{ title: "<u>g</u>", detail: evil, evidence: "https://example.com/?q=<script>" }],
        techGroups: [],
        projects: [{ id: "evil", summary: "<s>p</s>" }],
      },
      content: { profile, projects: [project], images: {} },
      sections: { profile: null, tech: null, contact: null },
      menu: [{ id: "environment", label: evil }],
      figures: { environment: null, deployment: null },
    };
    const Stub = createRoutesStub([{ id: "track", path: "/", Component: TrackHome as never, loader: () => loaderData }]);
    const html = renderToString(<Stub initialEntries={["/"]} hydrationData={{ loaderData: { track: loaderData } }} />);
    expect(html).not.toMatch(dangerous);
    for (const tag of ["i&gt;l", "b&gt;s", "u&gt;g", "s&gt;p"]) expect(html).toContain(`&lt;${tag}`);
  });

  it("프로젝트 상세 (모든 섹션)", () => {
    const profile = { name: evil, headline: evil, status: null, email: null, github: null, notion: null, resume: null, blog: null };
    const loaderData = {
      project,
      next: { ...project, id: "next" },
      images: {},
      visible: PROJECT_SECTIONS.map((x) => x.key),
      profile,
      techLine: evil,
      projectTechLine: evil,
      categoryLine: evil,
      updated: "2026-12-03",
      ogImage: null,
      menu: [{ id: "projects", label: evil }],
      projectsSectionId: "projects",
      home: "/",
    };
    // 프레임워크 모드의 라우트 컴포넌트는 데이터 라우터 안에서만 그려진다. 로더 결과를 미리 채운 스텁으로 그린다
    const Stub = createRoutesStub([{ id: "detail", path: "/", Component: ProjectDetail as never, loader: () => loaderData }]);
    const html = renderToString(<Stub initialEntries={["/"]} hydrationData={{ loaderData: { detail: loaderData } }} />);
    expect(html).not.toMatch(dangerous);
    // 켜고 끌 수 있는 섹션이 모두 그려졌는지 (수상·외부 평가는 제목 아래 목록)
    const titles = PROJECT_SECTIONS.filter((x) => x.key !== "recognition").map((x) => x.label);
    for (const text of [...titles, "수상", "함께 사용한 기술", "&lt;script&gt;x&lt;/script&gt;", "&lt;b&gt;1&lt;/b&gt;"]) {
      expect(html).toContain(text);
    }
  });
});
