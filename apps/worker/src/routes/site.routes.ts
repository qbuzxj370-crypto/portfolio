import type { z } from "zod";
import { readRepoConfig } from "../lib/env.ts";
import { readJson } from "../lib/validation.ts";
import { requireAdmin } from "../middleware/authentication.ts";
import type { Context, Router } from "../router.ts";
import { commitChanges, readSnapshot } from "../services/repository.service.ts";
import { currentSite, planSite, SITE_FILES, type SiteFile } from "../services/site.service.ts";
import { assertHead, etag, ifMatch } from "./conditional.ts";

const json = (body: unknown, head: string) => Response.json(body, { headers: { ETag: etag(head), "Cache-Control": "no-store" } });

/** GET /api/profile, GET /api/sections (API_SPEC 8.3) */
const get = (kind: SiteFile) => async (ctx: Context) => {
  await requireAdmin(ctx);
  const snapshot = await readSnapshot(readRepoConfig(ctx.env));
  return json({ data: currentSite(snapshot, kind) }, snapshot.head);
};

/** PUT: 파일 전체 교체. 인증·CSRF → If-Match → 본문 검증(GitHub 호출 전) → HEAD 비교 → 전체 콘텐츠 재검증 → 커밋 */
const put = (kind: SiteFile) => async (ctx: Context) => {
  const session = await requireAdmin(ctx);
  const expected = ifMatch(ctx.request);
  const data = await readJson(ctx.request, SITE_FILES[kind].schema as z.ZodType<unknown>);
  const repo = readRepoConfig(ctx.env);
  const snapshot = await readSnapshot(repo);
  assertHead(snapshot, expected);
  const change = planSite(snapshot, kind, data as never);
  const commit = await commitChanges(repo, snapshot.head, [change], `content(site): ${kind} 변경\n\n관리자 ${session.login}`);
  return json({ data: { ...commit } }, commit.commitSha);
};

export function siteRoutes(router: Router): Router {
  return router
    .on("GET", "/api/profile", get("profile"))
    .on("PUT", "/api/profile", put("profile"))
    .on("GET", "/api/sections", get("sections"))
    .on("PUT", "/api/sections", put("sections"));
}
