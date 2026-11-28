import { readdirSync } from "node:fs";
import type { Config } from "@react-router/dev/config";

/** 프로젝트 JSON 파일마다 상세 페이지를 미리 만든다. 파일명 = 프로젝트 ID (DATA_MODEL 8.1) */
const projectIds = readdirSync(new URL("./src/content/projects", import.meta.url))
  .filter((file) => file.endsWith(".json"))
  .map((file) => file.replace(/\.json$/, ""));

export default {
  ssr: false,
  prerender: ["/", ...projectIds.map((id) => `/projects/${id}/`)],
} satisfies Config;
