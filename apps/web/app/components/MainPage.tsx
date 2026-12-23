import type { SiteContent } from "../lib/content.server";
import { Hero } from "./Hero";
import { SectionBlock } from "./SectionBlock";
import { SiteFooter } from "./SiteFooter";
import { SiteHeader } from "./SiteHeader";

interface Props {
  content: SiteContent;
  menu: { id: string; label: string }[];
  pdf: { path: string; role: string };
  /** 지원 화면의 주소 "/{id}"와 프로젝트별 담당 업무 (DD-026). 메인 화면은 비운다 */
  base?: string;
  duties?: Record<string, string>;
}

/**
 * 한 화면: 맨 위 첫 화면(고정) → sections.json의 보이는 섹션을 배열 순서대로 (DD-015, DD-021).
 * 섹션 종류마다 화면 컴포넌트가 하나다. 새 종류는 스키마와 SectionBlock의 switch에 같이 더한다.
 */
export function MainPage({ content, menu, pdf, base, duties }: Props) {
  const { profile, sections } = content;
  return (
    <div className="page" id="top">
      <SiteHeader name={profile.name} menu={menu} onHome />
      <div className="wrap">
        <main id="main">
          <Hero profile={profile} pdf={pdf} />
          {sections.sections
            .filter((s) => s.visible)
            .map((section) => (
              <SectionBlock key={section.id} section={section} content={content} base={base} duties={duties} />
            ))}
        </main>
      </div>
      <SiteFooter name={profile.name} />
    </div>
  );
}
