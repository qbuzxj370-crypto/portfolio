import { ApiError } from "../lib/errors.ts";
import type { Snapshot } from "../services/repository.service.ts";

/** ETag는 Repository HEAD 커밋 SHA를 따옴표로 감싼 값 (API_SPEC 11.1) */
export const etag = (sha: string) => `"${sha}"`;

/** 쓰기 요청의 If-Match. 없으면 428 */
export function ifMatch(request: Request): string {
  const value = request.headers.get("If-Match");
  if (!value) throw new ApiError("PRECONDITION_REQUIRED", "If-Match header is required.");
  return value.trim().replace(/^W\//, "").replace(/^"|"$/g, "");
}

/** 지금 HEAD와 다르면 412. 다른 곳에서 먼저 바뀐 것이다 */
export function assertHead(snapshot: Snapshot, expected: string): void {
  if (snapshot.head !== expected) {
    throw new ApiError("PRECONDITION_FAILED", "Repository has changed. Reload and try again.", { head: snapshot.head });
  }
}
