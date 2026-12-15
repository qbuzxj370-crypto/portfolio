import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { basePath } from "./base-path";

export default defineConfig({
  // 하위 경로 배포(GitHub Pages 프로젝트 사이트)에서 에셋 주소의 기준 (DEPLOYMENT 8.2)
  base: basePath,
  plugins: [tailwindcss(), reactRouter()],
  // 바닥글 저작권 연도는 빌드 시점에 고정한다. 브라우저에서 다시 계산하면 연도가 바뀐 뒤 hydration 결과가 어긋난다
  define: { "import.meta.env.BUILD_YEAR": JSON.stringify(new Date().getFullYear()) },
});
