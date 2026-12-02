import { readdirSync } from "node:fs";
import type { Config } from "@react-router/dev/config";
import { basePath } from "./base-path";

/** 프로젝트 JSON 파일마다 상세 페이지를 미리 만든다. 파일명 = 프로젝트 ID (DATA_MODEL 8.1) */
const projectIds = readdirSync(new URL("./src/content/projects", import.meta.url))
  .filter((file) => file.endsWith(".json"))
  .map((file) => file.replace(/\.json$/, ""));

export default {
  // Vite base와 같은 값이어야 한다
  basename: basePath,
  ssr: false,
  // /404는 scripts/not-found.ts가 사이트 루트의 404.html로 옮긴다
  prerender: ["/", ...projectIds.map((id) => `/projects/${id}/`), "/404"],
} satisfies Config;
