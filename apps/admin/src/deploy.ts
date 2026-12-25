/**
 * 저장한 커밋의 공개 사이트 배포 단계 (ARCHITECTURE 9). 공개 저장소라 GitHub Actions 기록을 로그인 없이 읽는다.
 * 완료 판정은 여기가 아니라 실제 사이트의 version.json(api.ts deployedCommit)이 한다.
 */
const WORKFLOW = "https://api.github.com/repos/qbuzxj370-crypto/portfolio/actions";

/**
 * 화면에 보이는 단계 (2026-12-25 최근 배포 8건 실측). end는 저장부터 그 단계가 끝날 때까지 보통 걸리는 초.
 * quiet는 그 단계가 이보다 빨리 끝난 적이 없는 초(최솟값: 대기 6, 빌드 26, PDF 27, 배포 15). 그동안은 조회하지 않는다
 */
export const STAGES = [
  { label: "대기", end: 8, quiet: 6 },
  { label: "빌드", end: 38, quiet: 25 },
  { label: "PDF 생성", end: 74, quiet: 25 },
  { label: "배포", end: 90, quiet: 15 },
] as const;
export const USUAL_SECONDS = STAGES[STAGES.length - 1]?.end ?? 0;

/** deploy-web.yml의 작업·단계 이름. 어긋나면 deploy.test.ts가 실패한다 */
export const BUILD_JOB = "build";
export const DEPLOY_JOB = "deploy";
export const PDF_STEP = "Install Chromium";

interface Progress {
  status: string;
  conclusion: string | null;
}
export interface Job extends Progress {
  name: string;
  steps?: (Progress & { name: string })[];
}
export type DeployStage = { stage: number } | { stopped: "failure" | "cancelled" };

const stopped = ({ conclusion }: Progress): DeployStage | null =>
  !conclusion || conclusion === "success" ? null : { stopped: conclusion === "cancelled" ? "cancelled" : "failure" };

export function stageOf(jobs: Job[]): DeployStage {
  const stop = jobs.map(stopped).find(Boolean);
  if (stop) return stop;
  const build = jobs.find((job) => job.name === BUILD_JOB);
  if (build?.status === "completed") return { stage: 3 };
  const pdf = build?.steps?.find((step) => step.name === PDF_STEP);
  if (pdf && (pdf.status === "in_progress" || pdf.status === "completed")) return { stage: 2 };
  return { stage: build?.status === "in_progress" ? 1 : 0 };
}

export interface Run {
  id: number;
  url: string;
}
/** run은 시작한 배포 실행. "limited"는 조회 한도(로그인 없이 시간당 60번)를 넘은 것이다 */
export type DeployReading = { run: Run | null; at: DeployStage } | "limited" | null;

/** 한 번에 요청 하나만 보낸다: 실행이 시작되기 전에는 실행 목록, 시작한 뒤에는 그 실행의 작업. 일시적인 실패는 null */
export async function readDeploy(commit: string, run: Run | null): Promise<DeployReading> {
  try {
    const path = run ? `runs/${run.id}/jobs` : `workflows/deploy-web.yml/runs?head_sha=${commit}&per_page=1`;
    const res = await fetch(`${WORKFLOW}/${path}`, { cache: "no-store" });
    if (res.status === 403 || res.status === 429) return "limited";
    if (!res.ok) return null;
    const body = (await res.json()) as { jobs?: Job[]; workflow_runs?: (Progress & { id: number; html_url: string })[] };
    if (run) return { run, at: stageOf(body.jobs ?? []) };
    const found = body.workflow_runs?.[0];
    if (!found) return { run: null, at: { stage: 0 } };
    // 대기열에서 취소된 실행은 작업 기록이 없어 여기서 끝난 것을 안다
    const at = stopped(found) ?? { stage: found.status === "in_progress" ? 1 : 0 };
    return { run: found.status === "in_progress" || "stopped" in at ? { id: found.id, url: found.html_url } : null, at };
  } catch {
    return null;
  }
}

/**
 * 다음 단계 조회까지 기다릴 초. 로그인 없는 조회는 시간당 60번이라 단계가 바뀔 수 있을 때만 묻는다.
 * 새 단계에 들어가면 quiet만큼 쉬고, 그 뒤로는 10초마다, 평소보다 오래 걸리면 30초마다 묻는다
 */
export function readDelay(stage: number, entered: boolean, elapsed: number): number {
  if (entered) return STAGES[stage]?.quiet ?? 10;
  return elapsed > USUAL_SECONDS * 1.5 ? 30 : 10;
}

/**
 * 막대 위치(0~1). 단계가 확인되면 그 단계 구간 안에서만 움직이고, 다음 단계가 확인되기 전에는 넘어가지 않는다.
 * 단계를 읽지 못하면(live가 false) 마지막으로 확인한 단계부터 보통 걸리는 시간으로 예상한다
 */
export function progressOf(stage: number, live: boolean, inStage: number, elapsed: number): number {
  const start = STAGES[stage - 1]?.end ?? 0;
  const end = live ? (STAGES[stage]?.end ?? USUAL_SECONDS) : USUAL_SECONDS;
  const moved = live ? inStage : elapsed - start;
  return (start + Math.min(Math.max(moved, 0), (end - start) * 0.95)) / USUAL_SECONDS;
}

export const formatSeconds = (seconds: number) => {
  const minutes = Math.floor(seconds / 60);
  return minutes ? `${minutes}분 ${seconds % 60}초` : `${seconds}초`;
};
