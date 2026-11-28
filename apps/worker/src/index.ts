import type { HealthResponse } from "@portfolio/shared";

export default {
  fetch(): Response {
    const body: HealthResponse = { status: "ok", service: "portfolio-api" };
    return Response.json(body);
  },
} satisfies ExportedHandler;
