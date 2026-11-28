import type { DiagramNode } from "@portfolio/shared";
import { Fragment } from "react";

/** 구조도: 노드 2~6개를 화살표로 잇는다. 강조 노드는 최대 하나 (DATA_MODEL 4.3) */
export function Diagram({ title, nodes }: { title: string; nodes: DiagramNode[] }) {
  return (
    <ol className="diagram cut" aria-label={`${title}의 구조: ${nodes.map((n) => n.label).join(" → ")}`}>
      {nodes.map((node, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: 노드 순서가 바뀌지 않는 고정 목록이고 같은 이름의 노드가 있을 수 있다
        <Fragment key={index}>
          {index > 0 && (
            <li className="diagram__arrow" aria-hidden="true">
              →
            </li>
          )}
          <li className={node.emphasis ? "diagram__node diagram__node--key" : "diagram__node"}>
            {node.label}
            {node.sub && <span className="diagram__sub">{node.sub}</span>}
          </li>
        </Fragment>
      ))}
    </ol>
  );
}
