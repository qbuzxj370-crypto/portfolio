import { type Application, type ApplicationNote, applicationSaveSchema, type Project, type TechStackList } from "@portfolio/shared";
import { useCallback, useEffect, useState } from "react";
import { ApiFailure, type FieldError, SITE_URL, createApplication, deleteApplication, getOptions, listApplications, listProjects, updateApplication } from "./api";
import { type ApplicationBase, type ApplicationDraft, fromApplicationDraft, suggestId, toApplicationDraft } from "./applicationDraft";
import { type Action, DragHandle, describedBy, ErrorSummary, Field, fieldMap, issuesToFields, MoveButtons, move, Status, useAction, useDragSort } from "./ui";

interface Loaded {
  items: Application[];
  /** 업체 메모: 주소 → 메모. 없으면 키가 없다 */
  notes: Record<string, ApplicationNote>;
  bases: ApplicationBase[];
  projects: Project[];
  groups: TechStackList["groups"];
}

const urlOf = (id: string) => `${SITE_URL}${id}/`;
const baseLabel = (base: ApplicationBase | undefined) => (!base ? "" : base.id === null ? `메인 화면 (${base.desiredRole})` : base.desiredRole);

/**
 * 지원 화면 (#/applications, DD-026): 지원하는 곳마다 전달할 주소·소개·프로젝트 구성을 정한다.
 * 목록과 편집이 한 컴포넌트다. 저장하고 목록으로 돌아와도 배포 상태가 이어져, 언제 링크를 보내도 되는지 알 수 있다.
 * path: null 목록, "new" 추가, 그 밖에는 수정할 화면의 id
 */
export function Applications({ path }: { path: string | null }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState(false);
  const action = useAction();
  /** 마지막 저장이 공개 사이트를 바꿨는지. 메모만 고치면 배포가 없다 */
  const [published, setPublished] = useState(true);

  const load = useCallback(() => {
    setLoadError(false);
    return Promise.all([listApplications(), listProjects(), getOptions("tech-stack")])
      .then(([{ items, notes, bases }, projects, tech]) => setLoaded({ items, notes, bases, projects, groups: tech.groups }))
      .catch(() => setLoadError(true));
  }, []);
  useEffect(() => void load(), [load]);

  if (loadError) {
    return (
      <div className="stack">
        <p className="t-small">지원 화면을 불러오지 못했습니다.</p>
        <div className="cluster">
          <button type="button" className="btn" onClick={load}>
            다시 시도
          </button>
        </div>
      </div>
    );
  }
  if (!loaded) return <p className="t-muted">불러오는 중…</p>;

  if (path === null) {
    const remove = (id: string) => {
      if (!window.confirm(`/${id}/ 화면과 업체 메모를 삭제할까요? 이미 전달한 링크와 PDF 주소가 열리지 않게 됩니다.`)) return;
      setPublished(true);
      action.run(async () => {
        await deleteApplication(id);
        setLoaded({ ...loaded, items: loaded.items.filter((a) => a.id !== id) });
      }, `/${id}/ 화면을 삭제했습니다.`);
    };
    return <List loaded={loaded} action={action} published={published} onRemove={remove} onReload={() => { action.reset(); load(); }} />;
  }

  const saved = loaded.items.find((a) => a.id === path);
  if (path !== "new" && !saved) {
    return (
      <p className="t-small">
        없는 지원 화면입니다. <a href="#/applications">목록으로</a>
      </p>
    );
  }
  const onSaved = (next: Application, note: ApplicationNote) => {
    setLoaded({ ...loaded, notes: { ...loaded.notes, [next.id]: note }, items: saved ? loaded.items.map((a) => (a === saved ? next : a)) : [...loaded.items, next] });
    window.location.hash = "#/applications";
  };
  return <Editor key={path} saved={saved ?? null} loaded={loaded} action={action} onPublish={setPublished} onSaved={onSaved} />;
}

function List({ loaded: { items, notes, bases }, action, published, onRemove, onReload }: { loaded: Loaded; action: Action; published: boolean; onRemove: (id: string) => void; onReload: () => void }) {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = (id: string) =>
    navigator.clipboard.writeText(urlOf(id)).then(
      () => setCopied(id),
      () => window.prompt("주소를 복사하세요.", urlOf(id)),
    );
  return (
    <div className="stack stack--lg">
      <div className="spread">
        <p className="t-small t-muted">{items.length}개. 링크로만 전달하는 화면입니다. 공개 사이트의 메뉴와 검색에는 나오지 않습니다.</p>
        <a className="btn btn--primary" href="#/applications/new">
          새 지원 화면
        </a>
      </div>
      <Status
        action={action}
        deployNote={published}
        conflict={
          <div className="cluster">
            <button type="button" className="btn" onClick={onReload}>
              최신 목록 불러오기
            </button>
          </div>
        }
      />
      {items.length === 0 ? (
        <p className="empty">아직 지원 화면이 없습니다.</p>
      ) : (
        <ul className="rows">
          {items.map((a) => (
            <li key={a.id} className="row">
              <span className="row__main">
                <a className="row__title" href={`#/applications/${a.id}`}>
                  {notes[a.id]?.company || a.headline}
                </a>
                {notes[a.id]?.memo && <span className="t-small">{notes[a.id]?.memo}</span>}
                <span className="row__meta">
                  /{a.id}/ · {a.desiredRole} · 기준 {baseLabel(bases.find((b) => b.id === a.base))} · 프로젝트 {a.projects.length}개
                </span>
              </span>
              <span className="cluster">
                <button type="button" className="chip" aria-label={`/${a.id}/ 링크 복사`} onClick={() => copy(a.id)}>
                  {copied === a.id ? "복사됨" : "링크 복사"}
                </button>
                <a className="chip" href={urlOf(a.id)} target="_blank" rel="noreferrer" aria-label={`/${a.id}/ 화면 열기`}>
                  화면
                </a>
                <a className="chip" href={`${urlOf(a.id)}portfolio.pdf`} target="_blank" rel="noreferrer" aria-label={`/${a.id}/ PDF 열기`}>
                  PDF
                </a>
                <button type="button" className="chip" aria-label={`/${a.id}/ 삭제`} disabled={action.busy} onClick={() => onRemove(a.id)}>
                  삭제
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const LABELS: Record<string, string> = { id: "주소", base: "기준 화면", headline: "페이지 소개", desiredRole: "희망 직무", techGroups: "기술 분야 순서", projects: "프로젝트", "note.company": "업체", "note.memo": "메모" };

function Editor({ saved, loaded, action, onPublish, onSaved }: { saved: Application | null; loaded: Loaded; action: Action; onPublish: (published: boolean) => void; onSaved: (next: Application, note: ApplicationNote) => void }) {
  const { bases, projects, groups } = loaded;
  const prefill = (id: string, base: string | null) =>
    toApplicationDraft(id, base, bases.find((b) => b.id === base) as ApplicationBase, projects, groups);
  const [initial] = useState<ApplicationDraft>(() => {
    if (saved) return toApplicationDraft(saved.id, saved.base, saved, projects, groups);
    const base = bases.at(-1)?.id ?? null;
    return prefill(suggestId(base), base);
  });
  const [draft, setDraft] = useState(initial);
  /** 자동으로 채운 상태. 여기서 바뀐 것이 없을 때만 기준 화면을 바꾸면 다시 채운다 */
  const [filled, setFilled] = useState(initial);
  const [fields, setFields] = useState<FieldError[]>([]);
  const [savedNote] = useState<ApplicationNote>(() => (saved && loaded.notes[saved.id]) || { company: "", memo: "" });
  const [note, setNote] = useState(savedNote);
  const { reset } = action;
  // 목록에서 남은 이전 저장 결과를 지운다
  useEffect(reset, [reset]);

  const body = fromApplicationDraft(draft);
  const publishes = !saved || JSON.stringify(body) !== JSON.stringify(fromApplicationDraft(initial));
  const dirty = JSON.stringify([body, note]) !== JSON.stringify([fromApplicationDraft(initial), savedNote]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const errors = fieldMap(fields);
  const set = (patch: Partial<ApplicationDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const projectDrag = useDragSort(draft.projects, (projects) => set({ projects }));
  const groupDrag = useDragSort(draft.groups, (groups) => set({ groups }));
  const pickBase = (value: string) => {
    const base = value || null;
    if (saved || JSON.stringify(draft) !== JSON.stringify(filled)) return set({ base });
    const next = prefill(suggestId(base), base);
    setFilled(next);
    setDraft(next);
  };
  const setProject = (i: number, patch: Partial<ApplicationDraft["projects"][number]>) =>
    set({ projects: draft.projects.map((p, j) => (j === i ? { ...p, ...patch } : p)) });
  const labelOf = (path: string) => {
    const [head = "", index, key] = path.split(".");
    const project = head === "projects" && index !== undefined ? draft.projects.filter((p) => p.picked)[Number(index)] : undefined;
    return project ? `${project.title}${key === "summary" ? " 담당 업무" : ""}` : (LABELS[path] ?? LABELS[head] ?? path);
  };

  const submit = async () => {
    const parsed = applicationSaveSchema.safeParse({ ...body, note });
    if (!parsed.success) {
      action.reset();
      setFields(issuesToFields(parsed.error));
      window.scrollTo({ top: 0 });
      return;
    }
    const { note: nextNote, ...next } = parsed.data;
    if (saved && next.id !== saved.id && !window.confirm(`주소를 /${saved.id}/에서 /${next.id}/로 바꿀까요? 이미 전달한 링크와 PDF 주소가 열리지 않게 됩니다.`)) return;
    setFields([]);
    onPublish(publishes);
    const ok = await action.run(async () => {
      try {
        await (saved ? updateApplication(saved.id, parsed.data) : createApplication(parsed.data));
      } catch (error) {
        if (error instanceof ApiFailure) setFields(error.fields);
        throw error;
      }
    }, publishes ? `/${next.id}/ 화면을 저장했습니다. 배포가 끝나면 링크를 전달하세요.` : "업체 메모를 저장했습니다.");
    if (ok) onSaved(next, nextNote);
  };
  /** 충돌 뒤 다시 저장: 최신 HEAD를 받아 온 뒤 지금 입력으로 저장한다 */
  const retry = async () => {
    await listApplications().catch(() => null);
    await submit();
  };

  return (
    <form
      className="stack stack--lg"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <ErrorSummary fields={fields} labels={labelOf} />

      <fieldset className="fieldset">
        <legend className="fieldset__legend">업체 메모</legend>
        <p className="field__hint">관리자만 볼 수 있습니다. 아래의 다른 항목은 저장소와 커밋 기록에 공개되므로 업체 이름은 여기에만 적으세요.</p>
        <Field id="company" label="업체" hint="목록에 이 이름으로 보입니다. 비워도 됩니다" error={errors["note.company"]}>
          <input className="input" value={note.company} autoComplete="off" onChange={(e) => setNote({ ...note, company: e.target.value })} {...describedBy("company", errors["note.company"], true)} />
        </Field>
        <Field id="memo" label="메모" hint="공고 주소, 지원일, 진행 상황 등. 1,000자 이하" error={errors["note.memo"]}>
          <textarea className="input input--area" value={note.memo} onChange={(e) => setNote({ ...note, memo: e.target.value })} {...describedBy("memo", errors["note.memo"], true)} />
        </Field>
      </fieldset>

      <fieldset className="fieldset">
        <legend className="fieldset__legend">기본</legend>
        <div className="form-grid">
          <Field id="base" label="기준 화면" hint="운영 환경·트러블슈팅 같은 본문은 기준 화면의 내용을 함께 씁니다" error={errors.base}>
            <select className="input" value={draft.base ?? ""} onChange={(e) => pickBase(e.target.value)} {...describedBy("base", errors.base, true)}>
              {bases.map((b) => (
                <option key={b.id ?? ""} value={b.id ?? ""}>
                  {baseLabel(b)}
                </option>
              ))}
            </select>
          </Field>
          <Field id="id" label="주소" hint={`${SITE_URL}${draft.id.trim() || "…"}/ · 영문 소문자·숫자·하이픈`} error={errors.id}>
            <input className="input" value={draft.id} autoComplete="off" onChange={(e) => set({ id: e.target.value })} {...describedBy("id", errors.id, true)} />
          </Field>
          <Field id="headline" label="페이지 소개" hint="첫 화면의 큰 글씨. 40자 이하" error={errors.headline}>
            <input className="input" value={draft.headline} onChange={(e) => set({ headline: e.target.value })} {...describedBy("headline", errors.headline, true)} />
          </Field>
          <Field id="desiredRole" label="희망 직무" hint="프로필과 PDF 표지에 보입니다. 40자 이하" error={errors.desiredRole}>
            <input className="input" value={draft.desiredRole} onChange={(e) => set({ desiredRole: e.target.value })} {...describedBy("desiredRole", errors.desiredRole, true)} />
          </Field>
        </div>
      </fieldset>

      <fieldset className="fieldset">
        <legend className="fieldset__legend">프로젝트</legend>
        <p className="field__hint">선택한 프로젝트만 이 순서로 보이고 첫 번째가 대표가 됩니다. 담당 업무는 이 직무와 관련된 내용을 120자 이하로 적고, 비우면 표시하지 않습니다.</p>
        {errors.projects && <span className="field__error">프로젝트를 하나 이상 고르세요</span>}
        <ol className="rows">
          {draft.projects.map((p, i) => {
            const error = errors[`projects.${draft.projects.slice(0, i).filter((x) => x.picked).length}.summary`];
            return (
              <li key={p.id} className={projectDrag.dragging === i ? "row is-dragging" : "row"} {...projectDrag.target(i)}>
                <DragHandle label={p.title} {...projectDrag.source(i)} />
                <span className="stack row__main">
                  <label className="check">
                    <input type="checkbox" checked={p.picked} onChange={(e) => setProject(i, { picked: e.target.checked })} />
                    {p.title}
                    {!p.visible && " (숨김)"}
                  </label>
                  {p.picked && (
                    <Field id={`summary-${p.id}`} label="담당 업무" error={error}>
                      <input className="input" value={p.summary} onChange={(e) => setProject(i, { summary: e.target.value })} {...describedBy(`summary-${p.id}`, error)} />
                    </Field>
                  )}
                </span>
                <MoveButtons label={p.title} index={i} length={draft.projects.length} onMove={(by) => set({ projects: move(draft.projects, i, by) })} />
              </li>
            );
          })}
        </ol>
      </fieldset>

      <fieldset className="fieldset">
        <legend className="fieldset__legend">기술 분야 순서</legend>
        <ol className="rows">
          {draft.groups.map((g, i) => (
            <li key={g.id} className={groupDrag.dragging === i ? "row is-dragging" : "row"} {...groupDrag.target(i)}>
              <DragHandle label={g.label} {...groupDrag.source(i)} />
              <span className="row__num">{String(i + 1).padStart(2, "0")}</span>
              <span className="row__main">{g.label}</span>
              <MoveButtons label={g.label} index={i} length={draft.groups.length} onMove={(by) => set({ groups: move(draft.groups, i, by) })} />
            </li>
          ))}
        </ol>
      </fieldset>

      <div className="savebar stack">
        <div className="cluster">
          <button type="submit" className="btn btn--primary" disabled={action.busy || (saved !== null && !dirty)}>
            {saved ? "저장" : "만들기"}
          </button>
          <a className="btn" href="#/applications">
            목록으로
          </a>
          {dirty && <span className="t-small t-muted">저장하지 않은 변경이 있습니다</span>}
        </div>
        <Status
          action={action}
          conflict={
            <div className="cluster">
              <button type="button" className="btn" onClick={retry}>
                최신 기준으로 다시 저장 (덮어쓰기)
              </button>
            </div>
          }
        />
      </div>
    </form>
  );
}
