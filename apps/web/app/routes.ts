import { index, route, type RouteConfig } from "@react-router/dev/routes";

/**
 * 공개 페이지는 한 화면(/)과 프로젝트 상세만 둔다 (DD-015). 나머지 주소는 404.
 * 예외: /pdf/와 /{id}/pdf/는 제출용 PDF의 원본, /{id}/는 링크로만 전달하는 직무별 화면과 지원 화면 (DD-025, DD-026). 모두 메뉴에 없다
 */
export default [
  index("routes/home.tsx"),
  route("projects/:id/", "routes/project.tsx"),
  route("pdf/", "routes/pdf.tsx"),
  // 빌드가 404.html로 옮기는 주소. 없으면 :track이 먼저 받는다
  route("404", "routes/not-found.tsx", { id: "not-found-page" }),
  route(":track/", "routes/track.tsx"),
  route(":track/pdf/", "routes/track-pdf.tsx"),
  route(":track/projects/:id/", "routes/project.tsx", { id: "track-project" }),
  route("*", "routes/not-found.tsx"),
] satisfies RouteConfig;
