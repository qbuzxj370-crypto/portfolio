/**
 * E2E용 정적 서버. GitHub Pages처럼 build/client를 기본 경로(BASE_PATH) 아래에 내보내고,
 * 없는 경로는 상태 404와 함께 사이트의 404.html을 내보낸다.
 * 의존성 없음. playwright.config.ts의 webServer가 실행한다.
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../build/client", import.meta.url));
const raw = process.env.BASE_PATH?.trim() || "/";
const BASE = `/${raw.replace(/^\/+|\/+$/g, "")}/`.replace(/^\/\/$/, "/");
const PORT = Number(process.env.PORT ?? 4173);
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".data": "application/octet-stream",
};

createServer((req, res) => {
  const path = decodeURIComponent((req.url ?? "/").split("?")[0] ?? "/");
  let file = path.startsWith(BASE) ? normalize(join(ROOT, path.slice(BASE.length))) : "";
  if (file && existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
  if (!file.startsWith(ROOT) || !existsSync(file)) {
    const notFound = join(ROOT, "404.html");
    if (existsSync(notFound)) res.writeHead(404, { "Content-Type": TYPES[".html"] }).end(readFileSync(notFound));
    else res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }).end("Not Found");
    return;
  }
  res.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream" }).end(readFileSync(file));
}).listen(PORT, () => console.log(`e2e server http://localhost:${PORT}${BASE}`));
