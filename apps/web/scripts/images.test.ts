import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { run, sniffFormat, variantName, variantWidths } from "./images.ts";

// 캐시가 파일을 쥐고 있으면 Windows에서 임시 폴더를 지우지 못한다
sharp.cache(false);

describe("sniffFormat", () => {
  it("파일 시그니처로 형식을 판정한다", async () => {
    const png = await sharp({ create: { width: 2, height: 2, channels: 3, background: "#000" } }).png().toBuffer();
    const jpeg = await sharp(png).jpeg().toBuffer();
    const webp = await sharp(png).webp().toBuffer();
    expect(sniffFormat(png)).toBe("png");
    expect(sniffFormat(jpeg)).toBe("jpeg");
    expect(sniffFormat(webp)).toBe("webp");
    expect(sniffFormat(new TextEncoder().encode("<svg></svg>"))).toBeNull();
  });
});

describe("파생 크기", () => {
  it("원본보다 큰 크기는 만들지 않는다", () => {
    expect(variantWidths(2000)).toEqual([480, 960]);
    expect(variantWidths(700)).toEqual([480]);
    expect(variantWidths(400)).toEqual([]);
  });

  it("파일명", () => {
    expect(variantName("/images/projects/plotter-a1b2c3.png", 480)).toBe("plotter-a1b2c3-480.webp");
  });
});

describe("run", () => {
  let root: string;
  const imageDir = () => join(root, "public", "images", "projects");
  const project = (id: string, image: string | null) =>
    writeFileSync(join(root, "src", "content", "projects", `${id}.json`), JSON.stringify({ id, image }));

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "images-"));
    mkdirSync(imageDir(), { recursive: true });
    mkdirSync(join(root, "src", "content", "projects"), { recursive: true });
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it("정상 이미지: 파생 이미지와 매니페스트를 만든다", async () => {
    await sharp({ create: { width: 1200, height: 750, channels: 3, background: "#fff" } })
      .png()
      .toFile(join(imageDir(), "a.png"));
    project("a", "/images/projects/a.png");
    const { manifest, errors } = await run(root);
    expect(errors).toEqual([]);
    expect(manifest["/images/projects/a.png"]).toEqual({ width: 1200, height: 750, variants: [480, 960] });
    const written = JSON.parse(readFileSync(join(imageDir(), "generated", "manifest.json"), "utf8"));
    expect(written).toEqual(manifest);
    // 파일 경로를 sharp에 직접 주면 Windows에서 핸들이 남아 임시 폴더를 지우지 못한다
    const meta = await sharp(readFileSync(join(imageDir(), "generated", "a-480.webp"))).metadata();
    expect([meta.width, meta.height]).toEqual([480, 300]);
  });

  it("없는 파일, 형식이 다른 파일, 깨진 파일을 막는다", async () => {
    writeFileSync(join(imageDir(), "fake.png"), "not an image");
    const jpeg = await sharp({ create: { width: 10, height: 10, channels: 3, background: "#000" } }).jpeg().toBuffer();
    writeFileSync(join(imageDir(), "wrong.png"), jpeg);
    writeFileSync(join(imageDir(), "broken.png"), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]));
    project("missing", "/images/projects/missing.png");
    project("fake", "/images/projects/fake.png");
    project("wrong", "/images/projects/wrong.png");
    project("broken", "/images/projects/broken.png");
    const { errors } = await run(root);
    expect(errors).toHaveLength(4);
    expect(errors.join("\n")).toMatch(/파일이 없습니다/);
    expect(errors.join("\n")).toMatch(/실제 형식/);
    expect(errors.join("\n")).toMatch(/디코딩 실패/);
  });

  it("어느 프로젝트도 참조하지 않는 원본만 알리고 막지는 않는다", async () => {
    const png = await sharp({ create: { width: 600, height: 10, channels: 3, background: "#000" } }).png().toBuffer();
    for (const file of ["a.png", "b.png", "left.png"]) writeFileSync(join(imageDir(), file), png);
    project("a", "/images/projects/a.png");
    writeFileSync(join(root, "src", "content", "projects", "b.json"), JSON.stringify({ figures: [{ image: "/images/projects/b.png" }] }));
    const { errors, unused } = await run(root);
    expect(errors).toEqual([]);
    expect(unused).toEqual(["left.png"]);
  });

  it("같은 입력이면 같은 결과", async () => {
    await sharp({ create: { width: 1000, height: 500, channels: 3, background: "#123456" } })
      .png()
      .toFile(join(imageDir(), "a.png"));
    project("a", "/images/projects/a.png");
    await run(root);
    const first = readFileSync(join(imageDir(), "generated", "a-960.webp"));
    await run(root);
    expect(readFileSync(join(imageDir(), "generated", "a-960.webp")).equals(first)).toBe(true);
  });
});
