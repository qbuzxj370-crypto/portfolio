import { applicationSchema } from "@portfolio/shared";
import { readRepoConfig } from "../lib/env.ts";
import { readJson } from "../lib/validation.ts";
import { requireAdmin } from "../middleware/authentication.ts";
import type { Context, Router } from "../router.ts";
import { applicationBases, currentApplications, planApplication, planApplicationDelete } from "../services/application.service.ts";
import { type Change, commitChanges, readSnapshot, type Snapshot } from "../services/repository.service.ts";
import { assertHead, etag, ifMatch } from "./conditional.ts";

const headers = (head: string) => ({ ETag: etag(head), "Cache-Control": "no-store" });

/** GET /api/applications: 지원 화면 전체와 기준으로 고를 수 있는 화면 (API_SPEC 8.4) */
async function list(ctx: Context): Promise<Response> {
  await requireAdmin(ctx);
  const snapshot = await readSnapshot(readRepoConfig(ctx.env));
  return Response.json(
    { data: { items: currentApplications(snapshot), bases: applicationBases(snapshot) } },
    { headers: headers(snapshot.head) },
  );
}

/** 쓰기 공통: HEAD 비교 → 계획 → 커밋. 커밋 기록도 공개이므로 메시지에는 주소만 적는다 */
async function write(ctx: Context, expected: string, login: string, summary: string, plan: (snapshot: Snapshot) => Change[]) {
  const repo = readRepoConfig(ctx.env);
  const snapshot = await readSnapshot(repo);
  assertHead(snapshot, expected);
  return commitChanges(repo, snapshot.head, plan(snapshot), `content(applications): ${summary}\n\n관리자 ${login}`);
}

/** POST /api/applications, PUT /api/applications/:id. 수정에서 본문의 id가 다르면 주소 변경이다 */
async function save(ctx: Context): Promise<Response> {
  const session = await requireAdmin(ctx);
  const expected = ifMatch(ctx.request);
  const input = await readJson(ctx.request, applicationSchema);
  const id = ctx.params.id ?? null;
  const summary = id === null ? `${input.id} 추가` : id === input.id ? `${id} 수정` : `${id} 주소를 ${input.id}로 변경`;
  const commit = await write(ctx, expected, session.login, summary, (snapshot) => planApplication(snapshot, id, input));
  return Response.json({ data: { id: input.id, ...commit } }, { status: id === null ? 201 : 200, headers: headers(commit.commitSha) });
}

async function remove(ctx: Context): Promise<Response> {
  const session = await requireAdmin(ctx);
  const expected = ifMatch(ctx.request);
  const id = ctx.params.id as string;
  const commit = await write(ctx, expected, session.login, `${id} 삭제`, (snapshot) => planApplicationDelete(snapshot, id));
  return new Response(null, { status: 204, headers: headers(commit.commitSha) });
}

export function applicationRoutes(router: Router): Router {
  return router
    .on("GET", "/api/applications", list)
    .on("POST", "/api/applications", save)
    .on("PUT", "/api/applications/:id", save)
    .on("DELETE", "/api/applications/:id", remove);
}
