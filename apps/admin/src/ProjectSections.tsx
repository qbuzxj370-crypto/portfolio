import { PROJECT_SECTIONS, type ProjectSectionKey, type SectionState } from "@portfolio/shared";
import type { ReactNode } from "react";
import type { AiUsageDraft, Draft, FeatureDraft, FigureDraft, ProblemDraft, ResultDraft, TroubleshootingDraft } from "./draft";
import type { FieldError } from "./api";
import { describedBy, Field, Fold, Repeat } from "./ui";

/**
 * 프로젝트 상세 섹션 편집 (DD-022). 화면 순서와 같은 순서로 섹션마다 묶고,
 * 섹션마다 상태(표시 중·꺼짐·내용 없음)와 표시 여부를 보여 준다.
 * 섹션은 내용이 있고 꺼져 있지 않을 때만 상세 페이지에 보인다.
 */

const STATE_LABEL: Record<SectionState, string> = { shown: "표시 중", hidden: "꺼짐", empty: "내용 없음" };

type Errors = Record<string, string>;
type Set = <K extends keyof Draft>(key: K, value: Draft[K]) => void;

interface Props {
  draft: Draft;
  set: Set;
  errors: Errors;
  fields: FieldError[];
  /** 섹션마다 적은 항목 수 */
  counts: Record<ProjectSectionKey, number>;
  errorAt: (errors: Errors, prefix: string) => string | undefined;
  states: Record<ProjectSectionKey, SectionState>;
  /** 이미지 파일을 저장소에 업로드하고 공개 경로를 돌려준다 */
  uploadImage: (file: File, done: (path: string) => void) => void;
  uploading: boolean;
}

function TextInput({ id, label, hint, error, value, onChange }: { id: string; label: string; hint?: string; error?: string; value: string; onChange: (v: string) => void }) {
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <input className="input" value={value} onChange={(e) => onChange(e.target.value)} {...describedBy(id, error, Boolean(hint))} />
    </Field>
  );
}

function TextArea({ id, label, hint, error, value, onChange }: { id: string; label: string; hint?: string; error?: string; value: string; onChange: (v: string) => void }) {
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <textarea className="input input--area" value={value} onChange={(e) => onChange(e.target.value)} {...describedBy(id, error, Boolean(hint))} />
    </Field>
  );
}

/** 이미지 한 장 고르기: 고르면 바로 저장소에 업로드하고 경로를 칸에 넣는다 */
function ImagePick({ id, label, hint, error, value, uploading, onPick, onClear }: { id: string; label: string; hint: string; error?: string; value: string | null; uploading: boolean; onPick: (file: File) => void; onClear?: () => void }) {
  return (
    <Field id={id} label={label} hint={hint} error={error}>
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        disabled={uploading}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onPick(file);
          e.target.value = "";
        }}
        {...describedBy(id, error, true)}
      />
      <span className="cluster">
        <span className="t-small">{value ?? "이미지 없음"}</span>
        {value && onClear && (
          <button type="button" className="chip" onClick={onClear}>
            연결 해제
          </button>
        )}
      </span>
    </Field>
  );
}

/** 섹션 묶음: 접힌 제목 옆에 상태와 항목 수, 펼치면 표시 여부와 내용 */
function Section({ sectionKey, hint, draft, set, fields, counts, states, children }: { sectionKey: ProjectSectionKey; hint: string; children: ReactNode } & Pick<Props, "draft" | "set" | "fields" | "counts" | "states">) {
  const label = PROJECT_SECTIONS.find((s) => s.key === sectionKey)?.label ?? sectionKey;
  const hidden = draft.hiddenSections.includes(sectionKey);
  return (
    <Fold
      title={label}
      fields={fields}
      paths={[sectionKey]}
      summary={
        <>
          <span className={states[sectionKey] === "shown" ? "tag tag--strong" : "tag"}>{STATE_LABEL[states[sectionKey]]}</span>
          {counts[sectionKey] > 0 && <span className="t-small t-muted">{counts[sectionKey]}개</span>}
        </>
      }
    >
      <div className="cluster">
        <label className="check">
          <input
            type="checkbox"
            checked={!hidden}
            onChange={(e) =>
              set("hiddenSections", e.target.checked ? draft.hiddenSections.filter((k) => k !== sectionKey) : [...draft.hiddenSections, sectionKey])
            }
          />
          상세 페이지에 표시
        </label>
        <span className="field__hint">{hint}</span>
      </div>
      {children}
    </Fold>
  );
}

export function ProjectSections({ draft, set, errors, fields, counts, errorAt, states, uploadImage, uploading }: Props) {
  const common = { draft, set, fields, counts, states };
  const e = (path: string) => errors[path];
  return (
    <>
      <Section sectionKey="problems" hint="누가 무엇이 불편했고 무엇을 목표로 했나. 최대 3개" {...common}>
        <Repeat<ProblemDraft>
          legend="문제"
          hint="제목 60자, 설명 200자 이하"
          items={draft.problems}
          max={3}
          blank={{ title: "", detail: "" }}
          onChange={(v) => set("problems", v)}
          render={(item, i, update) => (
            <>
              <TextInput id={`problem-${i}-title`} label="제목" error={e(`problems.${i}.title`)} value={item.title} onChange={(title) => update({ title })} />
              <TextArea id={`problem-${i}-detail`} label="설명" error={e(`problems.${i}.detail`)} value={item.detail} onChange={(detail) => update({ detail })} />
            </>
          )}
        />
      </Section>

      <Section sectionKey="features" hint="사용자에게 보이는 기능. 최대 8개" {...common}>
        <Repeat<FeatureDraft>
          legend="기능"
          hint="화면 캡처와 근거 링크는 선택"
          items={draft.features}
          max={8}
          blank={{ title: "", description: "", image: null, evidence: "" }}
          onChange={(v) => set("features", v)}
          render={(item, i, update) => (
            <>
              <TextInput id={`feature-${i}-title`} label="기능 이름" hint="60자 이하" error={e(`features.${i}.title`)} value={item.title} onChange={(title) => update({ title })} />
              <TextArea id={`feature-${i}-description`} label="설명" hint="200자 이하" error={e(`features.${i}.description`)} value={item.description} onChange={(description) => update({ description })} />
              <ImagePick
                id={`feature-${i}-image`}
                label="화면 캡처"
                hint="JPEG·PNG·WebP, 2MB 이하. 고르면 바로 저장소에 업로드됩니다"
                error={e(`features.${i}.image`)}
                value={item.image}
                uploading={uploading}
                onPick={(file) => uploadImage(file, (image) => update({ image }))}
                onClear={() => update({ image: null })}
              />
              <TextInput id={`feature-${i}-evidence`} label="근거 링크" hint="구현한 코드·PR·커밋. https://로 시작. 비워도 됨" error={e(`features.${i}.evidence`)} value={item.evidence} onChange={(evidence) => update({ evidence })} />
            </>
          )}
        />
      </Section>

      <Section sectionKey="highlights" hint="팀 프로젝트에서 본인이 구현한 범위" {...common}>
        <TextArea id="highlights" label="항목" hint="한 줄에 하나" error={errorAt(errors, "highlights")} value={draft.highlights} onChange={(v) => set("highlights", v)} />
      </Section>

      <Section sectionKey="figures" hint="시스템·배포 아키텍처, ERD, 유즈케이스 등. 최대 12개. 앞의 4장이 먼저 보이고 나머지는 펼쳐서 봄" {...common}>
        <Repeat<FigureDraft>
          legend="그림"
          hint="ERD처럼 큰 그림은 글자가 읽히는 해상도로 올립니다"
          items={draft.figures}
          max={12}
          blank={{ title: "", description: "", image: null }}
          onChange={(v) => set("figures", v)}
          render={(item, i, update) => (
            <>
              <TextInput id={`figure-${i}-title`} label="제목" hint="60자 이하" error={e(`figures.${i}.title`)} value={item.title} onChange={(title) => update({ title })} />
              <TextArea id={`figure-${i}-description`} label="설명" hint="200자 이하. 비워도 됨" error={e(`figures.${i}.description`)} value={item.description} onChange={(description) => update({ description })} />
              <ImagePick
                id={`figure-${i}-image`}
                label="이미지 (필수)"
                hint="JPEG·PNG·WebP, 2MB 이하. 고르면 바로 저장소에 업로드됩니다"
                error={e(`figures.${i}.image`)}
                value={item.image}
                uploading={uploading}
                onPick={(file) => uploadImage(file, (image) => update({ image }))}
              />
            </>
          )}
        />
      </Section>

      <Section sectionKey="decisions" hint="무엇을 골랐고 무엇과 비교했고 왜 골랐나. 최대 6개" {...common}>
        <Repeat<Draft["decisions"][number]>
          legend="의사결정"
          hint="이유는 필수"
          items={draft.decisions}
          max={6}
          blank={{ choice: "", alternatives: "", reason: "", evidence: "" }}
          onChange={(v) => set("decisions", v)}
          render={(item, i, update) => (
            <>
              <TextInput id={`decision-${i}-choice`} label="고른 것" error={e(`decisions.${i}.choice`)} value={item.choice} onChange={(choice) => update({ choice })} />
              <TextArea id={`decision-${i}-alt`} label="검토한 대안" hint="한 줄에 하나, 최대 5개" error={errorAt(errors, `decisions.${i}.alternatives`)} value={item.alternatives} onChange={(alternatives) => update({ alternatives })} />
              <TextArea id={`decision-${i}-reason`} label="이유" hint="300자 이하" error={e(`decisions.${i}.reason`)} value={item.reason} onChange={(reason) => update({ reason })} />
              <TextInput id={`decision-${i}-evidence`} label="근거 링크" hint="https://로 시작. 비워도 됨" error={e(`decisions.${i}.evidence`)} value={item.evidence} onChange={(evidence) => update({ evidence })} />
            </>
          )}
        />
      </Section>

      <Section sectionKey="troubleshooting" hint="증상 → 원인 → 해결 → 결과. 최대 6개. 첫 번째 항목이 첫 화면 트러블슈팅에 대표로 보임" {...common}>
        <Repeat<TroubleshootingDraft>
          legend="트러블슈팅"
          hint="각 300자 이하. 결과 칸을 모두 비우면 결과 없이 저장합니다"
          items={draft.troubleshooting}
          max={6}
          blank={{ title: "", symptom: "", cause: "", solution: "", evidence: "", metric: "", before: "", after: "", condition: "" }}
          onChange={(v) => set("troubleshooting", v)}
          render={(item, i, update) => (
            <>
              <TextInput id={`trouble-${i}-title`} label="제목" hint="80자 이하" error={e(`troubleshooting.${i}.title`)} value={item.title} onChange={(title) => update({ title })} />
              <TextArea id={`trouble-${i}-symptom`} label="증상" error={e(`troubleshooting.${i}.symptom`)} value={item.symptom} onChange={(symptom) => update({ symptom })} />
              <TextArea id={`trouble-${i}-cause`} label="원인" error={e(`troubleshooting.${i}.cause`)} value={item.cause} onChange={(cause) => update({ cause })} />
              <TextArea id={`trouble-${i}-solution`} label="해결" error={e(`troubleshooting.${i}.solution`)} value={item.solution} onChange={(solution) => update({ solution })} />
              <div className="form-grid">
                <TextInput id={`trouble-${i}-metric`} label="결과 지표" error={e(`troubleshooting.${i}.result.metric`)} value={item.metric} onChange={(metric) => update({ metric })} />
                <TextInput id={`trouble-${i}-before`} label="전" hint="비우면 단일 측정값" error={e(`troubleshooting.${i}.result.before`)} value={item.before} onChange={(before) => update({ before })} />
                <TextInput id={`trouble-${i}-after`} label="후" hint="단위 포함" error={e(`troubleshooting.${i}.result.after`)} value={item.after} onChange={(after) => update({ after })} />
              </div>
              <TextInput id={`trouble-${i}-condition`} label="측정 조건" hint="결과를 적으면 필수" error={e(`troubleshooting.${i}.result.condition`)} value={item.condition} onChange={(condition) => update({ condition })} />
              <TextInput id={`trouble-${i}-evidence`} label="근거 링크" hint="https://로 시작. 비워도 됨" error={e(`troubleshooting.${i}.evidence`)} value={item.evidence} onChange={(evidence) => update({ evidence })} />
            </>
          )}
        />
      </Section>

      <Section sectionKey="results" hint="측정한 것만. 측정 조건(환경·도구·부하·기간)은 필수. 최대 6개" {...common}>
        <Repeat<ResultDraft>
          legend="성과 지표"
          hint="값은 단위를 포함해 적습니다"
          items={draft.results}
          max={6}
          blank={{ metric: "", before: "", after: "", condition: "" }}
          onChange={(v) => set("results", v)}
          render={(item, i, update) => (
            <>
              <div className="form-grid">
                <TextInput id={`result-${i}-metric`} label="지표" error={e(`results.${i}.metric`)} value={item.metric} onChange={(metric) => update({ metric })} />
                <TextInput id={`result-${i}-before`} label="전" hint="비우면 단일 측정값" error={e(`results.${i}.before`)} value={item.before} onChange={(before) => update({ before })} />
                <TextInput id={`result-${i}-after`} label="후" hint="단위 포함 (예: 200ms)" error={e(`results.${i}.after`)} value={item.after} onChange={(after) => update({ after })} />
              </div>
              <TextInput id={`result-${i}-condition`} label="측정 조건" error={e(`results.${i}.condition`)} value={item.condition} onChange={(condition) => update({ condition })} />
            </>
          )}
        />
      </Section>

      <Section sectionKey="verification" hint="테스트 종류, CI, 측정 방법" {...common}>
        <TextArea id="verification" label="항목" hint="한 줄에 하나, 최대 8개" error={errorAt(errors, "verification")} value={draft.verification} onChange={(v) => set("verification", v)} />
      </Section>

      <Section sectionKey="collaboration" hint="브랜치 전략, 코드 리뷰, 일정 관리 방식" {...common}>
        <TextArea id="collaboration" label="항목" hint="한 줄에 하나, 최대 6개" error={errorAt(errors, "collaboration")} value={draft.collaboration} onChange={(v) => set("collaboration", v)} />
      </Section>

      <Section sectionKey="retrospective" hint="KPT. 세 칸이 모두 비면 표시하지 않습니다" {...common}>
        <TextArea id="keep" label="Keep (유지할 점)" hint="한 줄에 하나, 최대 5개" error={errorAt(errors, "retrospective.keep")} value={draft.keep} onChange={(v) => set("keep", v)} />
        <TextArea id="problem" label="Problem (문제점)" hint="한 줄에 하나, 최대 5개" error={errorAt(errors, "retrospective.problem")} value={draft.problem} onChange={(v) => set("problem", v)} />
        <TextArea id="try" label="Try (시도할 점)" hint="한 줄에 하나, 최대 5개. 이미 시도한 일은 트러블슈팅에" error={errorAt(errors, "retrospective.try")} value={draft.try} onChange={(v) => set("try", v)} />
      </Section>

      <Section sectionKey="aiUsage" hint="도구, 쓴 곳, 결과를 검증한 방법. 최대 6개" {...common}>
        <Repeat<AiUsageDraft>
          legend="AI 활용"
          hint="도구 40자, 나머지 200자 이하"
          items={draft.aiUsage}
          max={6}
          blank={{ tool: "", usage: "", verification: "" }}
          onChange={(v) => set("aiUsage", v)}
          render={(item, i, update) => (
            <>
              <TextInput id={`ai-${i}-tool`} label="도구" error={e(`aiUsage.${i}.tool`)} value={item.tool} onChange={(tool) => update({ tool })} />
              <TextArea id={`ai-${i}-usage`} label="쓴 곳" error={e(`aiUsage.${i}.usage`)} value={item.usage} onChange={(usage) => update({ usage })} />
              <TextArea id={`ai-${i}-verification`} label="검증 방법" error={e(`aiUsage.${i}.verification`)} value={item.verification} onChange={(verification) => update({ verification })} />
            </>
          )}
        />
      </Section>

      <Section sectionKey="recognition" hint="실제로 있는 사실만. 상세 제목 아래와 목록 카드에 보입니다" {...common}>
        <TextArea id="recognition" label="항목" hint="한 줄에 하나, 최대 5개" error={errorAt(errors, "recognition")} value={draft.recognition} onChange={(v) => set("recognition", v)} />
      </Section>
    </>
  );
}
