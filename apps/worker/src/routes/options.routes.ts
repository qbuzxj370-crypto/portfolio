import { readRepoConfig } from "../lib/env.ts";
import { ApiError } from "../lib/errors.ts";
import { readJson } from "../lib/validation.ts";
import { requireAdmin } from "../middleware/authentication.ts";
import type { Context, Router } from "../router.ts";
import { currentOptions, OPTION_TYPES, optionType, planOptions } from "../services/option.service.ts";
import { commitChanges, readSnapshot } from "../services/repository.service.ts";
import { assertHead, etag, ifMatch } from "./conditional.ts";

/** GET /api/options/:type (API_SPEC 8.1) */
async function get(ctx: Context): Promise<Response> {
  await requireAdmin(ctx);
  const type = optionType(ctx.params.type);
  const snapshot = await readSnapshot(readRepoConfig(ctx.env));
  return Response.json(
    { data: { type, ...currentOptions(snapshot, type) } },
    { headers: { ETag: etag(snapshot.head), "Cache-Control": "no-store" } },
  );
}

/** PUT /api/options/:type: 전체 교체 (API_SPEC 8.2) */
async function put(ctx: Context): Promise<Response> {
  const session = await requireAdmin(ctx);
  const type = optionType(ctx.params.type);
  const expected = ifMatch(ctx.request);
  // 본문의 type 필드는 받지 않는다. 종류는 URL로만 정한다
  const data = await readJson(ctx.request, OPTION_TYPES[type].schema);
  const repo = readRepoConfig(ctx.env);
  const snapshot = await readSnapshot(repo);
  assertHead(snapshot, expected);
  const plan = planOptions(snapshot, type, data);
  if (plan.change.text === (type === "categories" ? snapshot.categories : snapshot.techStack)) {
    throw new ApiError("VALIDATION_ERROR", "Nothing changed.");
  }
  const commit = await commitChanges(repo, snapshot.head, [plan.change], `content(options): ${type} 변경\n\n관리자 ${session.login}`);
  return Response.json(
    { data: { type, updatedCount: plan.updatedCount, ...commit } },
    { headers: { ETag: etag(commit.commitSha), "Cache-Control": "no-store" } },
  );
}

export function optionRoutes(router: Router): Router {
  return router.on("GET", "/api/options/:type", get).on("PUT", "/api/options/:type", put);
}
