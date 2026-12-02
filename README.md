# Portfolio

개발자 포트폴리오 사이트와 그 콘텐츠를 브라우저에서 고치는 관리자 화면입니다. 데이터베이스 없이 이 Git 저장소의 JSON이 콘텐츠의 단일 진실 공급원이고 관리자 화면에서 저장하면 커밋이 생겨 자동으로 다시 배포됩니다.

- 공개 사이트: https://qbuzxj370-crypto.github.io/portfolio/
- 관리자 화면: https://portfolio-api.qbuzxj370.workers.dev/admin/ (등록된 GitHub 계정만 로그인)

## 구조

![구성요소 다이어그램](docs/architecture/component.drawio.svg)

| 구성요소 | 하는 일 | 실행 위치 |
|---|---|---|
| `apps/web` | 공개 사이트. 빌드할 때 콘텐츠 JSON을 검증해 정적 HTML을 만든다. 실행 중에는 API를 부르지 않는다 | GitHub Pages |
| `apps/admin` | 관리자 화면(React SPA). 프로젝트·옵션·내 정보·홈 섹션 편집 | Cloudflare Workers (동일 출처) |
| `apps/worker` | 관리자 API. GitHub 로그인, 세션, 저장소 읽기·쓰기 | Cloudflare Workers |
| `packages/shared` | 스키마(Zod)·검증·계산. 세 앱이 같은 규칙을 쓴다 | — |

배치, 로그인·저장 순서, 데이터 모델 다이어그램은 [`docs/architecture/`](docs/architecture/)에 있습니다(UML, draw.io로 편집).

## 설계에서 신경 쓴 것

| 주제 | 결정 | 근거 |
|---|---|---|
| 콘텐츠 저장 | DB 대신 저장소의 JSON. 쓰기는 Git Data API로 blob·tree·commit을 만들고 ref를 `force=false`로 옮긴다 | [DD-005](docs/DESIGN_DECISIONS.md) |
| 동시 수정 | 조건부 요청의 기준은 저장소 HEAD 하나(`ETag`/`If-Match`). 다르면 412, ref 경쟁이면 409. 화면은 입력을 지키고 자동으로 덮어쓰지 않는다 | [API_SPEC 11](docs/API_SPEC.md) |
| 인증 | GitHub OAuth(PKCE·state, 암호화한 OAuth 상태 쿠키), 허용 목록, 서명한 세션 쿠키, 세션 바인딩 CSRF 토큰. 저장소 접근은 GitHub App 설치 액세스 토큰(저장소 하나, contents 권한만) | [SECURITY](docs/SECURITY.md), DD-001~004 |
| 관리자 화면 위치 | Pages가 아니라 Worker와 동일 출처. 쿠키 `SameSite=Lax` 유지, CSP·`X-Frame-Options`를 직접 붙인다 | [DD-017](docs/DESIGN_DECISIONS.md) |
| 검증 | 같은 Zod 스키마를 관리자 화면은 저장 전에, Worker는 저장할 때, 빌드는 배포 전에 쓴다. 측정 결과는 측정 조건이 없으면 저장되지 않는다 | [DATA_MODEL](docs/DATA_MODEL.md), DD-018 |
| 화면 구성 | 홈 섹션의 종류는 코드, 순서·표시·내용은 데이터(관리자 화면). 자유 배치는 하지 않는다 | [DD-021](docs/DESIGN_DECISIONS.md) |
| 테스트 | 위험 기반 테스트: 위험마다 비용이 가장 낮은 계층에서 막는다. 위험과 테스트를 짝지은 추적성 매트릭스가 있다 | [DD-020](docs/DESIGN_DECISIONS.md), [TESTING 2.4](docs/TESTING.md) |
| 배포 | 배포 후 실제 주소가 이번 커밋을 내보내는지(`version.json`, `/api/health`) 확인한다 | [DEPLOYMENT](docs/DEPLOYMENT.md) |

결정과 채택하지 않은 대안은 [`docs/DESIGN_DECISIONS.md`](docs/DESIGN_DECISIONS.md)에 DD 번호로 남깁니다.

## 기술

| 영역 | 사용 |
|---|---|
| 공통 | TypeScript, pnpm 워크스페이스, Biome, Vitest |
| 공개 사이트 | React Router(정적 사이트 생성), Tailwind CSS 4, Sharp(이미지 변환), Pretendard 가변 글꼴 |
| 관리자 화면 | React, Vite |
| API | Cloudflare Workers, Wrangler, GitHub App(OAuth, REST, GraphQL, Git Data API) |
| 검증 | Zod |
| 테스트·배포 | Playwright + axe(공개 사이트 E2E·접근성), GitHub Actions, GitHub Pages |

정확한 버전은 각 `package.json`과 [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md)에 있습니다.

## 저장소 구조

```text
apps/
  web/        공개 사이트. 콘텐츠는 src/content/*.json, 이미지는 public/images/
  admin/      관리자 화면
  worker/     관리자 API (wrangler.jsonc: 최상위 = 로컬, env.production = 운영)
packages/
  shared/     스키마·검증·계산
scripts/      빌드 산출물 검사, 스모크 테스트, 운영 시크릿 등록
docs/         설계 문서, ADR, 다이어그램, 개발 기록(dev-log)
.github/      CI(모든 PR), 공개 사이트·Worker 배포 워크플로
```

## 로컬 개발

요구 환경: Node.js 26.13.0(`.nvmrc`), pnpm 12.19.0

```bash
corepack enable
pnpm install
```

| 명령 | 하는 일 |
|---|---|
| `pnpm dev:web` | 공개 사이트 개발 서버 |
| `pnpm dev:worker` | 관리자 API (http://localhost:8787) |
| `pnpm dev:admin` | 관리자 화면 (http://localhost:5174/admin/, `/api`는 Worker로 전달) |

관리자 화면과 API를 로컬에서 쓰려면 `apps/worker/.dev.vars`가 필요합니다.

- 변수 이름은 [`apps/worker/.dev.vars.example`](apps/worker/.dev.vars.example)에 있습니다. 값은 `.dev.vars`에만 두고 커밋하지 않습니다(`.gitignore`).
- **`GITHUB_BRANCH`를 `main`이 아닌 시험용 브랜치로 두세요.** `main`에 쓰면 실제 사이트가 다시 배포됩니다.
- OAuth 상태 쿠키가 로그인을 시작한 브라우저에만 있으므로 GitHub 로그인은 그 브라우저에서 끝나야 합니다.

## 검사

```bash
pnpm check                       # 타입 검사 + 린트 + 단위·통합 테스트 (모든 PR의 필수 상태 검사)
BASE_PATH=/portfolio pnpm build  # 공개 사이트 빌드 (Pages와 같은 기본 경로)
pnpm build:admin && pnpm build:worker
BASE_PATH=/portfolio pnpm check:artifacts   # 빌드 산출물: 기본 경로 참조, 시크릿, 404.html
BASE_PATH=/portfolio pnpm test:e2e          # 공개 사이트 E2E + axe (빌드 뒤)
```

## 배포

- `main`에 머지되면 바뀐 경로에 따라 공개 사이트(`deploy-web.yml`)와 Worker(`deploy-worker.yml`)가 각각 배포되고 배포 뒤 실제 주소를 확인합니다.
- 브랜치 보호로 PR의 CI(`check`)를 통과해야 머지할 수 있습니다. 관리자 화면이 `main`에 직접 쓰는 콘텐츠는 배포 빌드의 검증이 막습니다.
- 운영 시크릿은 Cloudflare Secrets에 있고 `scripts/put-worker-secrets.ts`가 `.dev.vars`에서 이름으로 읽어 등록합니다. 자세한 내용은 [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md)에 있습니다.

## 문서

| 문서 | 내용 |
|---|---|
| [ARCHITECTURE](docs/ARCHITECTURE.md) | 전체 구조, 책임, 통신 |
| [DATA_MODEL](docs/DATA_MODEL.md) | 콘텐츠 JSON 구조와 규칙 |
| [API_SPEC](docs/API_SPEC.md) | 관리자 API |
| [SECURITY](docs/SECURITY.md) | 인증·세션·CSRF·헤더·시크릿 |
| [TESTING](docs/TESTING.md) | 테스트 전략과 위험-테스트 추적성 매트릭스 |
| [DEPLOYMENT](docs/DEPLOYMENT.md) | 배포·시크릿·복구 |
| [DEVELOPMENT](docs/DEVELOPMENT.md) | 개발 규칙(스타일, 콘텐츠, 접근성) |
| [DESIGN_DECISIONS](docs/DESIGN_DECISIONS.md) | ADR (DD-001~) |
| [IMPLEMENTATION_PLAN](docs/IMPLEMENTATION_PLAN.md) | 단계별 계획과 진행 메모 |
| [architecture/](docs/architecture/) | UML 다이어그램 (draw.io) |
| [dev-log/](docs/dev-log/) | 막혔던 문제(증상 → 원인 → 해결 → 재발 방지), 단계별 회고, 측정 기록 |
