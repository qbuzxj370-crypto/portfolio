import type { z } from "zod";
import { ApiError, type FieldError } from "./errors.ts";

/** JSON 요청 본문 최대 크기. 프로젝트 JSON 하나는 수 KB 수준이다 */
export const MAX_JSON_BYTES = 64 * 1024;

/**
 * JSON 요청 본문 읽기와 검증 (API_SPEC 13.1): Content-Type → 크기 → 파싱 → Zod.
 * 검증 실패는 422 VALIDATION_ERROR와 필드별 오류 목록으로 돌려준다 (API_SPEC 3.3).
 */
export async function readJson<T>(request: Request, schema: z.ZodType<T>, maxBytes = MAX_JSON_BYTES): Promise<T> {
  const type = request.headers.get("Content-Type") ?? "";
  if (!/^application\/json(\s*;|$)/i.test(type)) {
    throw new ApiError("UNSUPPORTED_MEDIA_TYPE", "Content-Type must be application/json.");
  }
  const declared = Number(request.headers.get("Content-Length") ?? "0");
  if (declared > maxBytes) throw new ApiError("PAYLOAD_TOO_LARGE", "Request body is too large.");

  // Content-Length는 거짓일 수 있으므로 실제로 읽은 크기도 확인한다
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > maxBytes) {
    throw new ApiError("PAYLOAD_TOO_LARGE", "Request body is too large.");
  }

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ApiError("BAD_REQUEST", "Request body is not valid JSON.");
  }

  const result = schema.safeParse(data);
  if (!result.success) {
    const fields: FieldError[] = result.error.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    }));
    throw new ApiError("VALIDATION_ERROR", "Request validation failed.", { fields });
  }
  return result.data;
}
