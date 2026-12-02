/**
 * 기본 경로 배포 정리 (DEPLOYMENT 8.2).
 * React Router는 basename이 있으면 프리렌더 HTML을 build/client/<basename>/ 아래에 쓴다.
 * GitHub Pages는 build/client 자체를 <basename>/에 올리므로, 그대로 두면 주소가 /portfolio/portfolio/가 된다.
 * 그래서 build/client/<basename>/의 내용을 build/client로 옮긴다. 루트 배포면 아무것도 하지 않는다.
 */
import { cpSync, existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { basePath } from "../base-path.ts";

const client = fileURLToPath(new URL("../build/client", import.meta.url));
const nested = join(client, ...basePath.split("/").filter(Boolean));

if (basePath !== "/" && existsSync(nested)) {
  cpSync(nested, client, { recursive: true, force: true });
  rmSync(join(client, basePath.split("/").filter(Boolean)[0] as string), { recursive: true, force: true });
  console.log(`프리렌더 HTML을 ${basePath} 기준으로 옮겼습니다`);
}
