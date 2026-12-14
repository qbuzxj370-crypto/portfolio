/**
 * 제출용 PDF 출력: 빌드된 /pdf/ 화면을 A4로 인쇄한다.
 * 먼저 빌드한다(사이트 QR이 필요하면 SITE_ORIGIN을 넣는다). 본문이 쪽을 넘치면 PDF를 만들지 않고 실패한다.
 *   BASE_PATH=/portfolio SITE_ORIGIN=https://… pnpm --filter ./apps/web build
 *   BASE_PATH=/portfolio pnpm --filter ./apps/web pdf
 */
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const PORT = 4175;
const raw = process.env.BASE_PATH?.trim() || "/";
const base = `/${raw.replace(/^\/+|\/+$/g, "")}/`.replace(/^\/\/$/, "/");
const url = `http://localhost:${PORT}${base}pdf/`;
const { name } = JSON.parse(readFileSync(new URL("../src/content/profile.json", import.meta.url), "utf8")) as { name: string };
const out = fileURLToPath(new URL(`../build/${name}_Backend_Portfolio.pdf`, import.meta.url));

// E2E와 같은 정적 서버로 build/client를 내보낸다
const server = spawn(process.execPath, [fileURLToPath(new URL("../e2e/serve.ts", import.meta.url))], {
  env: { ...process.env, PORT: String(PORT) },
  stdio: "ignore",
});

try {
  for (let i = 0; ; i++) {
    const ok = await fetch(url).then((r) => r.ok, () => false);
    if (ok) break;
    if (i > 50) throw new Error(`${url}에 접속할 수 없습니다. 먼저 빌드했는지 확인하세요.`);
    await new Promise((r) => setTimeout(r, 100));
  }
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto(url, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  const overflow = await page.$$eval(".sheet__body", (els) =>
    els.flatMap((e, i) => (e.scrollHeight - e.clientHeight > 1 ? [`${i + 1}쪽 ${e.scrollHeight - e.clientHeight}px`] : [])),
  );
  if (overflow.length) {
    await browser.close();
    throw new Error(`본문이 쪽을 넘칩니다: ${overflow.join(", ")}`);
  }
  await page.pdf({ path: out, format: "A4", printBackground: true, preferCSSPageSize: true });
  await browser.close();
  console.log(`PDF 출력: ${out}`);
} finally {
  server.kill();
}
