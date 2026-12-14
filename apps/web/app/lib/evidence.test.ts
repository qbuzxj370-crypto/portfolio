import { expect, test } from "vitest";
import { evidenceLabel } from "./evidence";

test("근거 링크 이름은 주소가 가리키는 대상을 읽는다", () => {
  const repo = "https://github.com/o/r";
  expect(evidenceLabel(`${repo}/pull/273`)).toBe("PR #273");
  expect(evidenceLabel(`${repo}/commit/b1afeda0123`)).toBe("커밋 b1afeda");
  expect(evidenceLabel(`${repo}/issues/5`)).toBe("이슈 #5");
  expect(evidenceLabel(`${repo}/blob/main/docs/a.md`)).toBe("문서");
  expect(evidenceLabel(`${repo}/blob/main/src/A.java`)).toBe("코드");
  expect(evidenceLabel("https://example.com/x")).toBe("링크");
});
