import { formatPeriod, type Profile, type Project, type Section, visibleSections } from "@portfolio/shared";
import { Fragment, type ReactNode } from "react";
import { Link } from "react-router";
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
  const { profile, projects, sections, menu } = loaderData;

  return (
    <div className="page" id="top">
      <SiteHeader name={profile.name} menu={menu} onHome />
      <div className="wrap">
        <main>
          <Hero profile={profile} projects={projects} />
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

function Hero({ profile, projects }: { profile: Profile; projects: Project[] }) {
  return (
    <section className="hero">
      <h1 className="stack measure">
        <span className="t-2">{profile.name}</span>
        <span className="t-display">{profile.headline}</span>
      </h1>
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
      <SymptomIndex projects={projects} />
    </section>
  );
}

/** 첫 화면에 보이는 프로젝트당 트러블슈팅 수. 나머지는 펼쳐서 본다 */
const SYMPTOMS_PER_PROJECT = 2;

/**
 * 증상 색인: 프로젝트의 트러블슈팅 제목(증상)을 첫 화면에 모아 상세의 해당 항목으로 잇는다 (DD-023).
 * 기술 이름보다 실제로 부딪힌 문제가 이 사람을 더 잘 보여 준다. 새 입력 없이 기존 트러블슈팅 순서를 쓴다
 */
function SymptomIndex({ projects }: { projects: Project[] }) {
  const all = projects
    .filter((p) => visibleSections(p).has("troubleshooting"))
    .flatMap((p) => p.troubleshooting.map((t, i) => ({ p, t, i })));
  if (all.length === 0) return null;
  const row = ({ p, t, i }: (typeof all)[number]) => (
    <li key={`${p.id}-${i}`} className="row">
      <span className="row__main">
        <Link className="cover-link row__title" to={`/projects/${p.id}/#troubleshooting-${i + 1}`}>
          {t.title}
        </Link>
        <span className="row__meta">{p.title} · 원인과 해결 →</span>
      </span>
    </li>
  );
  const rest = all.filter((x) => x.i >= SYMPTOMS_PER_PROJECT);
  return (
    <div className="stack stack--md">
      <h2 className="t-3">막혔던 문제와 푼 방법</h2>
      <ul className="rows">{all.filter((x) => x.i < SYMPTOMS_PER_PROJECT).map(row)}</ul>
      {rest.length > 0 && (
        <details className="stack stack--md">
          <summary className="btn btn--start">나머지 {rest.length}건 보기</summary>
          <ul className="rows">{rest.map(row)}</ul>
        </details>
      )}
    </div>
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
