# GitHub Actions

| 파일 | 실행 시점 | 하는 일 |
|---|---|---|
| `ci.yml` | 모든 PR | `typecheck-lint-unit`(typecheck, lint, test)과 `build-e2e`(빌드, 산출물 검사, E2E)를 병렬로 돌리고 `check`가 둘의 결과를 모은다. `main` 브랜치 보호의 필수 상태 검사는 `check` |
| `deploy-web.yml` | `main` 푸시 중 공개 사이트 관련 경로 변경 | 빌드(콘텐츠·이미지 검증), 산출물 검사, GitHub Pages 배포, 스모크 테스트(`version.json` 커밋 비교) |
| `deploy-worker.yml` | `main` 푸시 중 Worker·관리자 화면 관련 경로 변경 | 관리자 화면 빌드, 산출물 검사, `wrangler deploy --env production`, 스모크 테스트(`/api/health` 커밋 비교) |
| `check-links.yml` | `main` 푸시 중 콘텐츠 변경, 매주 월요일, 수동 | 콘텐츠의 외부 링크 점검(`pnpm check:links`). 외부 사이트 사정으로 흔들려 PR 필수 검사에는 넣지 않는다 |
| `update-pr-branches.yml` | `main` 푸시 | `main`보다 뒤처진 열린 PR 브랜치에 최신 `main`을 병합한다. 충돌하는 PR은 건너뛴다. Secret `PR_UPDATE_TOKEN` 필요 |
| `../dependabot.yml` | 매주 | Action 업데이트 PR을 연다 |

- 배포 워크플로는 테스트를 다시 돌리지 않는다. PR의 `check`를 통과해야 `main`에 들어오기 때문이다.
- Action은 태그가 아니라 커밋 SHA로 고정한다.
- `build-e2e`의 Playwright 이미지 태그는 `@playwright/test` 버전과 함께 올린다.
- 이 파일을 `.github/README.md`에 두면 GitHub 저장소 첫 화면에 루트 README 대신 보이므로 여기에 둔다.

자세한 근거는 `docs/DEPLOYMENT.md` 5장.
