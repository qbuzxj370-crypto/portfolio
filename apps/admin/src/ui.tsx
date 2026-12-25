import { type DragEvent, type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { ApiFailure, deployedCommit, describeFailure, type FieldError, lastSavedCommit, SITE_URL, translate } from "./api";

/** 라벨·도움말·오류를 붙인 입력 칸. 도움말을 입력 아래에 둬 한 줄의 입력 칸 높이가 맞는다. 입력 요소는 children으로 받고 id로 연결한다 */
export function Field({ id, label, hint, error, children }: { id: string; label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {label}
      </label>
      {children}
      {hint && (
        <span className="field__hint" id={`${id}-hint`}>
          {hint}
        </span>
      )}
      {error && (
        <span className="field__error" id={`${id}-error`}>
          {error}
        </span>
      )}
    </div>
  );
}

/** 입력 요소에 붙일 접근성 속성 */
export const describedBy = (id: string, error?: string, hint?: boolean) => ({
  id,
  "aria-invalid": error ? true : undefined,
  "aria-describedby": [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined,
});

/** Zod 검증 오류를 경로 → 메시지로. 서버 422의 fields와 같은 모양 */
export function issuesToFields(error: { issues: { path: PropertyKey[]; message: string }[] }): FieldError[] {
  return error.issues.map((issue) => ({ path: issue.path.map(String).join("."), message: translate(issue.message) }));
}

export const fieldMap = (fields: FieldError[]): Record<string, string> =>
  Object.fromEntries(fields.map((f) => [f.path, f.message]));

export interface Action {
  busy: boolean;
  error: unknown;
  done: string | null;
  /** 저장 중에는 다시 부르지 않는다 (중복 요청 방지) */
  run: (task: () => Promise<unknown>, doneMessage: string) => Promise<boolean>;
  reset: () => void;
}

export function useAction(): Action {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [done, setDone] = useState<string | null>(null);
  const running = useRef(false);
  const run = useCallback(async (task: () => Promise<unknown>, doneMessage: string) => {
    if (running.current) return false;
    running.current = true;
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      await task();
      setDone(doneMessage);
      return true;
    } catch (caught) {
      setError(caught);
      return false;
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, []);
  const reset = useCallback(() => {
    setError(null);
    setDone(null);
  }, []);
  return { busy, error, done, run, reset };
}

/** 저장하지 않은 변경이 있는 폼. 한 화면에 폼이 여러 개일 수 있다(옵션, 사이트) */
const unsaved = new Set<symbol>();

/** 저장하지 않은 변경이 있으면 화면을 떠나기 전에 묻는다. 창을 닫거나 새로 고칠 때는 브라우저가 묻는다 */
export function useUnsaved(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const form = Symbol();
    unsaved.add(form);
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => {
      unsaved.delete(form);
      window.removeEventListener("beforeunload", warn);
    };
  }, [dirty]);
}

/** 떠나도 되면 true. 기록은 화면이 닫힐 때 지워진다. 로그아웃이 실패해 화면이 남으면 다음에도 묻는다 */
export function confirmLeave(): boolean {
  return unsaved.size === 0 || window.confirm("저장하지 않은 변경이 있습니다. 변경을 버리고 이동할까요?");
}

/** 저장을 마친 뒤의 이동. 화면이 다시 그려지기 전이라 변경이 남은 것으로 보일 수 있어 묻지 않는다 */
export function goAfterSave(hash: string) {
  unsaved.clear();
  window.location.hash = hash;
}

/** 저장 결과. 충돌이면 conflict 자리의 버튼을 함께 보인다 */
export function Status({ action, conflict, deployNote = true }: { action: Action; conflict?: ReactNode; deployNote?: boolean }) {
  if (action.busy) return <p className="t-small" role="status">저장 중…</p>;
  if (action.error) {
    return (
      <div className="stack" role="alert">
        <p className="t-small t-strong">{describeFailure(action.error)}</p>
        {action.error instanceof ApiFailure && action.error.conflict && conflict}
      </div>
    );
  }
  if (action.done) {
    return (
      <p className="t-small" role="status">
        {action.done}
        {deployNote && <DeployState />}
      </p>
    );
  }
  return null;
}

const POLL_MS = 10_000;
// ponytail: 10분이면 대기열까지 넉넉하다(실측 배포 1~2분). 넘기면 Actions 기록을 보라고 안내한다
const POLL_LIMIT = 60;

/**
 * 저장한 커밋이 공개 사이트의 version.json에 보일 때까지 기다린다. 그 사이 다시 저장하면 마지막 커밋을 기다린다.
 * 연속 저장은 배포 대기열에서 앞 배포가 취소되고 마지막 커밋만 배포되기 때문이다
 */
function DeployState() {
  const [state, setState] = useState<"waiting" | "live" | "unknown">("waiting");
  useEffect(() => {
    let tries = 0;
    let timer: ReturnType<typeof setTimeout>;
    let active = true;
    const tick = async () => {
      const target = lastSavedCommit();
      if (target && (await deployedCommit()) === target) {
        if (active) setState("live");
      } else if (++tries >= POLL_LIMIT) {
        if (active) setState("unknown");
      } else if (active) {
        timer = setTimeout(tick, POLL_MS);
      }
    };
    timer = setTimeout(tick, POLL_MS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);
  if (state === "waiting") return " 공개 사이트에 배포하는 중입니다(보통 1~2분).";
  if (state === "unknown") return " 10분 안에 공개 사이트 반영을 확인하지 못했습니다. GitHub Actions의 배포 기록을 확인하세요.";
  return (
    <>
      {" "}
      <a href={SITE_URL} target="_blank" rel="noreferrer">
        공개 사이트
      </a>
      에 반영되었습니다. 이미 열어 둔 페이지는 강력 새로고침(Ctrl+F5)하세요.
    </>
  );
}

/**
 * 접는 폼 묶음. 긴 폼에서 제목만 보고 고칠 곳을 찾는다. 닫혀 있어도 입력은 남는다.
 * paths(오류 경로의 앞부분)에 걸리는 오류가 생기면 펼친다
 */
export function Fold({ title, summary, fields, paths, defaultOpen = false, children }: { title: string; summary?: ReactNode; fields: FieldError[]; paths: string[]; defaultOpen?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  const [checked, setChecked] = useState(fields);
  if (checked !== fields) {
    setChecked(fields);
    if (fields.some((f) => paths.includes(f.path.split(".")[0] ?? ""))) setOpen(true);
  }
  return (
    <details className="form-fold" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <h2 className="fieldset__legend">{title}</h2>
        {summary}
      </summary>
      <div className="stack stack--md">{children}</div>
    </details>
  );
}

/** 오류 목록 (화면 위쪽). 칸 옆에도 같은 문장을 보인다 */
export function ErrorSummary({ fields, labels }: { fields: FieldError[]; labels: (path: string) => string }) {
  if (fields.length === 0) return null;
  return (
    <div className="panel stack" role="alert">
      <p className="t-small t-strong">입력을 확인하세요 ({fields.length})</p>
      <ul className="bullets t-small">
        {fields.map((f) => (
          <li key={`${f.path}:${f.message}`}>
            {f.path ? `${labels(f.path)}: ${f.message}` : f.message}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** 배열에서 index 항목을 by만큼 옮긴다. 범위를 벗어나면 그대로 */
export function move<T>(items: T[], index: number, by: number): T[] {
  const to = index + by;
  if (to < 0 || to >= items.length) return items;
  const next = [...items];
  const [item] = next.splice(index, 1) as [T];
  next.splice(to, 0, item);
  return next;
}

/** 위·아래 버튼. 드래그 앤 드롭을 못 쓰는 키보드·스크린 리더 사용자를 위한 정렬 수단. Shift+클릭은 맨 위·맨 아래로 보낸다 */
export function MoveButtons({ label, index, length, onMove }: { label: string; index: number; length: number; onMove: (by: number) => void }) {
  return (
    <span className="cluster">
      <button
        type="button"
        className="chip"
        aria-label={`${label} 위로`}
        title="위로 (Shift+클릭: 맨 위로)"
        disabled={index === 0}
        onClick={(e) => onMove(e.shiftKey ? -index : -1)}
      >
        ↑
      </button>
      <button
        type="button"
        className="chip"
        aria-label={`${label} 아래로`}
        title="아래로 (Shift+클릭: 맨 아래로)"
        disabled={index === length - 1}
        onClick={(e) => onMove(e.shiftKey ? length - 1 - index : 1)}
      >
        ↓
      </button>
    </span>
  );
}

/**
 * 드래그 앤 드롭 정렬. source는 끌기 시작하는 요소(행 전체나 손잡이), target은 놓을 수 있는 영역에 붙인다.
 * 끄는 항목이 다른 항목 위로 지나가면 그 자리로 옮긴다. 다른 목록에서 끌어온 것은 무시한다
 */
export function useDragSort<T>(items: T[], onChange: (next: T[]) => void, enabled = true) {
  const [dragging, setDragging] = useState<number | null>(null);
  return {
    dragging,
    source: (index: number) => ({
      draggable: enabled,
      onDragStart: (e: DragEvent) => {
        e.stopPropagation();
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", String(index));
        setDragging(index);
      },
      onDragEnd: () => setDragging(null),
    }),
    target: (index: number) => ({
      onDragOver: (e: DragEvent) => {
        if (dragging === null) return;
        e.preventDefault();
        e.stopPropagation();
        if (dragging === index) return;
        // 가운데를 지나야 옮긴다. 높이가 다른 행은 옮긴 뒤에도 커서가 그 행 위에 남아 자리가 계속 뒤바뀐다
        const { top, height } = e.currentTarget.getBoundingClientRect();
        if ((e.clientY > top + height / 2) !== (index > dragging)) return;
        onChange(move(items, dragging, index - dragging));
        setDragging(index);
      },
    }),
  };
}

/** 드래그 손잡이: 입력 칸이 있는 행에서 글자 선택과 끌기가 섞이지 않게 손잡이로만 끈다. 키보드 사용자는 MoveButtons를 쓴다 */
export function DragHandle({ label, ...props }: { label: string } & ReturnType<ReturnType<typeof useDragSort>["source"]>) {
  return (
    <span className="drag-handle" title={`${label} 끌어서 옮기기`} aria-hidden="true" {...props}>
      ⠿
    </span>
  );
}

/** 반복 입력 그룹: 추가·삭제·위아래 이동 */
export function Repeat<T>({
  legend,
  hint,
  items,
  max,
  blank,
  onChange,
  render,
}: {
  legend: string;
  hint: string;
  items: T[];
  max: number;
  blank: T;
  onChange: (next: T[]) => void;
  render: (item: T, index: number, update: (patch: Partial<T>) => void) => ReactNode;
}) {
  const drag = useDragSort(items, onChange);
  return (
    <fieldset className="stack stack--md">
      <legend className="field__label">{legend}</legend>
      <span className="field__hint">{hint}</span>
      {items.map((item, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: 항목에 고유 ID가 없고, 옮길 때는 내용이 같이 옮겨진다
        <div key={i} className={drag.dragging === i ? "subform is-dragging" : "subform"} {...drag.target(i)}>
          <div className="spread">
            <span className="cluster t-small t-strong">
              <DragHandle label={`${legend} ${i + 1}`} {...drag.source(i)} />
              {legend} {i + 1}
            </span>
            <span className="cluster">
              <MoveButtons label={`${legend} ${i + 1}`} index={i} length={items.length} onMove={(by) => onChange(move(items, i, by))} />
              <button type="button" className="chip" onClick={() => onChange(items.filter((_, j) => j !== i))}>
                삭제
              </button>
            </span>
          </div>
          {render(item, i, (patch) => onChange(items.map((it, j) => (j === i ? { ...it, ...patch } : it))))}
        </div>
      ))}
      {items.length < max && (
        <div className="cluster">
          <button type="button" className="chip" onClick={() => onChange([...items, blank])}>
            {legend} 추가
          </button>
        </div>
      )}
    </fieldset>
  );
}
