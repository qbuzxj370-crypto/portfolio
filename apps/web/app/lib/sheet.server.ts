import QRCode from "qrcode";
import type { SiteContent } from "./content.server";

/** 인쇄물에서도 링크를 따라갈 수 있게 링크마다 QR 코드를 만든다 (SVG data URI) */
export async function qrCodes(urls: string[]): Promise<Record<string, string>> {
  const entries = await Promise.all(
    [...new Set(urls)].map(async (url) => {
      const svg = await QRCode.toString(url, { type: "svg", margin: 0, errorCorrectionLevel: "M" });
      return [url, `data:image/svg+xml,${encodeURIComponent(svg)}`] as const;
    }),
  );
  return Object.fromEntries(entries);
}

/** 표지와 프로젝트 페이지가 함께 쓰는 자료. 기술은 프로젝트에서 쓴 것만 넣는다 */
export function sheetData({ projects, profile, sections, techStack, images }: SiteContent) {
  const profileItems = sections.sections.find((s) => s.type === "profile")?.items ?? [];
  const used = new Set(projects.flatMap((p) => p.techStack));
  const techGroups = [...techStack.groups]
    .sort((a, b) => a.order - b.order)
    .map((g) => ({
      label: g.label,
      line: techStack.items
        .filter((t) => t.active && t.group === g.id && used.has(t.id))
        .sort((a, b) => a.order - b.order)
        .map((t) => t.label)
        .join(", "),
    }))
    .filter((g) => g.line);
  const techLabels = Object.fromEntries(techStack.items.map((t) => [t.id, t.label]));
  return { projects, profile, profileItems, techGroups, techLabels, images };
}
