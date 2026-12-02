import { formatPeriod, type Project } from "@portfolio/shared";
import { useCallback, useEffect, useState } from "react";
import { deleteProject, listProjects, reorderProjects } from "./api";
import { MoveButtons, move, Status, useAction } from "./ui";

/** 프로젝트 목록 (#/projects). 드래그 앤 드롭이나 위·아래 버튼으로 순서를 바꾸고 한 번에 저장한다 */
export function ProjectList() {
  const [saved, setSaved] = useState<Project[] | null>(null);
  const [items, setItems] = useState<Project[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [dragging, setDragging] = useState<number | null>(null);
  const action = useAction();

  const load = useCallback(() => {
    setLoadError(false);
    listProjects()
      .then((list) => {
        setSaved(list);
        setItems(list);
      })
      .catch(() => setLoadError(true));
  }, []);
  useEffect(load, [load]);

  const reordered = saved !== null && items.some((p, i) => p.id !== saved[i]?.id);

  const saveOrder = () =>
    action.run(async () => {
      await reorderProjects(items.map((p) => p.id));
      setSaved(items);
    }, "순서를 저장했습니다.");

  const remove = (project: Project) => {
    if (!window.confirm(`"${project.title}" 프로젝트를 삭제할까요? 저장소에서 파일이 지워지고 나머지 순서가 당겨집니다. 이미지는 남습니다.`)) return;
    action.run(async () => {
      await deleteProject(project.id);
      const left = items.filter((p) => p.id !== project.id);
      setItems(left);
      setSaved((prev) => (prev ?? []).filter((p) => p.id !== project.id));
    }, `"${project.title}"을(를) 삭제했습니다.`);
  };

  if (loadError) {
    return (
      <div className="stack">
        <p className="t-small">목록을 불러오지 못했습니다.</p>
        <div className="cluster">
          <button type="button" className="btn" onClick={load}>
            다시 시도
          </button>
        </div>
      </div>
    );
  }
  if (!saved) return <p className="t-muted">불러오는 중…</p>;

  return (
    <div className="stack stack--lg">
      <div className="spread">
        <p className="t-small t-muted">
          {items.length}개. 공개 사이트에 이 순서대로 보입니다. 드래그 앤 드롭하거나 ↑↓로 옮긴 뒤 순서를 저장하세요.
        </p>
        <a className="btn btn--primary" href="#/projects/new">
          새 프로젝트
        </a>
      </div>

      {items.length === 0 ? (
        <p className="empty">아직 프로젝트가 없습니다.</p>
      ) : (
        <ol className="rows">
          {items.map((project, index) => (
            <li
              key={project.id}
              className={dragging === index ? "row row--dragging" : "row"}
              draggable={!action.busy}
              onDragStart={() => setDragging(index)}
              onDragEnd={() => setDragging(null)}
              onDragOver={(event) => {
                event.preventDefault();
                if (dragging === null || dragging === index) return;
                setItems((list) => move(list, dragging, index - dragging));
                setDragging(index);
              }}
            >
              <span className="row__num">{String(index + 1).padStart(2, "0")}</span>
              <span className="row__main">
                <a className="row__title" href={`#/projects/${project.id}`}>
                  {project.title}
                </a>
                <span className="row__meta">
                  {project.id} · {formatPeriod(project.period)}
                  {project.featured && " · 대표"}
                </span>
              </span>
              <span className="cluster">
                <MoveButtons label={project.title} index={index} length={items.length} onMove={(by) => setItems((list) => move(list, index, by))} />
                <button type="button" className="chip" disabled={action.busy || reordered} onClick={() => remove(project)}>
                  삭제
                </button>
              </span>
            </li>
          ))}
        </ol>
      )}

      {reordered && (
        <div className="savebar cluster">
          <button type="button" className="btn btn--primary" disabled={action.busy} onClick={saveOrder}>
            순서 저장
          </button>
          <button type="button" className="btn" disabled={action.busy} onClick={() => setItems(saved)}>
            되돌리기
          </button>
        </div>
      )}
      <Status
        action={action}
        conflict={
          <div className="cluster">
            <button
              type="button"
              className="btn"
              onClick={() => {
                action.reset();
                load();
              }}
            >
              최신 목록 불러오기 (바꾼 순서 버림)
            </button>
          </div>
        }
      />
    </div>
  );
}
