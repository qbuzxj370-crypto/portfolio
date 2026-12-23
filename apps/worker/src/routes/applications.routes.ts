import { type ApplicationNote, applicationSaveSchema } from "@portfolio/shared";
import { type Env, readRepoConfig } from "../lib/env.ts";
import { readJson } from "../lib/validation.ts";
import { requireAdmin } from "../middleware/authentication.ts";
import type { Context, Router } from "../router.ts";
import { applicationBases, currentApplications, planApplication, planApplicationDelete } from "../services/application.service.ts";
import { commitChanges, readSnapshot } from "../services/repository.service.ts";
import { assertHead, etag, ifMatch } from "./conditional.ts";

const headers = (head: string) => ({ ETag: etag(head), "Cache-Control": "no-store" });

function notesOf(env: Env): KVNamespace {
  if (!env.APPLICATION_NOTES) throw new Error("APPLICATION_NOTES is not bound.");
  return env.APPLICATION_NOTES;
}

/** 커밋이 끝난 뒤의 메모 정리. 실패해도 저장은 끝났으므로 기록만 남긴다. 남은 메모는 화면에 나오지 않는다 */
const removeNote = (env: Env, id: string) => notesOf(env).delete(id).catch(() => console.error(`Note cleanup failed: ${id}`));

/** GET /api/applications: 지원 화면 전체와 업체 메모, 기준으로 고를 수 있는 화면 (API_SPEC 8.4) */
async function list(ctx: Context): Promise<Response> {
  await requireAdmin(ctx);
  const snapshot = await readSnapshot(readRepoConfig(ctx.env));
  const items = currentApplications(snapshot);
  const kv = notesOf(ctx.env);
  const notes = await Promise.all(items.map(async ({ id }) => [id, await kv.get<ApplicationNote>(id, "json")] as const));
  return Response.json(
    { data: { items, notes: Object.fromEntries(notes.filter(([, note]) => note)), bases: applicationBases(snapshot) } },
    { headers: headers(snapshot.head) },
  );
}

/**
 * POST /api/applications, PUT /api/applications/:id. 수정에서 본문의 id가 다르면 주소 변경이다.
 * 검증 → 메모 → 커밋 순서다. 메모를 먼저 써야 화면만 저장되고 메모가 사라지는 일이 없고, 커밋이 실패해도 다시 저장하면 같은 결과가 된다.
 * 커밋 기록도 공개이므로 메시지에는 주소만 적는다.
 */
async function save(ctx: Context): Promise<Response> {
  const session = await requireAdmin(ctx);
  const expected = ifMatch(ctx.request);
  const { note, ...input } = await readJson(ctx.request, applicationSaveSchema);
  const id = ctx.params.id ?? null;
  const repo = readRepoConfig(ctx.env);
  const snapshot = await readSnapshot(repo);
  assertHead(snapshot, expected);
  const changes = planApplication(snapshot, id, input);

  const kv = notesOf(ctx.env);
  await (note.company || note.memo ? kv.put(input.id, JSON.stringify(note)) : kv.delete(input.id));

  // 메모만 고쳤으면 커밋과 배포가 없다
  if (!changes.length) return Response.json({ data: { id: input.id, commitSha: null } }, { headers: headers(snapshot.head) });
  const summary = id === null ? `${input.id} 추가` : id === input.id ? `${id} 수정` : `${id} 주소를 ${input.id}로 변경`;
  const commit = await commitChanges(repo, snapshot.head, changes, `content(applications): ${summary}\n\n관리자 ${session.login}`);
  if (id !== null && id !== input.id) await removeNote(ctx.env, id);
  return Response.json({ data: { id: input.id, ...commit } }, { status: id === null ? 201 : 200, headers: headers(commit.commitSha) });
}

async function remove(ctx: Context): Promise<Response> {
  const session = await requireAdmin(ctx);
  const expected = ifMatch(ctx.request);
  const id = ctx.params.id as string;
  const repo = readRepoConfig(ctx.env);
  const snapshot = await readSnapshot(repo);
  assertHead(snapshot, expected);
  const commit = await commitChanges(repo, snapshot.head, planApplicationDelete(snapshot, id), `content(applications): ${id} 삭제\n\n관리자 ${session.login}`);
  await removeNote(ctx.env, id);
  return new Response(null, { status: 204, headers: headers(commit.commitSha) });
}

export function applicationRoutes(router: Router): Router {
  return router
    .on("GET", "/api/applications", list)
    .on("POST", "/api/applications", save)
    .on("PUT", "/api/applications/:id", save)
    .on("DELETE", "/api/applications/:id", remove);
}
