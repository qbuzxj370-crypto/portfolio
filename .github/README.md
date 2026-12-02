# GitHub Actions

- `workflows/ci.yml`: 모든 PR 검증(typecheck, lint, test, 빌드). `main` 브랜치 보호의 필수 상태 검사 `check`
- `workflows/deploy-web.yml`: `main` 푸시 시 빌드(콘텐츠·이미지 검증) 후 GitHub Pages 배포. 테스트는 다시 돌리지 않는다
- `dependabot.yml`: Action 업데이트 PR을 매주 연다. 워크플로의 Action은 커밋 SHA로 고정한다
- Worker 배포 워크플로는 Phase 11에서 추가한다

자세한 근거는 `docs/DEPLOYMENT.md` 5장.
