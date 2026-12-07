import { describe, expect, it } from "vitest";
import { handle } from "../index.ts";
import { decodeKey } from "../lib/crypto.ts";
import { csrfToken, issueSession } from "../lib/session.ts";
import { ADMIN, API, authed, DIR, env, repo, SITE, useFakeGitHub } from "../test/fake-github.ts";

/** 옵션·이미지 API 테스트. GitHub는 test/fake-github.ts의 모의 저장소 */
useFakeGitHub();

const categories = (items: { id: string; active?: boolean; order: number }[]) => ({
  items: items.map((i) => ({ id: i.id, label: i.id, active: i.active ?? true, order: i.order })),
});

describe("옵션 API", () => {
  it("조회: type과 목록, ETag", async () => {
    const res = await authed("GET", "/api/options/tech-stack");
    expect(res.status).toBe(200);
    expect(res.headers.get("ETag")).toBe('"head-1"');
    const { data } = (await res.json()) as { data: { type: string; groups: unknown[]; items: unknown[] } };
    expect(data.type).toBe("tech-stack");
    expect(data.groups).toHaveLength(1);
  });

  it("허용하지 않은 종류는 404 (임의 경로 금지)", async () => {
    expect((await authed("GET", "/api/options/profile")).status).toBe(404);
    expect((await authed("GET", "/api/options/..%2Fprofile")).status).toBe(404);
  });

  it("추가·비활성화는 한 커밋으로 전체 교체", async () => {
    const res = await authed("PUT", "/api/options/categories", {
      body: categories([{ id: "side", active: false, order: 1 }, { id: "contest", order: 2 }]),
    });
    expect(res.status).toBe(200);
    expect(repo.commits).toHaveLength(1);
    const saved = JSON.parse(repo.files.get(`${DIR}/options/categories.json`) as string);
    expect(saved.items.map((i: { id: string }) => i.id)).toEqual(["side", "contest"]);
  });

  it("프로젝트가 쓰는 기술은 지울 수 없다 (비활성화는 가능)", async () => {
    const remove = await authed("PUT", "/api/options/tech-stack", {
      body: { groups: [{ id: "backend", label: "백엔드", order: 1 }], items: [] },
    });
    expect(remove.status).toBe(422);
    const deactivate = await authed("PUT", "/api/options/tech-stack", {
      body: {
        groups: [{ id: "backend", label: "백엔드", order: 1 }],
        items: [{ id: "fastapi", label: "FastAPI", icon: null, group: "backend", active: false, order: 1, summary: [] }],
      },
    });
    expect(deactivate.status).toBe(200);
  });

  it("기술 항목이 쓰는 그룹은 지울 수 없다", async () => {
    const res = await authed("PUT", "/api/options/tech-stack", {
      body: {
        groups: [{ id: "data", label: "데이터", order: 1 }],
        items: [{ id: "fastapi", label: "FastAPI", icon: null, group: "backend", active: true, order: 1, summary: [] }],
      },
    });
    expect(res.status).toBe(422);
  });

  it("ID 중복·order 중복은 422, If-Match 불일치는 412", async () => {
    expect((await authed("PUT", "/api/options/categories", { body: categories([{ id: "a", order: 1 }, { id: "a", order: 2 }]) })).status).toBe(422);
    expect((await authed("PUT", "/api/options/categories", { body: categories([{ id: "a", order: 1 }, { id: "b", order: 1 }]) })).status).toBe(422);
    expect((await authed("PUT", "/api/options/categories", { body: categories([{ id: "a", order: 1 }]), ifMatch: "old" })).status).toBe(412);
    expect(repo.commits).toHaveLength(0);
  });
});

/** multipart 요청. authed()는 JSON 전용이라 따로 만든다 */
async function upload(file: Blob | null, fields: Record<string, string> = { projectId: "plotter" }, ifMatch: string | null = repo.head) {
  const { cookie, session } = await issueSession(decodeKey(env.SESSION_SECRET as string, "s"), ADMIN);
  const csrf = await csrfToken(decodeKey(env.CSRF_SECRET as string, "c"), session, SITE);
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.set(k, v);
  if (file) form.set("file", file, "원래이름.png");
  const headers: Record<string, string> = { Origin: SITE, Cookie: `__Host-admin_session=${cookie}`, "X-CSRF-Token": csrf };
  if (ifMatch) headers["If-Match"] = `"${ifMatch}"`;
  return handle(new Request(`${API}/api/images`, { method: "POST", headers, body: form }), env);
}
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 1, 2, 3]);
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

describe("이미지 업로드", () => {
  it("정상 PNG: 서버가 정한 파일명으로 Blob → 커밋, 201과 새 ETag", async () => {
    const res = await upload(new Blob([PNG], { type: "image/png" }));
    expect(res.status).toBe(201);
    const { data } = (await res.json()) as { data: { image: string } };
    expect(data.image).toMatch(/^\/images\/projects\/plotter-[0-9a-f]{6}\.png$/);
    expect(data.image).not.toContain("원래이름");
    expect(res.headers.get("ETag")).toBe(`"${repo.head}"`);
    expect(repo.calls).toContain("POST /repos/owner/portfolio/git/blobs");
    expect(repo.files.has(`apps/web/public${data.image}`)).toBe(true);
    expect([...repo.blobs.values()]).toContain(Buffer.from(PNG).toString("base64"));
  });

  it("아직 없는 프로젝트 ID로도 올릴 수 있다 (생성 전 업로드)", async () => {
    expect((await upload(new Blob([JPEG], { type: "image/jpeg" }), { projectId: "new-project" })).status).toBe(201);
  });

  it.each([
    ["SVG", new Blob(["<svg/>"], { type: "image/svg+xml" }), 415],
    ["확장자·MIME 위장 (내용은 JPEG, MIME은 PNG)", new Blob([JPEG], { type: "image/png" }), 415],
    ["빈 파일", new Blob([], { type: "image/png" }), 422],
    ["너무 큼", new Blob([PNG, new Uint8Array(2 * 1024 * 1024)], { type: "image/png" }), 413],
  ])("%s → %i, GitHub 호출 없음", async (_, file, status) => {
    expect((await upload(file)).status).toBe(status);
    expect(repo.calls).toHaveLength(0);
  });

  it("잘못된 projectId(경로 조작)와 파일 없음은 422", async () => {
    expect((await upload(new Blob([PNG], { type: "image/png" }), { projectId: "../etc" })).status).toBe(422);
    expect((await upload(null)).status).toBe(422);
  });

  it("If-Match 없음 428, 불일치 412", async () => {
    expect((await upload(new Blob([PNG], { type: "image/png" }), undefined, null)).status).toBe(428);
    expect((await upload(new Blob([PNG], { type: "image/png" }), undefined, "old")).status).toBe(412);
  });
});
