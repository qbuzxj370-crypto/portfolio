import {
  buildFacets,
  chipCount,
  displayOrder,
  type FacetKey,
  formatPeriod,
  matchesPicked,
  matchesQuery,
  type OptionList,
  PAGE_SIZE,
  type Picked,
  type Project,
  type TechStackList,
  techGroupOf,
  typeLabel,
  visibleSections,
} from "@portfolio/shared";
import { useState } from "react";
import { Link } from "react-router";
import type { ImageInfo } from "../lib/content.server";
import { ProjectCard } from "./ProjectCard";

interface Props {
  /** 섹션 제목과 제목 요소 id (sections.json, DD-021) */
  title: string;
  headingId: string;
  projects: Project[];
  categories: OptionList;
  techStack: TechStackList;
  images: Record<string, ImageInfo>;
  /** SectionBlock의 base·duties */
  base?: string;
  duties?: Record<string, string>;
}

/**
 * 프로젝트 섹션: 검색, 조건 필터(기술 분야 → 세부 기술 → 카테고리 → 유형 → 상태), 격자·목록, 더 보기 (DD-015).
 * 한 조건 안에서는 하나만 고르고 다시 누르면 해제. 조건끼리는 AND.
 * 처음에는 기술 분야만 보이고 분야를 고르면 그 분야의 세부 기술 행이 이어진다.
 * 나머지는 "조건 더 보기"로 펼친다. 카드가 필터에 밀려 화면 아래로 내려가지 않게 하기 위해서다.
 * 모바일에서는 검색과 조건 전체를 "검색·필터" 버튼으로 접어 둔다 (접는 폭은 app.css의 .panel--folded).
 */
export function ProjectBrowser({ title, headingId, projects, categories, techStack, images, base = "", duties = {} }: Props) {
  const [picked, setPicked] = useState<Picked>({});
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [expanded, setExpanded] = useState(false);
  const [open, setOpen] = useState(false);

  const techLabels = new Map(techStack.items.map((t) => [t.id, t.label]));
  const categoryLabels = new Map(categories.items.map((c) => [c.id, c.label]));
  const groupOf = techGroupOf(techStack);
  const facets = buildFacets(projects, categories, techStack, picked.group);
  const filtered = query.trim() !== "" || Object.values(picked).some(Boolean);
  const shown = displayOrder(
    projects.filter((p) => matchesQuery(p, query, techLabels) && matchesPicked(p, picked, undefined, groupOf)),
    filtered,
  );
  const visible = shown.slice(0, limit);
  // 기술 분야와 세부 기술은 늘 보이고 나머지는 접는다
  const lead = facets.filter((f) => f.key === "group" || f.key === "tech");
  const rest = facets.filter((f) => !lead.includes(f));
  // 접을 조건이 한 줄뿐이면 "조건 더 보기" 버튼이 그 줄만큼 자리를 차지해 접는 의미가 없다
  const collapsible = rest.length > 1;
  const shownFacets = expanded || !collapsible ? [...lead, ...rest] : lead;
  const restPicked = rest.filter((f) => picked[f.key] && f.options.some((o) => o.id === picked[f.key])).length;

  const pick = (key: FacetKey, id: string) => {
    setPicked((prev) => {
      const next = { ...prev, [key]: prev[key] === id ? null : id };
      // 분야를 바꾸거나 해제하면 다른 분야의 세부 기술은 의미가 없어 지운다
      if (key === "group") next.tech = null;
      return next;
    });
    setLimit(PAGE_SIZE);
  };
  const reset = () => {
    setPicked({});
    setQuery("");
    setLimit(PAGE_SIZE);
  };

  return (
    <div className="stack stack--lg">
      <div className="spread section__head">
        <h2 className="t-2" id={headingId}>
          {title}
        </h2>
        <p className="t-small" aria-live="polite">
          {filtered ? (
            <>
              <span className="t-strong">조건에 맞는 프로젝트 {shown.length}건</span>
              <span className="t-muted"> / 전체 {projects.length}건</span>
            </>
          ) : (
            <span className="t-strong">전체 {projects.length}건</span>
          )}
        </p>
      </div>

      <section className={`panel panel--tool stack stack--md${open ? "" : " panel--folded"}`} aria-label="프로젝트 찾기">
        <div className="tool-bar">
          <button type="button" className="chip tool-bar__toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? "검색·필터 접기" : "검색·필터"}
          </button>
          <label htmlFor="project-search" className="sr-only">
            프로젝트 검색
          </label>
          <input
            id="project-search"
            className="input tool-bar__search"
            type="search"
              value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setLimit(PAGE_SIZE);
            }}
            placeholder="제목, 설명, 기술 검색"
          />
          {/* 고른 조건이 없으면 초기화할 것이 없다 */}
          {filtered && (
            <button type="button" className="chip" onClick={reset}>
              조건 초기화
            </button>
          )}
          <fieldset className="cluster tool-bar__end" aria-label="보기 방식">
            <button type="button" className="chip" aria-pressed={view === "grid"} onClick={() => setView("grid")}>
              격자
            </button>
            <button type="button" className="chip" aria-pressed={view === "list"} onClick={() => setView("list")}>
              목록
            </button>
          </fieldset>
        </div>
        {shownFacets.map((facet) => (
          <fieldset
            key={`${facet.key}-${facet.label}`}
            // 세부 기술은 기술 분야에서 열린 하위 단계라 구분선 없이 바로 붙인다
            className={facet.key === "tech" ? "filter-row filter-row--sub" : "filter-row"}
            aria-label={facet.label}
          >
            <span className="filter-row__label">
              {facet.key === "tech" && <span aria-hidden="true">↳ </span>}
              {facet.label}
            </span>
            <div className="cluster">
              {facet.options.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  className="chip"
                  aria-pressed={picked[facet.key] === option.id}
                  onClick={() => pick(facet.key, option.id)}
                >
                  {option.label}{" "}
                  <span className="chip__count">
                    {chipCount(projects, picked, query, techLabels, facet.key, option.id, groupOf)}
                  </span>
                </button>
              ))}
            </div>
          </fieldset>
        ))}
        {collapsible && (
          <div className="cluster filter-more">
            <button type="button" className="chip" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
              {expanded ? "조건 접기" : `조건 더 보기 (${rest.length}개)`}
              {!expanded && restPicked > 0 && <span className="chip__count">{restPicked}개 선택됨</span>}
            </button>
          </div>
        )}
      </section>

      {shown.length === 0 ? (
        <div className="empty stack">
          <p className="t-3">조건에 맞는 프로젝트가 없습니다.</p>
          <div className="cluster">
            <button type="button" className="chip" onClick={reset}>
              조건 초기화
            </button>
          </div>
        </div>
      ) : view === "grid" ? (
        // 대표 프로젝트는 한 줄 전체를 차지하고 나머지는 그 아래 격자에 둔다.
        // 대표가 있는 격자는 빈 열을 접어(auto-fit) 남은 카드가 줄을 채운다. 2건이면 반씩 나눠 빈칸이 생기지 않는다
        <div className="stack stack--lg">
          {visible
            .filter((x) => x.featured)
            .map(({ project: p }) => (
              <ProjectCard key={p.id} project={p} featured techLabels={techLabels} categoryLabels={categoryLabels} images={images} base={base} duty={duties[p.id]} />
            ))}
          <div className={visible.some((x) => x.featured) ? "grid-cards grid-cards--fit" : "grid-cards"}>
            {visible
              .filter((x) => !x.featured)
              .map(({ project: p }) => (
                <ProjectCard key={p.id} project={p} techLabels={techLabels} categoryLabels={categoryLabels} images={images} base={base} duty={duties[p.id]} />
              ))}
          </div>
        </div>
      ) : (
        <ul className="rows">
          {visible.map(({ project: p, featured }, index) => (
            <li key={p.id}>
              <div className="row">
                <span className="row__num">{String(index + 1).padStart(2, "0")}</span>
                <span className="row__main">
                  <span className="row__title">
                    <Link className="cover-link" to={`${base}/projects/${p.id}/`}>
                      {p.title}
                    </Link>{" "}
                    {featured && <span className="tag">대표</span>}
                    {visibleSections(p).has("recognition") && <span className="tag">수상</span>}
                  </span>
                  <span className="t-body">{p.description}</span>
                  {duties[p.id] && <span className="row__meta">담당 {duties[p.id]}</span>}
                  <span className="row__meta">
                    {p.role.length > 0 && `역할 ${p.role.join(", ")} · `}
                    {p.techStack.map((id) => techLabels.get(id) ?? id).join(" · ")}
                  </span>
                </span>
                <span className="row__meta">
                  {formatPeriod(p.period)} · {typeLabel(p)}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}

      {shown.length > limit && (
        <div className="more">
          <button type="button" className="btn" onClick={() => setLimit(limit + PAGE_SIZE)}>
            더 보기 ({shown.length - limit}건 남음)
          </button>
        </div>
      )}
    </div>
  );
}
