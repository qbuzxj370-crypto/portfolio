export const SHARED_PACKAGE_NAME = "@portfolio/shared" as const;

export interface HealthResponse {
  status: "ok";
  service: string;
}
