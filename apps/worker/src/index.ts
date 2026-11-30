import type { HealthResponse } from "@portfolio/shared";
import { readConfig, type Env } from "./lib/env.ts";
import { errorResponse, toApiError } from "./lib/errors.ts";
import { corsHeaders, preflightResponse, withCors } from "./middleware/cors.ts";
import { verifyOrigin } from "./middleware/origin.ts";
import { withSecurityHeaders } from "./middleware/security-headers.ts";
import { Router } from "./router.ts";
import { authRoutes } from "./routes/auth.routes.ts";
import { imageRoutes } from "./routes/images.routes.ts";
import { optionRoutes } from "./routes/options.routes.ts";
import { projectRoutes } from "./routes/projects.routes.ts";

/** 요청 추적용 ID. 오류 응답과 로그를 잇는다 (API_SPEC 3.2) */
export const newRequestId = () => `req_${crypto.randomUUID().replaceAll("-", "")}`;

const health = new Router().on("GET", "/api/health", () => {
  const body: { data: HealthResponse } = { data: { status: "ok", service: "portfolio-api" } };
  return Response.json(body);
});

export const router = imageRoutes(optionRoutes(projectRoutes(authRoutes(health))));

export async function handle(request: Request, env: Env): Promise<Response> {
  const requestId = newRequestId();
  const config = readConfig(env);
  if (request.method === "OPTIONS") return preflightResponse(request, config);

  const cors = corsHeaders(request, config);
  let response: Response;
  try {
    verifyOrigin(request, config);
    const url = new URL(request.url);
    const { handler, params } = router.match(request.method, url.pathname);
    response = await handler({ request, env, config, params, requestId });
  } catch (error) {
    response = errorResponse(toApiError(error, requestId), requestId);
  }
  response = withSecurityHeaders(withCors(response, cors), request, "api");
  response.headers.set("X-Request-Id", requestId);
  return response;
}

export default {
  fetch: (request, env) => handle(request, env),
} satisfies ExportedHandler<Env>;
