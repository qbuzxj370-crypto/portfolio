/**
 * 사이트 화면(#/site)의 입력 상태 ↔ 저장 형식 (DD-021). 입력 칸은 문자열이라 비운 칸은 null로 바꾼다.
 */
import type { LinkItem, Profile, Section, SectionList, SectionType, TimelineItem } from "@portfolio/shared";

const orNull = (value: string) => (value.trim() === "" ? null : value.trim());

export type ProfileDraft = Record<keyof Profile, string>;

export const toProfileDraft = (p: Profile): ProfileDraft =>
  Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v ?? ""])) as ProfileDraft;

export function fromProfileDraft(d: ProfileDraft): Profile {
  return {
    name: d.name.trim(),
    headline: d.headline.trim(),
    introduction: d.introduction.trim(),
    status: orNull(d.status),
    email: orNull(d.email),
    github: orNull(d.github),
    notion: orNull(d.notion),
    resume: orNull(d.resume),
    blog: orNull(d.blog),
  };
}

export interface TimelineItemDraft {
  title: string;
  organization: string;
  label: string;
  start: string;
  end: string;
  description: string;
}

export interface LinkItemDraft {
  title: string;
  url: string;
  description: string;
}

/** 구역 하나의 입력 상태. 종류와 상관없이 같은 모양이고, 저장할 때 종류에 맞는 필드만 쓴다 */
export interface SectionDraft {
  id: string;
  type: SectionType;
  title: string;
  visible: boolean;
  items: TimelineItemDraft[];
  paragraphs: string[];
  links: LinkItemDraft[];
  /** 저장소에 이미 있던 구역 (ID를 바꾸지 못하게) */
  saved: boolean;
}

export const SECTION_TYPE_LABELS: Record<SectionType, string> = {
  tech: "기술",
  projects: "프로젝트",
  contact: "연락",
  timeline: "기간 목록",
  text: "글",
  links: "링크 목록",
};

export function toSectionDraft(s: Section): SectionDraft {
  return {
    id: s.id,
    type: s.type,
    title: s.title,
    visible: s.visible,
    items:
      s.type === "timeline"
        ? s.items.map((i) => ({ title: i.title, organization: i.organization ?? "", label: i.label ?? "", start: i.period.start, end: i.period.end ?? "", description: i.description ?? "" }))
        : [],
    paragraphs: s.type === "text" ? [...s.paragraphs] : [],
    links: s.type === "links" ? s.items.map((i) => ({ title: i.title, url: i.url, description: i.description ?? "" })) : [],
    saved: true,
  };
}

export function newSection(type: SectionType, taken: string[]): SectionDraft {
  let id: string = type;
  for (let n = 2; taken.includes(id); n++) id = `${type}-${n}`;
  return { id, type, title: SECTION_TYPE_LABELS[type], visible: true, items: [], paragraphs: type === "text" ? [""] : [], links: [], saved: false };
}

export function fromSectionDraft(d: SectionDraft): Section {
  const head = { id: d.id.trim(), title: d.title.trim(), visible: d.visible };
  switch (d.type) {
    case "timeline":
      return {
        id: head.id,
        type: "timeline",
        title: head.title,
        visible: head.visible,
        items: d.items.map(
          (i): TimelineItem => ({
            title: i.title.trim(),
            organization: orNull(i.organization),
            label: orNull(i.label),
            period: { start: i.start, end: orNull(i.end) },
            description: orNull(i.description),
          }),
        ),
      };
    case "text":
      return { id: head.id, type: "text", title: head.title, visible: head.visible, paragraphs: d.paragraphs.map((p) => p.trim()).filter(Boolean) };
    case "links":
      return {
        id: head.id,
        type: "links",
        title: head.title,
        visible: head.visible,
        items: d.links.map((l): LinkItem => ({ title: l.title.trim(), url: l.url.trim(), description: orNull(l.description) })),
      };
    default:
      return { id: head.id, type: d.type, title: head.title, visible: head.visible };
  }
}

export const fromSectionsDraft = (drafts: SectionDraft[]): SectionList => ({ sections: drafts.map(fromSectionDraft) });
