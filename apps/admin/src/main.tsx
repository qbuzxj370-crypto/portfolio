import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// 디자인 토큰과 공통 클래스는 공개 사이트와 같은 파일을 쓴다 (DD-016)
import "../../web/app/styles/app.css";
import { App } from "./App";

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
