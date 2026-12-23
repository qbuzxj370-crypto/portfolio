import type { Figure } from "@portfolio/shared";
import { Fragment } from "react";
import { data, Link } from "react-router";
import { Hero } from "../components/Hero";
import { Icon } from "../components/Icon";
import { useImageViewer } from "../components/ImageViewer";
import { MainPage } from "../components/MainPage";
import { ProjectImage } from "../components/ProjectImage";
import { Frame, SectionBlock } from "../components/SectionBlock";
import { SiteFooter } from "../components/SiteFooter";
import { SiteHeader } from "../components/SiteHeader";
import { Evidence, TroubleshootingItem } from "../components/Troubleshooting";
import { absoluteUrl, loadTrack } from "../lib/content.server";
import { homeMeta } from "../lib/meta";
import type { Route } from "./+types/track";

export function loader({ params }: Route.LoaderArgs) {
  const loaded = loadTrack(params.track);
  if (!loaded) throw data("페이지를 찾을 수 없습니다.", { status: 404 });
  return { ...loaded, siteUrl: absoluteUrl(`/${params.track}/`), ogImage: absoluteUrl(`/${params.track}/og-image.png`) };
}

export function meta({ loaderData }: Route.MetaArgs) {
  if (!loaderData) return [{ title: "페이지를 찾을 수 없습니다" }];
  const { content, siteUrl, ogImage } = loaderData;
  // 링크로만 전달하는 화면이라 검색에는 메인 화면만 남긴다 (DD-025)
  return [...homeMeta(content.profile, siteUrl, ogImage), { name: "robots", content: "noindex" }];
}

type Data = Route.ComponentProps["loaderData"];

export default function TrackHome({ loaderData: d }: Route.ComponentProps) {
  const pdf = { path: `${d.id}/portfolio.pdf`, role: d.pdfRole };
  if (d.track) return <Operations {...d} pdf={pdf} />;
  return <MainPage content={d.content} menu={d.menu} pdf={pdf} base={`/${d.id}`} duties={d.duties} />;
}

/**
 * 직무별 화면 (DD-025). 개발자 화면이 프로젝트와 기능을 앞에 둔다면 이 화면은 운영 환경과 장애를 앞에 둔다.
 * 프로필·기술·연락처와 프로젝트 상세는 메인 화면의 컴포넌트와 콘텐츠를 그대로 쓴다.
 */
function Operations({ id, pdf, duties, track, content, sections, menu, figures }: Extract<Data, { track: object }> & { pdf: { path: string; role: string } }) {
  const { profile, projects, images } = content;
  const base = `/${id}`;
  const titleOf = (id: string) => ({ id, title: menu.find((m) => m.id === id)?.label ?? "" });
  const projectTitle = (id: string) => projects.find((p) => p.id === id)?.title;
  const environmentTitle = projectTitle(track.environment.project);
  const shown = [figures.environment, figures.deployment].filter((f) => f !== null);
  const { trigger, viewer } = useImageViewer(
    shown.map((f) => ({ src: f.image, title: f.title })),
    images,
  );
  const figure = (f: Figure | null) =>
    f && (
      <figure className="panel stack stack--md figure">
        {trigger(f.image, <ProjectImage src={f.image} alt={f.title} info={images[f.image]} sizes="(max-width: 1200px) 100vw, 1120px" whole />)}
        <figcaption className="t-body">{f.description ?? f.title}</figcaption>
      </figure>
    );

  return (
    <div className="page" id="top">
      <SiteHeader name={profile.name} menu={menu} onHome />
      <div className="wrap">
        <main id="main">
          <Hero profile={profile} pdf={pdf} />
          {sections.profile && <SectionBlock section={sections.profile} content={content} />}

          <Frame
            section={titleOf("environment")}
            aside={
              environmentTitle && (
                <Link className="link t-small" to={`${base}/projects/${track.environment.project}/`}>
                  {environmentTitle}
                  <Icon name="next" />
                </Link>
              )
            }
          >
            <div className="stack stack--lg">
              {track.results.length > 0 && (
                <ul className="grid-cards" aria-label="운영 지표">
                  {track.results.map((r) => (
                    <li key={r.metric} className="panel stat">
                      <span className="t-3">{r.metric}</span>
                      <span className="stat__value">{r.before ? `${r.before} → ${r.after}` : r.after}</span>
                      <span className="stat__label">조건: {r.condition}</span>
                    </li>
                  ))}
                </ul>
              )}
              <dl className="kv kv--ruled">
                {track.environment.specs.map((s) => (
                  <Fragment key={s.label}>
                    <dt>{s.label}</dt>
                    <dd>{s.value}</dd>
                  </Fragment>
                ))}
              </dl>
              {figure(figures.environment)}
            </div>
          </Frame>

          <Frame section={titleOf("deployment")}>
            <div className="stack stack--lg">
              <ol className="rows">
                {track.deployment.steps.map((s, i) => (
                  <li key={s.title} className="row">
                    <span className="row__num">{String(i + 1).padStart(2, "0")}</span>
                    <span className="row__main">
                      <span className="row__title">{s.title}</span>
                      <span className="t-body">{s.detail}</span>
                    </span>
                  </li>
                ))}
              </ol>
              {figure(figures.deployment)}
            </div>
          </Frame>

          {track.incidents.length > 0 && (
            <Frame section={titleOf("incidents")}>
              <ul className="rows">
                {track.incidents.map((t) => (
                  <li key={t.title} className="row">
                    <TroubleshootingItem item={t} tag={projectTitle(t.project)} />
                  </li>
                ))}
              </ul>
            </Frame>
          )}

          {track.safeguards.length > 0 && (
            <Frame section={titleOf("safeguards")}>
              <ul className="rows">
                {track.safeguards.map((s) => (
                  <li key={s.title} className="row">
                    <span className="row__main">
                      <span className="row__title">{s.title}</span>
                      <span className="t-body">{s.detail}</span>
                      <Evidence href={s.evidence} />
                    </span>
                  </li>
                ))}
              </ul>
            </Frame>
          )}

          {sections.tech && <SectionBlock section={sections.tech} content={content} base={base} />}

          <Frame section={titleOf("projects")}>
            <ul className="rows">
              {projects.map((p) => (
                <li key={p.id} className="row">
                  <span className="row__main">
                    <Link className="cover-link row__title" to={`${base}/projects/${p.id}/`}>
                      {p.title}
                    </Link>
                    <span className="t-body">{p.description}</span>
                    {duties[p.id] && <span className="row__meta">담당: {duties[p.id]}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </Frame>

          {sections.contact && <SectionBlock section={sections.contact} content={content} />}
        </main>
      </div>
      {viewer}
      <SiteFooter name={profile.name} />
    </div>
  );
}
