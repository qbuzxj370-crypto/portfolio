import { expect, test } from "vitest";
import { coverImages } from "./ProjectImage";

const wide = { width: 1600, height: 1000, variants: [] };
const tall = { width: 780, height: 1688, variants: [] };

test("대표 이미지가 세로형일 때만 세로형 기능 화면을 최대 3장까지 함께 보인다", () => {
  const images = { "/a.png": tall, "/b.png": tall, "/c.png": wide, "/d.png": tall, "/e.png": tall, "/w.png": wide };
  const features = ["/a.png", "/b.png", "/c.png", null, "/d.png", "/e.png"].map((image) => ({ image }));
  expect(coverImages({ image: "/a.png", features }, images)).toEqual(["/a.png", "/b.png", "/d.png"]);
  expect(coverImages({ image: "/w.png", features }, images)).toEqual(["/w.png"]);
  expect(coverImages({ image: null, features }, images)).toEqual([]);
  // 크기 정보가 없으면(매니페스트 없음) 세로형으로 보지 않는다
  expect(coverImages({ image: "/x.png", features }, images)).toEqual(["/x.png"]);
});
