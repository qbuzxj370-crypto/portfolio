import type { Figure as FigureData } from "@portfolio/shared";
import { data } from "react-router";
import { MainSheets, mainContent, mainUrls } from "../components/MainSheets";
import { Figure, overviewPage, type Page, Qr, Sheets, Stat } from "../components/Sheet";
import { absoluteUrl, loadTrack } from "../lib/content.server";
import { evidenceLabel } from "../lib/evidence";
import { qrCodes, sheetData } from "../lib/sheet.server";
import type { Route } from "./+types/track-pdf";

/**
 * 직무별 제출용 PDF의 원본 화면 (DD-024, DD-025). 직무별 화면과 같은 순서로 운영 자료를 앞에 두고
 * 프로젝트는 개요 한 페이지씩만 넣는다. 운영 지표는 구성도가 크게 들어가도록 배포 자동화 페이지에 둔다. 자세한 내용은 QR로 연결한 상세 페이지에 있다.
 */
export async function loader({ params }: Route.LoaderArgs) {
  const loaded = loadTrack(params.track);
  if (!loaded) throw data("페이지를 찾을 수 없습니다.", { status: 404 });
  const { id, desiredRole, duties } = loaded;
  const content = loaded.track ? loaded.content : mainContent(loaded.content);
  const site = absoluteUrl(`/${id}/`);
  const common = { ...sheetData(content), desiredRole, duties, site };
  // 메인 화면을 기준으로 한 지원 화면 (DD-026)
  if (!loaded.track) return { ...common, track: null, qr: await qrCodes(mainUrls(content, site)) };
  const { track, menu, figures } = loaded;
  const urls = [
    ...(site ? [site, ...content.projects.map((p) => `${site}projects/${p.id}/`)] : []),
    ...[content.profile.github, ...content.projects.map((p) => p.links.github), ...[...track.incidents, ...track.safeguards].map((x) => x.evidence)].filter(
      (url) => url != null,
    ),
  ];
  return { ...common, track, menu, figures, qr: await qrCodes(urls) };
}

export function meta({ loaderData }: Route.MetaArgs) {
  return [
    { title: `${loaderData?.profile.name ?? ""} ${loaderData?.desiredRole ?? ""} 포트폴리오` },
    { name: "robots", content: "noindex" },
  ];
}

type Data = Route.ComponentProps["loaderData"];

export default function TrackPdf({ loaderData: d }: Route.ComponentProps) {
  return d.track ? <OperationsSheets {...d} /> : <MainSheets {...d} role={d.desiredRole} />;
}

function OperationsSheets(d: Extract<Data, { track: object }>) {
  const { duties, track, menu, figures, projects, site, qr } = d;
  const titleOf = (id: string) => menu.find((m) => m.id === id)?.label ?? "";
  const projectTitle = (id: string) => projects.find((p) => p.id === id)?.title;
  const figure = (f: FigureData | null) => f && <Figure src={f.image} title={f.title} />;
  const evidence = (url: string | null) => url && <Qr href={url} label={evidenceLabel(url)} qr={qr} />;

  const pages: Page[] = [
    {
      toc: titleOf("environment"),
      body: (
        <>
          <h2 className="sheet__title">{titleOf("environment")}</h2>
          {projectTitle(track.environment.project) && <p className="sheet__lead">{projectTitle(track.environment.project)}</p>}
          <dl className="sheet-kv sheet-kv--ruled">
            {track.environment.specs.map((s) => (
              <div key={s.label} className="sheet-kv__row">
                <dt>{s.label}</dt>
                <dd>{s.value}</dd>
              </div>
            ))}
          </dl>
          {figure(figures.environment)}
        </>
      ),
    },
    {
      toc: titleOf("deployment"),
      body: (
        <>
          <h2 className="sheet__title">{titleOf("deployment")}</h2>
          <dl className="sheet-kv sheet-kv--ruled">
            {track.deployment.steps.map((s, i) => (
              <div key={s.title} className="sheet-kv__row">
                <dt>
                  {i + 1}. {s.title}
                </dt>
                <dd>{s.detail}</dd>
              </div>
            ))}
          </dl>
          {track.results.length > 0 && (
            <>
              <h3 className="sheet__label">운영 지표</h3>
              <div className="sheet-stats">
                {track.results.map((r) => (
                  <Stat key={r.metric} r={r} />
                ))}
              </div>
            </>
          )}
          {figure(figures.deployment)}
        </>
      ),
    },
    ...(track.incidents.length > 0
      ? [
          {
            toc: titleOf("incidents"),
            spread: true,
            body: (
              <>
                <h2 className="sheet__title">{titleOf("incidents")}</h2>
                {track.incidents.map((t) => (
                  <article key={t.title} className="sheet-item">
                    <div className="sheet-flow">
                      <h3 className="sheet-item__title">{t.title}</h3>
                      <p className="sheet__meta">{projectTitle(t.project)}</p>
                      {t.result && <Stat r={t.result} />}
                      <dl className="sheet-kv">
                        <dt>증상</dt>
                        <dd>{t.symptom}</dd>
                        <dt>원인</dt>
                        <dd>{t.cause}</dd>
                        <dt>해결</dt>
                        <dd>{t.solution}</dd>
                      </dl>
                    </div>
                    {evidence(t.evidence)}
                  </article>
                ))}
              </>
            ),
          },
        ]
      : []),
    ...(track.safeguards.length > 0
      ? [
          {
            toc: titleOf("safeguards"),
            spread: true,
            body: (
              <>
                <h2 className="sheet__title">{titleOf("safeguards")}</h2>
                {track.safeguards.map((s) => (
                  <article key={s.title} className="sheet-item">
                    <div className="sheet-flow">
                      <h3 className="sheet-item__title">{s.title}</h3>
                      <p>{s.detail}</p>
                    </div>
                    {evidence(s.evidence)}
                  </article>
                ))}
              </>
            ),
          },
        ]
      : []),
    ...projects.map((p) =>
      overviewPage(p, { ...d, detail: site && `${site}projects/${p.id}/`, highlights: 3, duty: duties[p.id] && ["운영 업무", duties[p.id] as string] }),
    ),
  ];
  return <Sheets {...d} role={d.desiredRole} pages={pages} />;
}
