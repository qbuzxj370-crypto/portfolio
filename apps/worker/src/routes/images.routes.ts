import { readRepoConfig } from "../lib/env.ts";
import { ApiError } from "../lib/errors.ts";
import { requireAdmin } from "../middleware/authentication.ts";
import type { Context, Router } from "../router.ts";
import { MAX_IMAGE_BYTES, prepareImage } from "../services/image.service.ts";
import { commitChanges, readSnapshot } from "../services/repository.service.ts";
import { assertHead, etag, ifMatch } from "./conditional.ts";

/** multipart 경계와 필드 이름 몫의 여유 */
const FORM_OVERHEAD = 16 * 1024;

/**
 * POST /api/images (API_SPEC 9.1).
 * 이미지 커밋과 프로젝트 JSON 커밋은 분리한다. 응답 ETag(새 HEAD)를 바로 다음 프로젝트 저장의 If-Match로 쓴다.
 */
async function upload(ctx: Context): Promise<Response> {
  const session = await requireAdmin(ctx);
  const expected = ifMatch(ctx.request);
  if (!/^multipart\/form-data/i.test(ctx.request.headers.get("Content-Type") ?? "")) {
    throw new ApiError("UNSUPPORTED_MEDIA_TYPE", "Content-Type must be multipart/form-data.");
  }
  if (Number(ctx.request.headers.get("Content-Length") ?? "0") > MAX_IMAGE_BYTES + FORM_OVERHEAD) {
    throw new ApiError("PAYLOAD_TOO_LARGE", `Image must be ${MAX_IMAGE_BYTES} bytes or smaller.`);
  }
  let form: FormData;
  try {
    form = await ctx.request.formData();
  } catch {
    throw new ApiError("BAD_REQUEST", "Request body is not valid multipart/form-data.");
  }
  // 검증이 끝나야 GitHub를 부른다
  const image = await prepareImage(form);

  const repo = readRepoConfig(ctx.env);
  const snapshot = await readSnapshot(repo);
  assertHead(snapshot, expected);
  const name = image.path.split("/").pop() as string;
  // 난수 6자리라 겹칠 일은 드물지만, 겹치면 기존 파일을 덮어쓰지 않는다
  if (snapshot.images.has(name)) throw new ApiError("CONFLICT", "Generated file name already exists. Try again.");

  const commit = await commitChanges(repo, snapshot.head, [{ path: image.path, base64: image.base64 }], `content(images): ${name} 추가\n\n관리자 ${session.login}`);
  return Response.json(
    { data: { image: image.publicPath, ...commit } },
    { status: 201, headers: { ETag: etag(commit.commitSha), "Cache-Control": "no-store" } },
  );
}

export function imageRoutes(router: Router): Router {
  return router.on("POST", "/api/images", upload);
}
