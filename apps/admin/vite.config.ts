import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

/**
 * 관리자 화면 (DD-017). Worker가 정적 에셋으로 /admin/ 아래에 내보낸다.
 * 빌드 결과를 dist/admin에 두어 Worker 에셋 루트(dist)에서 /admin/ 경로가 되게 한다.
 * 개발 서버는 /api를 로컬 Worker로 넘겨 화면과 API가 같은 출처처럼 동작한다.
 */
export default defineConfig({
  base: "/admin/",
  plugins: [tailwindcss(), react()],
  build: { outDir: "dist/admin", emptyOutDir: true },
  server: {
    port: 5174,
    strictPort: true,
    proxy: { "/api": { target: "http://localhost:8787", changeOrigin: true } },
  },
});
