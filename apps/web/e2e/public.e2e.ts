import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { linkPages } from "../link-pages";

/**
 * 공개 사이트 E2E (TESTING 2.4, DD-020). 인사 담당자가 보는 화면의 회귀만 본다.
 * 실제 콘텐츠로 돌기 때문에 특정 프로젝트 이름에 기대지 않는다(프로젝트가 늘어도 그대로 통한다).
 */

/** 직무별 화면과 지원 화면의 주소 (DD-025, DD-026) */
const trackPaths = linkPages.map(({ id }) => `${id}/`);

/** 같은 사이트의 실패한 요청과 콘솔 오류를 모은다 (기본 경로 404 같은 것) */
function watch(page: Page) {
  const problems: string[] = [];
  page.on("response", (res) => {
    if (res.url().startsWith("http://localhost") && res.status() >= 400) problems.push(`${res.status()} ${res.url()}`);
  });
  page.on("console", (msg) => {
    if (msg.type() === "error") problems.push(`console: ${msg.text()}`);
  });
  return problems;
}

const firstProjectPath = async (page: Page) => {
  await page.goto("./");
  const href = await page.locator("a.cover-link").first().getAttribute("href");
  expect(href, "프로젝트 카드가 하나도 없다").toBeTruthy();
  return href as string;
};

test("홈: 기본 경로에서 에셋이 모두 오고 스타일이 적용된다", async ({ page }) => {
  const problems = watch(page);
  await page.goto("./");
  await expect(page.locator("h1")).toBeVisible();
  // CSS가 안 오면 .page의 모눈 배경이 없다 (지난 기본 경로 CSS 404)
  await expect(page.locator(".page")).toHaveCSS("background-image", /linear-gradient/);
  for (const id of ["stack", "projects", "contact"]) await expect(page.locator(`section#${id}`)).toBeAttached();
  expect(problems).toEqual([]);
});

test("필터·검색: 칩의 숫자만큼 결과가 나오고, 없으면 빈 상태, 초기화로 돌아온다", async ({ page }) => {
  await page.goto("./");
  const status = page.locator("#projects [aria-live=polite]");
  const total = (await status.textContent())?.match(/전체 (\d+)건/)?.[1];
  expect(total).toBeTruthy();

  // 결과가 1건 이상인 첫 칩
  const chips = page.locator("section[aria-label='프로젝트 찾기'] .filter-row button");
  let chosen = -1;
  for (let i = 0; i < (await chips.count()); i++) {
    if (Number(await chips.nth(i).locator(".chip__count").textContent()) > 0) {
      chosen = i;
      break;
    }
  }
  expect(chosen, "결과가 있는 필터 칩이 없다").toBeGreaterThanOrEqual(0);
  const chip = chips.nth(chosen);
  const count = Number(await chip.locator(".chip__count").textContent());
  await chip.click();
  await expect(chip).toHaveAttribute("aria-pressed", "true");
  await expect(status).toContainText(`조건에 맞는 프로젝트 ${count}건`);

  await page.getByLabel("프로젝트 검색").fill("결과가-없을-검색어-zzz");
  await expect(page.getByText("조건에 맞는 프로젝트가 없습니다.")).toBeVisible();
  await page.getByRole("button", { name: "조건 초기화" }).first().click();
  await expect(status).toContainText(`전체 ${total}건`);
});

test("필터·검색: 모바일에서는 접혀 있고, 고른 조건은 접어도 남는다", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("./");
  const search = page.getByLabel("프로젝트 검색");
  const toggle = page.getByRole("button", { name: /^검색·필터/ });
  await expect(search).toBeHidden();
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await search.fill("결과가-없을-검색어-zzz");
  await toggle.click();
  await expect(search).toBeHidden();
  await expect(page.getByText("조건에 맞는 프로젝트가 없습니다.")).toBeVisible();
  await expect(page.getByRole("button", { name: "조건 초기화" }).first()).toBeVisible();
});

test("상세: 카드에서 들어가면 같은 프로젝트가 나오고, 홈으로 돌아간다", async ({ page }) => {
  const problems = watch(page);
  await page.goto("./");
  const card = page.locator(".card").first();
  const title = (await card.locator(".card__title").textContent())?.trim() ?? "";
  // 스크린 리더는 카드 전체가 아니라 제목만 링크 이름으로 읽는다
  await expect(card.getByRole("link")).toHaveAccessibleName(title);
  // 제목 밖(카드 본문)을 눌러도 상세로 간다
  await card.click({ position: { x: 12, y: 12 } });
  await expect(page).toHaveURL(/\/projects\/[a-z0-9-]+\/$/);
  await expect(page.locator("h1")).toHaveText(title);
  await page.locator(".site-nav__brand").click();
  await expect(page.locator("section#projects")).toBeVisible();
  expect(problems).toEqual([]);
});

test("직무별 화면: 상세에서 그 직무의 첫 화면으로 돌아오고, 메인 화면에는 연결하지 않는다", async ({ page }) => {
  const problems = watch(page);
  for (const path of trackPaths) {
    await page.goto(path);
    const home = page.url();
    const heading = await page.locator("h1").textContent();
    await expect(page.locator("meta[name=robots]")).toHaveAttribute("content", "noindex");
    // 이 직무의 PDF를 받는다 (메인 화면의 PDF가 아니다)
    await expect(page.getByRole("link", { name: "포트폴리오 PDF" })).toHaveAttribute("href", new RegExp(`/${path}portfolio\\.pdf$`));
    await page.locator("section#projects a.cover-link").first().click();
    await expect(page).toHaveURL(new RegExp(`/${path}projects/[a-z0-9-]+/$`));
    await expect(page.locator("meta[name=robots]")).toHaveAttribute("content", "noindex");
    await page.locator(".site-nav__brand").click();
    await expect(page).toHaveURL(home);
    await expect(page.locator("h1")).toHaveText(heading ?? "");
    await page.goto("./");
    expect(await page.locator(`a[href*="/${path}"]`).count()).toBe(0);
  }
  expect(problems).toEqual([]);
});

test("없는 주소: 상태 404, 사이트 모양의 안내, 홈으로 돌아갈 수 있다", async ({ page }) => {
  const problems = watch(page);
  for (const path of ["projects/no-such-project/", "no/such/page"]) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBe(404);
    await expect(page.locator("h1")).toHaveText("페이지를 찾을 수 없습니다");
    // 스타일이 기본 경로에서 온다 (모눈 배경)
    await expect(page.locator(".page")).toHaveCSS("background-image", /linear-gradient/);
  }
  // 스크립트 없이 동작하는 보통 링크
  expect(await page.locator("script").count()).toBe(0);
  await page.getByRole("link", { name: "홈으로" }).click();
  await expect(page.locator("section#projects")).toBeVisible();
  // 문서 자체의 404(와 그에 대한 브라우저 콘솔 기록) 말고는 실패한 요청이 없다. CSS가 없으면 "404 …css"로 잡힌다
  const unexpected = problems.filter((p) => !(p.startsWith("404 ") && /no-such|no\/such/.test(p)) && !p.startsWith("console: Failed to load resource: the server responded with a status of 404"));
  expect(unexpected).toEqual([]);
});

test("눈 효과: 겨울에만 내리고, 끄면 새로고침해도 꺼져 있다", async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 6, 1));
  await page.goto("");
  await page.waitForLoadState("networkidle"); // 첫 렌더링 뒤에도 버튼이 생기지 않는지 본다
  await expect(page.getByRole("button", { name: "눈 효과" })).toHaveCount(0);

  await page.clock.setFixedTime(new Date(2026, 11, 25));
  await page.reload();
  const toggle = page.getByRole("button", { name: "눈 효과" });
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".snow")).toBeVisible();
  await toggle.click();
  await expect(page.locator(".snow")).toHaveCount(0);
  await page.reload();
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
});

test("모바일 폭(375px): 페이지가 가로로 넘치지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  // 안에서 스크롤하는 요소는 문서 폭을 늘리지 않으므로, 문서 폭이 곧 "의도하지 않은 넘침"이다
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  for (const path of ["./", await firstProjectPath(page), ...trackPaths]) {
    await page.goto(path);
    expect(await overflow(), `${path} 가로 넘침(px)`).toBeLessThanOrEqual(0);
  }
});

test("접근성: 자동 판별 가능한 WCAG 2.1 AA 위반이 없다 (axe)", async ({ page }) => {
  // axe 통과가 WCAG 준수를 뜻하지는 않는다. 키보드·스크린 리더는 수동 점검 (DD-020)
  for (const path of ["./", await firstProjectPath(page), ...trackPaths, "no-such-page"]) {
    await page.goto(path);
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(
      violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.length}곳 ${v.nodes[0]?.target.join(" ")}`),
      path,
    ).toEqual([]);
  }
});
