# Deployment & Operations

## 1. 문서 목적

본 문서는 포트폴리오 사이트의 빌드, 배포, 환경 설정, 시크릿 관리 및 운영 절차를 정의한다.

### 설계 목표

- GitHub Pages를 통한 정적 사이트 배포
- Cloudflare Workers를 통한 관리자 API 배포
- GitHub Actions 기반 CI/CD 자동화
- 개발·검증·운영 환경 분리
- 시크릿과 공개 설정값 분리
- 배포 실패 시 이전 정상 버전으로 복구
- 장기적인 무료 운영 가능성 확보

## 2. 배포 아키텍처

### 2.1 전체 구조

실제 배포 구성은 `docs/architecture/deployment.drawio.svg`(UML 배치 다이어그램)와 2.3을 따른다. 아래 그림은 처음 설계한 흐름이고 주소는 예시다(사용자 도메인은 쓰지 않는다).

```text
                    GitHub Repository
                           |
                    Push / Pull Request
                           |
                     GitHub Actions
                           |
             +-------------+-------------+
             |                           |
        Web Pipeline                Worker Pipeline
             |                           |
       Install Dependencies        Install Dependencies
             |                           |
       Type Check                  Type Check
             |                           |
       Content Validation          Worker Tests
             |                           |
       Image Processing            Wrangler Deploy
             |                           |
       Static Build                Cloudflare Workers
             |                           |
       Pages Artifact Upload       api.example.com
             |
       GitHub Pages Deploy
             |
       portfolio.example.com
```

### 2.2 서비스 역할

| 서비스 | 역할 | 배포 대상 |
|---|---|---|
| GitHub Repository | 소스 코드 및 콘텐츠 관리 | - |
| GitHub Actions | CI/CD 실행 | - |
| GitHub Pages | 정적 사이트 호스팅 | Web |
| Cloudflare Workers | 관리자 인증 및 API | Worker |
| GitHub App | 저장소 접근 권한 제공 | Worker에서 사용 |
| Cloudflare Secrets | Worker 시크릿 저장 | Worker |

### 2.3 도메인 구성

**실제 구성 (2026-12-01, Phase 11).** 도메인을 사지 않고 기본 주소를 쓴다. 관리자 화면과 API는 Worker 한 출처다(DD-017).

| 용도 | 주소 |
|---|---|
| 공개 사이트 (GitHub Pages) | `https://qbuzxj370-crypto.github.io/portfolio/` |
| 관리자 화면 + API (Cloudflare Workers, `portfolio-api`) | `https://portfolio-api.qbuzxj370.workers.dev` (`/admin/`, `/api/*`) |

공개 사이트는 API를 부르지 않으므로 두 출처가 달라도 쿠키·CORS 제약이 없다. 아래는 처음 설계한 사용자 도메인 구성이다(채택하지 않음).

권장 구성:

```text
portfolio.example.com
    └── GitHub Pages

api.example.com
    └── Cloudflare Workers
```

두 주소는 동일한 등록 가능 도메인 아래의 하위 도메인으로 구성한다.

이 구조는 서로 다른 기본 도메인에서 발생할 수 있는 브라우저의 교차 사이트 쿠키 제약을 피하는 데 유리하다.

세션 쿠키는 API 호스트에서 발급하며 다음 속성을 적용한다.

```http
Set-Cookie: __Host-admin_session=...;
  Path=/;
  Secure;
  HttpOnly;
  SameSite=Lax
```

쿠키에 `Domain` 속성을 지정하지 않는다.

(처음 설계) 프론트엔드 API 요청에는 `credentials: "include"`를 사용하고 Worker의 CORS 정책은 포트폴리오 Origin 하나만 허용한다.

**실제 (DD-017).** 관리자 화면과 API가 Worker 한 출처라 교차 출처 요청이 없다. 요청은 동일 출처 `/api/*`이고 쿠키는 기본(`same-origin`)으로 실린다. 공개 사이트는 API를 부르지 않는다. `FRONTEND_ORIGIN`(허용 출처)은 운영에서 Worker 자신의 출처다.

## 3. 버전 정책

### 3.1 기본 원칙

사용 라이브러리 및 실행 환경은 다음 기준을 적용한다.

1. Node.js: Active LTS 또는 Maintenance LTS
2. 패키지: 최신 GA 안정 버전
3. Cloudflare Workers 런타임: 정식 지원 기능
4. GitHub Actions: 공식적으로 유지 관리되는 안정 버전
5. 프리뷰·베타·RC 버전은 사용하지 않음
6. 의존성 버전은 Lockfile로 고정

### 3.2 기준 버전

2026-11-10 기준 Node.js 릴리스 상태:

| 버전 | 상태 | 정책 |
|---|---|---|
| Node.js 26 | Active LTS | 권장 |
| Node.js 24 | Maintenance LTS | 사용 가능 |
| Node.js 22 | Maintenance LTS | 기존 환경 호환 시 사용 |
| Node.js 27 | Alpha | 사용 금지 |

신규 프로젝트는 Node.js 26 LTS를 기준으로 한다.

Node.js 공식 릴리스 정책에서 운영 환경에는 Active LTS 또는 Maintenance LTS 사용을 권장한다.

### 3.3 버전 고정

프로젝트 루트의 `.nvmrc`:

```text
26.13.0
```

`package.json`:

```json
{
  "engines": {
    "node": ">=26.13.0 <27"
  },
  "packageManager": "pnpm@실제설치버전"
}
```

`packageManager`에는 실제 설치한 pnpm 버전을 기록한다.

`latest`를 사용하지 않는다.

CI에서도 `.nvmrc`를 기준으로 Node.js 버전을 설정한다.

### 3.4 의존성 업데이트 정책

- `pnpm-lock.yaml`을 Git에 포함한다.
- CI에서는 `pnpm install --frozen-lockfile` 사용
- 일반 업데이트는 별도 브랜치에서 수행
- 업데이트 후 typecheck, test, build 실행
- 메이저 업데이트는 변경 사항을 검토한 뒤 적용
- 보안 취약점이 발견되면 우선순위를 높여 업데이트

## 4. 환경 분리

### 4.1 환경 종류

| 환경 | 목적 | 배포 위치 |
|---|---|---|
| Local | 개발 및 디버깅 | localhost |
| Preview | 변경 사항 검증 | PR 빌드 및 Worker Preview |
| Production | 실제 서비스 | GitHub Pages 및 Workers |

MVP에서는 별도의 Preview 사이트를 상시 운영하지 않는다.

Pull Request에서 빌드 및 테스트를 수행하고, 필요할 때만 Preview 배포를 사용한다.

### 4.2 Local 환경

Web:

```text
http://localhost:5173
```

Worker:

```text
http://localhost:8787
```

Admin (DD-017):

```text
http://localhost:5174/admin/
```

관리자 개발 서버(`pnpm dev:admin`)는 `/api`를 로컬 Worker(8787)로 넘긴다. 화면과 API가 동일 출처처럼 동작하므로 로컬에서도 `FRONTEND_ORIGIN`은 `http://localhost:5174`다. 로그인은 `pnpm dev:worker`와 `pnpm dev:admin`을 함께 띄우고, GitHub에 로그인된 **같은 브라우저**에서 `http://localhost:5174/admin/`을 연다. 운영에서는 Worker가 `apps/admin/dist`를 정적 에셋으로 내보낸다.

공개 사이트와 관리자 화면에는 API 주소 같은 빌드 환경 변수가 없다(관리자 화면은 동일 출처 `/api`를 부른다). 공개 사이트 빌드는 기본 경로 `BASE_PATH`만 받는다(8.2).

Worker 시크릿은 `apps/worker/.dev.vars`에서 관리한다. 변수 이름 목록은 `apps/worker/.dev.vars.example`이 기준이다(로컬 쓰기 시험 브랜치 `GITHUB_BRANCH`, 운영 전용 `PROD_*`, 배포용 `CLOUDFLARE_*` 포함).

`.dev.vars`는 Git에 커밋하지 않는다.

`.gitignore`:

```gitignore
.env
.env.*
!.env.example

.dev.vars
.dev.vars.*
```

공개 설정값은 `.env.example`에 변수 이름만 기록한다.

실제 시크릿은 포함하지 않는다.

### 4.3 Preview 환경

Preview는 운영 환경과 분리된 설정을 사용한다.

- 별도 GitHub App 또는 제한된 테스트용 인증 설정
- 별도 Worker 이름
- 별도 Cloudflare Secrets
- 운영 저장소에 대한 쓰기 권한 금지
- 테스트용 저장소 사용 권장

운영용 GitHub App Private Key와 Session Secret을 Preview에 재사용하지 않는다.

### 4.4 Production 환경

운영 환경에서는 다음 주소를 사용한다 (2.3).

```text
https://qbuzxj370-crypto.github.io/portfolio/            공개 사이트
https://portfolio-api.qbuzxj370.workers.dev/admin/       관리자 화면 (/api/*는 관리자 API)
```

운영 Worker에는 Cloudflare Secrets를 설정한다(7.2). 공개 사이트 빌드에는 시크릿도 API 주소도 넘기지 않는다.

## 5. GitHub Actions CI

### 5.1 실행 조건

다음 상황에서 CI를 실행한다.

| 이벤트 | 워크플로 | 실행 작업 |
|---|---|---|
| Pull Request (모든 경로) | `ci.yml` | 병렬 잡 `typecheck-lint-unit`(typecheck, lint, test)과 `build-e2e`(웹(기본 경로)·관리자·Worker 빌드, 제출용 PDF 출력, 빌드 산출물 검사, 공개 사이트 E2E·axe; Playwright 이미지). `check`가 둘을 모은다 |
| main Push (웹·콘텐츠 경로) | `deploy-web.yml` | 빌드(콘텐츠·이미지 검증 포함), 제출용 PDF 출력(DD-024), 빌드 산출물 검사 후 Pages 배포, 스모크 테스트 |
| 수동 실행 | 둘 다 가능 | 위와 같음 |

CI(검증)와 CD(배포)를 나눈다 (2026-11-29). 배포 전에 typecheck·lint·test를 다시 돌리지 않는다.

- 코드는 PR에서만 `main`에 들어온다. `main` 브랜치 보호 규칙으로 "CI `check` 통과"와 "최신 `main` 기준"을 필수로 해 PR 검증 결과와 머지 결과를 같게 만든다.
- 관리자 화면이 Worker를 통해 `main`에 직접 커밋하는 콘텐츠는 PR을 거치지 않는다. 이 경우 배포 빌드의 콘텐츠·이미지 검증이 마지막 방어선이며, 빌드가 실패하면 배포하지 않고 사이트는 이전 버전으로 남는다. 브랜치 보호 규칙에서 GitHub App을 예외(bypass)로 둔다.

### 5.2 CI 작업

Web Pipeline:

1. Repository Checkout
2. Node.js 설치
3. pnpm 설치
4. 의존성 설치
5. TypeScript 검사
6. Biome 린트 검사
7. 테스트
8. 콘텐츠 JSON 검증
9. 이미지 파생 파일 생성
10. 정적 빌드

Worker Pipeline:

1. Repository Checkout
2. Node.js 설치
3. pnpm 설치
4. 의존성 설치
5. TypeScript 검사
6. Worker 테스트
7. Wrangler 설정 검증
8. 배포

### 5.3 Web CI Workflow

파일:

```text
.github/workflows/deploy-web.yml
```

예시:

```yaml
name: Deploy Web

on:
  pull_request:
    paths:
      - "apps/web/**"
      - "packages/shared/**"
      - "scripts/**"
      - "pnpm-lock.yaml"
      - "package.json"
      - "pnpm-workspace.yaml"
      - ".github/workflows/deploy-web.yml"

  push:
    branches:
      - main
    paths:
      - "apps/web/**"
      - "packages/shared/**"
      - "scripts/**"
      - "pnpm-lock.yaml"
      - "package.json"
      - "pnpm-workspace.yaml"
      - ".github/workflows/deploy-web.yml"

  workflow_dispatch:

permissions:
  contents: read

concurrency:
  group: web-${{ github.ref }}
  cancel-in-progress: true

jobs:
  build:
    runs-on: ubuntu-latest

    steps:
      - name: Checkout
        uses: actions/checkout@v6

      - name: Setup Node.js
        uses: actions/setup-node@v7
        with:
          node-version-file: ".nvmrc"

      - name: Setup pnpm
        uses: pnpm/action-setup@v4
        with:
          run_install: false

      - name: Install dependencies
        run: pnpm install --frozen-lockfile

      - name: Type Check
        run: pnpm typecheck

      - name: Lint
        run: pnpm lint

      - name: Test
        run: pnpm test

      - name: Validate Content
        run: pnpm validate:content

      - name: Generate Images
        run: pnpm generate:images

      - name: Build Web
        run: pnpm --filter @portfolio/web build

      - name: Configure GitHub Pages
        if: github.event_name != 'pull_request'
        uses: actions/configure-pages@v5

      - name: Upload Pages Artifact
        if: github.event_name != 'pull_request'
        uses: actions/upload-pages-artifact@v4
        with:
          path: apps/web/build/client

  deploy:
    if: github.event_name != 'pull_request'

    needs: build

    runs-on: ubuntu-latest

    permissions:
      contents: read
      pages: write
      id-token: write

    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}

    steps:
      - name: Deploy to GitHub Pages
        id: deployment
        uses: actions/deploy-pages@v4
```

실제 구현 시 각 Action은 검증된 전체 Commit SHA로 고정하는 것을 권장한다.

위 예시는 가독성을 위한 버전 태그 표기이며, 보안 강화를 위해 SHA 고정으로 변경한다.

실제 구현(`.github/workflows/deploy-web.yml`, 2026-11-29)은 위 예시와 다음이 다르다.

- 콘텐츠 검증 단계를 따로 두지 않는다. 콘텐츠 JSON 검증은 빌드(프리렌더) 중 `loadContent()`에서 일어나고, 실패하면 빌드가 멈춘다.
- 이미지 단계를 따로 두지 않는다. `pnpm build`가 `scripts/images.ts`(검증 + 파생 이미지)를 먼저 실행한다.
- pnpm을 Node.js보다 먼저 설치해 `setup-node`의 pnpm 캐시를 쓴다.
- Action은 전체 커밋 SHA로 고정했다(2026-11-29). 태그(`@v6`)는 저장소 주인이 다른 커밋으로 옮길 수 있어, Action 저장소가 침해되면 악성 코드가 그대로 실행된다. SHA 뒤에 `# v6.1.0`처럼 버전을 주석으로 단다.
- 업데이트는 `.github/dependabot.yml`이 매주 확인해, 새 버전의 SHA와 버전 주석을 함께 바꾸는 PR을 연다. 그 PR도 CI를 통과해야 머지한다.
- (2026-12-01, DD-020) 빌드 뒤 `pnpm check:artifacts web`이 기본 경로 참조와 시크릿을 검사하고, 실패하면 올리지 않는다.
- 빌드가 `version.json`(`{"commit": GITHUB_SHA}`)을 쓴다. 배포 뒤 `scripts/smoke-pages.ts`가 실제 주소의 `version.json`이 이 배포의 커밋이 될 때까지(15초 간격, 최대 20번) 기다린 뒤, 첫 화면·CSS·JS·프로젝트 상세가 200인지 본다. Pages는 CDN 캐시(`max-age=600`)가 있어 한 번만 확인하면 예전 버전을 성공으로 볼 수 있다. 판정 기준은 커밋 비교이고 캐시를 피하는 쿼리는 보조다.

산출물 경로 `apps/web/build/client`는 React Router Framework Mode의 기본 출력 위치이며, 첫 빌드에서 실제 경로를 확인한다.

### 5.4 GitHub Pages 설정

Repository Settings:

```text
Settings
  → Pages
  → Build and deployment
  → Source
  → GitHub Actions
```

배포 환경:

```text
github-pages
```

배포 권한은 기본 브랜치에서만 허용하도록 설정한다.

Pull Request에서는 Pages 배포를 실행하지 않는다.

### 5.4 PR 브랜치 최신화

`main` 보호 규칙이 최신 `main` 기준을 요구하므로 PR 하나가 병합되면 다른 PR은 뒤처진다. `update-pr-branches.yml`이 `main` 푸시마다 뒤처진 열린 PR에 최신 `main`을 병합한다(GitHub의 Update branch와 같은 동작). 충돌하는 PR은 건너뛰고 경고만 남긴다. PR 병합은 하지 않는다.

- 갱신은 GitHub Secret `PR_UPDATE_TOKEN`(fine-grained PAT)으로 한다. `GITHUB_TOKEN`으로 갱신한 push는 워크플로를 실행하지 않아 필수 상태 검사 `check`가 채워지지 않는다.
- 토큰 권한은 이 저장소 하나에 Contents·Pull requests·Workflows 쓰기만 준다. Workflows는 `main`에서 바뀐 워크플로 파일을 PR 브랜치에 병합할 때 필요하다. 토큰은 로컬(`.dev.vars`)에 두지 않고 GitHub 저장소 Settings → Secrets and variables → Actions에서 직접 등록·교체한다. 만료일이 오면 새로 만들어 같은 이름으로 바꾼다. 현재 토큰은 2027-12-03에 만료된다.
- 워크플로는 저장소 코드를 내려받지 않고 GitHub API만 부른다. 수동 실행도 `main`에서 고른 실행만 돈다.

### 5.5 외부 링크 점검

`check-links.yml`이 콘텐츠의 외부 링크를 연다(`scripts/check-links.ts`). `main`에 콘텐츠가 바뀌어 푸시될 때, 매주 월요일, 수동 실행으로 돈다. 외부 사이트의 봇 차단·일시 장애로 결과가 흔들리므로 PR 필수 검사(`check`)에는 넣지 않는다. 실패하면 GitHub의 워크플로 실패 알림으로 안다.

## 6. Cloudflare Workers 배포

### 6.1 배포 방식

**실제 구현 (2026-12-01, Phase 11)**

- `wrangler.jsonc`의 최상위 설정은 로컬 개발용(`portfolio-api-local`), 운영은 `env.production`(`portfolio-api`)이다. 운영 vars는 `FRONTEND_ORIGIN`(= Worker 자신의 출처), 저장소, `GITHUB_BRANCH=main`.
- Cloudflare 인증은 `wrangler login`을 쓰지 않는다. 권한을 좁힌 API 토큰(Workers Scripts 편집, Account Settings 읽기) 하나로 로컬과 Actions가 같게 인증한다. 토큰은 `.dev.vars`의 `CLOUDFLARE_API_TOKEN`, GitHub Secret `CLOUDFLARE_API_TOKEN`에 있고 만료일이 오면 새로 만들어 둘 다 바꾼다.
- 평소 배포: main에 Worker·관리자 화면·shared·다이어그램이 바뀌면 `deploy-worker.yml`이 관리자 빌드 → 산출물 검사 → `wrangler deploy --env production --var COMMIT_SHA:<커밋>` → `scripts/smoke-worker.ts`(배포 커밋, 관리자 보안 헤더, 비인증 차단, CORS) 순서로 돈다.
- 업체 메모용 KV 네임스페이스(`portfolio-notes`)는 대시보드에서 만들고 ID를 `wrangler.jsonc`의 `env.production.kv_namespaces`에 적는다. ID는 비밀값이 아니다. 로컬(`wrangler dev`)은 모의 저장소를 쓴다.
- 첫 배포·비상 배포: `node scripts/put-worker-secrets.ts deploy` (로컬, `.dev.vars`의 토큰 사용).
- 롤백: Cloudflare 대시보드 Workers → `portfolio-api` → Deployments에서 이전 버전으로 롤백하거나, 이전 커밋을 main에 되돌리는 PR을 머지해 다시 배포한다.

아래는 처음 설계한 예시다.

Cloudflare Worker는 Wrangler CLI를 이용해 배포한다.

배포 명령:

```bash
pnpm --filter @portfolio/worker exec wrangler deploy
```

GitHub Actions에서는 Cloudflare API Token과 Account ID를 사용한다.

### 6.2 Worker Workflow

파일:

```text
.github/workflows/deploy-worker.yml
```

예시:

```yaml
name: Deploy Worker

on:
  pull_request:
    paths:
      - "apps/worker/**"
      - "packages/shared/**"
      - "pnpm-lock.yaml"
      - "package.json"
      - "pnpm-workspace.yaml"
      - ".github/workflows/deploy-worker.yml"

  push:
    branches:
      - main
    paths:
      - "apps/worker/**"
      - "packages/shared/**"
      - "pnpm-lock.yaml"
      - "package.json"
      - "pnpm-workspace.yaml"
      - ".github/workflows/deploy-worker.yml"

  workflow_dispatch:

permissions:
  contents: read

concurrency:
  group: worker-${{ github.ref }}
  cancel-in-progress: true

jobs:
  deploy:
    runs-on: ubuntu-latest

    steps:
      - name: Checkout
        uses: actions/checkout@v6

      - name: Setup Node.js
        uses: actions/setup-node@v7
        with:
          node-version-file: ".nvmrc"

      - name: Setup pnpm
        uses: pnpm/action-setup@v4
        with:
          run_install: false

      - name: Install dependencies
        run: pnpm install --frozen-lockfile

      - name: Type Check
        run: pnpm typecheck

      - name: Test
        run: pnpm --filter @portfolio/worker test

      - name: Deploy
        if: github.event_name != 'pull_request'
        working-directory: apps/worker
        run: pnpm exec wrangler deploy
        env:
          CLOUDFLARE_API_TOKEN: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          CLOUDFLARE_ACCOUNT_ID: ${{ vars.CLOUDFLARE_ACCOUNT_ID }}
```

Pull Request에서는 Type Check와 Test까지만 실행하고 배포 단계는 건너뛴다.

Cloudflare API Token은 GitHub Repository Secrets에 저장한다.

API Token은 Worker 편집에 필요한 최소 권한만 부여한다.

### 6.3 배포 순서

운영 배포는 다음 순서로 진행한다.

1. Worker 배포
2. Worker 상태 및 인증 API 확인
3. Web 정적 빌드
4. GitHub Pages 배포
5. 공개 사이트와 API 연동 확인

Worker API 계약이 호환되지 않는 변경이라면 두 배포를 별도로 조정한다.

## 7. Secrets 및 환경 변수

### 7.1 저장 위치

| 값 | 저장 위치 | 비밀 여부 |
|---|---|---|
| CLOUDFLARE_API_TOKEN | GitHub Actions Secrets | 비밀 |
| CLOUDFLARE_ACCOUNT_ID | GitHub Actions Variables | 공개 식별자 |
| PR_UPDATE_TOKEN | GitHub Actions Secrets (GitHub 화면에서만 등록, 로컬에 두지 않음) | 비밀 (fine-grained PAT. 이 저장소의 Contents·Pull requests·Workflows 쓰기만) |
| GITHUB_CLIENT_ID | Worker 설정 | 공개 식별자 |
| GITHUB_CLIENT_SECRET | Cloudflare Secrets | 비밀 |
| GITHUB_APP_ID | Worker 설정 | 공개 식별자 |
| GITHUB_APP_PRIVATE_KEY | Cloudflare Secrets | 비밀 |
| GITHUB_INSTALLATION_ID | Worker 설정 | 식별자 |
| ADMIN_USER_IDS | Worker 설정 | 식별자 (쉼표로 구분한 관리자 GitHub User ID) |
| SESSION_SECRET | Cloudflare Secrets | 비밀 |
| OAUTH_TX_ENCRYPTION_KEY | Cloudflare Secrets | 비밀 |
| CSRF_SECRET | Cloudflare Secrets | 비밀 |

### 7.2 Cloudflare Secrets 등록

**실제 구현 (2026-12-01).** 시크릿은 `apps/worker/.dev.vars`에서 **변수명으로만** 읽어 표준 입력으로 넘긴다. 명령줄에 값을 쓰거나, 대화형 입력 창에 넣거나, 화면에 출력하지 않는다 (docs/dev-log/2026-12-01-private-key-exposed-in-session.md).

```bash
node scripts/put-worker-secrets.ts check    # 형식만 검사 (PKCS#8 키, 32바이트 키, 운영·로컬 값이 다름)
node scripts/put-worker-secrets.ts worker   # wrangler secret bulk --env production (stdin)
node scripts/put-worker-secrets.ts github   # GitHub Secret CLOUDFLARE_API_TOKEN, Variable CLOUDFLARE_ACCOUNT_ID (stdin)
```

서명·암호화 키(`SESSION_SECRET`, `OAUTH_TX_ENCRYPTION_KEY`, `CSRF_SECRET`)는 운영 전용 값(`.dev.vars`의 `PROD_*`)을 쓴다. 로컬 `.dev.vars`가 새어도 운영 세션은 위조할 수 없다. GitHub App 값(ID, Client Secret, 개인 키)은 같은 App이라 로컬과 같다. 변수명 목록은 `apps/worker/.dev.vars.example`.

아래는 처음 설계한 예시다.

```bash
pnpm --filter @portfolio/worker exec wrangler secret put GITHUB_CLIENT_SECRET

pnpm --filter @portfolio/worker exec wrangler secret put GITHUB_APP_PRIVATE_KEY

pnpm --filter @portfolio/worker exec wrangler secret put SESSION_SECRET

pnpm --filter @portfolio/worker exec wrangler secret put OAUTH_TX_ENCRYPTION_KEY

pnpm --filter @portfolio/worker exec wrangler secret put CSRF_SECRET
```

Secrets는 Cloudflare Worker에 저장한다.

GitHub Actions에서 Worker의 시크릿을 직접 읽거나 프론트엔드 빌드에 전달하지 않는다.

### 7.3 환경 변수와 Secrets 구분

`vars`는 비밀이 아닌 설정값에 사용한다.

실제 운영 설정 (`wrangler.jsonc`의 `env.production`):

```json
{
  "name": "portfolio-api",
  "vars": {
    "FRONTEND_ORIGIN": "https://portfolio-api.qbuzxj370.workers.dev",
    "GITHUB_OWNER": "qbuzxj370-crypto",
    "GITHUB_REPOSITORY": "portfolio",
    "GITHUB_BRANCH": "main"
  }
}
```

GitHub App ID·Client ID·설치 ID·`ADMIN_USER_IDS`는 비밀은 아니지만 `.dev.vars`와 같은 곳에서 관리하려고 Secrets로 등록한다(7.2). 배포한 커밋 `COMMIT_SHA`는 배포 워크플로가 `--var`로 넣는다.

비밀번호, Private Key, 토큰, 세션 서명 키는 `vars`에 저장하지 않는다.

`GITHUB_OWNER`, `GITHUB_REPOSITORY`, `GITHUB_BRANCH`는 관리자 API가 콘텐츠를 읽고 쓰는 저장소다. `wrangler.jsonc`의 기본값은 운영 저장소의 `main`이다. 로컬에서 쓰기를 시험할 때는 `.dev.vars`에 `GITHUB_BRANCH=…`로 운영이 아닌 브랜치를 지정한다(`.dev.vars`가 `vars`를 덮어쓴다). `main`에 쓰면 실제 사이트가 다시 배포된다.

`FRONTEND_ORIGIN`은 쉼표로 여러 개를 적을 수 있다(로컬은 관리자 개발 서버 `http://localhost:5174`, 운영은 Worker 자신의 출처). 각 값은 정확한 origin이어야 하며(경로·끝 슬래시·와일드카드 금지), 잘못되면 Worker가 요청을 처리하지 않고 실패한다.

### 7.4 환경별 Secrets

Cloudflare Wrangler 환경을 사용하는 경우 환경별 Secrets는 상속되지 않는다.

따라서 Preview와 Production에 필요한 Secrets를 각각 등록한다.

운영 환경의 시크릿을 Preview 환경에서 참조하지 않는다.

## 8. 정적 사이트 빌드

### 8.1 빌드 결과

React Router 사전 렌더링 빌드 결과:

```text
apps/web/build/client/
├── index.html
├── projects/
├── about/
├── admin/
├── assets/
├── images/
└── ...
```

GitHub Pages에는 `build/client/`만 배포한다.

소스 코드와 개발용 파일은 배포 산출물에 포함하지 않는다.

### 8.2 Base Path

사용자 지정 도메인을 사용하는 경우:

```ts
export default defineConfig({
  base: "/"
});
```

기본 GitHub Pages 프로젝트 경로를 사용하는 경우에는 저장소 경로에 맞는 base 설정이 필요하다.

운영 환경은 사용자 지정 도메인 없이 기본 주소 `https://qbuzxj370-crypto.github.io/portfolio/`를 쓴다 (DD-008 변경, 2026-11-29). 구현:

- `apps/web/base-path.ts`가 환경 변수 `BASE_PATH`를 `/portfolio/` 형태로 맞춘다. 없으면 `/`(로컬 개발, CI).
- Vite `base`와 React Router `basename`이 같은 값을 쓴다.
- 배포 워크플로는 `configure-pages`를 빌드보다 먼저 실행해 그 `base_path` 출력을 `BASE_PATH`로 넘긴다. 저장소 이름이 바뀌어도 코드를 고칠 필요가 없다.
- 콘텐츠의 이미지 경로(`/images/...`)는 사이트 루트 기준으로 저장하고, 화면(`ProjectImage`)이 출력할 때 기준 경로를 붙인다.
- React Router는 `basename`이 있으면 프리렌더 HTML을 `build/client/<basename>/`에 쓴다. Pages는 `build/client`를 `<basename>/`에 올리므로, 빌드 뒤 `scripts/flatten-base.ts`가 HTML을 `build/client`로 옮긴다.
- 로컬에서 기본 경로 빌드를 시험할 때 Git Bash는 `/portfolio`를 Windows 경로로 바꾸므로 `MSYS_NO_PATHCONV=1`을 붙이거나 PowerShell에서 실행한다.

### 8.3 라우팅

React Router의 BrowserRouter를 사용할 경우 정적 호스팅에서 하위 페이지 경로 직접 접근 문제가 발생할 수 있다.

예:

```text
/projects/plotter
```

사용자가 해당 URL을 직접 입력하거나 새로고침하면 서버가 해당 경로의 파일을 찾으려 한다.

GitHub Pages는 일반적인 SPA 서버의 fallback 설정을 제공하지 않는다.

따라서 다음 중 하나를 적용해야 한다.

1. 정적 사이트 생성으로 실제 HTML 파일 생성
2. HashRouter 사용
3. 404.html 기반 SPA fallback 구성

본 프로젝트는 검색 엔진 색인과 직접 접근을 고려해 공개 페이지에 정적 사이트 생성을 사용하고, 관리자 화면은 `/admin/` 단일 진입점과 Fragment 라우팅을 사용한다 (DD-009).

**없는 주소 (2026-12-02).** GitHub Pages는 없는 주소에 사이트 루트의 `404.html`을 상태 404로 내보낸다. 빌드가 `/404`를 사전 렌더링하고 `scripts/not-found.ts`가 `404.html`로 옮긴다. 이 파일은 SPA fallback이 아니라 안내 페이지라 **스크립트를 빼고 HTML·CSS만** 둔다. 스크립트가 남으면 React Router가 `/projects/없는ID/` 같은 주소를 상세 라우트로 잡아 데이터를 불러오다 깨진다. 링크는 보통 `<a>`라 스크립트 없이 동작한다. 검색에 걸리지 않게 `noindex`.

## 9. 이미지 처리

### 9.1 빌드 과정

이미지 원본은 Repository의 `apps/web/public/images/projects/`에 저장한다. 관리자 업로드는 Worker `POST /api/images`가 처리하고, Worker는 원본을 Git Data API Commit으로 저장한다.

이미지 업로드 Commit과 프로젝트 JSON 변경 Commit은 별도다. 각 Commit은 GitHub Actions를 실행할 수 있으며, 공개 페이지의 최종 콘텐츠 반영은 빌드 및 Pages 배포가 성공한 뒤에 완료된다.

이미지 원본을 기준으로 GitHub Actions의 Node.js 환경에서 Sharp를 실행한다.

```text
Original Image
      |
      v
     Sharp
      |
      +---- 480px
      |
      +---- 960px
      |
      +---- Original
```

### 9.2 이미지 검증

업로드 시 Worker에서 파일 크기, MIME Type 및 실제 파일 시그니처를 검증한다. 실제 이미지 디코딩은 GitHub Actions의 Sharp 단계에서 수행한다. 빌드 전에는 전체 콘텐츠와 이미지 파일의 참조 무결성을 다시 확인한다.

빌드 전 다음을 확인한다.

- JSON에서 참조하는 이미지 파일 존재
- 이미지 파일 형식 확인
- Sharp 기반 이미지 디코딩 가능 여부
- 원본 파일 크기 및 가로·세로 크기 제한
- 파생 이미지 생성 성공 여부

검증 실패 시 빌드를 중단한다.

### 9.3 생성 파일 관리

파생 이미지는 빌드 과정에서 재생성할 수 있도록 한다.

- 원본 이미지는 Repository에서 관리한다.
- 파생 이미지는 빌드 작업 공간에서 생성한다.
- 파생 파일을 별도 원본 데이터처럼 관리하지 않는다.
- 빌드 시작 시 이전 파생 산출물을 정리하고 다시 생성한다.
- 이미지 검증 또는 파생 이미지 생성에 실패하면 정적 빌드 및 배포를 중단한다.

원본 이미지의 Repository 경로는 `apps/web/public/images/projects/{filename}`이며, JSON에는 `/images/projects/{filename}` 공개 경로를 저장한다.

## 10. GitHub Pages와 Workers 운영 제한

### 10.1 GitHub Pages

GitHub Pages의 무료 사용 가능 여부와 제한은 Repository 공개 여부 및 GitHub 요금제에 따라 달라질 수 있다.

공개 저장소 기반 무료 배포를 기본으로 한다.

Pages 사용량 및 빌드 제한은 GitHub 공식 정책을 기준으로 확인한다.

### 10.2 Cloudflare Workers Free

2026-11-10 기준 Workers Free의 주요 제한:

| 항목 | 제한 |
|---|---:|
| Requests | 100,000/day |
| CPU Time | 10 ms/request |
| Memory | 128 MB |
| Subrequests | 50/request |
| Worker 수 | 100 |

일일 요청 한도는 UTC 기준으로 초기화된다.

관리자 API는 일반 방문자 요청에 사용하지 않으므로 포트폴리오 사이트의 일반적인 조회 트래픽은 Workers 요청량에 포함되지 않는다.

다만 관리자 인증, 프로젝트 CRUD, GitHub API 호출은 Workers 요청량에 포함된다.

### 10.3 무료 운영의 한계

무료 플랜은 무제한 또는 영구 무료를 보장하지 않는다.

다음 요소에 따라 비용이 발생할 수 있다.

- 서비스 정책 변경
- 사용량 증가
- 추가 기능 도입
- 도메인 구입 및 갱신
- 외부 API 요금

따라서 월별 비용 및 사용량을 주기적으로 확인한다.

## 11. 배포 실패 및 복구

### 11.1 Web 배포 실패

복구 절차:

1. GitHub Actions 로그 확인
2. 실패한 빌드 단계 확인
3. 콘텐츠 검증 또는 타입 검사 오류 수정
4. 재빌드
5. 재배포

GitHub Pages 배포 실패 시 기존에 정상 배포된 사이트가 유지되는지 확인한다.

### 11.2 Worker 배포 실패

복구 절차:

1. Wrangler 배포 로그 확인
2. 설정 파일 검증
3. Secrets 누락 여부 확인
4. TypeScript 및 테스트 오류 확인
5. 이전 정상 버전으로 복구

Worker 배포에는 Cloudflare의 버전 관리 및 배포 복구 기능을 활용한다.

### 11.3 콘텐츠 변경 실패

GitHub Commit이 생성되지 않았다면 저장 성공으로 처리하지 않는다.

Commit은 성공했지만 Pages 배포가 실패했다면 다음과 같이 구분한다.

- 콘텐츠 저장: 성공
- 정적 사이트 배포: 실패

이 경우 콘텐츠 데이터를 임의로 되돌리지 않고 빌드 오류를 수정한 뒤 재배포한다.

### 11.4 데이터 복구

콘텐츠 원본은 GitHub Repository의 Git History에 보관된다.

복구 시 특정 Commit의 JSON 파일을 확인하고 정상 데이터를 복원한다.

운영 중인 Branch에 강제 Push를 수행하는 방식은 사용하지 않는다.

## 12. 운영 점검

### 12.1 배포 후 점검

| 점검 항목 | 확인 내용 |
|---|---|
| Web 접근 | 홈페이지 정상 응답 |
| 프로젝트 목록 | JSON 데이터 반영 |
| 프로젝트 상세 | 직접 접근 및 새로고침 |
| 이미지 | 원본 및 파생 이미지 로드 |
| Worker | API 정상 응답 |
| OAuth | GitHub 로그인 |
| Session | 쿠키 발급 및 만료 |
| Authorization | 비관리자 접근 차단 |
| CRUD | 프로젝트 저장 및 수정 |
| Reorder | 정렬 변경 및 반영 |
| Deployment | GitHub Actions 성공 |

### 12.2 정기 점검

- Node.js LTS 지원 상태
- pnpm 및 주요 의존성 보안 업데이트
- Cloudflare Workers 사용량
- GitHub Actions 실행 결과
- Pages 배포 상태
- GitHub App 권한
- 시크릿 교체 필요 여부
- 사용자 지정 도메인 및 TLS 상태

## 13. 확정 사항

- GitHub Pages는 정적 Web 호스팅 담당
- Cloudflare Workers는 관리자 API 담당
- GitHub Actions로 CI/CD 자동화
- Node.js 26 Active LTS 기준
- pnpm 및 의존성은 Lockfile로 고정
- GitHub Pages는 Actions 기반 배포
- Worker는 Wrangler 기반 배포
- GitHub Actions는 최소 권한으로 실행
- Cloudflare API Token은 GitHub Actions Secrets에 저장
- GitHub App Private Key, OAuth Client Secret, Session Secret, OAuth 임시 데이터 암호화 키 및 CSRF Secret은 Cloudflare Secrets에 저장
- Web에는 공개 API URL만 포함
- Preview와 Production의 시크릿 분리
- GitHub Commit 성공과 Pages 배포 성공을 구분
- 공개 페이지는 정적 사이트 생성, 관리자 화면은 Fragment 라우팅 사용

## 14. 구현 전 검증 사항

- 실제 GitHub Pages 사용자 지정 도메인 설정
- Cloudflare Worker 사용자 지정 도메인 설정
- 동일 등록 가능 도메인 기반 쿠키 동작 확인
- CORS 및 credentials 설정 검증
- Node.js 26과 pnpm 호환성 확인
- GitHub Actions Action의 전체 Commit SHA 확인
- pnpm workspace 빌드 명령 검증
- React Router 정적 사전 렌더링 설정 및 산출물 경로 검증
- Worker Preview 환경 구성
- Cloudflare Free 사용량 모니터링 방법 확인
- 배포 실패 시 이전 버전 복구 절차 테스트
