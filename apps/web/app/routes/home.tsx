import { MainPage } from "../components/MainPage";
import { absoluteUrl, loadContent, MAIN_PDF_ROLE, menuOf } from "../lib/content.server";
import { homeMeta } from "../lib/meta";
import type { Route } from "./+types/home";

export function loader() {
  const content = loadContent();
  return { ...content, menu: menuOf(content), pdfRole: MAIN_PDF_ROLE, siteUrl: absoluteUrl("/"), ogImage: absoluteUrl("/og-image.png") };
}

export function meta({ loaderData }: Route.MetaArgs) {
  const { profile, siteUrl, ogImage } = loaderData;
  return homeMeta(profile, siteUrl, ogImage);
}

export default function Home({ loaderData }: Route.ComponentProps) {
  return <MainPage content={loaderData} menu={loaderData.menu} pdf={{ path: "portfolio.pdf", role: loaderData.pdfRole }} />;
}
