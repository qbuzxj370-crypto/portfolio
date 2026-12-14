import { readdirSync, readFileSync } from "node:fs";
import type { Config } from "@react-router/dev/config";
import { basePath } from "./base-path";

/** 공개 사이트에 표시하는 프로젝트 JSON마다 상세 페이지를 미리 만든다. 파일명 = 프로젝트 ID (DATA_MODEL 8.1) */
const projectsDir = new URL("./src/content/projects/", import.meta.url);
const projectIds = readdirSync(projectsDir)
  .filter((file) => file.endsWith(".json"))
  .filter((file) => (JSON.parse(readFileSync(new URL(file, projectsDir), "utf8")) as { visible?: boolean }).visible !== false)
  .map((file) => file.replace(/\.json$/, ""));

export default {
  // Vite base와 같은 값이어야 한다
  basename: basePath,
  ssr: false,
  // /404는 scripts/not-found.ts가 사이트 루트의 404.html로 옮긴다
  prerender: ["/", ...projectIds.map((id) => `/projects/${id}/`), "/pdf/", "/404"],
} satisfies Config;
