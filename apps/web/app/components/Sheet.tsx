import { formatPeriod, type Profile, type Project, typeLabel } from "@portfolio/shared";
import type { ReactNode } from "react";
import type { ImageInfo } from "../lib/content.server";
import { coverImages, withBase } from "./ProjectImage";

/** 제출용 PDF의 A4 페이지 (DD-024). 메인 화면용(/pdf/)과 직무별(/{직무}/pdf/)이 함께 쓴다 */

const pad = (n: number) => String(n).padStart(2, "0");
const resultValue = (r: Pick<Project["results"][number], "before" | "after">) => (r.before ? `${r.before} → ${r.after}` : r.after);

/** 링크 하나: QR 코드 + 누를 수 있는 이름 */
export function Qr({ href, label, qr }: { href: string; label: string; qr: Record<string, string> }) {
  return (
    <a className="sheet-qr" href={href}>
      <img src={qr[href]} alt={`${label} QR 코드`} />
      <span>{label}</span>
    </a>
  );
}

/** 측정 결과: 수치 + 지표 이름과 측정 조건 */
export function Stat({ r }: { r: Project["results"][number] }) {
  return (
    <p className="sheet-stat">
      <span className="sheet-stat__metric">{r.metric}</span>
      <span className="sheet-stat__value">{resultValue(r)}</span>
      <span className="sheet__meta">조건: {r.condition}</span>
    </p>
  );
}

/** 설계 그림 한 장: 실제 포트폴리오처럼 그림 이름만 적는다. 설명은 사이트 상세 페이지에 있다 */
export function Figure({ src, title }: { src: string; title: string }) {
  return (
    <figure className="sheet-figure">
      <img src={withBase(src)} alt={title} />
      <figcaption className="sheet__meta">{title}</figcaption>
    </figure>
  );
}

export interface Page {
  /** 목차 이름 */
  toc: string;
  project?: string;
  /** 표지는 이름이 곧 제목이라 머리글을 두지 않는다 */
  cover?: boolean;
  /** 항목을 나열하는 페이지: 남는 높이를 항목 사이에 고르게 나눠 아래만 비지 않게 한다 */
  spread?: boolean;
  body: ReactNode;
}

interface Overview {
  qr: Record<string, string>;
  techLabels: Record<string, string>;
  images: Record<string, ImageInfo>;
  /** 상세 페이지 주소. 사이트 주소를 모르면 null */
  detail: string | null;
  /** 담당 업무 개수 */
  highlights: number;
  /** 직무별 화면과 지원 화면의 PDF에서만 쓰는 관련 업무 [이름, 내용] */
  duty?: [string, string] | "";
}

/** 프로젝트 첫 페이지: 개요·배경·담당 업무·주요 화면 */
export function overviewPage(p: Project, { qr, techLabels, images, detail, highlights, duty }: Overview): Page {
  const screens = coverImages(p, images);
  return {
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
              {p.role.length > 0 && (
                <>
                  <dt>담당</dt>
                  <dd>{p.role.join(", ")}</dd>
                </>
              )}
              {duty && (
                <>
                  <dt>{duty[0]}</dt>
                  <dd>{duty[1]}</dd>
                </>
              )}
              <dt>기술 스택</dt>
              <dd>{p.techStack.map((id) => techLabels[id] ?? id).join(", ")}</dd>
            </dl>
          </div>
          <div className="sheet-qrs">
            {p.links.github && <Qr href={p.links.github} label="GitHub" qr={qr} />}
            {detail && <Qr href={detail} label="상세 페이지" qr={qr} />}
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
        {p.highlights.length > 0 && (
          <>
            <h3 className="sheet__label">담당 업무</h3>
            <ul className="sheet-bullets">
              {p.highlights.slice(0, highlights).map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
          </>
        )}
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
  };
}

/** A4 한 장: 머리글(문서명 / 프로젝트) + 본문 + 바닥글(이름 / 페이지 번호) */
function Sheet({ name, role, page, number, total }: { name: string; role: string; page: Page; number: number; total: number }) {
  return (
    <section className="sheet">
      {!page.cover && (
        <header className="sheet__head">
          <span>{name} · {role} 포트폴리오</span>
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

interface SheetsProps {
  role: string;
  profile: Profile;
  profileItems: { label: string; value: string }[];
  techGroups: { label: string; line: string }[];
  site: string | null;
  qr: Record<string, string>;
  /** 표지 다음 페이지 */
  pages: Page[];
}

/** 표지(프로필·기술·목차) + 본문 페이지 */
export function Sheets({ role, profile, profileItems, techGroups, site, qr, pages }: SheetsProps) {
  // 목차: 프로젝트는 첫 페이지(개요)만 올린다. 표지가 1페이지라 나머지는 2페이지부터
  const toc = pages.flatMap((page, i) => (page.project && page.toc !== page.project ? [] : [{ label: page.toc, page: i + 2 }]));
  const cover: Page = {
    toc: "표지",
    cover: true,
    body: (
      <>
        <div className="sheet-cover">
          <p className="sheet-cover__role">{role}</p>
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
            .filter((x) => x.value !== profile.name && x.value !== role)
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
          <ol className={toc.length > 5 ? "sheet-toc sheet-toc--two" : "sheet-toc"}>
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
  const all = [cover, ...pages];
  return (
    <main className="sheets">
      {all.map((page, i) => (
        <Sheet key={`${page.project ?? ""}-${page.toc}`} name={profile.name} role={role} page={page} number={i + 1} total={all.length} />
      ))}
    </main>
  );
}
