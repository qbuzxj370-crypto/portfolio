import { type ProfileItem, profileSchema, REPEATABLE_SECTION_TYPES, SINGLE_SECTION_TYPES, sectionListSchema } from "@portfolio/shared";
import { useCallback, useEffect, useState } from "react";
import { ApiFailure, type FieldError, getProfile, getSections, putProfile, putSections } from "./api";
import {
  fromProfileDraft,
  fromSectionsDraft,
  type LinkItemDraft,
  newSection,
  type ProfileDraft,
  SECTION_TYPE_LABELS,
  type SectionDraft,
  type TimelineItemDraft,
  toProfileDraft,
  toSectionDraft,
} from "./siteDraft";
import { DragHandle, describedBy, ErrorSummary, Field, fieldMap, issuesToFields, MoveButtons, move, Repeat, Status, useAction, useDragSort, useUnsaved } from "./ui";

/**
 * 사이트 (#/site): 내 정보(맨 위 첫 화면·연락), 프로필 항목, 홈 섹션 목록 (DD-021).
 * 둘 다 파일 전체를 한 번에 저장한다. 섹션 순서는 화면 위치로 정한다.
 */
export function Site() {
  return (
    <div className="stack stack--lg">
      <ProfileEditor />
      <SectionsEditor />
    </div>
  );
}

/** 저장 실패 처리 공통: 서버 422의 필드 오류를 보이고 다시 던진다 */
const keepFields = (setFields: (f: FieldError[]) => void) => (error: unknown) => {
  if (error instanceof ApiFailure) setFields(error.fields);
  throw error;
};

const PROFILE_FIELDS: { key: keyof ProfileDraft; label: string; hint?: string; type?: string }[] = [
  { key: "name", label: "이름" },
  { key: "headline", label: "페이지 소개", hint: "첫 화면의 큰 글씨. 예: 백엔드 개발자 포트폴리오. 40자 이하" },
  { key: "status", label: "상태", hint: "예: 2027년 2월 졸업 예정, 신입 백엔드 지원. 비우면 숨김" },
  { key: "email", label: "이메일", type: "email" },
  { key: "github", label: "GitHub", hint: "https://로 시작. 비우면 숨김", type: "url" },
  { key: "resume", label: "이력서 PDF", type: "url" },
  { key: "blog", label: "기술 글", type: "url" },
  { key: "notion", label: "Notion", type: "url" },
];

function ProfileEditor() {
  const [saved, setSaved] = useState<ProfileDraft | null>(null);
  const [draft, setDraft] = useState<ProfileDraft | null>(null);
  const [fields, setFields] = useState<FieldError[]>([]);
  const [loadError, setLoadError] = useState(false);
  const action = useAction();

  const load = useCallback(() => {
    setLoadError(false);
    getProfile()
      .then((p) => {
        setSaved(toProfileDraft(p));
        setDraft(toProfileDraft(p));
        setFields([]);
      })
      .catch(() => setLoadError(true));
  }, []);
  useEffect(load, [load]);

  const dirty = draft !== null && saved !== null && JSON.stringify(fromProfileDraft(draft)) !== JSON.stringify(fromProfileDraft(saved));
  useUnsaved(dirty);

  if (loadError) return <p className="t-small">내 정보를 불러오지 못했습니다.</p>;
  if (!draft || !saved) return <p className="t-muted">불러오는 중…</p>;

  const body = fromProfileDraft(draft);
  const errors = fieldMap(fields);
  const labelOf = (path: string) => PROFILE_FIELDS.find((f) => f.key === path)?.label ?? path;

  const submit = () => {
    const parsed = profileSchema.safeParse(body);
    if (!parsed.success) return setFields(issuesToFields(parsed.error));
    setFields([]);
    action.run(async () => {
      await putProfile(parsed.data).catch(keepFields(setFields));
      setSaved(draft);
    }, "내 정보를 저장했습니다.");
  };

  return (
    <section className="fieldset" aria-labelledby="profile-title">
      <h2 className="fieldset__legend" id="profile-title">
        내 정보
      </h2>
      <p className="field__hint">맨 위 첫 화면과 연락 섹션에 보입니다.</p>
      <ErrorSummary fields={fields} labels={labelOf} />
      <div className="form-grid">
        {PROFILE_FIELDS.map((f) => (
          <Field key={f.key} id={`profile-${f.key}`} label={f.label} hint={f.hint} error={errors[f.key]}>
            <input
              className="input"
              type={f.type ?? "text"}
              value={draft[f.key]}
              onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
              {...describedBy(`profile-${f.key}`, errors[f.key], !!f.hint)}
            />
          </Field>
        ))}
      </div>
      <div className="cluster">
        <button type="button" className="btn btn--primary" disabled={!dirty || action.busy} onClick={submit}>
          내 정보 저장
        </button>
        {dirty && (
          <button type="button" className="btn" disabled={action.busy} onClick={() => setDraft(saved)}>
            되돌리기
          </button>
        )}
      </div>
      <Status action={action} conflict={<Reload onClick={() => { action.reset(); load(); }} />} />
    </section>
  );
}

function Reload({ onClick }: { onClick: () => void }) {
  return (
    <div className="cluster">
      <button type="button" className="btn" onClick={onClick}>
        최신 내용 불러오기 (바꾼 내용 버림)
      </button>
    </div>
  );
}

function SectionsEditor() {
  const [saved, setSaved] = useState<string>("");
  const [drafts, setDrafts] = useState<SectionDraft[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [fields, setFields] = useState<FieldError[]>([]);
  const [loadError, setLoadError] = useState(false);
  const action = useAction();
  const drag = useDragSort(drafts ?? [], setDrafts, !action.busy);

  const load = useCallback(() => {
    setLoadError(false);
    getSections()
      .then((list) => {
        const next = list.sections.map(toSectionDraft);
        setDrafts(next);
        setSaved(JSON.stringify(fromSectionsDraft(next)));
        setFields([]);
      })
      .catch(() => setLoadError(true));
  }, []);
  useEffect(load, [load]);

  const body = drafts && fromSectionsDraft(drafts);
  const dirty = body !== null && JSON.stringify(body) !== saved;
  useUnsaved(dirty);

  if (loadError) return <p className="t-small">홈 섹션을 불러오지 못했습니다.</p>;
  if (!drafts || !body) return <p className="t-muted">불러오는 중…</p>;

  const update = (i: number, patch: Partial<SectionDraft>) => setDrafts(drafts.map((d, j) => (j === i ? { ...d, ...patch } : d)));
  const present = new Set(drafts.map((d) => d.type));
  const labelOf = (path: string) => {
    const [, index, ...rest] = path.split(".");
    const d = index === undefined ? undefined : drafts[Number(index)];
    return d ? `${d.title || SECTION_TYPE_LABELS[d.type]} 섹션${rest.length ? ` ${rest.join(".")}` : ""}` : path;
  };

  const submit = () => {
    const parsed = sectionListSchema.safeParse(body);
    if (!parsed.success) return setFields(issuesToFields(parsed.error));
    setFields([]);
    action.run(async () => {
      await putSections(parsed.data).catch(keepFields(setFields));
      setSaved(JSON.stringify(body));
      setDrafts(drafts.map((d) => ({ ...d, saved: true })));
    }, "홈 섹션을 저장했습니다.");
  };

  const add = (type: SectionDraft["type"]) => {
    const section = newSection(type, drafts.map((d) => d.id));
    setDrafts([...drafts, section]);
    setOpen(section.id);
  };

  const profileIndex = drafts.findIndex((d) => d.type === "profile");
  const profile = drafts[profileIndex];

  return (
    <>
      {profile && (
        <section className="fieldset" aria-labelledby="profile-items-title">
          <h2 className="fieldset__legend" id="profile-items-title">
            프로필
          </h2>
          <p className="field__hint">{`"${profile.title}" 섹션에 보이는 항목입니다. 홈 섹션과 같은 파일이라 아래의 저장 버튼으로 함께 저장합니다.`}</p>
          <SectionContent draft={profile} onChange={(patch) => update(profileIndex, patch)} />
        </section>
      )}
      <section className="fieldset" aria-labelledby="sections-title">
        <h2 className="fieldset__legend" id="sections-title">
          홈 섹션
        </h2>
        <p className="field__hint">맨 위 첫 화면 아래에 이 순서로 보이고, 머리글 메뉴도 이 순서입니다. 손잡이(⠿)를 끌어 옮기거나 ↑↓(Shift+클릭은 맨 위·맨 아래)로 옮기세요.</p>
        <ErrorSummary fields={fields} labels={labelOf} />

        <ol className="rows">
          {drafts.map((d, i) => (
            <li key={d.saved ? d.id : `new-${i}`} className={drag.dragging === i ? "row is-dragging" : "row"} {...drag.target(i)}>
              <DragHandle label={d.title || SECTION_TYPE_LABELS[d.type]} {...drag.source(i)} />
              <span className="row__num">{String(i + 1).padStart(2, "0")}</span>
              <span className="stack row__main">
                <span className="cluster">
                  <span className="tag">{SECTION_TYPE_LABELS[d.type]}</span>
                  <input className="input" aria-label={`${SECTION_TYPE_LABELS[d.type]} 섹션 제목`} value={d.title} onChange={(e) => update(i, { title: e.target.value })} />
                  <label className="check">
                    <input type="checkbox" checked={d.visible} onChange={(e) => update(i, { visible: e.target.checked })} />
                    표시
                  </label>
                </span>
                <span className="cluster">
                  <label className="field__hint" htmlFor={`section-id-${i}`}>
                    주소 #
                  </label>
                  <input id={`section-id-${i}`} className="input" value={d.id} readOnly={d.saved} onChange={(e) => update(i, { id: e.target.value })} />
                </span>
                {open === d.id && <SectionContent draft={d} onChange={(patch) => update(i, patch)} />}
              </span>
              <span className="cluster">
                <MoveButtons label={d.title || SECTION_TYPE_LABELS[d.type]} index={i} length={drafts.length} onMove={(by) => setDrafts(move(drafts, i, by))} />
                {d.type !== "tech" && d.type !== "projects" && d.type !== "contact" && d.type !== "profile" && (
                  <button type="button" className="chip" aria-expanded={open === d.id} onClick={() => setOpen(open === d.id ? null : d.id)}>
                    {open === d.id ? "내용 닫기" : "내용 편집"}
                  </button>
                )}
                <button
                  type="button"
                  className="chip"
                  onClick={() => {
                    if (window.confirm(`"${d.title}" 섹션을 목록에서 뺄까요? 저장해야 반영됩니다.`)) setDrafts(drafts.filter((_, j) => j !== i));
                  }}
                >
                  빼기
                </button>
              </span>
            </li>
          ))}
        </ol>

        <div className="stack">
          <span className="field__label">섹션 추가</span>
          <div className="cluster">
            {REPEATABLE_SECTION_TYPES.map((type) => (
              <button key={type} type="button" className="chip" onClick={() => add(type)}>
                {SECTION_TYPE_LABELS[type]}
              </button>
            ))}
            {SINGLE_SECTION_TYPES.filter((type) => !present.has(type)).map((type) => (
              <button key={type} type="button" className="chip" onClick={() => add(type)}>
                {SECTION_TYPE_LABELS[type]}
              </button>
            ))}
          </div>
          <span className="field__hint">프로필·기술·프로젝트·연락은 하나씩만 둘 수 있습니다. 프로필 항목은 위의 프로필에서 고치고 기술·프로젝트·연락의 내용은 옵션·프로젝트·내 정보에서 옵니다.</span>
        </div>

        <div className="savebar cluster">
          <button type="button" className="btn btn--primary" disabled={!dirty || action.busy} onClick={submit}>
            홈 섹션 저장
          </button>
          {dirty && (
            <button type="button" className="btn" disabled={action.busy} onClick={load}>
              되돌리기
            </button>
          )}
        </div>
        <Status action={action} conflict={<Reload onClick={() => { action.reset(); load(); }} />} />
      </section>
    </>
  );
}

/** 섹션 안에 내용을 담는 종류(프로필·타임라인·텍스트·링크)의 내용 편집 */
function SectionContent({ draft, onChange }: { draft: SectionDraft; onChange: (patch: Partial<SectionDraft>) => void }) {
  const id = (name: string, i: number) => `${draft.id}-${name}-${i}`;
  if (draft.type === "profile") {
    return (
      <Repeat<ProfileItem>
        legend="항목"
        hint="예: 학력, 희망 직무, 병역. 화면에 이 순서로 보입니다"
        items={draft.facts}
        max={20}
        blank={{ label: "", value: "" }}
        onChange={(facts) => onChange({ facts })}
        render={(fact, i, update) => (
          <div className="form-grid">
            <Field id={id("flabel", i)} label="항목명" hint="20자 이하">
              <input id={id("flabel", i)} className="input" value={fact.label} onChange={(e) => update({ label: e.target.value })} />
            </Field>
            <Field id={id("fvalue", i)} label="내용" hint="100자 이하">
              <input id={id("fvalue", i)} className="input" value={fact.value} onChange={(e) => update({ value: e.target.value })} />
            </Field>
          </div>
        )}
      />
    );
  }
  if (draft.type === "timeline") {
    return (
      <Repeat<TimelineItemDraft>
        legend="항목"
        hint="경력·교육·활동·수상 등. 화면에 이 순서로 보입니다"
        items={draft.items}
        max={50}
        blank={{ title: "", organization: "", label: "", start: "", end: "", description: "" }}
        onChange={(items) => onChange({ items })}
        render={(item, i, update) => (
          <div className="form-grid">
            <Field id={id("title", i)} label="제목">
              <input id={id("title", i)} className="input" value={item.title} onChange={(e) => update({ title: e.target.value })} />
            </Field>
            <Field id={id("org", i)} label="기관" hint="비워도 됨">
              <input id={id("org", i)} className="input" value={item.organization} onChange={(e) => update({ organization: e.target.value })} />
            </Field>
            <Field id={id("label", i)} label="표시" hint="예: 교육, 수상. 비워도 됨">
              <input id={id("label", i)} className="input" value={item.label} onChange={(e) => update({ label: e.target.value })} />
            </Field>
            <Field id={id("start", i)} label="시작 월">
              <input id={id("start", i)} className="input" type="month" value={item.start} onChange={(e) => update({ start: e.target.value })} />
            </Field>
            <Field id={id("end", i)} label="종료 월" hint="비우면 현재">
              <input id={id("end", i)} className="input" type="month" value={item.end} onChange={(e) => update({ end: e.target.value })} />
            </Field>
            <Field id={id("desc", i)} label="설명" hint="300자 이하, 비워도 됨">
              <input id={id("desc", i)} className="input" value={item.description} onChange={(e) => update({ description: e.target.value })} />
            </Field>
          </div>
        )}
      />
    );
  }
  if (draft.type === "text") {
    return (
      <Repeat<string>
        legend="문단"
        hint="1~10개, 문단마다 1000자 이하"
        items={draft.paragraphs}
        max={10}
        blank=""
        onChange={(paragraphs) => onChange({ paragraphs })}
        // 문단은 문자열이라 Repeat의 update(객체 병합) 대신 자리를 바꿔 끼운다
        render={(paragraph, i) => (
          <textarea
            className="input input--area"
            aria-label={`문단 ${i + 1}`}
            value={paragraph}
            onChange={(e) => onChange({ paragraphs: draft.paragraphs.map((p, j) => (j === i ? e.target.value : p)) })}
          />
        )}
      />
    );
  }
  return (
    <Repeat<LinkItemDraft>
      legend="링크"
      hint="https:// 주소만. 화면에 이 순서로 보입니다"
      items={draft.links}
      max={50}
      blank={{ title: "", url: "", description: "" }}
      onChange={(links) => onChange({ links })}
      render={(link, i, update) => (
        <div className="form-grid">
          <Field id={id("ltitle", i)} label="제목">
            <input id={id("ltitle", i)} className="input" value={link.title} onChange={(e) => update({ title: e.target.value })} />
          </Field>
          <Field id={id("url", i)} label="주소">
            <input id={id("url", i)} className="input" type="url" value={link.url} onChange={(e) => update({ url: e.target.value })} />
          </Field>
          <Field id={id("ldesc", i)} label="설명" hint="비워도 됨">
            <input id={id("ldesc", i)} className="input" value={link.description} onChange={(e) => update({ description: e.target.value })} />
          </Field>
        </div>
      )}
    />
  );
}
