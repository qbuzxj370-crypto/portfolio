import { formatPeriod, type Project, typeLabel } from "@portfolio/shared";
import type { ComponentProps } from "react";
import type { SiteContent } from "../lib/content.server";
import { evidenceLabel } from "../lib/evidence";
import type { sheetData } from "../lib/sheet.server";
import { Figure, overviewPage, type Page, Qr, Sheets, Stat } from "./Sheet";

/**
 * 메인 화면의 제출용 PDF (DD-024). 메인 화면을 기준으로 한 지원 화면(DD-026)도 함께 쓴다. A4 세로 한 장이 .sheet 하나다.
 * 내용은 사이트와 같은 JSON에서 읽는다 (DD-012).
 * 페이지마다 넣는 항목 수는 고정하고 배열 앞에서부터 쓴다. 순서가 곧 중요도다.
 */
const LIMIT = { highlights: 4, decisions: 5, troubleshooting: 2, results: 4, verification: 5 } as const;

/**
 * 트러블슈팅은 2건을 넣고, 글이 짧아 페이지가 비면 3번째까지 넣는다.
 * 글자 수 1,100자는 A4 한 페이지에 3건이 들어간 실측 기준이다 (결과 수치가 있으면 한 건당 120자로 친다)
 */
// ponytail: 글자 수로 어림한다. 넘치면 출력 스크립트의 넘침 검사가 잡는다
const TROUBLESHOOTING_CHARS = 1100;
function pickTroubleshooting(p: Project): Project["troubleshooting"] {
  const size = (t: Project["troubleshooting"][number]) =>
    t.title.length + t.symptom.length + t.cause.length + t.solution.length + (t.result ? 120 : 0);
  const three = p.troubleshooting.slice(0, LIMIT.troubleshooting + 1);
  const fits = three.length > LIMIT.troubleshooting && three.reduce((n, t) => n + size(t), 0) <= TROUBLESHOOTING_CHARS;
  return fits ? three : p.troubleshooting.slice(0, LIMIT.troubleshooting);
}

/** 메인 PDF에 넣는 내용. 프로젝트는 앞에서부터 3건만 넣는다. 4건이면 표지와 프로젝트 요약이 한 페이지를 넘는다 */
export const mainContent = (content: SiteContent): SiteContent => ({ ...content, projects: content.projects.slice(0, 3) });

/** 본문에 QR로 넣을 주소 */
export function mainUrls({ projects, profile }: SiteContent, site: string | null): string[] {
  return [
    ...(site ? [site, ...projects.map((p) => `${site}projects/${p.id}/`)] : []),
    ...(profile.github ? [profile.github] : []),
    ...projects.flatMap((p) => [
      ...(p.links.github ? [p.links.github] : []),
      ...p.decisions.slice(0, LIMIT.decisions).flatMap((d) => (d.evidence ? [d.evidence] : [])),
      ...pickTroubleshooting(p).flatMap((t) => (t.evidence ? [t.evidence] : [])),
    ]),
  ];
}

type Data = ReturnType<typeof sheetData> &
  Pick<ComponentProps<typeof Sheets>, "role" | "site" | "qr"> & {
    /** 지원 화면에서만 넘기는 프로젝트별 담당 업무 */
    duties?: Record<string, string>;
  };

/**
 * 시스템 구조 페이지 그림 2장: 전체 구조 그림과 그다음 구조 그림(배포·컴포넌트·ERD 등). 구조 그림이 없으면 첫 그림
 */
// ponytail: 제목으로 고른다. 맞지 않는 프로젝트가 생기면 figure에 PDF 표시 여부 필드를 둔다
const STRUCTURE = /아키텍처|컨테이너|컴포넌트|배포|배치|ERD/;
function structureFigures(p: Project): Project["figures"] {
  const first = p.figures.find((f) => /아키텍처|컨테이너|컴포넌트/.test(f.title)) ?? p.figures[0];
  if (!first) return [];
  const second = p.figures.find((f) => f !== first && STRUCTURE.test(f.title));
  return second ? [first, second] : [first];
}

function projectPages(p: Project, d: Data): Page[] {
  const { qr, site, techLabels, images, duties } = d;
  const duty = duties?.[p.id];
  const figures = structureFigures(p);
  const retro = (
    [
      ["유지할 점", p.retrospective.keep],
      ["문제점", p.retrospective.problem],
      ["시도할 점", p.retrospective.try],
    ] as const
  ).filter(([, items]) => items.length > 0);
  return [
    overviewPage(p, {
      qr,
      techLabels,
      images,
      detail: site && `${site}projects/${p.id}/`,
      // 관련 업무 행이 늘어난 만큼 담당 업무를 하나 줄인다
      highlights: duty ? LIMIT.highlights - 1 : LIMIT.highlights,
      duty: duty && ["관련 업무", duty],
    }),
    ...(figures.length > 0
      ? [
          {
            toc: "시스템 구조",
            project: p.title,
            body: (
              <>
                <h2 className="sheet__title">시스템 구조</h2>
                {figures.map((f) => (
                  <Figure key={f.image} src={f.image} title={f.title} />
                ))}
              </>
            ),
          },
        ]
      : []),
    {
      toc: "기술적 의사결정",
      project: p.title,
      spread: true,
      body: (
        <>
          <h2 className="sheet__title">기술적 의사결정</h2>
          {p.decisions.slice(0, LIMIT.decisions).map((x) => (
            <article key={x.choice} className="sheet-item">
              <div className="sheet-flow">
                <h3 className="sheet-item__title">{x.choice}</h3>
                {x.alternatives.length > 0 && <p className="sheet__meta">비교: {x.alternatives.join(", ")}</p>}
                <p>{x.reason}</p>
              </div>
              {x.evidence && <Qr href={x.evidence} label={evidenceLabel(x.evidence)} qr={qr} />}
            </article>
          ))}
        </>
      ),
    },
    {
      toc: "트러블슈팅",
      project: p.title,
      spread: true,
      body: (
        <>
          <h2 className="sheet__title">트러블슈팅</h2>
          {pickTroubleshooting(p).map((t) => (
            <article key={t.title} className="sheet-item">
              <div className="sheet-flow">
                <h3 className="sheet-item__title">{t.title}</h3>
                {t.result && <Stat r={t.result} />}
                <dl className="sheet-kv">
                  <dt>증상</dt>
                  <dd>{t.symptom}</dd>
                  <dt>원인</dt>
                  <dd>{t.cause}</dd>
                  <dt>해결</dt>
                  <dd>{t.solution}</dd>
                </dl>
              </div>
              {t.evidence && <Qr href={t.evidence} label={evidenceLabel(t.evidence)} qr={qr} />}
            </article>
          ))}
        </>
      ),
    },
    {
      toc: "성과 지표·회고",
      project: p.title,
      body: (
        <>
          <h2 className="sheet__title">성과 지표</h2>
          <div className="sheet-stats">
            {p.results.slice(0, LIMIT.results).map((r) => (
              <Stat key={r.metric} r={r} />
            ))}
          </div>
          <h3 className="sheet__label">테스트·검증</h3>
          <ul className="sheet-bullets">
            {p.verification.slice(0, LIMIT.verification).map((v) => (
              <li key={v}>{v}</li>
            ))}
          </ul>
          {retro.length > 0 && (
            <>
              <h3 className="sheet__label">회고</h3>
              <dl className="sheet-kv">
                {retro.map(([label, items]) => (
                  <div key={label} className="sheet-kv__row">
                    <dt>{label}</dt>
                    <dd>
                      <ul className="sheet-bullets">
                        {items.map((x) => (
                          <li key={x}>{x}</li>
                        ))}
                      </ul>
                    </dd>
                  </div>
                ))}
              </dl>
            </>
          )}
        </>
      ),
    },
  ];
}

export function MainSheets(d: Data) {
  const { projects } = d;
  const pages: Page[] = [
    {
      toc: "프로젝트 요약",
      spread: true,
      body: (
        <>
          <h2 className="sheet__title">프로젝트 요약</h2>
          {projects.map((p) => (
            <article key={p.id} className="sheet-item">
              <div className="sheet-flow">
                <h3 className="sheet-item__title">{p.title}</h3>
                <p>{p.description}</p>
                <p className="sheet__meta">
                  {[formatPeriod(p.period), typeLabel(p), p.role.join(", ")].filter(Boolean).join(" · ")}
                </p>
                {p.problems[0] && (
                  <dl className="sheet-kv">
                    <dt>문제</dt>
                    <dd>{p.problems[0].title}</dd>
                  </dl>
                )}
                {p.results[0] && <Stat r={p.results[0]} />}
              </div>
            </article>
          ))}
        </>
      ),
    },
    ...projects.flatMap((p) => projectPages(p, d)),
  ];
  return <Sheets {...d} pages={pages} />;
}
