import { useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";

const KEY = "snow";

/** 화면 넓이 비례 개수: 1440×900에서 약 93개, 375×800에서 약 21개 */
const AREA_PER_FLAKE = 14_000;

type Flake = { x: number; y: number; r: number; phase: number };

export function SnowCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    let flakes: Flake[] = [];
    let width = 0;
    let height = 0;
    const resize = () => {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = width * devicePixelRatio;
      canvas.height = height * devicePixelRatio;
      ctx.scale(devicePixelRatio, devicePixelRatio);
      // 크기를 바꾸면 캔버스 상태가 초기화되므로 색도 다시 정한다
      ctx.fillStyle = getComputedStyle(canvas).color;
      // 이미 내리던 눈은 그대로 두고 모자란 만큼만 더한다 (모바일은 스크롤할 때 주소창 때문에 높이가 바뀐다)
      const count = Math.round((width * height) / AREA_PER_FLAKE);
      flakes = flakes.slice(0, count);
      while (flakes.length < count) {
        // 제곱해서 작은 눈송이가 더 많게 한다
        flakes.push({ x: Math.random() * width, y: Math.random() * height, r: 2 + Math.random() ** 2 * 5, phase: Math.random() * Math.PI * 2 });
      }
    };
    let last = performance.now();
    let frame = 0;
    const draw = (now: number) => {
      // 다른 탭에 있다 돌아와도 한꺼번에 떨어지지 않게 한다
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      ctx.clearRect(0, 0, width, height);
      for (const f of flakes) {
        // 큰 눈송이일수록 빨리 떨어지고 진해서 가까워 보인다
        f.y += (14 + f.r * 7) * dt;
        f.phase += 0.5 * dt;
        if (f.y > height + f.r) {
          f.y = -f.r;
          f.x = Math.random() * width;
        }
        ctx.globalAlpha = 0.5 + f.r / 14;
        ctx.beginPath();
        ctx.arc(f.x + Math.sin(f.phase) * 16, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      frame = requestAnimationFrame(draw);
    };
    resize();
    frame = requestAnimationFrame(draw);
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);
  return <canvas ref={ref} className="snow" />;
}

/**
 * 겨울(12~2월)에만 본문 뒤에 눈을 내린다. 겨울이 아니면 null.
 * 계속 움직이는 장식이라 끌 수 있어야 한다 (WCAG 2.2.2). 선택은 이 브라우저에 남고, 동작 줄이기 설정이면 꺼진 채로 시작한다.
 * 날짜는 빌드가 아니라 방문 시점의 값이어야 해서 첫 렌더링 뒤에 정한다
 */
export function useSnow() {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    if (![11, 0, 1].includes(new Date().getMonth())) return;
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(KEY);
    } catch {
      // 저장소를 막은 브라우저: 기본값을 쓴다
    }
    setOn(saved ? saved === "on" : !matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);
  if (on === null) return null;
  const toggle = () => {
    setOn(!on);
    try {
      localStorage.setItem(KEY, on ? "off" : "on");
    } catch {
      // 저장하지 못해도 이번 방문에는 적용된다
    }
  };
  return { on, toggle };
}

/** 눈송이 모양 ON/OFF 버튼. 켜짐은 aria-pressed가 나타내고 공통 스타일이 강조색을 입힌다 */
export function SnowToggle({ on, toggle }: { on: boolean; toggle: () => void }) {
  return (
    <button type="button" className="snow-toggle" aria-pressed={on} aria-label="눈 효과" title={on ? "눈 효과 끄기" : "눈 효과 켜기"} onClick={toggle}>
      <Icon name="snow" />
    </button>
  );
}
