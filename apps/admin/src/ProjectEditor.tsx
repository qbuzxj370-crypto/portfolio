import { type OptionList, PROJECT_SECTIONS, projectCreateSchema, sectionStates, type TechStackList } from "@portfolio/shared";
import { useCallback, useEffect, useState } from "react";
import { ApiFailure, createProject, type FieldError, getOptions, getProject, listProjects, updateProject, uploadImage } from "./api";
import { type AvailabilityState, type Draft, emptyDraft, fromDraft, type LinkDraft, type NodeDraft, sameDraft, type TermDraft, toDraft } from "./draft";
import { ProjectSections } from "./ProjectSections";
import { describedBy, ErrorSummary, Field, Fold, fieldMap, goAfterSave, issuesToFields, Repeat, Status, useAction, useUnsaved } from "./ui";

const LABELS: Record<string, string> = {
  id: "ID",
  title: "제목",
  description: "한 줄 소개",
  flow: "사용 흐름",
  glossary: "핵심 용어",
  period: "기간",
  type: "유형",
  teamSize: "팀 인원",
  categories: "카테고리",
  role: "역할",
  techStack: "기술",
  projectTech: "함께 사용한 기술",
  availability: "서비스 상태",
  "availability.note": "서비스 상태 안내",
  ...Object.fromEntries(PROJECT_SECTIONS.map((s) => [s.key, s.label])),
  "retrospective.keep": "회고 Keep",
  "retrospective.problem": "회고 Problem",
  "retrospective.try": "회고 Try",
  aiUsage: "AI 활용",
  recognition: "수상·외부 평가",
  hiddenSections: "섹션 표시 여부",
  links: "링크",
  "links.video": "시연 영상 링크",
  "links.extra": "기타 자료",
  image: "대표 이미지",
  diagram: "구조도",
  visible: "표시",
  featured: "대표",
  "links.github": "GitHub 링크",
  "links.demo": "데모 링크",
  "links.notion": "Notion 링크",
  "period.end": "종료 월",
};
/** 반복 그룹 안의 칸 이름 */
const SUB_LABELS: Record<string, string> = {
  choice: "고른 것",
  alternatives: "검토한 대안",
  reason: "이유",
  metric: "지표",
  before: "전",
  after: "후",
  condition: "측정 조건",
  label: "이름",
  title: "제목",
  detail: "설명",
  description: "설명",
  image: "이미지",
  evidence: "근거 링크",
  symptom: "증상",
  cause: "원인",
  solution: "해결",
  result: "결과",
  tool: "도구",
  usage: "쓴 곳",
  verification: "검증 방법",
  url: "주소",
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
  useUnsaved(dirty);
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  if (loadError) return <p className="t-small">{loadError}</p>;
  if (!loaded) return <p className="t-muted">불러오는 중…</p>;

  const errors = fieldMap(fields);
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const text = (key: "id" | "title" | "description" | "start" | "end" | "teamSize" | "notion" | "github" | "demo" | "video" | "availabilityNote") => ({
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
      if (!id) goAfterSave(`#/projects/${parsed.data.id}`);
    }
  };

  /** 충돌 뒤 다시 저장: 최신 HEAD를 받아 온 뒤 지금 입력으로 저장한다 (다른 곳의 같은 프로젝트 수정은 덮어쓴다) */
  const retry = async () => {
    await (id ? getProject(id) : listProjects()).catch(() => null);
    await submit();
  };

  /** 이미지를 저장소에 업로드하고 경로를 넘긴다. 대표 이미지·기능 화면·설계 문서가 같이 쓴다 */
  const uploadTo = (file: File, done: (path: string) => void) => {
    const projectId = draft.id.trim();
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(projectId)) {
      setFields([{ path: "id", message: "이미지를 업로드하기 전에 ID를 먼저 정하세요. 파일 이름에 쓰입니다." }]);
      return;
    }
    save.reset();
    upload.run(async () => {
      const { image } = await uploadImage(file, projectId);
      done(image);
    }, "이미지를 저장소에 업로드했습니다. 프로젝트를 저장해야 연결됩니다.");
  };
  const pickImage = (file: File) =>
    uploadTo(file, (image) => {
      set("image", image);
      setPreview(URL.createObjectURL(file));
    });
  const body = fromDraft(draft);
  const counts = Object.fromEntries(PROJECT_SECTIONS.map(({ key }) => [key, Object.values(body[key]).flat().length])) as Parameters<typeof ProjectSections>[0]["counts"];
  const states = Object.fromEntries(sectionStates(body).map((x) => [x.key, x.state])) as Parameters<typeof ProjectSections>[0]["states"];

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

      <Fold title="기본" defaultOpen fields={fields} paths={["id", "title", "description", "flow", "glossary", "period", "type", "teamSize"]}>
        <div className="form-grid">
          <Field id="id" label="ID" hint={id ? "만든 뒤에는 바꿀 수 없습니다" : "영문 소문자·숫자·하이픈. 주소와 파일 이름에 쓰입니다"} error={errors.id}>
            <input {...text("id")} {...describedBy("id", errors.id, true)} readOnly={id !== null} autoComplete="off" />
          </Field>
          <Field id="title" label="제목" error={errors.title}>
            <input {...text("title")} {...describedBy("title", errors.title)} />
          </Field>
        </div>
        <Field id="description" label="한 줄 소개" hint="무엇인지 명사구로. 40자 이하, 마침표 없이" error={errors.description}>
          <input {...text("description")} {...describedBy("description", errors.description, true)} />
        </Field>
        <Field id="flow" label="사용 흐름" hint="사용자가 하는 일을 순서대로 한 줄에 하나, 최대 5개, 줄마다 100자 이하. 팀 구성·개발 경위는 쓰지 않음. 비우면 표시하지 않음" error={errors.flow}>
          <textarea className="input input--area" value={draft.flow} onChange={(e) => set("flow", e.target.value)} {...describedBy("flow", errors.flow, true)} />
        </Field>
        <Repeat<TermDraft>
          legend="핵심 용어"
          hint="주요 기능을 읽기 전에 알아야 할 서비스 고유 용어. 최대 5개, 용어 20자·풀이 100자 이하"
          items={draft.glossary}
          max={5}
          blank={{ term: "", meaning: "" }}
          onChange={(v) => set("glossary", v)}
          render={(item, i, update) => (
            <div className="form-grid">
              <Field id={`term-${i}`} label="용어" error={errors[`glossary.${i}.term`]}>
                <input className="input" value={item.term} onChange={(e) => update({ term: e.target.value })} {...describedBy(`term-${i}`, errors[`glossary.${i}.term`])} />
              </Field>
              <Field id={`term-${i}-meaning`} label="풀이" error={errors[`glossary.${i}.meaning`]}>
                <input className="input" value={item.meaning} onChange={(e) => update({ meaning: e.target.value })} {...describedBy(`term-${i}-meaning`, errors[`glossary.${i}.meaning`])} />
              </Field>
            </div>
          )}
        />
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
          <input type="checkbox" checked={draft.visible} onChange={(e) => set("visible", e.target.checked)} />
          공개 사이트에 표시 (끄면 목록·상세 페이지에서 빠지고 내용은 남음)
        </label>
        <label className="check">
          <input type="checkbox" checked={draft.featured} onChange={(e) => set("featured", e.target.checked)} />
          대표 프로젝트 (조건 없는 목록의 앞자리 최대 3개)
        </label>
      </Fold>

      <Fold title="분류" fields={fields} paths={["categories", "techStack", "projectTech", "role", "availability"]}>
        <Checks legend="카테고리" options={loaded.categories} picked={draft.categories} error={errorAt(errors, "categories")} onChange={(v) => set("categories", v)} />
        {[...loaded.tech.groups]
          .sort((a, b) => a.order - b.order)
          .map((group) => (
            <Checks
              key={group.id}
              legend={`기술 · ${group.label}`}
              options={loaded.tech.items.filter((item) => item.group === group.id)}
              picked={draft.techStack}
              error={undefined}
              onChange={(v) => {
                set("techStack", v);
                // 내 기술로 옮긴 항목은 함께 사용한 기술에서 뺀다 (두 목록은 겹칠 수 없다)
                set("projectTech", draft.projectTech.filter((t) => !v.includes(t)));
              }}
            />
          ))}
        {errorAt(errors, "techStack") && <span className="field__error">{errorAt(errors, "techStack")}</span>}
        <Checks
          legend="함께 사용한 기술 (팀에서 쓰였지만 내가 다루지 않은 기술)"
          hint="상세 개요에만 흐리게 보이고 홈 기술 집계·필터에는 들어가지 않습니다. 옵션 관리에서 비활성으로 등록한 기술도 고를 수 있습니다"
          options={loaded.tech.items.filter((item) => !draft.techStack.includes(item.id))}
          picked={draft.projectTech}
          error={errorAt(errors, "projectTech")}
          showInactive
          onChange={(v) => set("projectTech", v)}
        />
        <Field id="role" label="역할" hint="이 프로젝트에서 맡은 일. 한 줄에 하나" error={errorAt(errors, "role")}>
          <textarea className="input input--area" value={draft.role} onChange={(e) => set("role", e.target.value)} {...describedBy("role", errorAt(errors, "role"), true)} />
        </Field>
        <div className="form-grid">
          <Field id="availability" label="서비스 상태" hint="비우면 표시하지 않음" error={errorAt(errors, "availability.state")}>
            <select className="input" value={draft.availability} onChange={(e) => set("availability", e.target.value as AvailabilityState)} {...describedBy("availability", errorAt(errors, "availability.state"), true)}>
              <option value="">표시 안 함</option>
              <option value="live">운영 중</option>
              <option value="offline">서비스 종료</option>
              <option value="archived">보관</option>
            </select>
          </Field>
          {draft.availability !== "" && (
            <Field id="availabilityNote" label="안내" hint="예: 시연 영상을 참고해 주세요. 120자 이하" error={errors["availability.note"]}>
              <input {...text("availabilityNote")} {...describedBy("availabilityNote", errors["availability.note"], true)} />
            </Field>
          )}
        </div>
      </Fold>

      <ProjectSections draft={draft} set={set} errors={errors} fields={fields} counts={counts} errorAt={errorAt} states={states} uploadImage={uploadTo} uploading={upload.busy} />

      <Fold title="구조도" fields={fields} paths={["diagram"]} summary={draft.nodes.length > 0 && <span className="t-small t-muted">{draft.nodes.length}개</span>}>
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
      </Fold>

      <Fold title="링크와 이미지" fields={fields} paths={["links", "image"]}>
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
          <Field id="video" label="시연 영상" error={errors["links.video"]}>
            <input type="url" {...text("video")} {...describedBy("video", errors["links.video"])} />
          </Field>
        </div>
        <Repeat<LinkDraft>
          legend="기타 자료"
          hint="발표자료·보고서·기술 글 등. 이름 30자 이하, https://로 시작. 최대 6개"
          items={draft.extraLinks}
          max={6}
          blank={{ label: "", url: "" }}
          onChange={(v) => set("extraLinks", v)}
          render={(item, i, update) => (
            <div className="form-grid">
              <Field id={`extra-${i}-label`} label="이름" error={errors[`links.extra.${i}.label`]}>
                <input className="input" value={item.label} onChange={(e) => update({ label: e.target.value })} {...describedBy(`extra-${i}-label`, errors[`links.extra.${i}.label`])} />
              </Field>
              <Field id={`extra-${i}-url`} label="주소" error={errors[`links.extra.${i}.url`]}>
                <input type="url" className="input" value={item.url} onChange={(e) => update({ url: e.target.value })} {...describedBy(`extra-${i}-url`, errors[`links.extra.${i}.url`])} />
              </Field>
            </div>
          )}
        />
        <Field id="image" label="대표 이미지" hint="JPEG·PNG·WebP, 2MB 이하. 고르면 바로 저장소에 업로드됩니다" error={errors.image}>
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
        {preview && <img className="preview" src={preview} alt="업로드한 이미지 미리보기" />}
        <div className="cluster">
          <span className="t-small">{draft.image ?? "이미지 없음"}</span>
          {draft.image && (
            <button type="button" className="chip" onClick={() => set("image", null)}>
              연결 해제
            </button>
          )}
        </div>
      </Fold>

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
        <Status action={upload} deployNote={false} />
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

/** 체크박스 그룹. 비활성 옵션은 이미 고른 경우에만 보인다 */
function Checks({
  legend,
  hint,
  options,
  picked,
  error,
  showInactive = false,
  onChange,
}: {
  legend: string;
  hint?: string;
  options: { id: string; label: string; active: boolean; order: number }[];
  picked: string[];
  error: string | undefined;
  /** 비활성 옵션도 고를 수 있게 보인다 (함께 사용한 기술) */
  showInactive?: boolean;
  onChange: (next: string[]) => void;
}) {
  const shown = options.filter((o) => showInactive || o.active || picked.includes(o.id)).sort((a, b) => a.order - b.order);
  return (
    <fieldset className="stack">
      <legend className="field__label">{legend}</legend>
      {hint && <span className="field__hint">{hint}</span>}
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
