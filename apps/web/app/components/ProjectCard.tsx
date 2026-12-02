import { formatPeriod, type Project, typeLabel } from "@portfolio/shared";
import { Link } from "react-router";
import type { ImageInfo } from "../lib/content.server";
import { Diagram } from "./Diagram";
import { ProjectImage } from "./ProjectImage";

interface Props {
  project: Project;
  techLabels: ReadonlyMap<string, string>;
  categoryLabels: ReadonlyMap<string, string>;
  imageInfo: ImageInfo | undefined;
  /** 대표 프로젝트: 넓은 화면에서 두 칸을 차지하고 "대표" 표시 (DD-018) */
  featured?: boolean;
}

/**
 * 프로젝트 카드. 대표 시각 자료는 이미지 > 구조도 > 없음 (DATA_MODEL 9.6).
 * 링크는 제목에만 두고 cover-link로 카드 전체를 덮는다. 카드 전체를 링크로 감싸면 스크린 리더가
 * 구조도·태그까지 링크 이름으로 읽는다
 */
export function ProjectCard({ project: p, techLabels, categoryLabels, imageInfo, featured = false }: Props) {
  const categories = p.categories.map((id) => categoryLabels.get(id) ?? id).join(", ");
  return (
    <article className={featured ? "card card--featured" : "card"}>
      {p.image ? (
        <ProjectImage
          src={p.image}
          alt={`${p.title} 대표 이미지`}
          info={imageInfo}
          sizes="(max-width: 760px) 100vw, 380px"
        />
      ) : (
        p.diagram && <Diagram title={p.title} nodes={p.diagram.nodes} />
      )}
      <p className="card__bar">
        <span className="cluster">
          {featured && <span className="tag tag--strong">대표</span>}
          <span className="tag">{typeLabel(p)}</span>
        </span>
        <span>{[formatPeriod(p.period), categories].filter(Boolean).join(" · ")}</span>
      </p>
      <div className="card__body">
        <h3 className="t-3 card__title">
          <Link className="cover-link" to={`/projects/${p.id}/`}>
            {p.title}
          </Link>
        </h3>
        <p className="t-body">{p.description}</p>
        {p.role.length > 0 && (
          <p className="t-small">
            <span className="t-muted">역할</span> {p.role.join(", ")}
          </p>
        )}
      </div>
      {p.techStack.length > 0 && (
        <ul className="card__foot" aria-label="사용 기술">
          {p.techStack.map((id) => (
            <li key={id} className="tag">
              {techLabels.get(id) ?? id}
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
