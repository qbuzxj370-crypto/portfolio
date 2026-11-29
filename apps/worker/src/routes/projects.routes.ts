import { projectCreateSchema } from "@portfolio/shared";
import { z } from "zod";
import { readRepoConfig } from "../lib/env.ts";
import { ApiError } from "../lib/errors.ts";
import { readJson } from "../lib/validation.ts";
import { requireAdmin } from "../middleware/authentication.ts";
import type { Context, Router } from "../router.ts";
import { currentProjects, planCreate, planDelete, planReorder, planUpdate } from "../services/project.service.ts";
import { commitChanges, readSnapshot, type Snapshot } from "../services/repository.service.ts";

/** ETag는 Repository HEAD 커밋 SHA를 따옴표로 감싼 값 (API_SPEC 11.1) */
const etag = (sha: string) => `"${sha}"`;

/** 쓰기 요청의 If-Match. 없으면 428 */
function ifMatch(request: Request): string {
  const value = request.headers.get("If-Match");
  if (!value) throw new ApiError("PRECONDITION_REQUIRED", "If-Match header is required.");
  return value.trim().replace(/^W\//, "").replace(/^"|"$/g, "");
}

/** 지금 HEAD와 다르면 412. 다른 곳에서 먼저 바뀐 것이다 */
function assertHead(snapshot: Snapshot, expected: string): void {
  if (snapshot.head !== expected) {
    throw new ApiError("PRECONDITION_FAILED", "Repository has changed. Reload and try again.", { head: snapshot.head });
  }
}

const json = (body: unknown, head: string, status = 200) =>
  Response.json(body, { status, headers: { ETag: etag(head), "Cache-Control": "no-store" } });

/** 수정 요청 본문: 생성 스키마 + 읽기 전용 order(있으면 기존 값과 같아야 함) */
const updateSchema = z.unknown().transform((value, ctx) => {
  const { order, ...rest } = (value ?? {}) as Record<string, unknown>;
  if (order !== undefined && (typeof order !== "number" || !Number.isInteger(order))) {
    ctx.addIssue({ code: "custom", path: ["order"], message: "Invalid order." });
    return z.NEVER;
  }
  const parsed = projectCreateSchema.safeParse(rest);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) ctx.addIssue({ ...issue, code: "custom" });
    return z.NEVER;
  }
  return { ...parsed.data, order: order as number | undefined };
});

const reorderSchema = z
  .object({ items: z.array(z.object({ id: z.string(), order: z.number().int().positive() }).strict()) })
  .strict();

async function list(ctx: Context): Promise<Response> {
  await requireAdmin(ctx);
  const snapshot = await readSnapshot(readRepoConfig(ctx.env));
  return json({ data: { items: currentProjects(snapshot) } }, snapshot.head);
}

async function detail(ctx: Context): Promise<Response> {
  await requireAdmin(ctx);
  const snapshot = await readSnapshot(readRepoConfig(ctx.env));
  const project = currentProjects(snapshot).find((p) => p.id === ctx.params.id);
  if (!project) throw new ApiError("NOT_FOUND", "Project does not exist.");
  return json({ data: project }, snapshot.head);
}

/** 쓰기 공통: 인증·CSRF → If-Match 존재 → 본문 검증(GitHub 호출 전) → HEAD 비교 → 계획 → 커밋 */
async function create(ctx: Context): Promise<Response> {
  const session = await requireAdmin(ctx);
  const expected = ifMatch(ctx.request);
  const input = await readJson(ctx.request, projectCreateSchema);
  const repo = readRepoConfig(ctx.env);
  const snapshot = await readSnapshot(repo);
  assertHead(snapshot, expected);
  const plan = planCreate(snapshot, input);
  const commit = await commitChanges(repo, snapshot.head, plan.changes, `content(projects): ${plan.created.id} 추가\n\n관리자 ${session.login}`);
  return json({ data: { ...plan.created, ...commit } }, commit.commitSha, 201);
}

async function update(ctx: Context): Promise<Response> {
  const session = await requireAdmin(ctx);
  const expected = ifMatch(ctx.request);
  const input = await readJson(ctx.request, updateSchema);
  if (input.id !== ctx.params.id) throw new ApiError("BAD_REQUEST", "URL ID and body ID do not match.");
  const repo = readRepoConfig(ctx.env);
  const snapshot = await readSnapshot(repo);
  assertHead(snapshot, expected);
  const plan = planUpdate(snapshot, input.id, input);
  const commit = await commitChanges(repo, snapshot.head, plan.changes, `content(projects): ${input.id} 수정\n\n관리자 ${session.login}`);
  return json({ data: { id: input.id, ...commit } }, commit.commitSha);
}

async function remove(ctx: Context): Promise<Response> {
  const session = await requireAdmin(ctx);
  const expected = ifMatch(ctx.request);
  const repo = readRepoConfig(ctx.env);
  const snapshot = await readSnapshot(repo);
  assertHead(snapshot, expected);
  const id = ctx.params.id as string;
  const plan = planDelete(snapshot, id);
  const commit = await commitChanges(repo, snapshot.head, plan.changes, `content(projects): ${id} 삭제\n\n관리자 ${session.login}`);
  return new Response(null, { status: 204, headers: { ETag: etag(commit.commitSha), "Cache-Control": "no-store" } });
}

async function reorder(ctx: Context): Promise<Response> {
  const session = await requireAdmin(ctx);
  const expected = ifMatch(ctx.request);
  const { items } = await readJson(ctx.request, reorderSchema);
  const repo = readRepoConfig(ctx.env);
  const snapshot = await readSnapshot(repo);
  assertHead(snapshot, expected);
  const plan = planReorder(snapshot, items);
  if (plan.changes.length === 0) {
    // 바뀐 것이 없으면 커밋하지 않는다
    return json({ data: { updatedCount: 0, commitSha: snapshot.head, commitUrl: null } }, snapshot.head);
  }
  const commit = await commitChanges(repo, snapshot.head, plan.changes, `content(projects): 정렬 변경\n\n관리자 ${session.login}`);
  return json({ data: { updatedCount: plan.changes.length, ...commit } }, commit.commitSha);
}

/** reorder는 :id보다 먼저 등록해야 "reorder"가 프로젝트 ID로 잡히지 않는다 */
export function projectRoutes(router: Router): Router {
  return router
    .on("GET", "/api/projects", list)
    .on("POST", "/api/projects", create)
    .on("PUT", "/api/projects/reorder", reorder)
    .on("GET", "/api/projects/:id", detail)
    .on("PUT", "/api/projects/:id", update)
    .on("DELETE", "/api/projects/:id", remove);
}
