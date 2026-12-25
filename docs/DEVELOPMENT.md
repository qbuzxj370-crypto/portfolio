# Development Guide

## 1. 문서 목적

본 문서는 개인 포트폴리오 프로젝트의 개발 환경, 기술 스택, 코드 구조, 구현 규칙 및 운영 기준을 정의한다.

개발 과정에서 기술적 선택이 필요할 경우 본 문서를 우선 기준으로 삼는다.

### 프로젝트 목표

- GitHub Pages 기반 정적 포트폴리오 제공
- Cloudflare Workers 기반 관리자 API 제공
- GitHub App을 이용한 관리자 인증 및 콘텐츠 저장소 접근
- 프로젝트별 JSON 파일을 통한 콘텐츠 관리
- 관리자 GUI를 통한 프로젝트 등록, 수정, 삭제, 정렬
- 무료 사용량 범위 내 장기 운영 지향
- 빠른 초기 렌더링과 최소한의 클라이언트 JavaScript 유지

## 2. 기술 스택

### 2.1 Runtime 및 Package Manager

| 항목 | 기술 | 버전 정책 |
|---|---|---|
| Runtime | Node.js | 최신 Active LTS |
| Package Manager | pnpm | 최신 GA |
| Language | TypeScript | 최신 GA |
| Linter | Biome | 최신 GA |

Node.js는 Current가 아닌 Active LTS를 우선한다.

패키지 관리자는 pnpm을 사용하며 `pnpm-lock.yaml`을 Git에 포함한다.

### 2.2 Frontend

| 항목 | 기술 | 버전 정책 |
|---|---|---|
| UI Library | React | 최신 GA |
| DOM Renderer | React DOM | React와 동일 버전 |
| Build Tool | Vite | 최신 GA |
| Routing | React Router | 최신 GA |
| CSS Framework | Tailwind CSS | 최신 GA |

프론트엔드는 React 기반 정적 웹 애플리케이션으로 구성한다.

Vite를 개발 서버 및 빌드 도구로 사용한다.

Tailwind CSS는 공식 Vite 플러그인을 사용한다.

스타일 파일은 `apps/web/app/styles/app.css` 하나다 (DD-016).

- 색·글꼴·그림자 토큰은 `@theme`에 둔다(`--color-*`, `--font-sans`, `--shadow-hard*`). Tailwind 유틸리티로도 쓸 수 있다.
- 글자 크기·간격·선 굵기 같은 나머지 토큰은 `@layer base`의 `:root`에 둔다(`--fs-*`, `--sp-*`, `--bw*`).
- 글자 크기 토큰은 고정값 대신 화면 폭 375~1440px 사이에서 비례해 커지는 `clamp(최소rem, 기준rem + 기울기vw, 최대rem)`으로 정의한다. 본문 15→17px, 작게 14→15px, 캡션 13→14px, 3단계 19→21px, 2단계 24→32px이다. `vw`만 쓰면 브라우저 글자 확대가 적용되지 않으므로 `rem` 항을 반드시 섞는다.
- 공통 UI는 `@layer components`의 클래스로 정의한다(`.btn`, `.chip`, `.card`, `.section__head` 등). 화면 코드는 이 클래스를 쓴다.
- 화면 코드에서 Tailwind 유틸리티는 토큰 기반 값만 쓴다. 임의 값(`p-[13px]`)과 인라인 스타일은 쓰지 않는다.
- Tailwind 유틸리티와 이름이 겹치는 클래스는 만들지 않는다. 예: 본문 폭 상자는 `container`가 아니라 `.wrap`(유틸리티 층이 컴포넌트 층을 덮는다).
- 글꼴은 `pretendard` 패키지의 dynamic subset을 자체 호스팅한다.

### 2.3 Backend

| 항목 | 기술 | 버전 정책 |
|---|---|---|
| Runtime | Cloudflare Workers | 관리형 런타임 |
| CLI | Wrangler | 최신 GA |
| Authentication | GitHub App | 공식 API |
| Storage | GitHub Repository | Git Data API 기반 Commit, Contents API 조회 |

Worker는 별도 애플리케이션으로 관리한다.

공개 페이지와 관리자 API의 배포 및 실행 경계를 분리한다.

### 2.4 Shared Package

| 항목 | 기술 | 용도 |
|---|---|---|
| Schema Validation | Zod | JSON 및 API 데이터 검증 |

프론트엔드와 Worker가 동일한 데이터 스키마를 사용하도록 공통 패키지에서 관리한다.

### 2.5 Build Utilities

| 항목 | 기술 | 용도 |
|---|---|---|
| Image Processing | Sharp | 이미지 리사이징 및 포맷 변환 |
| Tech Logo | simple-icons | 기술 스택 단색 로고. 빌드 시 slug로 SVG 경로를 조회 (CC0) |

Sharp는 Node.js 환경에서 실행한다.

Cloudflare Workers 런타임에 Sharp를 포함하지 않는다.

## 3. 버전 관리 정책

### 3.1 버전 선택 원칙

1. LTS가 존재하는 런타임은 최신 Active LTS 사용
2. LTS가 없는 라이브러리는 최신 GA 버전 사용
3. Alpha, Beta, RC, Preview, Experimental 버전은 사용하지 않음
4. 라이브러리 간 호환성을 확인한 후 버전 확정
5. 실제 설치 버전은 lockfile로 고정
6. 주요 버전 업데이트 시 마이그레이션 및 회귀 테스트 수행

### 3.2 버전 고정

- `package.json`에는 불필요한 가변 버전 범위를 사용하지 않는다.
- `pnpm-lock.yaml`을 반드시 Git에 포함한다.
- Node.js 버전은 `.nvmrc` 또는 `.node-version`으로 고정한다.
- pnpm 버전은 루트 `package.json`의 `packageManager` 필드에 기록한다.
- Cloudflare Worker의 `compatibility_date`는 명시적으로 설정한다.

### 3.3 버전 갱신

- 정기적으로 보안 취약점 및 지원 종료 여부 확인
- Patch 업데이트는 호환성 검증 후 반영
- Minor 업데이트는 변경 사항 검토 후 반영
- Major 업데이트는 별도 작업으로 분리하고 회귀 테스트 수행

## 4. 시스템 아키텍처

### 4.1 구성 요소

| 구성 요소 | 역할 |
|---|---|
| GitHub Pages | 공개 포트폴리오 및 관리자 UI 정적 배포 |
| React | 화면 및 사용자 인터페이스 |
| Cloudflare Workers | 인증, 세션, 권한 검증, 관리자 API |
| GitHub App | 저장소 접근 권한 제공 |
| GitHub Repository | 프로젝트 및 옵션 JSON 저장 |
| GitHub Actions | 콘텐츠 검증, Sharp 이미지 처리, 빌드 및 배포 |

### 4.2 공개 사용자 요청 흐름

1. 사용자가 포트폴리오에 접근한다.
2. GitHub Pages에서 정적 파일을 제공한다.
3. 브라우저가 프로젝트 JSON을 포함한 빌드 산출물을 로드한다.
4. React가 화면을 구성한다.

일반 방문자의 요청에는 Worker API를 사용하지 않는다.

### 4.3 관리자 요청 흐름

1. 관리자가 관리자 페이지에 접근한다.
2. GitHub App OAuth를 통해 인증한다.
3. Worker가 사용자 신원과 관리자 allowlist를 검증한다.
4. Worker가 세션을 발급한다.
5. 관리자가 콘텐츠를 조회하거나 수정한다.
6. Worker가 GitHub App 권한으로 저장소 파일을 변경한다.
7. GitHub Actions가 변경 사항을 검증하고 공개 페이지를 다시 빌드 및 배포한다.

저장소 접근용 Private Key는 Worker Secrets에 보관한다.

## 5. 디렉터리 구조

실제 구조 (2026-12-02). 처음 설계에 있던 `routes/projects.tsx`·`about.tsx`, `features/`, `services/`, `hooks/`, `experiences.json`, `scripts/validate-content.ts`는 만들지 않았거나 바뀌었다(한 화면 구조 DD-015, 관리자 화면 분리 DD-017, 홈 섹션 DD-021). 콘텐츠 검증은 별도 스크립트 없이 빌드(`loadContent`)가 한다.

```text
portfolio/
├── apps/
│   ├── web/                      공개 사이트 (GitHub Pages)
│   │   ├── app/
│   │   │   ├── components/       공통 화면 부품 (ProjectBrowser, ProjectCard, SiteHeader …)
│   │   │   ├── lib/content.server.ts   콘텐츠 읽기·검증 (빌드 때만)
│   │   │   ├── routes/           home.tsx, project.tsx, track.tsx, pdf.tsx, track-pdf.tsx, not-found.tsx
│   │   │   ├── styles/app.css    토큰(@theme)과 공통 클래스(@layer components)
│   │   │   ├── root.tsx
│   │   │   └── routes.ts
│   │   ├── src/content/          콘텐츠 원본 JSON
│   │   │   ├── projects/*.json
│   │   │   ├── options/          categories.json, tech-stack.json
│   │   │   ├── profile.json
│   │   │   ├── sections.json
│   │   │   ├── tracks/*.json     직무별 화면 (DD-025)
│   │   │   └── applications/*.json   지원 화면 (DD-026)
│   │   ├── public/images/        이미지 원본 (파생 이미지는 빌드 때 generated/)
│   │   ├── scripts/              images.ts, flatten-base.ts, not-found.ts, write-version.ts
│   │   ├── e2e/                  Playwright E2E와 로컬 정적 서버
│   │   ├── react-router.config.ts
│   │   └── playwright.config.ts
│   │
│   ├── admin/                    관리자 화면 (React SPA, Worker가 /admin/으로 내보냄)
│   │   └── src/                  App.tsx(해시 라우팅), ProjectList, ProjectEditor, Applications, OptionManager, Site, Architecture, api.ts
│   │
│   └── worker/                   관리자 API (Cloudflare Workers)
│       ├── src/
│       │   ├── routes/           auth, projects, options, images, site
│       │   ├── services/         github-auth, github-app, repository, project, option, image, site
│       │   ├── middleware/       cors, origin, authentication, security-headers
│       │   ├── lib/              crypto, cookies, session, env, errors, validation
│       │   ├── test/             모의 GitHub
│       │   └── index.ts
│       ├── .dev.vars.example     로컬 변수 이름 (값은 .dev.vars, 커밋 안 함)
│       └── wrangler.jsonc        최상위 = 로컬, env.production = 운영
│
├── packages/shared/src/          schemas/(Zod), content.ts(파일 간 검증), derive.ts(계산 값)
├── scripts/                      check-artifacts.ts, smoke-pages.ts, smoke-worker.ts, put-worker-secrets.ts
├── docs/                         설계 문서, architecture/(다이어그램), dev-log/
├── .github/
│   ├── workflows/                ci.yml, deploy-web.yml, deploy-worker.yml
│   └── dependabot.yml
├── package.json, pnpm-workspace.yaml, pnpm-lock.yaml, tsconfig.base.json, biome.json
└── .nvmrc
```
## 6. 코드 설계 원칙

### 6.1 책임 분리

- `components`: 재사용 가능한 UI 컴포넌트
- `routes`: 라우팅 단위 화면 (React Router Framework Mode)
- `features`: 기능별 비즈니스 로직
- `content`: 정적 콘텐츠 JSON
- `services`: API 및 외부 서비스 접근
- `hooks`: 재사용 가능한 React Hooks
- `shared`: 프론트엔드와 Worker가 공유하는 타입 및 스키마
- `scripts`: 빌드 및 콘텐츠 관리 스크립트

### 6.2 데이터 검증

- 외부 입력은 신뢰하지 않는다.
- JSON 파일은 빌드 전에 검증한다.
- API 요청과 응답은 Zod 스키마를 기준으로 검증한다.
- 타입 선언만으로 런타임 데이터의 유효성을 보장하지 않는다.

### 6.3 컴포넌트 설계

- 같은 종류의 UI(기술 스택 그룹, 프로젝트 카드 등)는 화면 개수와 관계없이 하나의 컴포넌트를 공유하고, 표시 내용은 props로 받는다.
- 콘텐츠(문구, 목록, 이름표)는 콘텐츠 JSON에서 읽는다. 화면 코드에 콘텐츠를 직접 쓰지 않는다. 디자인 프로토타입에도 같은 원칙을 적용한다.
- 개수, 사용 프로젝트 목록, 필터 항목처럼 콘텐츠에서 계산할 수 있는 값은 JSON에 저장하지 않고 빌드 시 계산한다.
- 프로젝트 수가 늘어나는 것을 전제로 설계한다. 현재 개수가 적다는 이유로 목록·필터 기능을 생략하지 않는다.
- 스타일은 한 곳에서 관리한다. 색·글자 크기·간격·모서리는 디자인 토큰(CSS 변수)으로 정의하고, 화면 코드에는 공통 클래스만 쓴다. 화면마다 개별 스타일(인라인 스타일, 임의 값)을 쓰지 않는다.
- 선택됨·현재 위치는 클래스가 아니라 `aria-pressed`, `aria-current` 상태로 표시하고, 스타일시트가 그 상태에 강조색을 입힌다. 접근성 상태와 화면 표시가 어긋나지 않는다.
- 머리글, 바닥글처럼 모든 화면에 반복되는 UI도 공유 컴포넌트로 둔다.
- 같은 정보는 한 섹션에만 둔다(DD-015). 새 섹션을 더할 때 이미 다른 섹션에 있는 정보인지 먼저 확인한다.
- 정렬은 `.container` 하나의 왼쪽 선과 정해진 간격 토큰(섹션 사이 72px, 섹션 머리와 내용 32px, 그 안 24·16·8px)만 쓴다.
- 버튼 스포트라이트처럼 포인터를 따라가는 효과는 컴포넌트마다 처리하지 않고, 문서에 `pointermove` 리스너 하나를 두어 가장 가까운 `.btn`, `.chip`에 위치(CSS 변수 `--mx`, `--my`)를 넘긴다.
- 단일 화면에서만 사용하는 컴포넌트는 해당 기능 내부에 배치한다.
- UI 표현과 데이터 처리 로직을 분리한다.
- 불필요한 전역 상태 관리 라이브러리는 도입하지 않는다.

## 7. 콘텐츠 관리 규칙

### 7.1 프로젝트 데이터

프로젝트는 하나의 배열 JSON이 아닌 프로젝트별 JSON 파일로 관리한다.

```text
apps/web/src/content/projects/
├── plotter.json
├── team-blackbox.json
└── daily-recall.json
```

프로젝트 파일명과 JSON 내부 `id`는 일치해야 한다.

### 7.2 자동 탐색

Vite의 `import.meta.glob()`을 사용하여 프로젝트 파일을 자동 탐색한다.

새 프로젝트 파일을 추가하면 목록과 상세 페이지에서 자동으로 인식해야 한다.

### 7.3 정렬

- JSON의 `order` 필드로 정렬 순서를 관리한다.
- 관리자 화면에서 드래그 앤 드롭으로 순서를 변경한다.
- `order`는 1부터 시작하는 고유 연속 정수이며, 중복은 검증 오류로 처리한다.
- 일괄 정렬 API는 `PUT /api/projects/reorder`를 사용한다.

### 7.4 옵션 관리

분류 및 기술 스택은 별도 JSON으로 관리한다.

프로젝트는 등록된 옵션 ID만 참조한다. 새 값은 옵션을 먼저 추가한 뒤 선택한다.

사용 중인 옵션은 삭제 대신 비활성화할 수 있어야 한다.

### 7.5 이미지 관리

- 프로젝트 JSON에는 원본 이미지의 공개 경로 하나만 저장한다.
- 원본 파일은 `apps/web/public/images/projects/`에 저장한다.
- 관리자 UI는 Worker의 `POST /api/images`를 통해 업로드한다.
- Worker는 인증·CSRF·파일 형식을 검증하고 Git Data API로 원본을 Commit한다.
- Sharp는 GitHub Actions의 Node.js 환경에서 파생 이미지를 생성한다.
- `srcset`과 `sizes`를 사용해 브라우저가 적절한 이미지를 선택하도록 한다.
- 업로드 Commit과 Project JSON 수정 Commit은 분리한다.
- 미참조 이미지는 수동으로 정리한다. 빌드(`scripts/images.ts`)가 모든 프로젝트의 참조를 확인해 남은 파일을 경고로 알리고, 확인 후 PR에서 삭제한다. 업로드 직후 저장하기 전의 이미지도 잠시 미참조로 표시되므로 자동으로 삭제하거나 빌드를 막지 않는다.
- 원본 이미지와 생성 이미지는 별도로 관리한다.

## 8. 개발 및 실행 규칙

### 8.1 로컬 개발

프론트엔드와 Worker는 각각 독립적으로 실행할 수 있어야 한다.

```bash
pnpm dev:web
pnpm dev:worker
```

### 8.2 빌드

```bash
pnpm build
```

빌드 전에 콘텐츠 검증 및 타입 검사를 수행한다.

### 8.3 제출용 PDF와 공유 이미지

사이트 JSON으로 A4 PDF 포트폴리오를 만든다 (DD-024). 빌드한 뒤 출력한다. 사이트 QR 코드는 `SITE_ORIGIN`이 있을 때만 들어간다.

```bash
BASE_PATH=/portfolio SITE_ORIGIN=https://qbuzxj370-crypto.github.io pnpm --filter ./apps/web build
BASE_PATH=/portfolio pnpm pdf
```

결과는 `apps/web/build/client/portfolio.pdf`와 직무별 화면·지원 화면의 `…/{id}/portfolio.pdf`다. 본문이 페이지를 넘치면 실패하고 해당 페이지를 알려 준다. 로컬에서는 CI의 줄바꿈 차이에 대비해 본문 아래 여유가 40px보다 작아도 실패한다(CI는 실제 넘침만 판정). 각 첫 화면의 "포트폴리오 PDF" 버튼이 그 화면의 파일을 `{이름}_Backend_Portfolio.pdf`, `{이름}_System_Engineer_Portfolio.pdf`처럼 직무가 드러나는 이름으로 내려받게 한다. CI와 배포 워크플로가 빌드 직후 출력하므로, 로컬에서 빌드 산출물 검사(`pnpm check:artifacts`)를 돌릴 때도 먼저 출력한다.

같은 명령이 메인 페이지와 직무별 화면·지원 화면의 공유 이미지(`og:image`)도 만든다(`apps/web/build/client/og-image.png`, `…/{id}/og-image.png`). `profile.json`의 이름과 소개를 캡처하므로 따로 관리할 이미지 파일은 없다. 글자가 이미지에 다 들어가지 않으면 실패한다.

### 8.4 코드 검사

- TypeScript 타입 검사
- Zod 기반 콘텐츠 검증
- Biome 기반 정적 분석 (`pnpm lint`)
- 주요 기능의 단위 테스트
- 관리자 API 통합 테스트

테스트 도구와 커버리지 목표는 `TESTING.md`를 따른다.

## 9. 배포 규칙

### 9.1 공개 사이트

- GitHub Actions를 통해 빌드한다.
- 빌드 산출물을 GitHub Pages에 배포한다.
- 콘텐츠 변경 시 자동으로 재빌드한다.

### 9.2 Worker

- Cloudflare Workers에 별도로 배포한다.
- Wrangler를 통해 개발 및 배포한다.
- Secret은 저장소에 커밋하지 않는다.

### 9.3 정적 경로

GitHub Pages는 서버 측 라우팅을 제공하지 않는다.

따라서 공개 페이지는 React Router SSG로 경로별 HTML을 생성하고, 관리자 화면은 `/admin/` 단일 진입점과 Fragment 라우팅을 사용한다 (DD-009).

## 10. 보안 규칙

- GitHub App Private Key는 Cloudflare Worker Secrets에 보관한다.
- Client Secret, 세션 서명 키, OAuth 임시 데이터 AES-GCM 암호화 키 및 CSRF HMAC Secret도 Worker Secrets로 관리한다.
- 관리자 계정은 allowlist로 제한한다.
- 모든 관리자 API에서 서버 측 인증 및 권한 검증을 수행한다.
- OAuth State 및 PKCE 임시 데이터는 AES-GCM 암호화된 단기 HttpOnly 쿠키로 관리한다.
- 세션 쿠키는 Secure, HttpOnly, SameSite=Lax 속성을 적용한다.
- 상태 변경 요청은 세션 바인딩 HMAC CSRF Token과 Origin 검증을 수행한다.
- 모든 저장소 변경은 Git Data API 기반 Commit으로 처리한다.
- 쓰기 요청은 `If-Match`로 Repository HEAD를 검증하고 Reference는 `force=false`로 갱신한다.
- OAuth state 검증 및 CSRF 방어를 적용한다.
- 입력 데이터와 파일 경로를 검증한다.
- GitHub API 호출 실패와 SHA 충돌을 처리한다.
- 시크릿 및 인증 토큰을 로그에 기록하지 않는다.

## 11. 성능 및 접근성 기준

### 성능 목표

| 지표 | 목표 |
|---|---:|
| LCP | 2.5초 이하 |
| INP | 200ms 이하 |
| CLS | 0.1 이하 |
| Lighthouse Performance | 90 이상 |

### 접근성

- 키보드만으로 주요 기능 사용 가능. 모든 화면의 첫 포커스는 "본문으로 건너뛰기" 링크이고 `<main id="main">`으로 간다
- 이미지에 적절한 대체 텍스트 제공
- 폼 입력에 명확한 label 제공
- 카드·목록 행처럼 영역 전체를 클릭할 수 있는 링크는 stretched link로 만든다. 링크는 제목에만 두고 `.cover-link`의 `::after`가 영역 전체를 덮게 한다. 영역 전체를 `<a>`로 감싸면 안의 텍스트가 모두 접근 가능한 이름이 되고 이름만 바꾸면 보이는 레이블과 이름이 달라진다(WCAG 2.5.3 Label in Name)
- 랜드마크(`aside`, 이름 있는 `section`)에는 `aria-label`이나 제목으로 접근 가능한 이름을 준다
- 색상만으로 상태를 구분하지 않음
- 드래그 앤 드롭 외 대체 정렬 조작 제공
- Reduced Motion 설정 존중

### 색과 아이콘

시각 방향은 흑백 브루탈이다(DD-014).

| 용도 | 색 | 규칙 |
|---|---|---|
| 바탕 | `#F3F3EF` 위에 `#E2E2DC` 모눈(32px) | 페이지 바탕에만 쓴다. 글은 항상 흰 면이나 검은 면 위에 둔다 |
| 면 | `#FFFFFF` | 카드, 패널, 입력, 버튼 |
| 검은 면 | `#000000` | 머리글·바닥글 띠, 프로젝트 시각 영역(이미지·구조도) |
| 본문 글자 | `#000000` | 검은 면 위에서는 `#FFFFFF` |
| 보조 글자 | `#5C5C5C` | 흰 면 위에서 4.5:1 이상. 검은 면 위에서는 흰색 68% |
| 구분선 | 면의 윤곽은 `#000000` 2px, 면 안의 가는 구분선은 `#E4E4E4` 1px | |
| 강조 | `#FFF0B3` (크림 옐로우) | "선택됨, 현재 위치"와 버튼 스포트라이트에만 쓴다. 채움색으로만 쓰고 글자·선 색으로 쓰지 않는다. 선택 상태는 안쪽 테두리로 두 배 굵어진 검은 선·굵은 글자·검은 오프셋 그림자(또는 검은 띠 위의 밑줄)와 함께 써서 색만으로 구별하지 않게 한다. 크림 옐로우는 흰 면과 명도 차가 작아(1.12:1) 굵은 선이 주된 신호다 |
| 주요 버튼 | `#000000` 채움, 흰 글자 | 스포트라이트 외에는 강조색과 섞지 않는다 |
| 포커스 | 크림 옐로우 3px 띠 + 검은 3px 외곽선 (검은 면에서는 크림 옐로우 외곽선만) | 검은 윤곽·그림자가 많은 화면에서 검은 고리만으로는 묻혀 강조색 띠를 함께 둔다(GOV.UK의 노랑+검정 포커스와 같은 원리). 강조색 하나 규칙을 지키려고 별도 색(이전 `#375FFF` 파랑)은 쓰지 않는다. 고리와 바탕의 대비는 15:1 이상 |

### 모양과 움직임

- 모서리는 둥글리지 않는다(0px). 알약 모양 버튼과 둥근 카드는 쓰지 않는다.
- 깊이는 번지지 않는 검은 오프셋 그림자로만 표현한다(버튼 4px, 카드 5px, 어두운 패널 6px). 흐린 그림자는 쓰지 않는다. 필터 같은 도구 패널(`.panel--tool`)은 그림자를 빼 콘텐츠(카드)보다 가볍게 둔다.
- 이미지 틀은 비율을 고정한다(카드·기능 16:10, 상세 대표 이미지 21:9). 틀을 채우면(cover) 크게 잘리는 세로형 이미지(가로/세로 1.2 미만, 모바일 화면 등)는 틀은 그대로 두고 잘라내지 않고 어두운 바탕 가운데에 맞춘다(contain). 이미지마다 틀 높이가 달라지면 목록의 줄이 맞지 않기 때문이다.
- 프로젝트 상세 페이지의 이미지는 누르면 라이트박스(yet-another-react-lightbox)로 열려 페이지를 떠나지 않고 크게 보고 넘겨 볼 수 있다. 스크립트가 없거나 새 탭으로 열면 원본 링크로 동작한다.
- 잘린 모서리(clip-path)는 검은 시각 영역과 어두운 패널에만 쓴다. 버튼·입력처럼 포커스를 받는 요소에는 쓰지 않는다(포커스 외곽선이 잘림).
- 버튼은 마우스를 올리면 1px 떠오르고 누르면 그림자 쪽으로 눌린다. 카드는 마우스·포커스 시 2px 떠오른다.
- 스포트라이트는 포인터 위치에 크림 옐로우 원을 띄우는 장식이다. 터치 화면에서는 나타나지 않으며 기능을 담지 않는다.
- Reduced Motion 설정이면 이동 효과를 끈다.
- 겨울(12~2월)에는 공개 사이트의 바탕과 내용 사이에 눈이 내린다(`Snow.tsx`, 캔버스). 카드와 글자를 가리지 않고 인쇄와 PDF에는 나오지 않는다. 계속 움직이는 장식이므로 머리글의 눈송이 버튼으로 끌 수 있고(WCAG 2.2.2) 선택은 브라우저에 저장한다. Reduced Motion 설정이면 꺼진 상태로 시작한다.
- 글자는 Pretendard 가변 글꼴(자체 호스팅, 유니코드 구간별로 나눠 필요한 글자만 받음)을 쓰고, 제목은 800 굵기로 크기 대비를 크게 둔다. 고정폭 글꼴과 영문 대문자 라벨은 쓰지 않는다.

- 기술 로고는 원래 브랜드 색이 아니라 글자색과 같은 단색으로 그린다.
- 로고는 장식(`aria-hidden`)이며 기술 이름을 항상 글자로 함께 표시한다.

## 12. 개발 단계

구현 순서와 단계별 완료 조건은 `IMPLEMENTATION_PLAN.md`의 Phase 1~11을 따른다.

## 13. 미확정 사항

다음 항목은 구현 전에 별도 결정이 필요하다.

- 실제 운영 도메인 값 및 DNS 설정 (사용자 지정 도메인 사용은 DD-008에서 확정)
- GitHub App의 실제 Installation ID와 대상 Repository 설정
- 이미지 업로드 최대 크기 (허용 포맷은 JPEG, PNG, WebP로 확정)
- GitHub API Rate Limit 및 타임아웃 후 Commit 확인·재시도 정책
- Preview 환경의 테스트 Repository 구성

이 항목들은 구현 과정에서 임의로 결정하지 않고 관련 설계 단계에서 확정한다.
