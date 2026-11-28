import { ApiError } from "./lib/errors.ts";
import type { Config, Env } from "./lib/env.ts";

export interface Context {
  request: Request;
  env: Env;
  config: Config;
  params: Record<string, string>;
  requestId: string;
}

export type Handler = (ctx: Context) => Response | Promise<Response>;

interface Route {
  method: string;
  parts: string[];
  handler: Handler;
}

/**
 * 작은 경로 라우터. "/api/projects/:id" 형식의 경로 매개변수만 지원한다.
 * ponytail: 엔드포인트가 열 개 남짓이라 라이브러리 없이 둔다. 미들웨어 체인이 복잡해지면 Hono 등으로 바꾼다
 */
export class Router {
  private readonly routes: Route[] = [];

  on(method: string, path: string, handler: Handler): this {
    this.routes.push({ method, parts: path.split("/").filter(Boolean), handler });
    return this;
  }

  /** 맞는 경로가 없으면 404, 경로는 맞는데 메서드가 다르면 405 */
  match(method: string, pathname: string): { handler: Handler; params: Record<string, string> } {
    const parts = pathname.split("/").filter(Boolean);
    let pathMatched = false;
    for (const route of this.routes) {
      const params = matchParts(route.parts, parts);
      if (!params) continue;
      pathMatched = true;
      if (route.method === method) return { handler: route.handler, params };
    }
    if (pathMatched) throw new ApiError("METHOD_NOT_ALLOWED", "Method is not allowed.");
    throw new ApiError("NOT_FOUND", "Resource does not exist.");
  }
}

function matchParts(pattern: string[], actual: string[]): Record<string, string> | null {
  if (pattern.length !== actual.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < pattern.length; i++) {
    const expected = pattern[i] as string;
    const value = actual[i] as string;
    if (expected.startsWith(":")) {
      let decoded: string;
      try {
        decoded = decodeURIComponent(value);
      } catch {
        return null;
      }
      params[expected.slice(1)] = decoded;
    } else if (expected !== value) {
      return null;
    }
  }
  return params;
}
