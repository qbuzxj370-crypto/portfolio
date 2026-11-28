import type { MetaFunction } from "react-router";
import { SHARED_PACKAGE_NAME } from "@portfolio/shared";

export const meta: MetaFunction = () => [
  { title: "Portfolio" },
  { name: "description", content: "Backend developer portfolio" },
];

export default function Home() {
  return (
    <main className="page-shell">
      <p className="eyebrow">BACKEND DEVELOPER</p>
      <h1>Portfolio</h1>
      <p>프로젝트와 기술적 의사결정을 기록하는 포트폴리오입니다.</p>
      <nav aria-label="주요 페이지">
        <a href="/projects/">Projects</a>
        <a href="/about/">About</a>
      </nav>
      <small>Shared package: {SHARED_PACKAGE_NAME}</small>
    </main>
  );
}
