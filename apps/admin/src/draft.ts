/**
 * 프로젝트 편집 폼의 입력 상태. 입력 칸은 문자열을 다루므로 저장 형식(ProjectCreate)과 따로 둔다.
 * - 비운 칸은 null
 * - 여러 줄 칸(역할, 내가 맡은 일, 검토한 대안)은 한 줄에 하나
 * - 아직 편집 칸이 없는 상세 필드(DD-022)는 detail에 그대로 실어 저장할 때 잃지 않게 한다
 */
import type { DiagramNode, Project, ProjectCreate } from "@portfolio/shared";

export interface DecisionDraft {
  choice: string;
  alternatives: string;
  reason: string;
  evidence: string;
}

/** 편집 칸이 아직 없는 상세 필드. 불러온 값을 그대로 돌려준다 */
export type DetailFields = Pick<
  ProjectCreate,
  | "projectTech"
  | "availability"
  | "problems"
  | "features"
  | "figures"
  | "troubleshooting"
  | "verification"
  | "collaboration"
  | "retrospective"
  | "aiUsage"
  | "recognition"
  | "hiddenSections"
> & { video: string | null; extraLinks: ProjectCreate["links"]["extra"] };

const emptyDetail = (): DetailFields => ({
  projectTech: [],
  availability: null,
  problems: [],
  features: [],
  figures: [],
  troubleshooting: [],
  verification: [],
  collaboration: [],
  retrospective: { keep: [], problem: [], try: [] },
  aiUsage: [],
  recognition: [],
  hiddenSections: [],
  video: null,
  extraLinks: [],
});

export interface ResultDraft {
  metric: string;
  before: string;
  after: string;
  condition: string;
}

export interface NodeDraft {
  label: string;
  sub: string;
  emphasis: boolean;
}

export interface Draft {
  id: string;
  title: string;
  description: string;
  start: string;
  end: string;
  type: "personal" | "team";
  teamSize: string;
  categories: string[];
  role: string;
  techStack: string[];
  highlights: string;
  decisions: DecisionDraft[];
  results: ResultDraft[];
  notion: string;
  github: string;
  demo: string;
  image: string | null;
  nodes: NodeDraft[];
  featured: boolean;
  detail: DetailFields;
}

export const emptyDraft = (): Draft => ({
  id: "",
  title: "",
  description: "",
  start: "",
  end: "",
  type: "personal",
  teamSize: "",
  categories: [],
  role: "",
  techStack: [],
  highlights: "",
  decisions: [],
  results: [],
  notion: "",
  github: "",
  demo: "",
  image: null,
  nodes: [],
  featured: false,
  detail: emptyDetail(),
});

const lines = (value: string) =>
  value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
const orNull = (value: string) => (value.trim() === "" ? null : value.trim());

export function toDraft(project: Project): Draft {
  return {
    id: project.id,
    title: project.title,
    description: project.description,
    start: project.period.start,
    end: project.period.end ?? "",
    type: project.type,
    teamSize: project.teamSize === null ? "" : String(project.teamSize),
    categories: project.categories,
    role: project.role.join("\n"),
    techStack: project.techStack,
    highlights: project.highlights.join("\n"),
    decisions: project.decisions.map((d) => ({ choice: d.choice, alternatives: d.alternatives.join("\n"), reason: d.reason, evidence: d.evidence ?? "" })),
    results: project.results.map((r) => ({ metric: r.metric, before: r.before ?? "", after: r.after, condition: r.condition })),
    notion: project.links.notion ?? "",
    github: project.links.github ?? "",
    demo: project.links.demo ?? "",
    image: project.image,
    nodes: (project.diagram?.nodes ?? []).map((n) => ({ label: n.label, sub: n.sub ?? "", emphasis: n.emphasis })),
    featured: project.featured,
    detail: {
      projectTech: project.projectTech,
      availability: project.availability,
      problems: project.problems,
      features: project.features,
      figures: project.figures,
      troubleshooting: project.troubleshooting,
      verification: project.verification,
      collaboration: project.collaboration,
      retrospective: project.retrospective,
      aiUsage: project.aiUsage,
      recognition: project.recognition,
      hiddenSections: project.hiddenSections,
      video: project.links.video,
      extraLinks: project.links.extra,
    },
  };
}

/**
 * 저장 형식으로 바꾼다. 검증은 하지 않는다(공유 스키마가 한다).
 * 개인 프로젝트의 팀 인원은 버린다: 유형을 바꿨다가 되돌려도 남은 값 때문에 막히지 않게.
 */
export function fromDraft(draft: Draft): ProjectCreate {
  const { video, extraLinks, ...detail } = draft.detail;
  const nodes: DiagramNode[] = draft.nodes.map((n) => ({ label: n.label.trim(), sub: orNull(n.sub), emphasis: n.emphasis }));
  return {
    id: draft.id.trim(),
    title: draft.title.trim(),
    description: draft.description.trim(),
    period: { start: draft.start, end: orNull(draft.end) },
    type: draft.type,
    teamSize: draft.type === "team" && draft.teamSize.trim() !== "" ? Number(draft.teamSize) : null,
    categories: draft.categories,
    role: lines(draft.role),
    techStack: draft.techStack,
    ...detail,
    highlights: lines(draft.highlights),
    decisions: draft.decisions.map((d) => ({ choice: d.choice.trim(), alternatives: lines(d.alternatives), reason: d.reason.trim(), evidence: orNull(d.evidence) })),
    results: draft.results.map((r) => ({ metric: r.metric.trim(), before: orNull(r.before), after: r.after.trim(), condition: r.condition.trim() })),
    links: { notion: orNull(draft.notion), github: orNull(draft.github), demo: orNull(draft.demo), video, extra: extraLinks },
    image: draft.image,
    diagram: nodes.length === 0 ? null : { nodes },
    featured: draft.featured,
  };
}

/** 저장할 때 바뀐 것이 있는지. 저장 형식으로 비교해 공백·빈 줄 차이는 무시한다 */
export const sameDraft = (a: Draft, b: Draft) => JSON.stringify(fromDraft(a)) === JSON.stringify(fromDraft(b));
