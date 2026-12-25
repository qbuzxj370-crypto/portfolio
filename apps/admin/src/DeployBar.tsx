import { useEffect, useState, useSyncExternalStore } from "react";
import { deployedCommit, lastSave, type Save, SITE_URL, subscribeSave } from "./api";
import { formatSeconds, progressOf, readDelay, readDeploy, type Run, STAGES, USUAL_SECONDS } from "./deploy";

/** 반영 확인(version.json) 간격. GitHub API가 아니라 조회 한도에 들지 않는다. 단계 조회는 readDelay를 따른다 */
const POLL_MS = 5_000;
// ponytail: 10분이면 대기열까지 넉넉하다. 넘기면 Actions 기록을 보라고 안내한다
const LIMIT_SECONDS = 600;
const ACTIONS_URL = "https://github.com/qbuzxj370-crypto/portfolio/actions/workflows/deploy-web.yml";

type State =
  | { kind: "running"; stage: number; since: number; live: boolean }
  | { kind: "live"; seconds: number }
  | { kind: "failure" | "cancelled" | "unknown"; url: string };

const secondsFrom = (time: number) => Math.max(0, Math.round((Date.now() - time) / 1000));

/** 저장한 뒤 공개 사이트에 반영될 때까지의 진행. 머리글에 있어 다른 화면으로 옮겨도 이어진다 */
export function DeployBar() {
  const save = useSyncExternalStore(subscribeSave, lastSave);
  // 그 사이 다시 저장하면 새 커밋을 처음부터 기다린다. 연속 저장은 대기열에서 앞 배포가 취소되고 마지막 커밋만 배포된다
  return save && <Deploy key={save.commit} save={save} />;
}

function Deploy({ save }: { save: Save }) {
  const [state, setState] = useState<State>({ kind: "running", stage: 0, since: save.at, live: true });
  const [closed, setClosed] = useState(false);
  const [, tick] = useState(0);
  const running = state.kind === "running";

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, [running]);

  useEffect(() => {
    let active = true;
    let run: Run | null = null;
    let limited = false;
    let stage = 0;
    let readAt = save.at + readDelay(0, true, 0) * 1000;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      const [deployed, reading] = await Promise.all([deployedCommit(), limited || Date.now() < readAt ? null : readDeploy(save.commit, run)]);
      if (!active) return;
      if (deployed === save.commit) return setState({ kind: "live", seconds: secondsFrom(save.at) });
      if (reading === "limited") {
        limited = true;
        setState((prev) => (prev.kind === "running" ? { ...prev, live: false } : prev));
      } else if (reading) {
        run = reading.run;
        const { at } = reading;
        if ("stopped" in at) return setState({ kind: at.stopped, url: run?.url ?? ACTIONS_URL });
        const entered = at.stage > stage;
        readAt = Date.now() + readDelay(at.stage, entered, secondsFrom(save.at)) * 1000;
        if (entered) {
          stage = at.stage;
          setState((prev) => (prev.kind === "running" ? { ...prev, stage: at.stage, since: Date.now() } : prev));
        }
      }
      if (secondsFrom(save.at) >= LIMIT_SECONDS) return setState({ kind: "unknown", url: run?.url ?? ACTIONS_URL });
      timer = setTimeout(poll, POLL_MS);
    };
    timer = setTimeout(poll, POLL_MS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [save]);

  if (closed) return null;
  const elapsed = secondsFrom(save.at);
  return (
    <section className="deploy" aria-label="공개 사이트 배포">
      <div className="deploy__inner">
        <p className="t-small t-strong" role="status">
          {state.kind === "running" && "공개 사이트에 배포하는 중"}
          {state.kind === "live" && `공개 사이트에 반영되었습니다(${formatSeconds(state.seconds)} 걸림). 이미 열어 둔 페이지는 강력 새로고침(Ctrl+F5)하세요.`}
          {state.kind === "failure" && "배포에 실패했습니다. 저장한 내용은 남아 있지만 공개 사이트는 바뀌지 않았습니다."}
          {state.kind === "cancelled" && "이 배포는 취소되었습니다. 뒤이은 변경의 배포가 있으면 함께 반영됩니다."}
          {state.kind === "unknown" && "10분 안에 공개 사이트 반영을 확인하지 못했습니다."}
        </p>
        {state.kind === "running" ? (
          <>
            <progress className="deploy__bar" aria-label="배포 진행" value={progressOf(state.stage, state.live, secondsFrom(state.since), elapsed)} />
            {state.live ? (
              <ol className="deploy__stages t-caption">
                {STAGES.map(({ label }, i) => (
                  <li key={label} aria-current={i === state.stage ? "step" : undefined} data-done={i < state.stage || undefined}>
                    {label}
                  </li>
                ))}
              </ol>
            ) : (
              <span className="t-caption">GitHub 조회 한도를 넘어 예상으로 표시</span>
            )}
            <span className="deploy__time t-caption">
              {formatSeconds(elapsed)} 경과 · {elapsed > USUAL_SECONDS * 1.5 ? "평소보다 오래 걸리고 있습니다" : `보통 ${formatSeconds(USUAL_SECONDS)}`}
            </span>
          </>
        ) : (
          <span className="cluster">
            <a className="link" href={state.kind === "live" ? SITE_URL : state.url} target="_blank" rel="noreferrer">
              {state.kind === "live" ? "공개 사이트 열기" : "배포 기록 보기"}
            </a>
            <button type="button" className="link deploy__close" onClick={() => setClosed(true)}>
              닫기
            </button>
          </span>
        )}
      </div>
    </section>
  );
}
