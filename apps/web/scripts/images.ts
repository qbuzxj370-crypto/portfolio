/**
 * 프로젝트 이미지 검증과 파생 이미지 생성 (Phase 3, DATA_MODEL 9장).
 *
 * - 프로젝트 JSON이 참조하는 원본만 처리한다. 원본은 바꾸지 않는다.
 * - 검증: 파일 존재, 확장자, 실제 형식(파일 시그니처), 크기, Sharp 디코딩, 가로·세로 크기
 * - 파생: 480px, 960px WebP. 원본보다 큰 것은 만들지 않는다. 시작할 때 이전 산출물을 지운다.
 * - 화면이 쓸 크기 정보는 generated/manifest.json에 쓴다 (JSON에는 원본 경로만 저장, 9.1)
 * - 하나라도 실패하면 종료 코드 1로 빌드를 막는다
 * - 어느 프로젝트도 참조하지 않는 원본은 경고만 한다. 업로드와 저장이 별도 커밋이라 저장 전의 이미지일 수 있다 (DEVELOPMENT 7.5)
 *
 * 실행: node scripts/images.ts (apps/web에서)
 */
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp, { type Metadata } from "sharp";

export const WIDTHS = [480, 960] as const;
// ponytail: 잠정 한도. 업로드 크기는 Worker 요청 한도 실측 후 확정한다 (DATA_MODEL 9.2, DD 검증 항목)
export const MAX_BYTES = 2 * 1024 * 1024;
export const MAX_SIDE = 6000;

export type ImageFormat = "jpeg" | "png" | "webp";

export interface ImageEntry {
  width: number;
  height: number;
  /** 만들어진 파생 이미지의 가로 크기들 */
  variants: number[];
}

export type Manifest = Record<string, ImageEntry>;

const EXTENSIONS: Record<string, ImageFormat> = { ".jpg": "jpeg", ".jpeg": "jpeg", ".png": "png", ".webp": "webp" };

/** 파일 앞부분으로 실제 형식을 판정한다. 확장자만 믿지 않는다 */
export function sniffFormat(bytes: Uint8Array): ImageFormat | null {
  const at = (offset: number, ...values: number[]) => values.every((v, i) => bytes[offset + i] === v);
  if (at(0, 0xff, 0xd8, 0xff)) return "jpeg";
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "png";
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "webp";
  return null;
}

/** 파생 이미지 파일명: plotter-a1b2c3.webp → plotter-a1b2c3-480.webp */
export const variantName = (file: string, width: number) => `${basename(file, extname(file))}-${width}.webp`;

/** 원본 가로보다 작은 크기만 만든다 */
export const variantWidths = (originalWidth: number) => WIDTHS.filter((w) => w < originalWidth);

/** 이미지 하나를 검증하고 파생 이미지를 만든다. 문제가 있으면 이유를 throw한다 */
export async function processImage(sourcePath: string, outDir: string): Promise<ImageEntry> {
  const ext = extname(sourcePath).toLowerCase();
  const expected = EXTENSIONS[ext];
  if (!expected) throw new Error(`허용하지 않는 확장자 ${ext} (jpg, jpeg, png, webp만)`);
  const size = statSync(sourcePath).size;
  if (size > MAX_BYTES) throw new Error(`파일이 너무 큽니다 (${size} bytes > ${MAX_BYTES})`);
  const bytes = readFileSync(sourcePath);
  const actual = sniffFormat(bytes);
  if (actual !== expected) throw new Error(`확장자(${ext})와 실제 형식(${actual ?? "알 수 없음"})이 다릅니다`);

  let meta: Metadata;
  try {
    meta = await sharp(bytes).metadata();
    await sharp(bytes).stats(); // 픽셀까지 실제로 디코딩해 본다
  } catch (error) {
    throw new Error(`디코딩 실패: ${(error as Error).message}`);
  }
  const { width, height } = meta;
  if (!width || !height) throw new Error("가로·세로 크기를 읽지 못했습니다");
  if (width > MAX_SIDE || height > MAX_SIDE) throw new Error(`이미지가 너무 큽니다 (${width}×${height} > ${MAX_SIDE})`);

  const variants = variantWidths(width);
  for (const w of variants) {
    await sharp(bytes)
      .rotate() // EXIF 방향 반영
      .resize({ width: w, withoutEnlargement: true })
      .webp({ quality: 80 })
      .toFile(join(outDir, variantName(sourcePath, w)));
  }
  return { width, height, variants };
}

/** 프로젝트 JSON들이 참조하는 공개 경로(/images/projects/…) */
export function referencedImages(projectsDir: string): Map<string, string> {
  const refs = new Map<string, string>();
  for (const file of readdirSync(projectsDir).filter((f) => f.endsWith(".json"))) {
    // 대표 이미지·기능 화면·설계 문서 (shared의 projectImages와 같은 범위). 검증 전 원본이라 형식을 확인하며 읽는다
    const data = JSON.parse(readFileSync(join(projectsDir, file), "utf8")) as {
      image?: unknown;
      features?: { image?: unknown }[];
      figures?: { image?: unknown }[];
    };
    const paths = [data.image, ...(data.features ?? []).map((x) => x.image), ...(data.figures ?? []).map((x) => x.image)];
    for (const path of paths) if (typeof path === "string") refs.set(path, file);
  }
  return refs;
}

export async function run(webRoot: string): Promise<{ manifest: Manifest; errors: string[]; unused: string[] }> {
  const publicDir = join(webRoot, "public");
  const imagesDir = join(publicDir, "images", "projects");
  const outDir = join(imagesDir, "generated");
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });

  const manifest: Manifest = {};
  const errors: string[] = [];
  const refs = referencedImages(join(webRoot, "src", "content", "projects"));
  for (const [publicPath, projectFile] of [...refs].sort(([a], [b]) => a.localeCompare(b))) {
    try {
      manifest[publicPath] = await processImage(join(publicDir, publicPath), outDir);
    } catch (error) {
      const reason = (error as NodeJS.ErrnoException).code === "ENOENT" ? "파일이 없습니다" : (error as Error).message;
      errors.push(`projects/${projectFile} → ${publicPath}: ${reason}`);
    }
  }
  writeFileSync(join(outDir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  const unused = readdirSync(imagesDir).filter((file) => extname(file).toLowerCase() in EXTENSIONS && !refs.has(`/images/projects/${file}`));
  return { manifest, errors, unused };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const webRoot = fileURLToPath(new URL("..", import.meta.url));
  const { manifest, errors, unused } = await run(webRoot);
  // ::warning::은 GitHub Actions 실행 화면에 경고로 표시된다
  if (unused.length) console.warn(`${process.env.GITHUB_ACTIONS ? "::warning::" : ""}참조되지 않는 이미지 ${unused.length}개: ${unused.join(", ")}`);
  if (errors.length) {
    console.error(`이미지 검증 실패 (${errors.length}건)\n- ${errors.join("\n- ")}`);
    process.exit(1);
  }
  console.log(`이미지 ${Object.keys(manifest).length}개 처리 완료`);
}
