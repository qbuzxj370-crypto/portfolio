/**
 * 404.html 만들기. 프리렌더한 /404/index.html을 사이트 루트의 404.html로 옮기고 스크립트를 뺀다.
 * GitHub Pages는 없는 주소마다 이 파일을 그 주소 그대로 내보낸다. 스크립트가 남으면 React Router가
 * 그 주소(예: /projects/없는ID/)를 다른 라우트로 잡아 데이터를 불러오다 깨진다. 링크는 보통 <a>라 스크립트 없이 동작한다.
 */
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const client = fileURLToPath(new URL("../build/client/", import.meta.url));
const source = `${client}404/index.html`;
if (!existsSync(source)) throw new Error("build/client/404/index.html이 없습니다. react-router.config.ts의 prerender에 /404가 있는지 확인하세요.");

const html = readFileSync(source, "utf8")
  .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
  .replace(/<link\b[^>]*rel="modulepreload"[^>]*>/gi, "");
writeFileSync(`${client}404.html`, html);
rmSync(`${client}404`, { recursive: true, force: true });
console.log("404.html (스크립트 없음)");
