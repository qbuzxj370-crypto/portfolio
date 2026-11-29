/**
 * 사이트가 놓이는 경로. GitHub Pages 프로젝트 사이트는 https://<계정>.github.io/<저장소>/ 아래에 놓인다.
 * 배포 워크플로가 configure-pages의 base_path를 BASE_PATH로 넘긴다 (DEPLOYMENT 8.2). 없으면 루트.
 * 항상 "/"로 시작하고 "/"로 끝나게 맞춘다. 예: "/portfolio" → "/portfolio/"
 */
const raw = process.env.BASE_PATH?.trim() || "/";
export const basePath = `/${raw.replace(/^\/+|\/+$/g, "")}/`.replace(/^\/\/$/, "/");
