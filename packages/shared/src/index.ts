export * from "./content.ts";
export * from "./derive.ts";
export * from "./schemas/common.ts";
export * from "./schemas/option.ts";
export * from "./schemas/profile.ts";
export * from "./schemas/project.ts";
export * from "./schemas/section.ts";

export const SHARED_PACKAGE_NAME = "@portfolio/shared" as const;

export interface HealthResponse {
  status: "ok";
  service: string;
}
