export * from "./content.ts";
export * from "./derive.ts";
export * from "./schemas/common.ts";
export * from "./schemas/option.ts";
export * from "./schemas/profile.ts";
export * from "./schemas/project.ts";
export * from "./schemas/section.ts";
export * from "./schemas/track.ts";
export * from "./schemas/application.ts";

export const SHARED_PACKAGE_NAME = "@portfolio/shared" as const;

export interface HealthResponse {
  status: "ok";
  service: string;
  /** 배포한 커밋 SHA. 배포 워크플로가 --var로 넣는다. 로컬은 "local" (스모크 테스트가 비교한다) */
  commit: string;
}
