import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { basePath } from "./base-path";

export default defineConfig({
  // 하위 경로 배포(GitHub Pages 프로젝트 사이트)에서 에셋 주소의 기준 (DEPLOYMENT 8.2)
  base: basePath,
  plugins: [tailwindcss(), reactRouter()],
});
