import { formatPeriod } from "@portfolio/shared";
import { data, Link } from "react-router";
import { Diagram } from "../components/Diagram";
import { ProjectImage } from "../components/ProjectImage";
import { SiteFooter } from "../components/SiteFooter";
import { SiteHeader } from "../components/SiteHeader";
import { loadContent, menuOf } from "../lib/content.server";
import type { Route } from "./+types/project";

export function loader({ params }: Route.LoaderArgs) {
  const content = loadContent();
  const { projects, profile, techStack, categories, images } = content;
  const index = projects.findIndex((p) => p.id === params.id);
  const project = projects[index];
  if (!project) throw data("프로젝트를 찾을 수 없습니다.", { status: 404 });
  const techLabels = Object.fromEntries(techStack.items.map((t) => [t.id, t.label]));
  const categoryLabels = Object.fromEntries(categories.items.map((c) => [c.id, c.label]));
  return {
    project,
    next: projects[index + 1] ?? null,
    imageInfo: project.image ? images[project.image] : undefined,
    profile,
    techLine: project.techStack.map((id) => techLabels[id] ?? id).join(", "),
    categoryLine: project.categories.map((id) => categoryLabels[id] ?? id).join(", "),
    menu: menuOf(content),
    // 메뉴에서 현재 위치로 표시할 섹션: 프로젝트 섹션 (숨겼으면 없음)
    projectsSectionId: content.sections.sections.find((s) => s.type === "projects" && s.visible)?.id,
  };
}

export function meta({ loaderData }: Route.MetaArgs) {
  if (!loaderData) return [{ title: "프로젝트를 찾을 수 없습니다" }];
  const { project, profile } = loaderData;
  return [
    { title: `${project.title} | ${profile.name}` },
    { name: "description", content: project.description },
  ];
}

/** 프로젝트 상세: 공개 페이지 중 유일한 별도 페이지 (DD-015) */
export default function ProjectDetail({ loaderData }: Route.ComponentProps) {
  const { project: p, next, profile, techLine, categoryLine, imageInfo, menu, projectsSectionId } = loaderData;
  // 근거 링크: 직접 써 볼 수 있는 데모를 맨 앞(주요 버튼)에
  const links = [
    { label: "데모", href: p.links.demo, primary: true },
    { label: "GitHub 저장소", href: p.links.github, primary: false },
    { label: "Notion 상세 문서", href: p.links.notion, primary: false },
  ].filter((l): l is typeof l & { href: string } => l.href !== null);
  const typeLine = p.type === "team" ? `팀 프로젝트${p.teamSize ? ` (${p.teamSize}명)` : ""}` : "개인 프로젝트";

  return (
    <div className="page">
      <SiteHeader name={profile.name} menu={menu} onHome={false} current={projectsSectionId} />
      <div className="wrap">
        <main>
          <div className="page-head">
            <div className="cluster">
              <Link className="link" to={projectsSectionId ? `/#${projectsSectionId}` : "/"}>
                ← 프로젝트 목록
              </Link>
            </div>
            <h1 className="t-1">{p.title}</h1>
            <p className="t-3 measure">{p.description}</p>
            {links.length > 0 && (
              <div className="cluster cluster--lg">
                {links.map((l) => (
                  <a key={l.label} className={l.primary ? "btn btn--primary" : "btn"} href={l.href}>
                    {l.label} ↗
                  </a>
                ))}
              </div>
            )}
          </div>

          {p.context && (
            <section className="section">
              <div className="spread section__head">
                <h2 className="t-2">배경</h2>
              </div>
              <p className="t-body measure">{p.context}</p>
            </section>
          )}

          <section className="section">
            <div className="spread section__head">
              <h2 className="t-2">개요</h2>
            </div>
            <dl className="kv kv--ruled">
              <dt>기간</dt>
              <dd>{formatPeriod(p.period)}</dd>
              <dt>유형</dt>
              <dd>{typeLine}</dd>
              {categoryLine && (
                <>
                  <dt>카테고리</dt>
                  <dd>{categoryLine}</dd>
                </>
              )}
              {p.role.length > 0 && (
                <>
                  <dt>역할</dt>
                  <dd>{p.role.join(", ")}</dd>
                </>
              )}
              {techLine && (
                <>
                  <dt>기술</dt>
                  <dd>{techLine}</dd>
                </>
              )}
            </dl>
          </section>

          {(p.image || p.diagram) && (
            <section className="section">
              <div className="spread section__head">
                <h2 className="t-2">{p.image ? "화면" : "구조"}</h2>
              </div>
              {p.image ? (
                <ProjectImage
                  src={p.image}
                  alt={`${p.title} 대표 이미지`}
                  info={imageInfo}
                  sizes="(max-width: 1200px) 100vw, 1120px"
                  eager
                />
              ) : (
                p.diagram && <Diagram title={p.title} nodes={p.diagram.nodes} />
              )}
            </section>
          )}

          {p.highlights.length > 0 && (
            <section className="section">
              <div className="spread section__head">
                <h2 className="t-2">핵심 구현</h2>
              </div>
              <ol className="rows">
                {p.highlights.map((text, index) => (
                  <li key={text} className="row">
                    <span className="row__num">{String(index + 1).padStart(2, "0")}</span>
                    <span className="row__main t-body">{text}</span>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {p.decisions.length > 0 && (
            <section className="section">
              <div className="spread section__head">
                <h2 className="t-2">선택과 이유</h2>
              </div>
              <ul className="rows">
                {p.decisions.map((d) => (
                  <li key={d.choice} className="row">
                    <span className="row__main">
                      <span className="row__title">{d.choice}</span>
                      {d.alternatives.length > 0 && <span className="row__meta">검토한 대안: {d.alternatives.join(", ")}</span>}
                      <span className="t-body">{d.reason}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {p.results.length > 0 && (
            <section className="section">
              <div className="spread section__head">
                <h2 className="t-2">결과</h2>
                <p className="t-small t-muted">측정 조건을 함께 적습니다</p>
              </div>
              <ul className="rows">
                {p.results.map((r) => (
                  <li key={r.metric} className="row">
                    <span className="row__main">
                      <span className="row__title">
                        {r.metric}: {r.before ? `${r.before} → ${r.after}` : r.after}
                      </span>
                      <span className="row__meta">조건: {r.condition}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {p.retrospective && (
            <section className="section">
              <div className="spread section__head">
                <h2 className="t-2">회고</h2>
              </div>
              <p className="t-body measure">{p.retrospective}</p>
            </section>
          )}

          {next && (
            <section className="section">
              <div className="spread section__head">
                <h2 className="t-2">다음 프로젝트</h2>
              </div>
              <ul className="rows">
                <li>
                  <Link className="row" to={`/projects/${next.id}/`}>
                    <span className="row__main">
                      <span className="row__title">{next.title} →</span>
                      <span className="t-body">{next.description}</span>
                    </span>
                  </Link>
                </li>
              </ul>
            </section>
          )}
        </main>
      </div>
      <SiteFooter name={profile.name} sourceUrl={profile.github} />
    </div>
  );
}
