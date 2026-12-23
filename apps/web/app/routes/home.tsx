import { Hero } from "../components/Hero";
import { SectionBlock } from "../components/SectionBlock";
import { SiteFooter } from "../components/SiteFooter";
import { SiteHeader } from "../components/SiteHeader";
import { absoluteUrl, loadContent, menuOf } from "../lib/content.server";
import { homeMeta } from "../lib/meta";
import type { Route } from "./+types/home";

export function loader() {
  const content = loadContent();
  return { ...content, menu: menuOf(content), siteUrl: absoluteUrl("/"), ogImage: absoluteUrl("/og-image.png") };
}

export function meta({ loaderData }: Route.MetaArgs) {
  const { profile, siteUrl, ogImage } = loaderData;
  return homeMeta(profile, siteUrl, ogImage);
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
        <main id="main">
          <Hero profile={profile} pdf={{ path: "portfolio.pdf", role: "Backend" }} />
          {sections.sections
            .filter((s) => s.visible)
            .map((section) => (
              <SectionBlock key={section.id} section={section} content={loaderData} />
            ))}
        </main>
      </div>
      <SiteFooter name={profile.name} />
    </div>
  );
}
