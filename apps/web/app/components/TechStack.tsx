import { type Project, projectsByTech, type TechStackItem, type TechStackList } from "@portfolio/shared";
import { useState } from "react";
import { Link } from "react-router";
import { TechIcon } from "./TechIcon";

interface GroupProps {
  label: string;
  items: TechStackItem[];
  usage: ReadonlyMap<string, Project[]>;
  icons: Record<string, string>;
  selectedId: string;
  onPick: (id: string) => void;
}

/** 기술 그룹 한 행: 왼쪽 그룹 이름, 오른쪽 기술 칸. 기술이 늘면 칸이 줄바꿈된다 */
function TechGroup({ label, items, usage, icons, selectedId, onPick }: GroupProps) {
  return (
    <section className="tech-group" aria-label={label}>
      <div className="tech-group__head">
        <h3 className="t-3">{label}</h3>
        <span className="t-caption t-muted">{items.length}개</span>
      </div>
      <div className="tile-grid">
        {items.map((item) => {
          const count = usage.get(item.id)?.length ?? 0;
          return (
            <button
              key={item.id}
              type="button"
              className="tile"
              aria-pressed={item.id === selectedId}
              onClick={() => onPick(item.id)}
            >
              <TechIcon path={item.icon ? icons[item.icon] : undefined} label={item.label} />
              <span className="tile__text">
                <span className="tile__label">{item.label}</span>
                {count > 0 && <span className="tile__sub">프로젝트 {count}건</span>}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

interface Props {
  techStack: TechStackList;
  projects: Project[];
  icons: Record<string, string>;
}

/** 기술 섹션: 그룹 행 목록 + 화면을 따라 내려오는 상세 패널 (DD-015) */
export function TechStack({ techStack, projects, icons }: Props) {
  const byOrder = <T extends { order: number }>(a: T, b: T) => a.order - b.order;
  const groups = [...techStack.groups]
    .sort(byOrder)
    .map((g) => ({ ...g, items: techStack.items.filter((t) => t.active && t.group === g.id).sort(byOrder) }))
    .filter((g) => g.items.length > 0);
  const flat = groups.flatMap((g) => g.items);
  const usage = projectsByTech(projects);
  const [selectedId, setSelectedId] = useState(flat[0]?.id ?? "");
  const selected = flat.find((t) => t.id === selectedId);
  if (!selected) return null;
  const groupLabel = groups.find((g) => g.id === selected.group)?.label ?? "";
  const used = usage.get(selected.id) ?? [];

  return (
    <div className="tech-layout">
      <div className="panel tech-groups">
        {groups.map((g) => (
          <TechGroup
            key={g.id}
            label={g.label}
            items={g.items}
            usage={usage}
            icons={icons}
            selectedId={selectedId}
            onPick={setSelectedId}
          />
        ))}
      </div>
      <aside className="panel tech-detail stack stack--md" aria-label="선택한 기술" aria-live="polite">
        <p className="t-caption t-muted">
          {groupLabel} · {flat.indexOf(selected) + 1} / {flat.length}
        </p>
        <h3 className="t-2">{selected.label}</h3>
        {selected.summary.length > 0 ? (
          <ul className="bullets t-body">
            {selected.summary.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        ) : (
          <p className="t-small t-muted">아직 정리한 내용이 없습니다.</p>
        )}
        <div className="stack tech-detail__projects">
          <p className="t-caption t-muted">사용한 프로젝트 {used.length}건</p>
          {used.length > 0 ? (
            used.map((p) => (
              <Link key={p.id} className="link" to={`/projects/${p.id}/`}>
                {p.title} →
              </Link>
            ))
          ) : (
            <p className="t-small t-muted">아직 이 기술을 쓴 프로젝트가 없습니다.</p>
          )}
        </div>
      </aside>
    </div>
  );
}
