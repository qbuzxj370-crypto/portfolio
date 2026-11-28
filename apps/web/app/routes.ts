import { index, route, type RouteConfig } from "@react-router/dev/routes";

/** 공개 페이지는 한 화면(/)과 프로젝트 상세만 둔다 (DD-015) */
export default [index("routes/home.tsx"), route("projects/:id/", "routes/project.tsx")] satisfies RouteConfig;
