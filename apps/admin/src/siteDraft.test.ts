import { profileSchema, sectionListSchema } from "@portfolio/shared";
import { describe, expect, it } from "vitest";
import { fromProfileDraft, fromSectionsDraft, newSection, toProfileDraft, toSectionDraft } from "./siteDraft";

describe("사이트 화면 입력 상태", () => {
  it("프로필: 빈 칸은 null, 되돌리면 같다", () => {
    const profile = profileSchema.parse({ name: "이름", headline: "한 줄", introduction: "소개", status: null, email: "a@b.co", github: null, notion: null, resume: null, blog: "https://blog.example" });
    expect(fromProfileDraft(toProfileDraft(profile))).toEqual(profile);
    expect(fromProfileDraft({ ...toProfileDraft(profile), blog: "  " }).blog).toBeNull();
  });

  it("섹션: 종류마다 저장 형식으로 되돌리면 같고, 순서는 배열 순서", () => {
    const list = sectionListSchema.parse({
      sections: [
        { id: "profile", type: "profile", title: "프로필", visible: true, items: [{ label: "학력", value: "컴퓨터공학 전공" }] },
        { id: "projects", type: "projects", title: "프로젝트", visible: true },
        { id: "awards", type: "timeline", title: "수상", visible: false, items: [{ title: "상", organization: null, label: "수상", period: { start: "2026-01", end: null }, description: null }] },
        { id: "about", type: "text", title: "소개", visible: true, paragraphs: ["하나", "둘"] },
        { id: "talks", type: "links", title: "발표", visible: true, items: [{ title: "발표", url: "https://example.com", description: null }] },
      ],
    });
    expect(fromSectionsDraft(list.sections.map(toSectionDraft))).toEqual(list);
  });

  it("새 섹션은 겹치지 않는 ID를 받고, 빈 문단은 저장하지 않는다", () => {
    expect(newSection("timeline", ["timeline", "timeline-2"]).id).toBe("timeline-3");
    const text = { ...newSection("text", []), paragraphs: ["  ", "본문"] };
    expect(fromSectionsDraft([text]).sections[0]).toMatchObject({ type: "text", paragraphs: ["본문"] });
  });
});
