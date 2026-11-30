import { type OptionList, projectCreateSchema, type TechStackList } from "@portfolio/shared";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { ApiFailure, createProject, type FieldError, getOptions, getProject, listProjects, updateProject, uploadImage } from "./api";
import { type DecisionDraft, type Draft, emptyDraft, fromDraft, type NodeDraft, type ResultDraft, sameDraft, toDraft } from "./draft";
import { describedBy, ErrorSummary, Field, fieldMap, issuesToFields, MoveButtons, move, Status, useAction } from "./ui";

const LABELS: Record<string, string> = {
  id: "ID",
  title: "제목",
  description: "한 줄 설명",
  context: "배경",
  period: "기간",
  type: "유형",
  teamSize: "팀 인원",
  categories: "성격",
  role: "역할",
  techStack: "기술",
  highlights: "핵심 구현",
  decisions: "선택과 이유",
  results: "결과",
  retrospective: "회고",
  links: "링크",
  image: "대표 이미지",
  diagram: "구조도",
  featured: "대표",
  "links.github": "GitHub 링크",
  "links.demo": "데모 링크",
  "links.notion": "Notion 링크",
  "period.end": "종료 월",
};
/** 반복 묶음 안의 칸 이름 */
const SUB_LABELS: Record<string, string> = {
  choice: "고른 것",
  alternatives: "검토한 대안",
  reason: "이유",
  metric: "지표",
  before: "전",
  after: "후",
  condition: "측정 조건",
  label: "이름",
  sub: "보조 설명",
};
/** "results.0.condition" → "결과 1번 측정 조건" */
const labelOf = (path: string) => {
  if (LABELS[path]) return LABELS[path];
  const parts = path.split(".");
  const at = parts.findIndex((part) => /^\d+$/.test(part));
  const head = LABELS[parts[0] ?? ""] ?? path;
  if (at < 0) return head;
  const sub = SUB_LABELS[parts[at + 1] ?? ""];
  return `${head} ${Number(parts[at]) + 1}번${sub ? ` ${sub}` : ""}`;
};

/** 폼 칸 이름 → 오류 경로. 칸 하나가 여러 경로를 덮으면 앞부분이 같은 첫 오류를 쓴다 */
const errorAt = (errors: Record<string, string>, prefix: string) =>
  errors[prefix] ?? Object.entries(errors).find(([path]) => path.startsWith(`${prefix}.`))?.[1];

interface Loaded {
  draft: Draft;
  categories: OptionList["items"];
  tech: TechStackList;
}

/** 프로젝트 생성·수정 (#/projects/new, #/projects/:id) */
export function ProjectEditor({ id }: { id: string | null }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [fields, setFields] = useState<FieldError[]>([]);
  const [preview, setPreview] = useState<string | null>(null);
  const save = useAction();
  const upload = useAction();

  const load = useCallback(() => {
    setLoadError(null);
    Promise.all([id ? getProject(id).then(toDraft) : Promise.resolve(emptyDraft()), getOptions("categories"), getOptions("tech-stack")])
      .then(([base, categories, tech]) => {
        setLoaded({ draft: base, categories: categories.items, tech });
        setDraft(base);
        setFields([]);
      })
      .catch((error) => setLoadError(error instanceof ApiFailure && error.status === 404 ? "없는 프로젝트입니다." : "불러오지 못했습니다."));
  }, [id]);
  useEffect(load, [load]);

  const dirty = loaded !== null && !sameDraft(draft, loaded.draft);
  // 저장하지 않은 입력이 있으면 창을 닫거나 새로 고칠 때 묻는다
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  if (loadError) return <p className="t-small">{loadError}</p>;
  if (!loaded) return <p className="t-muted">불러오는 중…</p>;

  const errors = fieldMap(fields);
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const text = (key: "id" | "title" | "description" | "start" | "end" | "teamSize" | "notion" | "github" | "demo") => ({
    className: "input",
    value: draft[key],
    onChange: (event: { target: { value: string } }) => set(key, event.target.value),
  });

  const submit = async () => {
    const body = fromDraft(draft);
    const parsed = projectCreateSchema.safeParse(body);
    if (!parsed.success) {
      setFields(issuesToFields(parsed.error));
      save.reset();
      window.scrollTo({ top: 0 });
      return;
    }
    setFields([]);
    const ok = await save.run(async () => {
      try {
        if (id) await updateProject(parsed.data);
        else await createProject(parsed.data);
      } catch (error) {
        // 서버 422의 필드 오류는 칸 옆에 보인다
        if (error instanceof ApiFailure) setFields(error.fields);
        throw error;
      }
    }, id ? "저장했습니다." : "만들었습니다.");
    if (ok) {
      setLoaded((prev) => prev && { ...prev, draft });
      if (!id) window.location.hash = `#/projects/${parsed.data.id}`;
    }
  };

  /** 충돌 뒤 다시 저장: 최신 HEAD를 받아 온 뒤 지금 입력으로 저장한다 (다른 곳의 같은 프로젝트 수정은 덮어쓴다) */
  const retry = async () => {
    await (id ? getProject(id) : listProjects()).catch(() => null);
    await submit();
  };

  const pickImage = (file: File) => {
    const projectId = draft.id.trim();
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(projectId)) {
      setFields([{ path: "id", message: "이미지를 올리기 전에 ID를 먼저 정하세요. 파일 이름에 쓰입니다." }]);
      return;
    }
    save.reset();
    upload.run(async () => {
      const { image } = await uploadImage(file, projectId);
      set("image", image);
      setPreview(URL.createObjectURL(file));
    }, "이미지를 저장소에 올렸습니다. 프로젝트를 저장해야 연결됩니다.");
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
        <legend className="fieldset__legend">기본</legend>
        <div className="form-grid">
          <Field id="id" label="ID" hint={id ? "만든 뒤에는 바꿀 수 없습니다" : "영문 소문자·숫자·하이픈. 주소와 파일 이름에 쓰입니다"} error={errors.id}>
            <input {...text("id")} {...describedBy("id", errors.id, true)} readOnly={id !== null} autoComplete="off" />
          </Field>
          <Field id="title" label="제목" error={errors.title}>
            <input {...text("title")} {...describedBy("title", errors.title)} />
          </Field>
        </div>
        <Field id="description" label="한 줄 설명" error={errors.description}>
          <input {...text("description")} {...describedBy("description", errors.description)} />
        </Field>
        <Field id="context" label="배경" hint="왜 만들었나. 300자 이하, 비우면 숨김" error={errors.context}>
          <textarea className="input input--area" value={draft.context} onChange={(e) => set("context", e.target.value)} {...describedBy("context", errors.context, true)} />
        </Field>
        <div className="form-grid">
          <Field id="start" label="시작 월" error={errors["period.start"] ?? errors.period}>
            <input type="month" {...text("start")} {...describedBy("start", errors["period.start"] ?? errors.period)} />
          </Field>
          <Field id="end" label="종료 월" hint="비우면 진행 중" error={errors["period.end"]}>
            <input type="month" {...text("end")} {...describedBy("end", errors["period.end"], true)} />
          </Field>
          <Field id="type" label="유형" error={errors.type}>
            <select className="input" value={draft.type} onChange={(e) => set("type", e.target.value as Draft["type"])} {...describedBy("type", errors.type)}>
              <option value="personal">개인</option>
              <option value="team">팀</option>
            </select>
          </Field>
          {draft.type === "team" && (
            <Field id="teamSize" label="팀 인원" hint="모르면 비움" error={errors.teamSize}>
              <input type="number" min={2} inputMode="numeric" {...text("teamSize")} {...describedBy("teamSize", errors.teamSize, true)} />
            </Field>
          )}
        </div>
        <label className="check">
          <input type="checkbox" checked={draft.featured} onChange={(e) => set("featured", e.target.checked)} />
          대표 프로젝트 (조건 없는 목록의 앞자리 최대 3개)
        </label>
      </fieldset>

      <fieldset className="fieldset">
        <legend className="fieldset__legend">분류</legend>
        <Checks legend="성격" options={loaded.categories} picked={draft.categories} error={errorAt(errors, "categories")} onChange={(v) => set("categories", v)} />
        {[...loaded.tech.groups]
          .sort((a, b) => a.order - b.order)
          .map((group) => (
            <Checks
              key={group.id}
              legend={`기술 · ${group.label}`}
              options={loaded.tech.items.filter((item) => item.group === group.id)}
              picked={draft.techStack}
              error={undefined}
              onChange={(v) => set("techStack", v)}
            />
          ))}
        {errorAt(errors, "techStack") && <span className="field__error">{errorAt(errors, "techStack")}</span>}
        <Field id="role" label="역할" hint="이 프로젝트에서 맡은 일. 한 줄에 하나" error={errorAt(errors, "role")}>
          <textarea className="input input--area" value={draft.role} onChange={(e) => set("role", e.target.value)} {...describedBy("role", errorAt(errors, "role"), true)} />
        </Field>
      </fieldset>

      <fieldset className="fieldset">
        <legend className="fieldset__legend">내용</legend>
        <Field id="highlights" label="핵심 구현" hint="한 줄에 하나" error={errorAt(errors, "highlights")}>
          <textarea className="input input--area" value={draft.highlights} onChange={(e) => set("highlights", e.target.value)} {...describedBy("highlights", errorAt(errors, "highlights"), true)} />
        </Field>
        <Repeat<DecisionDraft>
          legend="선택과 이유"
          hint="무엇을 골랐고, 무엇과 비교했고, 왜 골랐나. 최대 6개"
          items={draft.decisions}
          max={6}
          blank={{ choice: "", alternatives: "", reason: "" }}
          onChange={(v) => set("decisions", v)}
          render={(item, i, update) => (
            <>
              <Field id={`decision-${i}-choice`} label="고른 것" error={errors[`decisions.${i}.choice`]}>
                <input className="input" value={item.choice} onChange={(e) => update({ choice: e.target.value })} {...describedBy(`decision-${i}-choice`, errors[`decisions.${i}.choice`])} />
              </Field>
              <Field id={`decision-${i}-alt`} label="검토한 대안" hint="한 줄에 하나, 최대 5개" error={errorAt(errors, `decisions.${i}.alternatives`)}>
                <textarea className="input input--area" value={item.alternatives} onChange={(e) => update({ alternatives: e.target.value })} {...describedBy(`decision-${i}-alt`, errorAt(errors, `decisions.${i}.alternatives`), true)} />
              </Field>
              <Field id={`decision-${i}-reason`} label="이유" hint="300자 이하" error={errors[`decisions.${i}.reason`]}>
                <textarea className="input input--area" value={item.reason} onChange={(e) => update({ reason: e.target.value })} {...describedBy(`decision-${i}-reason`, errors[`decisions.${i}.reason`], true)} />
              </Field>
            </>
          )}
        />
        <Repeat<ResultDraft>
          legend="결과"
          hint="측정한 것만. 측정 조건(환경·도구·부하·기간)은 필수. 최대 6개"
          items={draft.results}
          max={6}
          blank={{ metric: "", before: "", after: "", condition: "" }}
          onChange={(v) => set("results", v)}
          render={(item, i, update) => (
            <>
              <div className="form-grid">
                <Field id={`result-${i}-metric`} label="지표" error={errors[`results.${i}.metric`]}>
                  <input className="input" value={item.metric} onChange={(e) => update({ metric: e.target.value })} {...describedBy(`result-${i}-metric`, errors[`results.${i}.metric`])} />
                </Field>
                <Field id={`result-${i}-before`} label="전" hint="비우면 단일 측정값" error={errors[`results.${i}.before`]}>
                  <input className="input" value={item.before} onChange={(e) => update({ before: e.target.value })} {...describedBy(`result-${i}-before`, errors[`results.${i}.before`], true)} />
                </Field>
                <Field id={`result-${i}-after`} label="후" hint="단위 포함 (예: 200ms)" error={errors[`results.${i}.after`]}>
                  <input className="input" value={item.after} onChange={(e) => update({ after: e.target.value })} {...describedBy(`result-${i}-after`, errors[`results.${i}.after`], true)} />
                </Field>
              </div>
              <Field id={`result-${i}-condition`} label="측정 조건" error={errors[`results.${i}.condition`]}>
                <input className="input" value={item.condition} onChange={(e) => update({ condition: e.target.value })} {...describedBy(`result-${i}-condition`, errors[`results.${i}.condition`])} />
              </Field>
            </>
          )}
        />
        <Field id="retrospective" label="회고" hint="아쉬운 점, 규모가 10배면 먼저 바꿀 것. 500자 이하, 비우면 숨김" error={errors.retrospective}>
          <textarea className="input input--area" value={draft.retrospective} onChange={(e) => set("retrospective", e.target.value)} {...describedBy("retrospective", errors.retrospective, true)} />
        </Field>
      </fieldset>

      <fieldset className="fieldset">
        <legend className="fieldset__legend">구조도</legend>
        <Repeat<NodeDraft>
          legend="단계"
          hint="왼쪽에서 오른쪽으로 2~6개. 강조는 하나까지. 비우면 구조도를 숨김"
          items={draft.nodes}
          max={6}
          blank={{ label: "", sub: "", emphasis: false }}
          onChange={(v) => set("nodes", v)}
          render={(item, i, update) => (
            <div className="form-grid">
              <Field id={`node-${i}-label`} label="이름" hint="24자 이하" error={errors[`diagram.nodes.${i}.label`]}>
                <input className="input" value={item.label} onChange={(e) => update({ label: e.target.value })} {...describedBy(`node-${i}-label`, errors[`diagram.nodes.${i}.label`], true)} />
              </Field>
              <Field id={`node-${i}-sub`} label="보조 설명" hint="비워도 됨" error={errors[`diagram.nodes.${i}.sub`]}>
                <input className="input" value={item.sub} onChange={(e) => update({ sub: e.target.value })} {...describedBy(`node-${i}-sub`, errors[`diagram.nodes.${i}.sub`], true)} />
              </Field>
              <label className="check">
                <input type="checkbox" checked={item.emphasis} onChange={(e) => update({ emphasis: e.target.checked })} />
                강조
              </label>
            </div>
          )}
        />
        {errors["diagram.nodes"] && <span className="field__error">{errors["diagram.nodes"]}</span>}
      </fieldset>

      <fieldset className="fieldset">
        <legend className="fieldset__legend">링크와 이미지</legend>
        <div className="form-grid">
          <Field id="github" label="GitHub" hint="https://로 시작. 비우면 숨김" error={errors["links.github"]}>
            <input type="url" {...text("github")} {...describedBy("github", errors["links.github"], true)} />
          </Field>
          <Field id="demo" label="데모" error={errors["links.demo"]}>
            <input type="url" {...text("demo")} {...describedBy("demo", errors["links.demo"])} />
          </Field>
          <Field id="notion" label="Notion" error={errors["links.notion"]}>
            <input type="url" {...text("notion")} {...describedBy("notion", errors["links.notion"])} />
          </Field>
        </div>
        <Field id="image" label="대표 이미지" hint="JPEG·PNG·WebP, 2MB 이하. 고르면 바로 저장소에 올라갑니다" error={errors.image}>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={upload.busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) pickImage(file);
              e.target.value = "";
            }}
            {...describedBy("image", errors.image, true)}
          />
        </Field>
        {preview && <img className="preview" src={preview} alt="올린 이미지 미리보기" />}
        <div className="cluster">
          <span className="t-small">{draft.image ?? "이미지 없음"}</span>
          {draft.image && (
            <button type="button" className="chip" onClick={() => set("image", null)}>
              연결 해제
            </button>
          )}
        </div>
        <Status action={upload} deployNote={false} />
      </fieldset>

      <div className="savebar stack">
        <div className="cluster">
          <button type="submit" className="btn btn--primary" disabled={save.busy || upload.busy || (id !== null && !dirty)}>
            {id ? "저장" : "만들기"}
          </button>
          <a className="btn" href="#/projects">
            목록으로
          </a>
          {dirty && <span className="t-small t-muted">저장하지 않은 변경이 있습니다</span>}
        </div>
        <Status
          action={save}
          conflict={
            <div className="cluster">
              <button type="button" className="btn" onClick={retry}>
                최신 기준으로 다시 저장 (덮어쓰기)
              </button>
              {id && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    if (window.confirm("지금 입력을 버리고 저장소의 최신 내용을 불러올까요?")) {
                      save.reset();
                      load();
                    }
                  }}
                >
                  최신 내용 불러오기 (입력 버림)
                </button>
              )}
            </div>
          }
        />
      </div>
    </form>
  );
}

/** 체크박스 묶음. 비활성 옵션은 이미 고른 경우에만 보인다 */
function Checks({
  legend,
  options,
  picked,
  error,
  onChange,
}: {
  legend: string;
  options: { id: string; label: string; active: boolean; order: number }[];
  picked: string[];
  error: string | undefined;
  onChange: (next: string[]) => void;
}) {
  const shown = options.filter((o) => o.active || picked.includes(o.id)).sort((a, b) => a.order - b.order);
  return (
    <fieldset className="stack">
      <legend className="field__label">{legend}</legend>
      {shown.length === 0 ? (
        <span className="field__hint">옵션 관리에서 먼저 항목을 추가하세요</span>
      ) : (
        <div className="cluster">
          {shown.map((o) => (
            <label key={o.id} className="check">
              <input
                type="checkbox"
                checked={picked.includes(o.id)}
                onChange={(e) => onChange(e.target.checked ? [...picked, o.id] : picked.filter((p) => p !== o.id))}
              />
              {o.label}
              {!o.active && " (비활성)"}
            </label>
          ))}
        </div>
      )}
      {error && <span className="field__error">{error}</span>}
    </fieldset>
  );
}

/** 반복 입력 묶음: 추가·삭제·위아래 이동 */
function Repeat<T>({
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
