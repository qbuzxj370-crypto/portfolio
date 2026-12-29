import { MainSheets, mainContent, mainUrls } from "../components/MainSheets";
import { absoluteUrl, loadContent } from "../lib/content.server";
import { qrCodes, sheetData } from "../lib/sheet.server";
import type { Route } from "./+types/pdf";

/** 문서의 직무 이름: 표지·머리글·제목이 함께 쓴다 */
const ROLE = "백엔드 개발자";

/** 메인 화면의 제출용 PDF 원본 (DD-024). 공개 메뉴에는 넣지 않는다 */
export async function loader() {
  const content = mainContent(loadContent());
  const site = absoluteUrl("/");
  return { ...sheetData(content), site, qr: await qrCodes(mainUrls(content, site)) };
}

export function meta({ loaderData }: Route.MetaArgs) {
  return [
    { title: `${loaderData?.profile.name ?? ""} ${ROLE} 포트폴리오` },
    { name: "robots", content: "noindex" },
  ];
}

export default function Pdf({ loaderData }: Route.ComponentProps) {
  return <MainSheets {...loaderData} role={ROLE} />;
}
