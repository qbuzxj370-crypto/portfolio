import { formatPeriod, type Project, typeLabel } from "@portfolio/shared";
import QRCode from "qrcode";
import type { ReactNode } from "react";
import { coverImages, withBase } from "../components/ProjectImage";
import { evidenceLabel } from "../lib/evidence";
import { loadContent } from "../lib/content.server";
import type { Route } from "./+types/pdf";

/**
 * 제출용 PDF 포트폴리오의 원본 화면. A4 세로 한 장이 .sheet 하나다.
 * 내용은 사이트와 같은 JSON에서 읽는다 (DD-012). 공개 메뉴에는 넣지 않는다.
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

/** 인쇄물에서도 링크를 따라갈 수 있게 링크마다 QR 코드를 만든다 (SVG data URI) */
async function qrCodes(urls: string[]): Promise<Record<string, string>> {
  const entries = await Promise.all(
    [...new Set(urls)].map(async (url) => {
      const svg = await QRCode.toString(url, { type: "svg", margin: 0, errorCorrectionLevel: "M" });
      return [url, `data:image/svg+xml,${encodeURIComponent(svg)}`] as const;
    }),
  );
  return Object.fromEntries(entries);
}

export async function loader() {
  const { projects, profile, sections, techStack, images } = loadContent();
  const profileItems = sections.sections.find((s) => s.type === "profile")?.items ?? [];
  // 사이트 주소는 배포 워크플로가 넣는 SITE_ORIGIN으로 만든다. 없으면 사이트 링크만 뺀다
  const origin = process.env.SITE_ORIGIN?.replace(/\/$/, "");
  const site = origin ? `${origin}${import.meta.env.BASE_URL}` : null;
  const used = new Set(projects.flatMap((p) => p.techStack));
  const techGroups = [...techStack.groups]
    .sort((a, b) => a.order - b.order)
    .map((g) => ({
      label: g.label,
      line: techStack.items
        .filter((t) => t.active && t.group === g.id && used.has(t.id))
        .sort((a, b) => a.order - b.order)
        .map((t) => t.label)
        .join(", "),
    }))
    .filter((g) => g.line);
  const techLabels = Object.fromEntries(techStack.items.map((t) => [t.id, t.label]));
  const urls = [
    ...(site ? [site, ...projects.map((p) => `${site}projects/${p.id}/`)] : []),
    ...(profile.github ? [profile.github] : []),
    ...projects.flatMap((p) => [
      ...(p.links.github ? [p.links.github] : []),
      ...p.decisions.slice(0, LIMIT.decisions).flatMap((d) => (d.evidence ? [d.evidence] : [])),
      ...pickTroubleshooting(p).flatMap((t) => (t.evidence ? [t.evidence] : [])),
    ]),
  ];
  return { projects, profile, profileItems, techGroups, techLabels, images, site, qr: await qrCodes(urls) };
}

export function meta({ loaderData }: Route.MetaArgs) {
  return [
    { title: `${loaderData?.profile.name ?? ""} ${ROLE} 포트폴리오` },
    { name: "robots", content: "noindex" },
  ];
}

type Data = Route.ComponentProps["loaderData"];
type Result = Project["results"][number];

/** 문서의 직무 이름: 표지·머리글·제목이 함께 쓴다 */
const ROLE = "백엔드 개발자";

const pad = (n: number) => String(n).padStart(2, "0");
const resultValue = (r: Pick<Result, "before" | "after">) => (r.before ? `${r.before} → ${r.after}` : r.after);

/** 링크 하나: QR 코드 + 누를 수 있는 이름 */
function Qr({ href, label, qr }: { href: string; label: string; qr: Record<string, string> }) {
  return (
    <a className="sheet-qr" href={href}>
      <img src={qr[href]} alt={`${label} QR 코드`} />
      <span>{label}</span>
    </a>
  );
}

/** 측정 결과: 수치 + 지표 이름과 측정 조건 */
function Stat({ r }: { r: Result }) {
  return (
    <p className="sheet-stat">
      <span className="sheet-stat__metric">{r.metric}</span>
      <span className="sheet-stat__value">{resultValue(r)}</span>
      <span className="sheet__meta">조건: {r.condition}</span>
    </p>
  );
}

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

/** 설계 그림 한 장: 실제 포트폴리오처럼 그림 이름만 적는다. 설명은 사이트 상세 페이지에 있다 */
function Figure({ src, title }: { src: string; title: string }) {
  return (
    <figure className="sheet-figure">
      <img src={withBase(src)} alt={title} />
      <figcaption className="sheet__meta">{title}</figcaption>
    </figure>
  );
}

interface Page {
  /** 목차 이름 */
  toc: string;
  project?: string;
  /** 표지는 이름이 곧 제목이라 머리글을 두지 않는다 */
  cover?: boolean;
  /** 항목을 나열하는 페이지: 남는 높이를 항목 사이에 고르게 나눠 아래만 비지 않게 한다 */
  spread?: boolean;
  body: ReactNode;
}

function projectPages(p: Project, d: Data): Page[] {
  const { qr, site, techLabels, images } = d;
  const screens = coverImages(p, images);
  const figures = structureFigures(p);
  const retro = (
    [
      ["유지할 점", p.retrospective.keep],
      ["문제점", p.retrospective.problem],
      ["시도할 점", p.retrospective.try],
    ] as const
  ).filter(([, items]) => items.length > 0);
  return [
    {
      toc: p.title,
      project: p.title,
      body: (
        <>
          <h2 className="sheet__title">개요</h2>
          <div className="sheet-split">
            <div className="sheet-flow">
              <p className="sheet__lead">{p.description}</p>
              <dl className="sheet-kv">
                <dt>기간</dt>
                <dd>{formatPeriod(p.period)}</dd>
                <dt>인원</dt>
                <dd>{typeLabel(p)}</dd>
                <dt>담당</dt>
                <dd>{p.role.join(", ")}</dd>
                <dt>기술 스택</dt>
                <dd>{p.techStack.map((id) => techLabels[id] ?? id).join(", ")}</dd>
              </dl>
            </div>
            <div className="sheet-qrs">
              {p.links.github && <Qr href={p.links.github} label="GitHub" qr={qr} />}
              {site && <Qr href={`${site}projects/${p.id}/`} label="상세 페이지" qr={qr} />}
            </div>
          </div>
          <h3 className="sheet__label">배경과 목표</h3>
          <dl className="sheet-kv sheet-kv--wide">
            {p.problems.map((x) => (
              <div key={x.title} className="sheet-kv__row">
                <dt>{x.title}</dt>
                <dd>{x.detail}</dd>
              </div>
            ))}
          </dl>
          <h3 className="sheet__label">담당 업무</h3>
          <ul className="sheet-bullets">
            {p.highlights.slice(0, LIMIT.highlights).map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
          {/* 무엇을 만들었는지 보이도록 화면을 둔다. 세로 화면은 사이트 카드처럼 최대 3장을 나란히 */}
          {screens.length > 0 && (
            <figure className="sheet-figure">
              <div className="sheet-screens">
                {screens.map((src) => (
                  <img key={src} src={withBase(src)} alt="" />
                ))}
              </div>
              <figcaption className="sheet__meta">주요 화면</figcaption>
            </figure>
          )}
        </>
      ),
    },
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

/** A4 한 장: 머리글(문서명 / 프로젝트) + 본문 + 바닥글(이름 / 페이지 번호) */
function Sheet({ name, page, number, total }: { name: string; page: Page; number: number; total: number }) {
  return (
    <section className="sheet">
      {!page.cover && (
        <header className="sheet__head">
          <span>{name} · {ROLE} 포트폴리오</span>
          <span>{page.project}</span>
        </header>
      )}
      <div className={page.spread ? "sheet__body sheet__body--spread" : "sheet__body"}>{page.body}</div>
      <footer className="sheet__foot">
        <span>{name}</span>
        <span>
          {pad(number)} / {pad(total)}
        </span>
      </footer>
    </section>
  );
}

export default function Pdf({ loaderData }: Route.ComponentProps) {
  const d = loaderData;
  const { projects, profile, profileItems, techGroups, site, qr } = d;
  const rest: Page[] = [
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
                  {formatPeriod(p.period)} · {typeLabel(p)} · {p.role.join(", ")}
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
  // 목차: 프로젝트는 첫 페이지(개요)만 올린다. 표지가 1페이지라 나머지는 2페이지부터
  const toc = rest.flatMap((page, i) => (page.project && page.toc !== page.project ? [] : [{ label: page.toc, page: i + 2 }]));
  const cover: Page = {
    toc: "표지",
    cover: true,
    body: (
      <>
        <div className="sheet-cover">
          <p className="sheet-cover__role">{ROLE}</p>
          <h1 className="sheet-cover__name">{profile.name}</h1>
          <div className="sheet-split">
            <dl className="sheet-kv">
              <dt>이메일</dt>
              <dd>{profile.email}</dd>
              {profile.github && (
                <>
                  <dt>GitHub</dt>
                  <dd>{profile.github}</dd>
                </>
              )}
              {site && (
                <>
                  <dt>사이트</dt>
                  <dd>{site}</dd>
                </>
              )}
            </dl>
            <div className="sheet-qrs">
              {site && <Qr href={site} label="포트폴리오 사이트" qr={qr} />}
              {profile.github && <Qr href={profile.github} label="GitHub" qr={qr} />}
            </div>
          </div>
        </div>
        {/* 표지가 프로필을 겸한다: 첫 장 하나로 "누구인가"를 끝낸다. 이름·직무는 위에 있으므로 뺀다 */}
        <h2 className="sheet__label">프로필</h2>
        <dl className="sheet-kv sheet-kv--ruled">
          {profileItems
            .filter((x) => x.value !== profile.name && x.value !== ROLE)
            .map((x) => (
              <div key={x.label} className="sheet-kv__row">
                <dt>{x.label}</dt>
                <dd>{x.value}</dd>
              </div>
            ))}
        </dl>
        <h2 className="sheet__label">기술 스택</h2>
        <dl className="sheet-kv sheet-kv--ruled">
          {techGroups.map((g) => (
            <div key={g.label} className="sheet-kv__row">
              <dt>{g.label}</dt>
              <dd>{g.line}</dd>
            </div>
          ))}
        </dl>
        {/* 목차는 페이지 아래에 붙인다 */}
        <nav className="sheet-cover__toc">
          <h2 className="sheet__label">목차</h2>
          <ol className="sheet-toc">
            {toc.map((t) => (
              <li key={t.label}>
                <span>{t.label}</span>
                <span>{pad(t.page)}</span>
              </li>
            ))}
          </ol>
        </nav>
      </>
    ),
  };
  const pages = [cover, ...rest];
  return (
    <main className="sheets">
      {pages.map((page, i) => (
        <Sheet key={`${page.project ?? ""}-${page.toc}`} name={profile.name} page={page} number={i + 1} total={pages.length} />
      ))}
    </main>
  );
}
