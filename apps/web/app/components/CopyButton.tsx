import { useState } from "react";
import { Icon } from "./Icon";

/**
 * 텍스트 복사 아이콘 버튼. mailto는 메일 앱이 없으면 아무 일도 일어나지 않아서 주소를 복사할 길을 함께 둔다.
 * 이름은 aria-label·title로 주고 복사 결과는 스크린 리더에도 알린다.
 */
export function CopyButton({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  const copy = () => {
    navigator.clipboard.writeText(text).then(
      () => setState("done"),
      () => setState("failed"),
    );
  };
  return (
    <span className="cluster">
      <button type="button" className="icon-btn" onClick={copy} aria-label={label} title={label}>
        <Icon name={state === "done" ? "check" : "copy"} />
      </button>
      <span className="t-caption t-muted" aria-live="polite">
        {state === "done" ? "복사했습니다" : state === "failed" ? "복사하지 못했습니다. 주소를 직접 선택해 주세요" : ""}
      </span>
    </span>
  );
}
