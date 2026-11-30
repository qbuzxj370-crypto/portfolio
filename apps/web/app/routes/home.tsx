import { formatPeriod } from "@portfolio/shared";
import { CopyButton } from "../components/CopyButton";
import { ProjectBrowser } from "../components/ProjectBrowser";
import { SiteFooter } from "../components/SiteFooter";
import { SiteHeader } from "../components/SiteHeader";
import { TechStack } from "../components/TechStack";
import { loadContent } from "../lib/content.server";
import type { Route } from "./+types/home";

export function loader() {
  return loadContent();
}

export function meta({ loaderData }: Route.MetaArgs) {
  const { profile } = loaderData;
  return [
    { title: `${profile.name} | ${profile.headline}` },
    { name: "description", content: profile.headline },
  ];
}

const EXPERIENCE_TYPE = { education: "교육", work: "경력", activity: "활동" } as const;

/** 한 화면: 히어로 → 기술 → 프로젝트 → 경험 → 연락 (DD-015) */
export default function Home({ loaderData }: Route.ComponentProps) {
  const { profile, techStack, projects, categories, experiences, icons, images } = loaderData;
  const emailHref = profile.email ? `mailto:${profile.email}` : null;

  return (
    <div className="page" id="top">
      <SiteHeader name={profile.name} onHome />
      <div className="wrap">
        <main>
          <section className="hero">
            <h1 className="stack measure">
              <span className="t-2">{profile.name}</span>
              <span className="t-display">{profile.headline}</span>
            </h1>
            <p className="t-body measure">{profile.introduction}</p>
            {profile.status && (
              <dl className="kv kv--wide measure">
                <div>
                  <dt className="t-caption t-muted">상태</dt>
                  <dd>{profile.status}</dd>
                </div>
              </dl>
            )}
            {(profile.resume || profile.github) && (
              <div className="cluster cluster--lg">
                {profile.resume && (
                  <a className="btn btn--primary" href={profile.resume}>
                    이력서 PDF ↗
                  </a>
                )}
                {profile.github && (
                  <a className="btn" href={profile.github}>
                    GitHub ↗
                  </a>
                )}
              </div>
            )}
          </section>

          <section className="section" id="stack" aria-labelledby="stack-title">
            <div className="spread section__head">
              <h2 className="t-2" id="stack-title">
                기술
              </h2>
              <p className="t-small t-muted">기술을 누르면 한 일과 사용한 프로젝트가 나옵니다</p>
            </div>
            <TechStack techStack={techStack} projects={projects} icons={icons} />
          </section>

          <section className="section" id="projects" aria-labelledby="projects-title">
            <ProjectBrowser projects={projects} categories={categories} techStack={techStack} images={images} />
          </section>

          <section className="section" id="experience" aria-labelledby="experience-title">
            <div className="spread section__head">
              <h2 className="t-2" id="experience-title">
                경험
              </h2>
            </div>
            <ul className="rows">
              {experiences.items.map((e) => (
                <li key={e.id} className="row">
                  <span className="row__main">
                    <span className="row__title">{e.title}</span>
                    <span className="row__meta">
                      {[e.organization, EXPERIENCE_TYPE[e.type]].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span className="row__meta">{formatPeriod(e.period, "현재")}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="section" id="contact" aria-labelledby="contact-title">
            <div className="spread section__head">
              <h2 className="t-2" id="contact-title">
                연락
              </h2>
            </div>
            <dl className="kv kv--ruled measure">
              <dt>이메일</dt>
              <dd>
                {emailHref && profile.email ? (
                  <span className="cluster">
                    <a className="link" href={emailHref}>
                      {profile.email}
                    </a>
                    <CopyButton text={profile.email} label="주소 복사" />
                  </span>
                ) : (
                  "[이메일]"
                )}
              </dd>
              <dt>GitHub</dt>
              <dd>{profile.github ? <a className="link" href={profile.github}>{profile.github} ↗</a> : "[GitHub]"}</dd>
              {profile.blog && (
                <>
                  <dt>글</dt>
                  <dd>
                    <a className="link" href={profile.blog}>
                      기술 글 ↗
                    </a>
                  </dd>
                </>
              )}
              {profile.notion && (
                <>
                  <dt>Notion</dt>
                  <dd>
                    <a className="link" href={profile.notion}>
                      Notion ↗
                    </a>
                  </dd>
                </>
              )}
              <dt>이력서</dt>
              <dd>{profile.resume ? <a className="link" href={profile.resume}>이력서 PDF ↗</a> : "[이력서]"}</dd>
            </dl>
          </section>
        </main>
      </div>
      <SiteFooter name={profile.name} sourceUrl={profile.github} />
    </div>
  );
}
