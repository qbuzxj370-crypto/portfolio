# Scripts

여러 앱에 걸친 Node.js 스크립트. 의존성 없이 Node.js 26으로 바로 실행한다(TypeScript 그대로).

| 스크립트 | 명령 | 하는 일 |
|---|---|---|
| `check-artifacts.ts` | `pnpm check:artifacts [web\|admin\|worker]` | 빌드 산출물 검사: 프로젝트 페이지·`404.html`·`version.json`, 기본 경로 참조, 시크릿 형식, 섞이면 안 되는 파일 |
| `check-links.ts` | `pnpm check:links` | 콘텐츠 JSON의 외부 링크 점검. 404·410·연결 실패는 실패, 401·403·429·5xx는 경고 (`check-links.yml`) |
| `smoke-pages.ts` | `node scripts/smoke-pages.ts <주소> <커밋>` | 공개 사이트 스모크 테스트 (`deploy-web.yml`) |
| `smoke-worker.ts` | `node scripts/smoke-worker.ts <주소> <커밋>` | Worker 스모크 테스트: 배포 커밋, 보안 헤더, 비인증 차단, CORS (`deploy-worker.yml`) |
| `put-worker-secrets.ts` | `pnpm secrets:worker check\|info\|deploy\|worker\|github` | 운영 시크릿 등록. 값은 `apps/worker/.dev.vars`에서 이름으로만 읽고 출력하지 않는다 |

앱 하나에만 쓰는 스크립트(이미지 변환, 404 페이지 등)는 그 앱의 `scripts/`에 둔다.
