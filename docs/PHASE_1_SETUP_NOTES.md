# Phase 1 Setup Notes

## 현재 상태 (2026-11-29)

- Node.js 26.13.0, pnpm 12.19.0에서 `pnpm install`, `pnpm check`(typecheck + lint + test), `pnpm build` 통과
- 린터는 Biome (DD-011). 설정은 루트 `biome.json`. Tailwind 문법(`@theme` 등)을 읽도록 `css.parser.tailwindDirectives`를 켰다
- pnpm은 의존성의 설치 스크립트를 기본으로 막는다. 허용 목록은 `pnpm-workspace.yaml`의 `allowBuilds`(esbuild, workerd)
- React Router 타입 생성(`.react-router/types`)을 TypeScript가 찾도록 `apps/web/tsconfig.json`에 `rootDirs`를 둔다
- 패키지 안의 상대 경로 import는 `.ts` 확장자를 붙인다(`allowImportingTsExtensions`)

- Worker 로컬 실행 확인: `wrangler dev`에서 `/`가 `{"status":"ok"}`를 돌려준다 (2026-11-29)
- 웹 CI 워크플로 `.github/workflows/deploy-web.yml` 작성

## 남은 항목

- GitHub 원격 저장소 연결 후 CI 첫 실행 확인, Action을 SHA로 고정
- GitHub Pages 설정(배포 소스를 GitHub Actions로)

설치 중 막혔던 문제와 해결은 `docs/dev-log/2026-11-29-phase1-install.md`에 있다.
