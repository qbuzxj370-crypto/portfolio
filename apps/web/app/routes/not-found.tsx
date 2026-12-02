import { Link } from "react-router";
import { SiteFooter } from "../components/SiteFooter";
import { SiteHeader } from "../components/SiteHeader";
import profile from "../../src/content/profile.json";
import sections from "../../src/content/sections.json";

/**
 * 없는 주소 (404). 빌드 때 /404로 한 번 그려 build/client/404.html로 옮긴다(scripts/not-found.ts).
 * GitHub Pages는 없는 주소마다 이 파일을 내보내는데, 주소가 /projects/없는ID/ 처럼 다른 라우트와 맞을 수 있어
 * 스크립트를 빼고 HTML·CSS만 남긴다. 그래서 데이터 로더 없이 콘텐츠 JSON을 직접 읽는다(검증은 홈 빌드가 한다).
 */
export function meta() {
  return [{ title: `페이지를 찾을 수 없습니다 | ${profile.name}` }, { name: "robots", content: "noindex" }];
}

export default function NotFound() {
  const visible = sections.sections.filter((s) => s.visible);
  const menu = visible.map((s) => ({ id: s.id, label: s.title }));
  const projects = visible.find((s) => s.type === "projects");
  return (
    <div className="page">
      <SiteHeader name={profile.name} menu={menu} onHome={false} />
      <div className="wrap">
        <main className="page-head stack stack--lg measure">
          <p className="badge">404</p>
          <h1 className="t-1">페이지를 찾을 수 없습니다</h1>
          <p className="t-body t-muted">주소가 바뀌었거나 없는 페이지입니다. 아래에서 다시 찾아보세요.</p>
          <div className="cluster cluster--lg">
            <Link className="btn btn--primary" to="/">
              홈으로
            </Link>
            {projects && (
              <Link className="btn" to={`/#${projects.id}`}>
                {projects.title} 보기
              </Link>
            )}
          </div>
        </main>
      </div>
      <SiteFooter name={profile.name} sourceUrl={profile.github} />
    </div>
  );
}
