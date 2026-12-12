import { optionListSchema, type TechGroup, type TechStackItem, techStackListSchema } from "@portfolio/shared";
import { useCallback, useEffect, useState } from "react";
import { ApiFailure, type FieldError, getOptions, type OptionType, putOptions } from "./api";
import { DragHandle, ErrorSummary, issuesToFields, MoveButtons, move, Status, useAction, useDragSort } from "./ui";

/**
 * 옵션 관리 (#/options). 목록 전체를 한 번에 저장한다 (API_SPEC 8.2).
 * 순서는 화면의 위치로 정한다. 이미 저장된 ID는 바꿀 수 없고, 프로젝트가 쓰는 항목은 삭제 대신 비활성으로 둔다(서버가 막는다).
 */
export function OptionManager() {
  return (
    <div className="stack stack--lg">
      <Section type="categories" title="카테고리" />
      <Section type="tech-stack" title="기술" />
    </div>
  );
}

interface Row {
  id: string;
  label: string;
  active: boolean;
  /** 기술 항목 전용 */
  icon: string;
  group: string;
  summary: string;
  saved: boolean;
}

interface State {
  rows: Row[];
  groups: (TechGroup & { saved: boolean })[];
}

const toState = (type: OptionType, data: Awaited<ReturnType<typeof getOptions>>): State => {
  const tech = type === "tech-stack" ? (data as { groups: TechGroup[]; items: TechStackItem[] }) : null;
  return {
    groups: [...(tech?.groups ?? [])].sort((a, b) => a.order - b.order).map((g) => ({ ...g, saved: true })),
    rows: [...data.items]
      .sort((a, b) => a.order - b.order)
      .map((item) => {
        const t = item as Partial<TechStackItem>;
        return { id: item.id, label: item.label, active: item.active, icon: t.icon ?? "", group: t.group ?? "", summary: (t.summary ?? []).join("\n"), saved: true };
      }),
  };
};

const toBody = (type: OptionType, state: State) => {
  const lines = (v: string) =>
    v
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
  const items = state.rows.map((r, i) => ({ id: r.id.trim(), label: r.label.trim(), active: r.active, order: i + 1 }));
  if (type === "categories") return { items };
  return {
    groups: state.groups.map((g, i) => ({ id: g.id.trim(), label: g.label.trim(), order: i + 1 })),
    items: state.rows.map((r, i) => ({ ...items[i], icon: r.icon.trim() === "" ? null : r.icon.trim(), group: r.group, summary: lines(r.summary) })),
  };
};

/** "items.4.id" → "항목 5번 ID" */
const OPTION_LABELS: Record<string, string> = { items: "항목", groups: "그룹", id: "ID", label: "이름", group: "그룹", icon: "아이콘", summary: "한 일" };
function optionLabel(path: string): string {
  const [list = "", index, field] = path.split(".");
  if (index === undefined) return OPTION_LABELS[list] ?? path;
  return `${OPTION_LABELS[list] ?? list} ${Number(index) + 1}번${field ? ` ${OPTION_LABELS[field] ?? field}` : ""}`;
}

function Section({ type, title }: { type: OptionType; title: string }) {
  const [state, setState] = useState<State | null>(null);
  const [saved, setSaved] = useState<string>("");
  const [loadError, setLoadError] = useState(false);
  const [fields, setFields] = useState<FieldError[]>([]);
  const action = useAction();
  const groupDrag = useDragSort(state?.groups ?? [], (groups) => setState((s) => s && { ...s, groups }));
  const rowDrag = useDragSort(state?.rows ?? [], (rows) => setState((s) => s && { ...s, rows }));
  const tech = type === "tech-stack";

  const load = useCallback(() => {
    setLoadError(false);
    getOptions(type)
      .then((data) => {
        const next = toState(type, data);
        setState(next);
        setSaved(JSON.stringify(toBody(type, next)));
        setFields([]);
      })
      .catch(() => setLoadError(true));
  }, [type]);
  useEffect(load, [load]);

  if (loadError) return <p className="t-small">{title} 목록을 불러오지 못했습니다.</p>;
  if (!state) return <p className="t-muted">불러오는 중…</p>;

  const body = toBody(type, state);
  const dirty = JSON.stringify(body) !== saved;
  const setRow = (i: number, patch: Partial<Row>) => setState({ ...state, rows: state.rows.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const setGroup = (i: number, patch: Partial<TechGroup>) => setState({ ...state, groups: state.groups.map((g, j) => (j === i ? { ...g, ...patch } : g)) });

  const submit = () => {
    const parsed = (tech ? techStackListSchema : optionListSchema).safeParse(body);
    if (!parsed.success) {
      setFields(issuesToFields(parsed.error));
      action.reset();
      return;
    }
    setFields([]);
    action.run(async () => {
      try {
        await putOptions(type, parsed.data as never);
      } catch (error) {
        if (error instanceof ApiFailure) setFields(error.fields);
        throw error;
      }
      setSaved(JSON.stringify(body));
      setState({ groups: state.groups.map((g) => ({ ...g, saved: true })), rows: state.rows.map((r) => ({ ...r, saved: true })) });
    }, `${title} 목록을 저장했습니다.`);
  };

  return (
    <section className="fieldset" aria-labelledby={`${type}-title`}>
      <h2 className="fieldset__legend" id={`${type}-title`}>
        {title}
      </h2>
      <ErrorSummary fields={fields} labels={optionLabel} />

      {tech && (
        <div className="stack">
          <span className="field__label">그룹</span>
          <span className="field__hint">기술 섹션의 줄. 항목이 쓰는 그룹은 지울 수 없습니다</span>
          <ul className="rows">
            {state.groups.map((g, i) => (
              <li key={g.saved ? g.id : `new-${i}`} className={groupDrag.dragging === i ? "row is-dragging" : "row"} {...groupDrag.target(i)}>
                <DragHandle label={g.label || "새 그룹"} {...groupDrag.source(i)} />
                <input className="input" aria-label="그룹 ID" value={g.id} readOnly={g.saved} onChange={(e) => setGroup(i, { id: e.target.value })} />
                <input className="input" aria-label="그룹 이름" value={g.label} onChange={(e) => setGroup(i, { label: e.target.value })} />
                <span className="cluster">
                  <MoveButtons label={g.label || "새 그룹"} index={i} length={state.groups.length} onMove={(by) => setState({ ...state, groups: move(state.groups, i, by) })} />
                  <button
                    type="button"
                    className="chip"
                    disabled={state.rows.some((r) => r.group === g.id)}
                    onClick={() => setState({ ...state, groups: state.groups.filter((_, j) => j !== i) })}
                  >
                    삭제
                  </button>
                </span>
              </li>
            ))}
          </ul>
          <div className="cluster">
            <button type="button" className="chip" onClick={() => setState({ ...state, groups: [...state.groups, { id: "", label: "", order: 0, saved: false }] })}>
              그룹 추가
            </button>
          </div>
        </div>
      )}

      <div className="stack">
        <span className="field__label">항목</span>
        <span className="field__hint">ID는 영문 소문자·숫자·하이픈이며 저장 후 바꿀 수 없습니다. 프로젝트가 쓰는 항목은 비활성으로 두세요</span>
        <ul className="rows">
          {state.rows.map((r, i) => (
            <li key={r.saved ? r.id : `new-${i}`} className={rowDrag.dragging === i ? "row is-dragging" : "row"} {...rowDrag.target(i)}>
              <DragHandle label={r.label || "새 항목"} {...rowDrag.source(i)} />
              <span className="stack row__main">
                <span className="cluster">
                  <input className="input" aria-label="ID" value={r.id} readOnly={r.saved} onChange={(e) => setRow(i, { id: e.target.value })} />
                  <input className="input" aria-label="이름" value={r.label} onChange={(e) => setRow(i, { label: e.target.value })} />
                  <label className="check">
                    <input type="checkbox" checked={r.active} onChange={(e) => setRow(i, { active: e.target.checked })} />
                    활성
                  </label>
                </span>
                {tech && (
                  <>
                    <span className="cluster">
                      <select className="input" aria-label="그룹" value={r.group} onChange={(e) => setRow(i, { group: e.target.value })}>
                        <option value="">그룹 선택</option>
                        {state.groups.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.label || g.id}
                          </option>
                        ))}
                      </select>
                      <input className="input" aria-label="아이콘 (Simple Icons slug, 없으면 비움)" placeholder="아이콘 slug" value={r.icon} onChange={(e) => setRow(i, { icon: e.target.value })} />
                    </span>
                    <textarea
                      className="input input--area"
                      aria-label="이 기술로 한 일 (한 줄에 하나, 최대 5줄)"
                      placeholder="이 기술로 한 일. 한 줄에 하나, 최대 5줄"
                      value={r.summary}
                      onChange={(e) => setRow(i, { summary: e.target.value })}
                    />
                  </>
                )}
              </span>
              <span className="cluster">
                <MoveButtons label={r.label || "새 항목"} index={i} length={state.rows.length} onMove={(by) => setState({ ...state, rows: move(state.rows, i, by) })} />
                <button type="button" className="chip" onClick={() => setState({ ...state, rows: state.rows.filter((_, j) => j !== i) })}>
                  삭제
                </button>
              </span>
            </li>
          ))}
        </ul>
        <div className="cluster">
          <button
            type="button"
            className="chip"
            onClick={() => setState({ ...state, rows: [...state.rows, { id: "", label: "", active: true, icon: "", group: state.groups[0]?.id ?? "", summary: "", saved: false }] })}
          >
            항목 추가
          </button>
        </div>
      </div>

      <div className="cluster">
        <button type="button" className="btn btn--primary" disabled={!dirty || action.busy} onClick={submit}>
          {title} 저장
        </button>
        {dirty && (
          <button type="button" className="btn" disabled={action.busy} onClick={load}>
            되돌리기
          </button>
        )}
      </div>
      <Status
        action={action}
        conflict={
          <div className="cluster">
            <button
              type="button"
              className="btn"
              onClick={() => {
                action.reset();
                load();
              }}
            >
              최신 목록 불러오기 (바꾼 내용 버림)
            </button>
          </div>
        }
      />
    </section>
  );
}
