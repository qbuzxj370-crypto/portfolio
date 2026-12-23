import { formatPeriod, type Project } from "@portfolio/shared";
import { useCallback, useEffect, useState } from "react";
import { deleteProject, listProjects, reorderProjects, updateProject } from "./api";
import { MoveButtons, move, Status, useAction, useDragSort, useUnsaved } from "./ui";

/** 프로젝트 목록 (#/projects). 드래그 앤 드롭이나 위·아래 버튼으로 순서를 바꾸고 한 번에 저장한다. 공개 여부는 누르는 즉시 저장한다 */
export function ProjectList() {
  const [saved, setSaved] = useState<Project[] | null>(null);
  const [items, setItems] = useState<Project[]>([]);
  const [loadError, setLoadError] = useState(false);
  const action = useAction();
  const drag = useDragSort(items, setItems, !action.busy);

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
  useUnsaved(reordered);

  const saveOrder = () =>
    action.run(async () => {
      await reorderProjects(items.map((p) => p.id));
      setSaved(items);
    }, "순서를 저장했습니다.");

  /** 공개 여부만 바꿔 바로 저장한다. 생성·수정 요청에는 order가 없다 */
  const toggleVisible = (project: Project) => {
    const { order: _, ...rest } = project;
    const next = { ...rest, visible: !project.visible };
    action.run(
      async () => {
        await updateProject(next);
        const swap = (list: Project[]) => list.map((p) => (p.id === project.id ? { ...p, visible: next.visible } : p));
        setItems(swap);
        setSaved((prev) => prev && swap(prev));
      },
      next.visible ? `"${project.title}"을(를) 공개 사이트에 다시 표시합니다.` : `"${project.title}"을(를) 공개 사이트에서 숨겼습니다.`,
    );
  };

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
          {items.length}개. 공개 사이트에 이 순서대로 보입니다. 드래그 앤 드롭하거나 ↑↓(Shift+클릭은 맨 위·맨 아래)로 옮긴 뒤 순서를 저장하세요.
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
            <li key={project.id} className={drag.dragging === index ? "row is-dragging" : "row"} {...drag.source(index)} {...drag.target(index)}>
              <span className="row__num">{String(index + 1).padStart(2, "0")}</span>
              <span className="row__main">
                <a className="row__title" href={`#/projects/${project.id}`}>
                  {project.title}
                </a>
                <span className="row__meta">
                  {project.id} · {formatPeriod(project.period)}
                  {project.featured && " · 대표"}
                  {!project.visible && " · 숨김"}
                </span>
              </span>
              <span className="cluster">
                <MoveButtons label={project.title} index={index} length={items.length} onMove={(by) => setItems((list) => move(list, index, by))} />
                <button
                  type="button"
                  className="chip"
                  aria-label={`${project.title} ${project.visible ? "숨기기" : "공개하기"}`}
                  disabled={action.busy || reordered}
                  onClick={() => toggleVisible(project)}
                >
                  {project.visible ? "숨기기" : "공개하기"}
                </button>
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
