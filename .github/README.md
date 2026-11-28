# GitHub Actions

- `workflows/deploy-web.yml`: 웹 검증(typecheck, lint, test)과 빌드. `main`에 들어오면 GitHub Pages로 배포 (DEPLOYMENT.md 5.3)
- Worker 배포 워크플로(`deploy-worker.yml`)는 Cloudflare Secrets를 준비하는 Phase 11에서 추가한다
