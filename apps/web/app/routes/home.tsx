import { formatPeriod, type Profile, type Section } from "@portfolio/shared";
import { Fragment, type ReactNode } from "react";
import { CopyButton } from "../components/CopyButton";
import { ProjectBrowser } from "../components/ProjectBrowser";
import { SiteFooter } from "../components/SiteFooter";
import { SiteHeader } from "../components/SiteHeader";
import { TechStack } from "../components/TechStack";
import { loadContent, menuOf, type SiteContent } from "../lib/content.server";
import type { Route } from "./+types/home";

export function loader() {
  const content = loadContent();
  return { ...content, menu: menuOf(content) };
}

export function meta({ loaderData }: Route.MetaArgs) {
  const { profile } = loaderData;
  return [
    { title: `${profile.name} | ${profile.headline}` },
    { name: "description", content: profile.headline },
  ];
}

/**
 * 한 화면: 맨 위 첫 화면(고정) → sections.json의 보이는 섹션을 배열 순서대로 (DD-015, DD-021).
 * 섹션 종류마다 화면 컴포넌트가 하나다. 새 종류는 스키마와 이 switch에 같이 더한다.
 */
export default function Home({ loaderData }: Route.ComponentProps) {
  const { profile, sections, menu } = loaderData;

  return (
    <div className="page" id="top">
      <SiteHeader name={profile.name} menu={menu} onHome />
      <div className="wrap">
        <main>
          <Hero profile={profile} />
          {sections.sections
            .filter((s) => s.visible)
            .map((section) => (
              <SectionBlock key={section.id} section={section} content={loaderData} />
            ))}
        </main>
      </div>
      <SiteFooter name={profile.name} sourceUrl={profile.github} />
    </div>
  );
}

function Hero({ profile }: { profile: Profile }) {
  return (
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
  );
}

/** 섹션 틀: id(메뉴 앵커)와 제목. 프로젝트 섹션은 제목을 ProjectBrowser가 그린다 */
function Frame({ section, aside, children }: { section: Section; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="section" id={section.id} aria-labelledby={`${section.id}-title`}>
      <div className="spread section__head">
        <h2 className="t-2" id={`${section.id}-title`}>
          {section.title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

function SectionBlock({ section, content }: { section: Section; content: SiteContent }) {
  const { profile, techStack, projects, categories, icons, images } = content;
  switch (section.type) {
    case "profile":
      return (
        <Frame section={section}>
          <dl className="kv kv--ruled measure">
            {section.items.map((item) => (
              <Fragment key={`${item.label}-${item.value}`}>
                <dt>{item.label}</dt>
                <dd>{item.value}</dd>
              </Fragment>
            ))}
          </dl>
        </Frame>
      );
    case "tech":
      return (
        <Frame section={section} aside={<p className="t-small t-muted">기술을 누르면 한 일과 사용한 프로젝트가 나옵니다</p>}>
          <TechStack techStack={techStack} projects={projects} icons={icons} />
        </Frame>
      );
    case "projects":
      return (
        <section className="section" id={section.id} aria-labelledby={`${section.id}-title`}>
          <ProjectBrowser title={section.title} headingId={`${section.id}-title`} projects={projects} categories={categories} techStack={techStack} images={images} />
        </section>
      );
    case "timeline":
      return (
        <Frame section={section}>
          <ul className="rows">
            {section.items.map((item) => (
              <li key={`${item.title}-${item.period.start}`} className="row">
                <span className="row__main">
                  <span className="row__title">{item.title}</span>
                  {(item.organization || item.label) && (
                    <span className="row__meta">{[item.organization, item.label].filter(Boolean).join(" · ")}</span>
                  )}
                  {item.description && <span className="t-small">{item.description}</span>}
                </span>
                <span className="row__meta">{formatPeriod(item.period, "현재")}</span>
              </li>
            ))}
          </ul>
        </Frame>
      );
    case "text":
      return (
        <Frame section={section}>
          <div className="stack stack--md measure">
            {section.paragraphs.map((paragraph) => (
              <p key={paragraph} className="t-body">
                {paragraph}
              </p>
            ))}
          </div>
        </Frame>
      );
    case "links":
      return (
        <Frame section={section}>
          <ul className="rows">
            {section.items.map((item) => (
              <li key={item.url} className="row">
                <span className="row__main">
                  <a className="row__title link" href={item.url}>
                    {item.title} ↗
                  </a>
                  {item.description && <span className="row__meta">{item.description}</span>}
                </span>
              </li>
            ))}
          </ul>
        </Frame>
      );
    case "contact":
      return (
        <Frame section={section}>
          <Contact profile={profile} />
        </Frame>
      );
  }
}

function Contact({ profile }: { profile: Profile }) {
  const emailHref = profile.email ? `mailto:${profile.email}` : null;
  return (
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
      <dd>
        {profile.github ? (
          <a className="link" href={profile.github}>
            {profile.github} ↗
          </a>
        ) : (
          "[GitHub]"
        )}
      </dd>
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
      <dd>
        {profile.resume ? (
          <a className="link" href={profile.resume}>
            이력서 PDF ↗
          </a>
        ) : (
          "[이력서]"
        )}
      </dd>
    </dl>
  );
}
