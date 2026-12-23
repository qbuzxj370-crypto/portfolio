import { formatPeriod, type Project, typeLabel, visibleSections } from "@portfolio/shared";
import { Link } from "react-router";
import type { ImageInfo } from "../lib/content.server";
import { Diagram } from "./Diagram";
import { ProjectCover } from "./ProjectImage";

interface Props {
  project: Project;
  techLabels: ReadonlyMap<string, string>;
  categoryLabels: ReadonlyMap<string, string>;
  images: Record<string, ImageInfo>;
  /** 대표 프로젝트: 한 줄 전체를 차지하고 넓은 화면에서는 이미지 왼쪽·설명 오른쪽으로 놓으며 "대표" 표시 (DD-018) */
  featured?: boolean;
  /** 프로젝트 상세 주소의 앞부분과 이 직무와 관련된 담당 업무. 지원 화면에서만 넘긴다 (DD-026) */
  base?: string;
  duty?: string;
}

/**
 * 카드 이미지가 차지하는 폭 (.grid-cards: 최소 340px 열, 간격 32px, .wrap 1200px·좌우 여백 40px).
 * 1열은 792px 미만. 대표 아래 격자는 빈 열을 접어 2건이면 반씩(최대 약 545px) 차지한다.
 * 대표 카드는 760px부터 이미지가 카드 폭의 약 55%(최대 약 600px)다
 */
const CARD_SIZES = "(max-width: 791px) 100vw, (max-width: 1200px) 50vw, 545px";
const FEATURED_SIZES = "(max-width: 759px) 100vw, (max-width: 1200px) 55vw, 600px";

/**
 * 프로젝트 카드. 대표 시각 자료는 이미지 > 구조도 > 없음 (DATA_MODEL 9.6).
 * 링크는 제목에만 두고 cover-link로 카드 전체를 덮는다. 카드 전체를 링크로 감싸면 스크린 리더가
 * 구조도·태그까지 링크 이름으로 읽는다
 */
export function ProjectCard({ project: p, techLabels, categoryLabels, images, featured = false, base = "", duty }: Props) {
  const awarded = visibleSections(p).has("recognition");
  const categories = p.categories.map((id) => categoryLabels.get(id) ?? id).join(", ");
  return (
    <article className={featured ? "card card--featured" : "card"}>
      {p.image ? (
        <ProjectCover project={p} images={images} sizes={featured ? FEATURED_SIZES : CARD_SIZES} />
      ) : (
        p.diagram && <Diagram title={p.title} nodes={p.diagram.nodes} />
      )}
      <p className="card__bar">
        <span className="cluster">
          {featured && <span className="tag tag--strong">대표</span>}
          {awarded && <span className="tag tag--strong">수상</span>}
          <span className="tag">{typeLabel(p)}</span>
        </span>
        <span>{[formatPeriod(p.period), categories].filter(Boolean).join(" · ")}</span>
      </p>
      <div className="card__body">
        <h3 className="t-3 card__title">
          <Link className="cover-link" to={`${base}/projects/${p.id}/`}>
            {p.title}
          </Link>
        </h3>
        <p className="t-body">{p.description}</p>
        {p.role.length > 0 && (
          <p className="t-small">
            <span className="t-muted">역할</span> {p.role.join(", ")}
          </p>
        )}
        {duty && (
          <p className="t-small">
            <span className="t-muted">담당</span> {duty}
          </p>
        )}
      </div>
      {p.techStack.length > 0 && (
        <ul className="card__foot" aria-label="사용 기술">
          {p.techStack.map((id) => (
            <li key={id} className="tag tag--quiet">
              {techLabels.get(id) ?? id}
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
