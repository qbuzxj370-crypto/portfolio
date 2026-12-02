import { type ReactNode, useCallback, useRef, useState } from "react";
import { ApiFailure, describeFailure, type FieldError, translate } from "./api";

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
        {deployNote && " 공개 사이트에는 배포가 끝난 뒤(몇 분) 보입니다."}
      </p>
    );
  }
  return null;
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

/** 위·아래 버튼. 드래그 앤 드롭을 못 쓰는 키보드·스크린 리더 사용자를 위한 정렬 수단 */
export function MoveButtons({ label, index, length, onMove }: { label: string; index: number; length: number; onMove: (by: number) => void }) {
  return (
    <span className="cluster">
      <button type="button" className="chip" aria-label={`${label} 위로`} disabled={index === 0} onClick={() => onMove(-1)}>
        ↑
      </button>
      <button type="button" className="chip" aria-label={`${label} 아래로`} disabled={index === length - 1} onClick={() => onMove(1)}>
        ↓
      </button>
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
  return (
    <fieldset className="stack stack--md">
      <legend className="field__label">{legend}</legend>
      <span className="field__hint">{hint}</span>
      {items.map((item, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: 항목에 고유 ID가 없고, 옮길 때는 내용이 같이 옮겨진다
        <div key={i} className="subform">
          <div className="spread">
            <span className="t-small t-strong">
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
