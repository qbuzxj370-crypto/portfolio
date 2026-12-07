/**
 * 이미지 업로드 검증과 저장 경로 (API_SPEC 9.1, DATA_MODEL 9.2).
 * Worker는 크기·MIME·파일 시그니처까지 보고, 실제 디코딩은 배포 빌드의 Sharp 단계(scripts/images.ts)가 한다.
 */
import { idSchema } from "@portfolio/shared";
import { ApiError } from "../lib/errors.ts";
import { IMAGES_DIR } from "./repository.service.ts";

// ponytail: 잠정 한도. 빌드 검증(scripts/images.ts MAX_BYTES)과 같은 값이어야 한다. 실측 후 함께 바꾼다
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

const FORMATS = {
  jpeg: { mime: "image/jpeg", ext: "jpg" },
  png: { mime: "image/png", ext: "png" },
  webp: { mime: "image/webp", ext: "webp" },
} as const;
type Format = keyof typeof FORMATS;

/** 파일 앞부분으로 실제 형식을 판정한다 (scripts/images.ts의 sniffFormat과 같은 규칙) */
export function sniffFormat(bytes: Uint8Array): Format | null {
  const at = (offset: number, ...values: number[]) => values.every((v, i) => bytes[offset + i] === v);
  if (at(0, 0xff, 0xd8, 0xff)) return "jpeg";
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "png";
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "webp";
  return null;
}

export interface PreparedImage {
  /** 저장소 경로 */
  path: string;
  /** 프로젝트 JSON에 넣을 공개 경로 */
  publicPath: string;
  base64: string;
}

/**
 * 업로드 폼 검증 → 서버가 정한 파일명. 클라이언트 파일명은 쓰지 않는다.
 * 파일명: {projectId}-{난수 6자리 16진수}.{확장자}. 프로젝트는 아직 없어도 된다(생성 전 업로드).
 */
export async function prepareImage(form: FormData): Promise<PreparedImage> {
  const projectId = form.get("projectId");
  if (typeof projectId !== "string" || !idSchema.safeParse(projectId).success) {
    throw new ApiError("VALIDATION_ERROR", "Invalid projectId.", { fields: [{ path: "projectId", message: "Invalid ID." }] });
  }
  const file = form.get("file");
  if (!(file instanceof File)) {
    throw new ApiError("VALIDATION_ERROR", "File is required.", { fields: [{ path: "file", message: "Required." }] });
  }
  if (file.size === 0) throw new ApiError("VALIDATION_ERROR", "File is empty.", { fields: [{ path: "file", message: "Empty file." }] });
  if (file.size > MAX_IMAGE_BYTES) throw new ApiError("PAYLOAD_TOO_LARGE", `Image must be ${MAX_IMAGE_BYTES} bytes or smaller.`);

  const bytes = new Uint8Array(await file.arrayBuffer());
  const format = sniffFormat(bytes);
  if (!format) throw new ApiError("UNSUPPORTED_MEDIA_TYPE", "Only JPEG, PNG and WebP images are allowed.");
  if (file.type !== FORMATS[format].mime) {
    throw new ApiError("UNSUPPORTED_MEDIA_TYPE", "File type does not match its content.");
  }

  const suffix = Array.from(crypto.getRandomValues(new Uint8Array(3)), (b) => b.toString(16).padStart(2, "0")).join("");
  const name = `${projectId}-${suffix}.${FORMATS[format].ext}`;
  // 문자열을 이어 붙여 btoa로 바꾸면 2MB에 100ms 넘게 걸려 Workers Free CPU 한도(10ms)를 넘는다. 내장 toBase64는 1ms 안팎이다
  // ponytail: TS 기본 lib에 아직 타입이 없어 교차 타입으로 보강. lib에 들어오면 캐스트를 지운다
  const base64 = (bytes as Uint8Array & { toBase64(): string }).toBase64();
  return { path: `${IMAGES_DIR}/${name}`, publicPath: `/images/projects/${name}`, base64 };
}
