import { formatPeriod, type Project, type Section, visibleSections } from "@portfolio/shared";
import { Fragment, type ReactNode } from "react";
import { Link } from "react-router";
import type { SiteContent } from "../lib/content.server";
import { Contact } from "./Contact";
import { Icon } from "./Icon";
import { ProjectBrowser } from "./ProjectBrowser";
import { TechStack } from "./TechStack";

/** 첫 화면에 보이는 프로젝트당 트러블슈팅 수. 첫 번째 항목이 대표이고 나머지는 펼쳐서 본다 */
const SYMPTOMS_PER_PROJECT = 1;

/**
 * 증상 색인: 프로젝트의 트러블슈팅 제목(증상)을 모아 상세의 해당 항목으로 잇는다 (DD-023).
 * 기술 이름보다 실제로 부딪힌 문제가 이 사람을 더 잘 보여 준다. 새 입력 없이 기존 트러블슈팅 순서를 쓴다.
 * 프로젝트 섹션 바로 아래에 둔다. 어떤 프로젝트인지 먼저 본 뒤에 문제를 읽게 하기 위해서다
 */
function SymptomIndex({ projects, base = "" }: { projects: Project[]; base?: string }) {
  const all = projects
    .filter((p) => visibleSections(p).has("troubleshooting"))
    .flatMap((p) => p.troubleshooting.map((t, i) => ({ p, t, i })));
  if (all.length === 0) return null;
  const row = ({ p, t, i }: (typeof all)[number]) => (
    <li key={`${p.id}-${i}`} className="row">
      <span className="row__main">
        {/* 여러 프로젝트의 문제가 섞여 있어 어느 프로젝트인지 제목보다 먼저 보인다 */}
        <span className="tag">{p.title}</span>
        <Link className="cover-link row__title" to={`${base}/projects/${p.id}/#troubleshooting-${i + 1}`}>
          {t.title}
        </Link>
        <span className="row__meta">원인과 해결 <Icon name="next" /></span>
      </span>
    </li>
  );
  const rest = all.filter((x) => x.i >= SYMPTOMS_PER_PROJECT);
  return (
    <section className="section" id="troubleshooting" aria-labelledby="troubleshooting-title">
      <div className="spread section__head">
        <h2 className="t-2" id="troubleshooting-title">
          트러블슈팅
        </h2>
        <p className="t-small t-muted">프로젝트 {new Set(all.map((x) => x.p.id)).size}개 · {all.length}건</p>
      </div>
      <ul className="rows">{all.filter((x) => x.i < SYMPTOMS_PER_PROJECT).map(row)}</ul>
      {rest.length > 0 && (
        <details className="stack stack--md">
          <summary className="btn btn--start">나머지 {rest.length}건 보기</summary>
          <ul className="rows">{rest.map(row)}</ul>
        </details>
      )}
    </section>
  );
}

/** 섹션 틀: id(메뉴 앵커)와 제목. 프로젝트 섹션은 제목을 ProjectBrowser가 그린다 */
export function Frame({ section, aside, children }: { section: Pick<Section, "id" | "title">; aside?: ReactNode; children: ReactNode }) {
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

interface Props {
  section: Section;
  content: SiteContent;
  /** 프로젝트 상세 주소의 앞부분. 직무별 화면과 지원 화면은 "/{id}" (DD-025, DD-026) */
  base?: string;
  /** 프로젝트 id → 지원 직무와 관련된 담당 업무 (DD-026) */
  duties?: Record<string, string>;
}

export function SectionBlock({ section, content, base, duties }: Props) {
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
        <Frame section={section} aside={<p className="t-small t-muted">기술을 선택하면 사용 프로젝트를 표시합니다</p>}>
          <TechStack techStack={techStack} projects={projects} icons={icons} base={base} />
        </Frame>
      );
    case "projects":
      return (
        <>
          <section className="section" id={section.id} aria-labelledby={`${section.id}-title`}>
            <ProjectBrowser title={section.title} headingId={`${section.id}-title`} projects={projects} categories={categories} techStack={techStack} images={images} base={base} duties={duties} />
          </section>
          <SymptomIndex projects={projects} base={base} />
        </>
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
                    {item.title}
                    <Icon name="external" />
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
