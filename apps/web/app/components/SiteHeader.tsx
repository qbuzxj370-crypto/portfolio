import { useEffect, useState } from "react";
import { Link } from "react-router";
import { SnowCanvas, SnowToggle, useSnow } from "./Snow";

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
    const sections = ids.split(" ").flatMap((id) => document.getElementById(id) ?? []);
    let frame = 0;
    // 화면 위에서 3분의 1 지점을 지난 마지막 섹션이 현재 섹션이다. 그 위(히어로·페이지 머리)면 없다.
    // 맨 아래까지 내리면 기준선에 닿지 못하는 짧은 마지막 섹션을 현재로 본다.
    // 위치로 매번 다시 계산해 앵커 이동·새로고침처럼 스크롤이 한 번에 건너뛰어도 맞다
    const update = () => {
      frame = 0;
      const atBottom = scrollY > 0 && innerHeight + scrollY >= document.documentElement.scrollHeight - 2;
      const passed = sections.filter((el) => el.getBoundingClientRect().top <= innerHeight / 3);
      setCurrent((atBottom ? sections.at(-1) : passed.at(-1))?.id ?? null);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    addEventListener("scroll", schedule, { passive: true });
    addEventListener("resize", schedule);
    return () => {
      removeEventListener("scroll", schedule);
      removeEventListener("resize", schedule);
      cancelAnimationFrame(frame);
    };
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
  /** 돌아갈 첫 화면. 직무별 화면의 상세는 그 직무의 첫 화면으로 돌아간다 (DD-025) */
  home?: string;
}

export function SiteHeader({ name, menu, onHome, current, home = "/" }: Props) {
  // 배열은 렌더마다 새로 만들어지므로 effect 의존성은 id 문자열로 둔다
  const spied = useCurrentSection(onHome, menu.map((m) => m.id).join(" "));
  const active = onHome ? spied : current;
  const snow = useSnow();
  return (
    <>
      {/* 머리글 안에 두면 눈이 머리글과 함께 내용 위로 올라온다 */}
      {snow?.on && <SnowCanvas />}
      <header className="site-header">
        <nav className="site-nav" aria-label="주요 메뉴">
          {onHome ? (
            <a className="site-nav__brand" href="#top">
              {name}
            </a>
          ) : (
            <Link className="site-nav__brand" to={home}>
              {name}
            </Link>
          )}
          {menu.map(({ id, label }) =>
            onHome ? (
              <a key={id} href={`#${id}`} aria-current={active === id ? "true" : undefined}>
                {label}
              </a>
            ) : (
              <Link key={id} to={`${home}#${id}`} aria-current={active === id ? "true" : undefined}>
                {label}
              </Link>
            ),
          )}
          {snow && <SnowToggle {...snow} />}
        </nav>
      </header>
    </>
  );
}
