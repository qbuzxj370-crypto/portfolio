import { formatPeriod, PROJECT_SECTIONS, type ProjectSectionKey, projectImages, visibleSections } from "@portfolio/shared";
import { useEffect } from "react";
import { data, Link } from "react-router";
import { Contact } from "../components/Contact";
import { Diagram } from "../components/Diagram";
import { useImageViewer, type ViewerImage } from "../components/ImageViewer";
import { ProjectCover, ProjectImage } from "../components/ProjectImage";
import { SiteFooter } from "../components/SiteFooter";
import { SiteHeader, useCurrentSection } from "../components/SiteHeader";
import { absoluteUrl, lastUpdated, loadContent, menuOf } from "../lib/content.server";
import type { Route } from "./+types/project";
import { Icon } from "../components/Icon";

const AVAILABILITY = { live: "운영 중", offline: "서비스 종료", archived: "보관" } as const;

/** 섹션 제목은 관리자 화면의 섹션 표시 설정과 같은 이름을 쓴다 (DD-022) */
const TITLE = Object.fromEntries(PROJECT_SECTIONS.map((s) => [s.key, s.label])) as Record<ProjectSectionKey, string>;

export function loader({ params }: Route.LoaderArgs) {
  const content = loadContent();
  const { projects, profile, techStack, categories, images } = content;
  const index = projects.findIndex((p) => p.id === params.id);
  const project = projects[index];
  if (!project) throw data("프로젝트를 찾을 수 없습니다.", { status: 404 });
  const techLabels = Object.fromEntries(techStack.items.map((t) => [t.id, t.label]));
  const categoryLabels = Object.fromEntries(categories.items.map((c) => [c.id, c.label]));
  const shareImage = project.image ?? project.figures[0]?.image ?? null;
  return {
    project,
    next: projects[index + 1] ?? null,
    /** 이 프로젝트가 쓰는 이미지의 정보만 넘긴다 */
    images: Object.fromEntries(projectImages(project).flatMap((path) => (images[path] ? [[path, images[path]]] : []))),
    visible: [...visibleSections(project)],
    profile,
    techLine: project.techStack.map((id) => techLabels[id] ?? id).join(", "),
    projectTechLine: project.projectTech.map((id) => techLabels[id] ?? id).join(", "),
    categoryLine: project.categories.map((id) => categoryLabels[id] ?? id).join(", "),
    updated: lastUpdated(project.id),
    ogImage: shareImage ? absoluteUrl(shareImage) : null,
    menu: menuOf(content),
    // 메뉴에서 현재 위치로 표시할 섹션: 프로젝트 섹션 (숨겼으면 없음)
    projectsSectionId: content.sections.sections.find((s) => s.type === "projects" && s.visible)?.id,
  };
}

export function meta({ loaderData }: Route.MetaArgs) {
  if (!loaderData) return [{ title: "프로젝트를 찾을 수 없습니다" }];
  const { project, profile, ogImage } = loaderData;
  const title = `${project.title} | ${profile.name}`;
  return [
    { title },
    { name: "description", content: project.description },
    // 링크로 전달될 때의 미리보기 (DD-022)
    { property: "og:type", content: "article" },
    { property: "og:title", content: title },
    { property: "og:description", content: project.description },
    ...(ogImage ? [{ property: "og:image", content: ogImage }] : []),
  ];
}

/** 처음에 보이는 설계 그림 수. 나머지는 펼친다. 관리자 화면의 순서대로 앞에서부터 쓴다 (DD-022) */
const FIGURES_SHOWN = 4;

/** 섹션 머리: 모든 상세 섹션이 같은 모양을 쓴다. id는 목차가 가리키는 주소 */
function Section({ id, title, note, children }: { id?: string; title: string; note?: string; children: React.ReactNode }) {
  return (
    <section className="section" id={id}>
      <div className="spread section__head">
        <h2 className="t-2">{title}</h2>
        {note && <p className="t-small t-muted">{note}</p>}
      </div>
      {children}
    </section>
  );
}

/** 근거 링크: 그 항목을 구현한 코드·PR·커밋 */
function Evidence({ href }: { href: string | null }) {
  return href ? (
    <a className="link t-small" href={href}>
      코드 보기
      <Icon name="external" />
    </a>
  ) : null;
}

const resultText = (r: { metric: string; before: string | null; after: string }) =>
  `${r.metric}: ${r.before ? `${r.before} → ${r.after}` : r.after}`;

/** 프로젝트 상세: 공개 페이지 중 유일한 별도 페이지 (DD-015). 섹션 순서는 고정, 표시는 데이터가 정한다 (DD-022) */
export default function ProjectDetail({ loaderData }: Route.ComponentProps) {
  const { project: p, next, images, profile, techLine, projectTechLine, categoryLine, updated, menu, projectsSectionId } =
    loaderData;
  const show = (key: ProjectSectionKey) => loaderData.visible.includes(key);
  // 첫 화면 트러블슈팅 색인에서 #troubleshooting-N으로 오면 그 항목의 경위를 펼친다
  useEffect(() => {
    const open = () => {
      const fold = location.hash && document.getElementById(location.hash.slice(1))?.querySelector("details");
      if (fold) fold.open = true;
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);
  // 라이트박스에서 넘겨 볼 이미지: 화면에 보이는 순서대로
  const viewable: ViewerImage[] = [
    ...(p.image ? [{ src: p.image, title: `${p.title} 대표 이미지` }] : []),
    ...(show("features") ? p.features.flatMap((f) => (f.image ? [{ src: f.image, title: f.title }] : [])) : []),
    ...(show("figures") ? p.figures.map((f) => ({ src: f.image, title: f.title })) : []),
  ];
  const { trigger, viewer } = useImageViewer(viewable, images);
  const figure = (f: (typeof p.figures)[number]) => (
    <figure key={f.title} className="panel stack stack--md figure">
      {trigger(f.image, <ProjectImage src={f.image} alt={f.title} info={images[f.image]} sizes="(max-width: 760px) 100vw, 540px" whole />)}
      <figcaption className="stack">
        <span className="t-3">{f.title}</span>
        {f.description && <span className="t-body">{f.description}</span>}
      </figcaption>
    </figure>
  );
  // 목차: 화면에 나오는 섹션만, 나오는 순서대로. 수상은 제목 아래에 있어 넣지 않는다
  const screenTitle = p.image ? "화면" : "구조";
  const toc = [
    { id: "overview", title: "개요" },
    ...(p.image || p.diagram ? [{ id: "screen", title: screenTitle }] : []),
    ...PROJECT_SECTIONS.filter((s) => s.key !== "recognition" && show(s.key)).map((s) => ({ id: s.key, title: s.label })),
  ];
  const current = useCurrentSection(true, toc.map((t) => t.id).join(" "));
  // 근거 링크: 직접 써 볼 수 있는 데모를 맨 앞(주요 버튼)에
  const links = [
    { label: "데모", href: p.links.demo, primary: true },
    { label: "시연 영상", href: p.links.video, primary: false },
    { label: "GitHub 저장소", href: p.links.github, primary: false },
    { label: "Notion 상세 문서", href: p.links.notion, primary: false },
    ...p.links.extra.map((x) => ({ label: x.label, href: x.url, primary: false })),
  ].filter((l): l is typeof l & { href: string } => l.href !== null);
  const typeLine = p.type === "team" ? `팀 프로젝트${p.teamSize ? ` (${p.teamSize}명)` : ""}` : "개인 프로젝트";
  // 상단 요약: 새로 입력하지 않고 문제·역할·결과의 첫 항목에서 만든다. 문제나 결과가 없으면 개요와 같아 생략한다
  const firstProblem = show("problems") ? p.problems[0] : undefined;
  const firstResult = show("results") ? p.results[0] : undefined;
  const retro = [
    { label: "Keep", note: "유지할 점", items: p.retrospective.keep },
    { label: "Problem", note: "문제점", items: p.retrospective.problem },
    { label: "Try", note: "시도할 점", items: p.retrospective.try },
  ].filter((x) => x.items.length > 0);

  return (
    <div className="page">
      <SiteHeader name={profile.name} menu={menu} onHome={false} current={projectsSectionId} />
      <div className="wrap">
        <main id="main">
          <div className="page-head">
            <div className="cluster">
              <Link className="link" to={projectsSectionId ? `/#${projectsSectionId}` : "/"}>
                <Icon name="back" />
                프로젝트 목록
              </Link>
            </div>
            <h1 className="t-1">{p.title}</h1>
            <p className="t-3 measure">{p.description}</p>
            {show("recognition") && (
              <ul className="stack t-small" aria-label="수상·외부 평가">
                {p.recognition.map((r) => (
                  <li key={r} className="cluster">
                    <span className="tag tag--strong">수상</span>
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
            )}
            {p.availability && (
              <p className="cluster t-small">
                <span className="tag">{AVAILABILITY[p.availability.state]}</span>
                {p.availability.note && <span className="t-muted">{p.availability.note}</span>}
              </p>
            )}
            {links.length > 0 && (
              <div className="cluster cluster--lg">
                {links.map((l) => (
                  <a key={l.label} className={l.primary ? "btn btn--primary" : "btn"} href={l.href}>
                    {l.label}
                    <Icon name="external" />
                  </a>
                ))}
              </div>
            )}
            {(firstProblem || firstResult) && (
              <dl className="kv kv--ruled page-head__summary" aria-label="요약">
                {firstProblem && (
                  <>
                    <dt>문제</dt>
                    <dd>{firstProblem.title}</dd>
                  </>
                )}
                {p.role.length > 0 && (
                  <>
                    <dt>역할</dt>
                    <dd>{p.role.join(", ")}</dd>
                  </>
                )}
                {firstResult && (
                  <>
                    <dt>결과</dt>
                    <dd>{resultText(firstResult)}</dd>
                  </>
                )}
              </dl>
            )}
          </div>

          <div className="detail-layout">
            <nav className="toc" aria-label="이 페이지의 목차">
              <p className="toc__title">목차</p>
              <ol className="toc__list">
                {toc.map((t) => (
                  <li key={t.id}>
                    <a href={`#${t.id}`} aria-current={current === t.id ? "true" : undefined}>
                      {t.title}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
            <div className="detail-body">
              <Section id="overview" title="개요">
                <dl className="kv kv--ruled">
                  {p.flow.length > 0 && (
                    <>
                      <dt>사용 흐름</dt>
                      <dd>
                        <ol className="steps">
                          {p.flow.map((text) => (
                            <li key={text}>{text}</li>
                          ))}
                        </ol>
                      </dd>
                    </>
                  )}
                  {p.glossary.length > 0 && (
                    <>
                      <dt>핵심 용어</dt>
                      <dd>
                        <dl className="terms">
                          {p.glossary.map((t) => (
                            <div key={t.term}>
                              <dt>{t.term}</dt>
                              <dd>{t.meaning}</dd>
                            </div>
                          ))}
                        </dl>
                      </dd>
                    </>
                  )}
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
                      <dt>사용 기술</dt>
                      <dd>{techLine}</dd>
                    </>
                  )}
                  {projectTechLine && (
                    <>
                      <dt>함께 사용한 기술</dt>
                      <dd className="t-muted">{projectTechLine}</dd>
                    </>
                  )}
                  {updated && (
                    <>
                      <dt>최종 수정일</dt>
                      <dd>{updated.replaceAll("-", ".")}</dd>
                    </>
                  )}
                </dl>
              </Section>

              {(p.image || p.diagram) && (
                <Section id="screen" title={screenTitle}>
                  {p.image ? (
                    trigger(
                      p.image,
                      <ProjectCover project={p} images={images} sizes="(max-width: 1200px) 100vw, 1120px" eager />,
                    )
                  ) : (
                    p.diagram && <Diagram title={p.title} nodes={p.diagram.nodes} />
                  )}
                </Section>
              )}

              {show("problems") && (
                <Section id="problems" title={TITLE.problems}>
                  <ul className="rows">
                    {p.problems.map((x) => (
                      <li key={x.title} className="row">
                        <span className="row__main">
                          <span className="row__title">{x.title}</span>
                          <span className="t-body">{x.detail}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </Section>
              )}

              {show("features") && (
                <Section id="features" title={TITLE.features}>
                  <div className="grid-cards">
                    {p.features.map((f) => (
                      <article key={f.title} className="panel stack stack--md">
                        {f.image &&
                          trigger(f.image, <ProjectImage src={f.image} alt={`${f.title} 화면`} info={images[f.image]} sizes="(max-width: 760px) 100vw, 540px" />)}
                        <h3 className="t-3">{f.title}</h3>
                        <p className="t-body">{f.description}</p>
                        <Evidence href={f.evidence} />
                      </article>
                    ))}
                  </div>
                </Section>
              )}

              {show("highlights") && (
                <Section id="highlights" title={TITLE.highlights}>
                  <ol className="rows">
                    {p.highlights.map((text, index) => (
                      <li key={text} className="row">
                        <span className="row__num">{String(index + 1).padStart(2, "0")}</span>
                        <span className="row__main t-body">{text}</span>
                      </li>
                    ))}
                  </ol>
                </Section>
              )}

              {show("figures") && (
                <Section id="figures" title={TITLE.figures} note="그림을 선택하면 확대해 표시합니다">
                  <div className="grid-cards">{p.figures.slice(0, FIGURES_SHOWN).map(figure)}</div>
                  {p.figures.length > FIGURES_SHOWN && (
                    <details className="stack stack--md">
                      <summary className="btn btn--start">나머지 {p.figures.length - FIGURES_SHOWN}장 보기</summary>
                      <div className="grid-cards">{p.figures.slice(FIGURES_SHOWN).map(figure)}</div>
                    </details>
                  )}
                </Section>
              )}

              {show("decisions") && (
                <Section id="decisions" title={TITLE.decisions}>
                  <ul className="rows">
                    {p.decisions.map((d) => (
                      <li key={d.choice} className="row">
                        <span className="row__main">
                          <span className="row__title">{d.choice}</span>
                          {d.alternatives.length > 0 && <span className="row__meta">검토한 대안: {d.alternatives.join(", ")}</span>}
                          <span className="t-body">{d.reason}</span>
                          <Evidence href={d.evidence} />
                        </span>
                      </li>
                    ))}
                  </ul>
                </Section>
              )}

              {show("troubleshooting") && (
                <Section id="troubleshooting" title={TITLE.troubleshooting}>
                  <ul className="rows">
                    {p.troubleshooting.map((t, i) => (
                      // 첫 화면 증상 색인이 이 번호로 바로 온다
                      <li key={t.title} id={`troubleshooting-${i + 1}`} className="row">
                        <span className="row__main stack">
                          <span className="row__title">{t.title}</span>
                          {t.result && (
                            <span className="stat">
                              <span className="stat__value">
                                {t.result.before ? `${t.result.before} → ${t.result.after}` : t.result.after}
                              </span>
                              <span className="stat__label">
                                {t.result.metric} · 조건: {t.result.condition}
                              </span>
                            </span>
                          )}
                          {/* 경위는 접어 두고 제목과 결과만 먼저 보인다. 색인에서 이 항목으로 오면 펼친다 */}
                          <details className="fold">
                            <summary>원인과 해결</summary>
                            <dl className="kv">
                              <dt>증상</dt>
                              <dd>{t.symptom}</dd>
                              <dt>원인</dt>
                              <dd>{t.cause}</dd>
                              <dt>해결</dt>
                              <dd>{t.solution}</dd>
                            </dl>
                          </details>
                          <Evidence href={t.evidence} />
                        </span>
                      </li>
                    ))}
                  </ul>
                </Section>
              )}

              {show("results") && (
                <Section id="results" title={TITLE.results}>
                  <ul className="rows">
                    {p.results.map((r) => (
                      <li key={r.metric} className="row">
                        <span className="row__main">
                          <span className="row__title">{resultText(r)}</span>
                          <span className="row__meta">조건: {r.condition}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </Section>
              )}

              {show("verification") && (
                <Section id="verification" title={TITLE.verification}>
                  <ul className="bullets t-body">
                    {p.verification.map((text) => (
                      <li key={text}>{text}</li>
                    ))}
                  </ul>
                </Section>
              )}

              {show("collaboration") && (
                <Section id="collaboration" title={TITLE.collaboration}>
                  <ul className="bullets t-body">
                    {p.collaboration.map((text) => (
                      <li key={text}>{text}</li>
                    ))}
                  </ul>
                </Section>
              )}

              {show("retrospective") && (
                <Section id="retrospective" title={TITLE.retrospective}>
                  <div className="grid-cards">
                    {retro.map((x) => (
                      <section key={x.label} className="panel stack" aria-label={`${x.label} ${x.note}`}>
                        <h3 className="t-3">
                          {x.label} <span className="t-small t-muted">{x.note}</span>
                        </h3>
                        <ul className="bullets t-body">
                          {x.items.map((text) => (
                            <li key={text}>{text}</li>
                          ))}
                        </ul>
                      </section>
                    ))}
                  </div>
                </Section>
              )}

              {show("aiUsage") && (
                <Section id="aiUsage" title={TITLE.aiUsage}>
                  <ul className="rows">
                    {p.aiUsage.map((a) => (
                      <li key={`${a.tool}-${a.usage}`} className="row">
                        <span className="row__main">
                          <span className="row__title">{a.tool}</span>
                          <span className="t-body">{a.usage}</span>
                          <span className="row__meta">검증: {a.verification}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </Section>
              )}

            </div>
          </div>

          {next && (
            <Section title="다음 프로젝트">
              <ul className="rows">
                <li>
                  <Link className="row" to={`/projects/${next.id}/`}>
                    <span className="row__main">
                      <span className="row__title">{next.title} <Icon name="next" /></span>
                      <span className="t-body">{next.description}</span>
                    </span>
                  </Link>
                </li>
              </ul>
            </Section>
          )}
          {/* 다 읽은 뒤 연락하려고 홈으로 돌아가지 않게 */}
          <Section title="연락처">
            <Contact profile={profile} />
          </Section>
        </main>
      </div>
      {viewer}
      <SiteFooter name={profile.name} />
    </div>
  );
}
