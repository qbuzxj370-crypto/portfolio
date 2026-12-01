import { defineConfig, devices } from "@playwright/test";

/**
 * 공개 사이트 E2E (DD-020). 빌드 결과물(build/client)을 Pages와 같은 하위 경로로 띄워 검사한다.
 * 먼저 같은 BASE_PATH로 pnpm build 해야 한다. Chromium 하나만 쓴다.
 */
const BASE_PATH = process.env.BASE_PATH?.trim() || "/portfolio";
const PORT = 4173;

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.e2e.ts",
  // CI에서는 실패를 재시도로 덮지 않는다. 불안정하면 테스트를 고친다
  retries: 0,
  workers: process.env.CI ? 1 : undefined,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}${BASE_PATH.replace(/\/?$/, "/")}`,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "node e2e/serve.ts",
    url: `http://localhost:${PORT}${BASE_PATH.replace(/\/?$/, "/")}`,
    env: { BASE_PATH, PORT: String(PORT) },
    reuseExistingServer: !process.env.CI,
  },
});
