/**
 * 프로젝트 편집 폼의 입력 상태. 입력 칸은 문자열을 다루므로 저장 형식(ProjectCreate)과 따로 둔다.
 * - 비운 칸은 null
 * - 여러 줄 칸(역할, 담당 업무, 검토한 대안)은 한 줄에 하나
 * - 섹션 표시 여부는 꺼 둔 섹션 목록(hiddenSections)으로 저장한다 (DD-022)
 */
import type { DiagramNode, Project, ProjectCreate, ProjectSectionKey } from "@portfolio/shared";

export interface DecisionDraft {
  choice: string;
  alternatives: string;
  reason: string;
  evidence: string;
}

export interface ResultDraft {
  metric: string;
  before: string;
  after: string;
  condition: string;
}

export interface ProblemDraft {
  title: string;
  detail: string;
}

export interface FeatureDraft {
  title: string;
  description: string;
  image: string | null;
  evidence: string;
}

export interface FigureDraft {
  title: string;
  description: string;
  image: string | null;
}

/** 트러블슈팅. 결과 칸(지표·전·후·조건)을 모두 비우면 결과 없음(null) */
export interface TroubleshootingDraft {
  title: string;
  symptom: string;
  cause: string;
  solution: string;
  evidence: string;
  metric: string;
  before: string;
  after: string;
  condition: string;
}

export interface TermDraft {
  term: string;
  meaning: string;
}

export interface AiUsageDraft {
  tool: string;
  usage: string;
  verification: string;
}

export interface LinkDraft {
  label: string;
  url: string;
}

export type AvailabilityState = "" | "live" | "offline" | "archived";

export interface NodeDraft {
  label: string;
  sub: string;
  emphasis: boolean;
}

export interface Draft {
  id: string;
  title: string;
  description: string;
  flow: string;
  glossary: TermDraft[];
  start: string;
  end: string;
  type: "personal" | "team";
  teamSize: string;
  categories: string[];
  role: string;
  techStack: string[];
  projectTech: string[];
  availability: AvailabilityState;
  availabilityNote: string;
  problems: ProblemDraft[];
  features: FeatureDraft[];
  highlights: string;
  figures: FigureDraft[];
  decisions: DecisionDraft[];
  troubleshooting: TroubleshootingDraft[];
  results: ResultDraft[];
  verification: string;
  collaboration: string;
  keep: string;
  problem: string;
  try: string;
  aiUsage: AiUsageDraft[];
  recognition: string;
  hiddenSections: ProjectSectionKey[];
  notion: string;
  github: string;
  demo: string;
  video: string;
  extraLinks: LinkDraft[];
  image: string | null;
  nodes: NodeDraft[];
  visible: boolean;
  featured: boolean;
}

export const emptyDraft = (): Draft => ({
  id: "",
  title: "",
  description: "",
  flow: "",
  glossary: [],
  start: "",
  end: "",
  type: "personal",
  teamSize: "",
  categories: [],
  role: "",
  techStack: [],
  projectTech: [],
  availability: "",
  availabilityNote: "",
  problems: [],
  features: [],
  highlights: "",
  figures: [],
  decisions: [],
  troubleshooting: [],
  results: [],
  verification: "",
  collaboration: "",
  keep: "",
  problem: "",
  try: "",
  aiUsage: [],
  recognition: "",
  hiddenSections: [],
  notion: "",
  github: "",
  demo: "",
  video: "",
  extraLinks: [],
  image: null,
  nodes: [],
  visible: true,
  featured: false,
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
    flow: project.flow.join("\n"),
    glossary: project.glossary,
    start: project.period.start,
    end: project.period.end ?? "",
    type: project.type,
    teamSize: project.teamSize === null ? "" : String(project.teamSize),
    categories: project.categories,
    role: project.role.join("\n"),
    techStack: project.techStack,
    projectTech: project.projectTech,
    availability: project.availability?.state ?? "",
    availabilityNote: project.availability?.note ?? "",
    problems: project.problems,
    features: project.features.map((f) => ({ ...f, evidence: f.evidence ?? "" })),
    highlights: project.highlights.join("\n"),
    figures: project.figures.map((f) => ({ ...f, description: f.description ?? "" })),
    decisions: project.decisions.map((d) => ({ choice: d.choice, alternatives: d.alternatives.join("\n"), reason: d.reason, evidence: d.evidence ?? "" })),
    troubleshooting: project.troubleshooting.map((t) => ({
      title: t.title,
      symptom: t.symptom,
      cause: t.cause,
      solution: t.solution,
      evidence: t.evidence ?? "",
      metric: t.result?.metric ?? "",
      before: t.result?.before ?? "",
      after: t.result?.after ?? "",
      condition: t.result?.condition ?? "",
    })),
    results: project.results.map((r) => ({ metric: r.metric, before: r.before ?? "", after: r.after, condition: r.condition })),
    verification: project.verification.join("\n"),
    collaboration: project.collaboration.join("\n"),
    keep: project.retrospective.keep.join("\n"),
    problem: project.retrospective.problem.join("\n"),
    try: project.retrospective.try.join("\n"),
    aiUsage: project.aiUsage,
    recognition: project.recognition.join("\n"),
    hiddenSections: project.hiddenSections,
    notion: project.links.notion ?? "",
    github: project.links.github ?? "",
    demo: project.links.demo ?? "",
    video: project.links.video ?? "",
    extraLinks: project.links.extra,
    image: project.image,
    nodes: (project.diagram?.nodes ?? []).map((n) => ({ label: n.label, sub: n.sub ?? "", emphasis: n.emphasis })),
    visible: project.visible,
    featured: project.featured,
  };
}

/**
 * 저장 형식으로 바꾼다. 검증은 하지 않는다(공유 스키마가 한다).
 * 개인 프로젝트의 팀 인원은 버린다: 유형을 바꿨다가 되돌려도 남은 값 때문에 막히지 않게.
 */
export function fromDraft(draft: Draft): ProjectCreate {
  const nodes: DiagramNode[] = draft.nodes.map((n) => ({ label: n.label.trim(), sub: orNull(n.sub), emphasis: n.emphasis }));
  return {
    id: draft.id.trim(),
    title: draft.title.trim(),
    description: draft.description.trim(),
    flow: lines(draft.flow),
    glossary: draft.glossary.map((t) => ({ term: t.term.trim(), meaning: t.meaning.trim() })),
    period: { start: draft.start, end: orNull(draft.end) },
    type: draft.type,
    teamSize: draft.type === "team" && draft.teamSize.trim() !== "" ? Number(draft.teamSize) : null,
    categories: draft.categories,
    role: lines(draft.role),
    techStack: draft.techStack,
    projectTech: draft.projectTech,
    availability: draft.availability === "" ? null : { state: draft.availability, note: orNull(draft.availabilityNote) },
    problems: draft.problems.map((x) => ({ title: x.title.trim(), detail: x.detail.trim() })),
    features: draft.features.map((f) => ({ title: f.title.trim(), description: f.description.trim(), image: f.image, evidence: orNull(f.evidence) })),
    highlights: lines(draft.highlights),
    // 설계 문서는 이미지가 필수다. 비어 있으면 빈 문자열로 보내 스키마가 그 칸의 오류로 알린다
    figures: draft.figures.map((f) => ({ title: f.title.trim(), description: orNull(f.description), image: f.image ?? "" })),
    decisions: draft.decisions.map((d) => ({ choice: d.choice.trim(), alternatives: lines(d.alternatives), reason: d.reason.trim(), evidence: orNull(d.evidence) })),
    troubleshooting: draft.troubleshooting.map((t) => ({
      title: t.title.trim(),
      symptom: t.symptom.trim(),
      cause: t.cause.trim(),
      solution: t.solution.trim(),
      result: [t.metric, t.before, t.after, t.condition].every((v) => v.trim() === "")
        ? null
        : { metric: t.metric.trim(), before: orNull(t.before), after: t.after.trim(), condition: t.condition.trim() },
      evidence: orNull(t.evidence),
    })),
    results: draft.results.map((r) => ({ metric: r.metric.trim(), before: orNull(r.before), after: r.after.trim(), condition: r.condition.trim() })),
    verification: lines(draft.verification),
    collaboration: lines(draft.collaboration),
    retrospective: { keep: lines(draft.keep), problem: lines(draft.problem), try: lines(draft.try) },
    aiUsage: draft.aiUsage.map((a) => ({ tool: a.tool.trim(), usage: a.usage.trim(), verification: a.verification.trim() })),
    recognition: lines(draft.recognition),
    hiddenSections: draft.hiddenSections,
    links: {
      notion: orNull(draft.notion),
      github: orNull(draft.github),
      demo: orNull(draft.demo),
      video: orNull(draft.video),
      extra: draft.extraLinks.map((l) => ({ label: l.label.trim(), url: l.url.trim() })),
    },
    image: draft.image,
    diagram: nodes.length === 0 ? null : { nodes },
    visible: draft.visible,
    featured: draft.featured,
  };
}

/** 저장할 때 바뀐 것이 있는지. 저장 형식으로 비교해 공백·빈 줄 차이는 무시한다 */
export const sameDraft = (a: Draft, b: Draft) => JSON.stringify(fromDraft(a)) === JSON.stringify(fromDraft(b));
