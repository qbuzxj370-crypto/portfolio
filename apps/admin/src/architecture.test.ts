import { describe, expect, it } from "vitest";

/**
 * docs/architecture/*.drawio.svg 검사. 한 파일에 그림(SVG)과 draw.io 원본(content 속성)이 함께 있어,
 * 한쪽만 고치면(예: AI가 SVG만 고침) 편집기와 화면이 서로 다른 그림이 된다. 그걸 막는다.
 * draw.io가 저장한 파일(압축된 원본, foreignObject 라벨)도 읽는다.
 */
const files = import.meta.glob("../../../docs/architecture/*.drawio.svg", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

const decode = (s: string) =>
  s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, "&");
const normalize = (s: string) => s.replace(/\s+/g, " ").trim();

/** draw.io 압축 형식: base64(deflate-raw(encodeURIComponent(xml))) */
async function inflate(b64: string): Promise<string> {
  const bytes = Uint8Array.from(atob(b64.trim()), (c) => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return decodeURIComponent(await new Response(stream).text());
}

async function modelOf(svg: string): Promise<string> {
  const content = /\scontent="([^"]*)"/.exec(svg)?.[1];
  if (!content) throw new Error("content 속성(draw.io 원본)이 없습니다");
  const mxfile = decode(content);
  const diagram = /<diagram[^>]*>([\s\S]*?)<\/diagram>/.exec(mxfile)?.[1] ?? "";
  return diagram.includes("<mxGraphModel") ? diagram : inflate(diagram);
}

/** 원본의 라벨 줄 (HTML 라벨의 태그를 벗기고 <br>로 나눈다) */
function labelLines(model: string): string[] {
  return [...model.matchAll(/\svalue="([^"]*)"/g)].flatMap(([, value]) =>
    decode(value ?? "")
      .split(/<br\s*\/?>|<div>/i)
      .map((line) => normalize(decode(line.replace(/<[^>]+>/g, ""))))
      .filter(Boolean),
  );
}

/** 그림 쪽 글자: content 속성을 빼고 태그를 벗긴 본문 */
const drawnText = (svg: string) => normalize(decode(svg.replace(/\scontent="[^"]*"/, "").replace(/<[^>]+>/g, " ")));

describe("아키텍처 다이어그램 (.drawio.svg)", () => {
  const entries = Object.entries(files);

  it("다섯 개가 있다", () => {
    expect(entries.map(([path]) => path.split("/").pop()).sort()).toEqual([
      "class.drawio.svg",
      "component.drawio.svg",
      "deployment.drawio.svg",
      "seq-login.drawio.svg",
      "seq-save.drawio.svg",
    ]);
  });

  for (const [path, svg] of entries) {
    it(`${path.split("/").pop()}: draw.io 원본의 라벨이 모두 그림에 있다`, async () => {
      const model = await modelOf(svg);
      expect(model).toContain("<mxGraphModel");
      const text = drawnText(svg);
      const missing = labelLines(model).filter((line) => !text.includes(line));
      expect(missing).toEqual([]);
    });
  }
});
