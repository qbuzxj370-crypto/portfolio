import { existsSync, readdirSync, readFileSync } from "node:fs";

/** 링크로만 전달하는 화면: 직무별 화면(DD-025)과 지원 화면(DD-026). id = 파일명 = 주소 */
export const linkPages = ["tracks", "applications"]
  .map((name) => new URL(`./src/content/${name}/`, import.meta.url))
  // 지원 화면이 하나도 없으면 Git에 폴더가 없다
  .filter((dir) => existsSync(dir))
  .flatMap((dir) =>
    readdirSync(dir)
      .filter((file) => file.endsWith(".json"))
      .map((file) => ({
        id: file.replace(/\.json$/, ""),
        projects: (JSON.parse(readFileSync(new URL(file, dir), "utf8")) as { projects: { id: string }[] }).projects.map((p) => p.id),
      })),
  );
