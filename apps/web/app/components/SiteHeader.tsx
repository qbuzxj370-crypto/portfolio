import { useEffect, useState } from "react";
import { Link } from "react-router";

/** 메뉴 항목. 보이는 섹션마다 하나, 이름 = 섹션 제목 (DD-015, DD-021) */
export interface MenuItem {
  id: string;
  label: string;
}

/** 화면 세로 가운데를 지나는 섹션을 현재 섹션으로 본다. 머리글 메뉴와 상세 페이지 목차가 같이 쓴다 */
export function useCurrentSection(enabled: boolean, ids: string): string | null {
  const [current, setCurrent] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setCurrent(entry.target.id);
        }
      },
      { rootMargin: "-50% 0px -50% 0px" },
    );
    for (const id of ids.split(" ")) {
      const el = id ? document.getElementById(id) : null;
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [enabled, ids]);
  return current;
}

interface Props {
  name: string;
  menu: MenuItem[];
  /** Home이면 같은 화면 안 이동, 아니면 Home의 섹션으로 이동 */
  onHome: boolean;
  /** Home이 아닐 때 표시할 현재 섹션 (예: 프로젝트 상세 → projects) */
  current?: string;
}

export function SiteHeader({ name, menu, onHome, current }: Props) {
  // 배열은 렌더마다 새로 만들어지므로 effect 의존성은 id 문자열로 둔다
  const spied = useCurrentSection(onHome, menu.map((m) => m.id).join(" "));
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
        {menu.map(({ id, label }) =>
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
