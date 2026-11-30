import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { z } from "zod";
// 디자인 토큰과 공통 클래스는 공개 사이트와 같은 파일을 쓴다 (DD-016)
import "../../web/app/styles/app.css";
import "./admin.css";
import { App } from "./App";

// 화면에서 하는 검증 오류를 한국어로 (서버 응답과 스키마에 직접 쓴 문장은 그대로)
z.config(z.locales.ko());
z.config({
  customError: (issue) => {
    if (issue.code === "too_small" && issue.origin === "string") return "비어 있습니다";
    if (issue.code === "too_big" && issue.origin === "string") return `${issue.maximum}자 이하로 쓰세요`;
    if (issue.code === "too_big" && issue.origin === "array") return `최대 ${issue.maximum}개입니다`;
    if (issue.code === "too_small" && issue.origin === "array") return `최소 ${issue.minimum}개입니다`;
    if (issue.code === "too_small" && issue.origin === "number") return `${issue.minimum} 이상이어야 합니다`;
    return undefined;
  },
});

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
