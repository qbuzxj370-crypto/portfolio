import type { Profile } from "@portfolio/shared";

/** 첫 화면(메인·직무별)의 제목과 공유 미리보기. 주소를 모르면(SITE_ORIGIN 없음) 주소와 이미지만 뺀다 */
export function homeMeta(profile: Pick<Profile, "name" | "headline">, siteUrl: string | null, ogImage: string | null) {
  const title = `${profile.name} | ${profile.headline}`;
  return [
    { title },
    { name: "description", content: profile.headline },
    // 링크로 전달될 때의 미리보기. og:image가 없으면 메신저가 본문의 첫 프로젝트 이미지를 고른다 (DD-022)
    { property: "og:type", content: "website" },
    { property: "og:title", content: title },
    { property: "og:description", content: profile.headline },
    ...(siteUrl ? [{ property: "og:url", content: siteUrl }] : []),
    // 배포 때 이 화면의 이름·소개를 캡처해 만든다 (scripts/pdf.ts)
    ...(ogImage
      ? [
          { property: "og:image", content: ogImage },
          { property: "og:image:width", content: "1200" },
          { property: "og:image:height", content: "630" },
          { name: "twitter:card", content: "summary_large_image" },
        ]
      : []),
  ];
}
