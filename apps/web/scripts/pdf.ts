/**
 * 제출용 PDF와 첫 화면 공유 이미지 출력. 메인 화면과 직무별 화면마다 하나씩 만든다.
 *
 * PDF: 빌드된 /pdf/와 /{직무}/pdf/ 화면을 A4로 인쇄해 각 첫 화면의 폴더에 portfolio.pdf로 둔다.
 * 첫 화면의 "포트폴리오 PDF" 버튼이 이 파일을 내려받는다. 배포 워크플로가 빌드 직후 실행한다.
 * 먼저 빌드한다(사이트 QR이 필요하면 SITE_ORIGIN을 넣는다). 본문이 페이지를 넘치면 PDF를 만들지 않고 실패한다.
 * 공유 이미지: 메인 페이지와 직무별 화면의 이름·소개만 남겨 1200×630으로 캡처해 화면마다 og-image.png로 둔다(og:image).
 *   BASE_PATH=/portfolio SITE_ORIGIN=https://… pnpm --filter ./apps/web build
 *   BASE_PATH=/portfolio pnpm --filter ./apps/web pdf
 */
import { spawn } from "node:child_process";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const PORT = 4175;
const raw = process.env.BASE_PATH?.trim() || "/";
const base = `/${raw.replace(/^\/+|\/+$/g, "")}/`.replace(/^\/\/$/, "/");
const home = `http://localhost:${PORT}${base}`;
/** 산출물 파일 위치. 주소에 한글이 들어가지 않게 파일 이름은 고정한다. PDF를 내려받을 때의 이름은 버튼의 download 속성이 정한다 */
const outFile = (path: string) => fileURLToPath(new URL(`../build/client/${path}`, import.meta.url));
/** 첫 화면: 메인("")과 직무별 화면("system-engineer/"). 화면마다 PDF와 공유 이미지를 만들어 그 화면의 폴더에 둔다 */
const homePages = ["", ...readdirSync(new URL("../src/content/tracks/", import.meta.url)).map((file) => file.replace(/\.json$/, "/"))];

/** 공유 이미지: 메인 페이지에서 이름과 소개만 남기고 화면을 채운다. 글자와 색은 사이트 것을 그대로 쓴다 */
const SHARE_CSS = `
  .page > :not(.wrap), #main > :not(.hero), .hero > :not(h1) { display: none !important; }
  .page > .wrap { max-width: none; padding: 56px; display: flex; }
  #main { flex: 1; display: flex; }
  .hero { flex: 1; justify-content: center; padding: 0 72px; background: var(--color-surface); border: 4px solid var(--color-text); box-shadow: 12px 12px 0 var(--color-text); }
  .hero h1 { max-width: none; gap: 20px; }
  .hero .t-2 { font-size: 48px; }
  .hero .t-display { font-size: 88px; }
`;

// E2E와 같은 정적 서버로 build/client를 내보낸다
const server = spawn(process.execPath, [fileURLToPath(new URL("../e2e/serve.ts", import.meta.url))], {
  env: { ...process.env, PORT: String(PORT) },
  stdio: "ignore",
});

try {
  for (let i = 0; ; i++) {
    const ok = await fetch(home).then((r) => r.ok, () => false);
    if (ok) break;
    if (i > 50) throw new Error(`${home}에 접속할 수 없습니다. 먼저 빌드했는지 확인하세요.`);
    await new Promise((r) => setTimeout(r, 100));
  }
  const browser = await chromium.launch();
  const page = await browser.newPage();
  // 늘어나는 요소(항목 간격·그림·목차 위치)를 고정한 채 본문 아래 여유를 잰다. 그림은 최소 높이(50mm)로 친다.
  // 같은 글꼴이어도 CI(리눅스)는 줄바꿈이 달라 로컬보다 최대 36px 길게 나온다. 로컬에서는 여유 40px을 요구해 미리 잡고,
  // 배포될 PDF를 만드는 CI에서는 실제로 넘칠 때만 실패한다
  const SAFETY_PX = process.env.CI ? 0 : 40;
  for (const path of homePages) {
    await page.goto(`${home}${path}pdf/`, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    await page.addStyleTag({
      content:
        ".sheet__body > * { flex-grow: 0 !important; } .sheet-figure { flex: 0 0 50mm !important; } .sheet-cover__toc { margin-top: 0 !important; }",
    });
    const slack = await page.$$eval(".sheet__body", (els) =>
      els.map((e) => Math.round(e.getBoundingClientRect().bottom - (e.lastElementChild?.getBoundingClientRect().bottom ?? 0))),
    );
    const tight = slack.flatMap((px, i) => (px < SAFETY_PX ? [`${i + 1}페이지 여유 ${px}px`] : []));
    if (tight.length) {
      await browser.close();
      throw new Error(`본문이 페이지를 넘치거나 여유가 ${SAFETY_PX}px보다 작습니다: ${tight.join(", ")} (/${path}pdf/)`);
    }
    await page.reload({ waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    const pdfOut = outFile(`${path}portfolio.pdf`);
    await page.pdf({ path: pdfOut, format: "A4", printBackground: true, preferCSSPageSize: true });
    console.log(`PDF 출력: ${pdfOut}`);
  }

  await page.setViewportSize({ width: 1200, height: 630 });
  for (const path of homePages) {
    await page.goto(`${home}${path}`, { waitUntil: "networkidle" });
    await page.addStyleTag({ content: SHARE_CSS });
    await page.evaluate(() => document.fonts.ready);
    const fits = await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth);
    if (!fits) throw new Error(`공유 이미지에 이름·소개가 다 들어가지 않습니다(/${path}). headline을 줄이거나 SHARE_CSS의 글자 크기를 줄이세요.`);
    const shareOut = outFile(`${path}og-image.png`);
    await page.screenshot({ path: shareOut });
    console.log(`공유 이미지 출력: ${shareOut}`);
  }
  await browser.close();
} finally {
  server.kill();
}
