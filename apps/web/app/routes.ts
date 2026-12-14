import { index, route, type RouteConfig } from "@react-router/dev/routes";

/** 공개 페이지는 한 화면(/)과 프로젝트 상세만 둔다 (DD-015). /pdf/는 제출용 PDF의 원본(메뉴에 없음). 나머지 주소는 404 */
export default [index("routes/home.tsx"), route("projects/:id/", "routes/project.tsx"), route("pdf/", "routes/pdf.tsx"), route("*", "routes/not-found.tsx")] satisfies RouteConfig;
