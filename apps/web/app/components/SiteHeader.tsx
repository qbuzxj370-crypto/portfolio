import { useEffect, useState } from "react";
import { Link } from "react-router";

/** 메뉴 이름 = 구역 제목. 모든 구역이 메뉴에 있다 (DD-015) */
export const SECTIONS = [
  { id: "stack", label: "기술" },
  { id: "projects", label: "프로젝트" },
  { id: "experience", label: "경험" },
  { id: "contact", label: "연락" },
] as const;

export type SectionId = (typeof SECTIONS)[number]["id"];

/** 화면 세로 가운데를 지나는 구역을 현재 구역으로 본다 */
function useCurrentSection(enabled: boolean): SectionId | null {
  const [current, setCurrent] = useState<SectionId | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setCurrent(entry.target.id as SectionId);
        }
      },
      { rootMargin: "-50% 0px -50% 0px" },
    );
    for (const { id } of SECTIONS) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [enabled]);
  return current;
}

interface Props {
  name: string;
  /** Home이면 같은 화면 안 이동, 아니면 Home의 구역으로 이동 */
  onHome: boolean;
  /** Home이 아닐 때 표시할 현재 구역 (예: 프로젝트 상세 → projects) */
  current?: SectionId;
}

export function SiteHeader({ name, onHome, current }: Props) {
  const spied = useCurrentSection(onHome);
  const active = onHome ? spied : current;
  return (
    <header className="site-header">
      <nav className="site-nav" aria-label="주요 메뉴">
        {onHome ? (
          <a className="site-nav__brand" href="#top">
            {name}
          </a>
        ) : (
          <Link className="site-nav__brand" to="/">
            {name}
          </Link>
        )}
        {SECTIONS.map(({ id, label }) =>
          onHome ? (
            <a key={id} href={`#${id}`} aria-current={active === id ? "true" : undefined}>
              {label}
            </a>
          ) : (
            <Link key={id} to={`/#${id}`} aria-current={active === id ? "true" : undefined}>
              {label}
            </Link>
          ),
        )}
      </nav>
    </header>
  );
}
