# Architecture

## 1. 문서 목적

본 문서는 포트폴리오 시스템의 전체 아키텍처와 구성 요소 간 책임 및 통신 방식을 정의한다.

개발 환경과 라이브러리 버전은 `DEVELOPMENT.md`를 기준으로 한다.

구성요소·배치·로그인·저장·데이터 모델의 UML 다이어그램은 `docs/architecture/*.drawio.svg`에 있고, 관리자 화면 `#/architecture`에서 설명과 함께 본다 (DD-019). 이 문서의 구조가 바뀌면 다이어그램도 같은 PR에서 고친다.

### 설계 목표

- 공개 포트폴리오와 관리자 기능의 실행 경계 분리

- GitHub Pages 기반 정적 배포

- Cloudflare Workers 기반 관리자 API

- GitHub App을 통한 최소 권한 저장소 접근

- 프로젝트별 JSON 파일을 단일 데이터 원본으로 사용

- 관리자 변경 사항의 검증 및 자동 배포

- 별도 데이터베이스 없이(지원 화면의 비공개 업체 메모만 Workers KV) 무료 운영 한도 내에서 유지 가능한 구조

## 2. 시스템 구성

### 2.1 전체 구성 요소

| 구성 요소 | 기술 | 책임 |

|---|---|---|

| Public Frontend | React | 공개 포트폴리오 화면 |

| Admin Frontend | React | 콘텐츠 관리 화면 |

| Static Hosting | GitHub Pages | 프론트엔드 정적 파일 제공 |

| Backend API | Cloudflare Workers | 인증, 권한 검증, 콘텐츠 관리 |

| User Authentication | GitHub App User Authorization | 관리자 계정 신원 확인 |

| Repository Authentication | GitHub App | 저장소 접근 권한 및 토큰 발급 |

| Content Storage | GitHub Repository | 프로젝트 및 옵션 JSON, 이미지 |

| CI/CD | GitHub Actions | 검증, 빌드, 배포 |

### 2.2 시스템 경계

시스템은 크게 세 영역으로 구분한다.

1. 공개 영역

   - 인증 없이 접근 가능

   - GitHub Pages에서 정적 파일 제공

   - 콘텐츠 변경 시 빌드 산출물 갱신

2. 관리자 영역

   - 관리자 인증 필요

   - React 기반 관리자 UI 제공

   - Cloudflare Workers API를 통해 콘텐츠 변경

3. 저장소 및 배포 영역

   - GitHub Repository가 원본 콘텐츠 보관

   - Worker가 GitHub App 권한으로 저장소 변경

   - GitHub Actions가 변경 사항을 검증하고 배포

### 2.3 전체 아키텍처

```mermaid

flowchart TB

    subgraph Client["Browser"]

        Visitor["Public Visitor"]

        Admin["Administrator"]

    end

    subgraph Frontend["GitHub Pages"]

        PublicUI["Public Frontend"]

        AdminUI["Admin Frontend"]

    end

    subgraph Backend["Cloudflare Workers"]

        Auth["Authentication"]

        API["Admin API"]

        Permission["Authorization"]

        GitService["GitHub Repository Service"]

    end

    subgraph GitHub["GitHub"]

        App["GitHub App"]

        Repo["Content Repository"]

        Actions["GitHub Actions"]

    end

    Visitor --> PublicUI

    Admin --> AdminUI

    AdminUI --> Auth

    AdminUI --> API

    Auth --> Permission

    API --> Permission

    Permission --> GitService

    GitService --> App

    App --> Repo

    Repo --> Actions

    Actions --> PublicUI

```

## 3. Frontend 아키텍처

### 3.1 렌더링 전략

React Router Framework Mode를 사용하고 정적 사전 렌더링을 적용한다.

| 영역 | 렌더링 방식 | 설명 |

|---|---|---|

| Home (한 화면: 소개·기술·프로젝트·경험·연락) | SSG | 빌드 시 HTML 생성. 메뉴는 같은 화면 안의 섹션으로 이동한다 (DD-015) |

| Project Detail | SSG | 프로젝트 ID별 HTML 생성. 공개 페이지 중 유일한 별도 페이지 |

| 직무별 화면 | SSG | `content/tracks/`의 직무마다 첫 화면과 프로젝트 상세 HTML 생성. 메인 화면에서 연결하지 않는다 (DD-025) |

| 지원 화면 | SSG | `content/applications/`의 파일마다 직무별 화면과 같은 페이지 생성. 기준 화면의 구성을 그대로 쓴다 (DD-026) |

| Admin | SPA | 단일 진입점에서 화면 전환 |

서버 측 렌더링은 사용하지 않는다.

### 3.2 공개 페이지 정적 생성

프로젝트 JSON을 빌드 시 읽고 유효한 프로젝트 ID를 기준으로 상세 페이지를 생성한다.

예를 들어 다음 파일이 존재한다고 가정한다.

```text

apps/web/src/content/projects/

├── plotter.json

├── team-blackbox.json

└── daily-recall.json

```

빌드 결과에는 다음 경로가 포함된다.

```text

/

├── index.html

├── projects/

│   ├── index.html

│   ├── plotter/

│   │   └── index.html

│   ├── team-blackbox/

│   │   └── index.html

│   └── daily-recall/

│       └── index.html

└── about/

    └── index.html

```

실제 출력 경로는 React Router의 정적 렌더링 설정에 따른다.

### 3.3 정적 생성 데이터 흐름

1. GitHub Actions가 빌드를 시작한다.

2. 빌드 스크립트가 프로젝트 JSON을 탐색한다.

3. Zod 스키마로 데이터를 검증한다.

4. 유효한 프로젝트 ID 목록을 추출한다.

5. React Router가 목록에 포함된 경로를 사전 렌더링한다.

6. HTML 및 클라이언트 JavaScript 산출물을 생성한다.

7. GitHub Pages에 배포한다.

프로젝트 추가·수정·삭제가 발생하면 동일한 빌드 절차를 수행한다.

### 3.4 관리자 화면 라우팅

관리자 화면은 GitHub Pages가 아니라 Worker가 정적 에셋으로 내보낸다 (DD-017). 앱은 `apps/admin`(React + Vite SPA)이고, 빌드 결과를 Worker가 `/admin/` 아래로 내보낸다. Worker는 `/api/*`를 먼저 처리하고 나머지 요청은 정적 에셋으로 넘긴다.

GitHub Pages는 임의의 하위 페이지 경로에 대해 서버 측 라우팅을 수행하지 않는다.

관리자 화면은 `/admin/`을 단일 진입점으로 사용한다.

```text

/admin/

    ├── Login

    ├── Projects

    ├── Project Editor

    ├── Options

    ├── Site (내 정보, 프로필 항목, 홈 섹션)

    └── Architecture (구조 설명)

```

관리자 내부 화면은 URL fragment 또는 클라이언트 상태를 이용해 전환한다.

예시:

```text

/admin/#/login

/admin/#/projects

/admin/#/projects/plotter

/admin/#/applications

/admin/#/options

/admin/#/site

/admin/#/architecture

```

따로 둔 대시보드는 없다. 로그인하면 프로젝트 목록(`#/projects`)이 첫 화면이다(Phase 9 구현).

이 방식은 관리자 내부 경로를 GitHub Pages 서버에 요청하지 않으므로 하위 페이지 경로 직접 접근에 따른 404 문제를 피할 수 있다.

인증과 권한 검증은 화면 라우팅과 무관하게 Worker에서 수행한다.

### 3.5 Base Path

배포 주소에 따라 Vite의 `base` 설정을 구분한다.

| 배포 형태 | Base |

|---|---|

| 사용자 지정 도메인 루트 | `/` |

| `username.github.io` | `/` |

| `username.github.io/repository` | `/repository/` |

가능하면 사용자 지정 도메인 루트를 사용한다.

프로젝트의 정적 파일 경로, 이미지 경로, 라우터 경로가 동일한 Base 설정을 따르도록 한다.

## 4. Backend 아키텍처

### 4.1 Worker 책임

Cloudflare Worker는 관리자 요청을 처리하는 API 계층이다.

주요 책임:

- GitHub App User Authorization 인증 흐름 처리

- 관리자 계정 allowlist 검증

- 세션 발급 및 검증

- CSRF 방어

- API 요청 검증

- 프로젝트 및 옵션 JSON 조회

- 프로젝트 등록, 수정, 삭제

- 프로젝트 정렬

- GitHub API 호출

- 오류 처리 및 로깅

Worker는 공개 페이지의 일반적인 콘텐츠 조회 요청을 처리하지 않는다.

### 4.2 내부 계층

Phase 5 구현(2026-11-29) 기준 실제 구조: `src/index.ts`(요청 흐름: Request ID → Preflight → 출처 검증 → 라우팅 → 공통 오류 → CORS 헤더), `src/router.ts`(경로 매개변수만 지원하는 작은 라우터, 라이브러리 없음), `src/lib/`(`errors.ts`, `env.ts`, `validation.ts`), `src/middleware/`(`cors.ts`, `origin.ts`). Phase 6(2026-11-29)에서 인증을 추가했다: `src/routes/auth.routes.ts`(login, callback, me, logout), `src/middleware/authentication.ts`(세션 → allowlist → CSRF), `src/services/github-auth.service.ts`(인가 URL, 코드 교환, 사용자 조회, 사용자 토큰 폐기), `src/lib/`(`crypto.ts`, `session.ts`, `cookies.ts`).

Phase 7(2026-11-29)에서 저장소 쓰기를 추가했다: `src/services/github-app.service.ts`(App JWT, 저장소·권한을 좁힌 Installation Token, isolate 메모리 캐시), `src/services/repository.service.ts`(GraphQL 한 번으로 HEAD와 콘텐츠 전체 읽기, Git Data API로 인라인 Tree → Commit → `force=false` Reference 갱신), `src/services/project.service.ts`(생성·수정·삭제·정렬의 다음 상태와 바뀔 파일 계산. 저장소 호출이 없어 GitHub 없이 테스트한다), `src/routes/projects.routes.ts`.

Phase 8(2026-11-29): `src/services/option.service.ts`(옵션 전체 교체 규칙. 바뀐 옵션으로 전체 콘텐츠를 다시 검증해 참조 중인 옵션·그룹 삭제를 막는다), `src/services/image.service.ts`(크기·시그니처·MIME 검증, 서버가 정하는 파일명), `src/routes/options.routes.ts`, `src/routes/images.routes.ts`, `src/routes/conditional.ts`(ETag·If-Match 공통). 저장소 쓰기는 바이너리 파일을 Blob으로 먼저 만든다.

```text

apps/worker/src/

├── routes/

│   ├── auth.routes.ts

│   ├── projects.routes.ts

│   ├── applications.routes.ts

│   ├── options.routes.ts

│   └── images.routes.ts

│

├── middleware/

│   ├── cors.ts

│   ├── authentication.ts

│   ├── authorization.ts

│   └── csrf.ts

│

├── services/

│   ├── github-auth.service.ts

│   ├── github-app.service.ts

│   ├── project.service.ts

│   └── option.service.ts

│

├── lib/

│   ├── session.ts

│   ├── validation.ts

│   └── errors.ts

│

└── index.ts

```

각 계층의 책임:

| 계층 | 책임 |

|---|---|

| Routes | HTTP 요청 및 응답 처리 |

| Middleware | CORS, 인증, 권한, CSRF 검사 |

| Services | 비즈니스 로직 및 외부 API 호출 |

| Lib | 공통 유틸리티 및 오류 처리 |

| Index | Worker 진입점 및 라우트 연결 |

Route에서 GitHub API를 직접 호출하지 않는다.

## 5. 인증 및 권한 구조

### 5.1 인증과 저장소 접근 권한 분리

두 종류의 인증을 구분한다.

| 구분 | 목적 | 수단 |

|---|---|---|

| 사용자 인증 | 요청자가 누구인지 확인 | GitHub App User Authorization |

| 저장소 인증 | GitHub Repository에 접근 | GitHub App Installation Token |

GitHub OAuth는 관리자 신원을 확인하는 용도다.

GitHub App은 저장소 파일을 읽고 변경하는 용도다.

두 인증 수단의 토큰을 혼용하지 않는다.

### 5.2 로그인 흐름

GitHub App User Authorization의 Web Application Flow를 사용한다. OAuth 요청에는 `state`, PKCE `code_challenge`, `code_challenge_method=S256`을 포함한다.

OAuth 임시 데이터는 Worker에서 생성하며, `state`와 PKCE `code_verifier`를 하나의 인증 시도에 결합한다. MVP에서는 AES-GCM으로 암호화한 단기 HttpOnly 쿠키에 저장한다. 서명만 적용한 평문 쿠키에는 `code_verifier`를 저장하지 않는다.

```mermaid
sequenceDiagram
    actor Admin
    participant Browser
    participant Worker
    participant GitHub

    Admin->>Browser: 로그인 요청
    Browser->>Worker: GET /api/auth/login
    Worker->>Worker: state 및 PKCE 생성
    Worker->>Worker: OAuth 임시 데이터 암호화
    Worker-->>Browser: OAuth 상태 쿠키 설정 및 GitHub Redirect
    Browser->>GitHub: User Authorization
    GitHub-->>Browser: Authorization Code 및 State
    Browser->>Worker: GET /api/auth/callback
    Worker->>Worker: OAuth 상태 쿠키 복호화 및 State 검증
    Worker->>GitHub: Code 및 Code Verifier 교환
    GitHub-->>Worker: User Access Token
    Worker->>GitHub: 사용자 정보 조회
    GitHub-->>Worker: User ID 및 Login
    Worker->>Worker: 관리자 Allowlist 검사
    Worker->>Worker: Session 발급
    Worker-->>Browser: Session Cookie 설정
```

검증 항목:

- OAuth state 일치 여부
- 임시 데이터의 인증 태그 및 만료 여부
- PKCE S256 검증
- GitHub 사용자 식별 정보
- 관리자 allowlist 포함 여부
- 세션 발급 성공 여부

관리자 계정이 allowlist에 포함되지 않으면 로그인을 거부한다. Callback 성공 또는 실패 후 OAuth 상태 쿠키를 만료 처리한다.

### 5.3 세션 관리

MVP에서는 서명된 Stateless Session 쿠키를 사용한다.

- 세션 유효 시간: 8시간
- 쿠키: `__Host-admin_session`
- 속성: `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/`
- `Domain` 속성 미지정
- 세션 서명 키는 Cloudflare Worker Secret으로 관리
- 요청마다 서명, 만료, 사용자 ID 및 allowlist를 검증

세션 payload에는 GitHub User ID, 발급 시각, 만료 시각 및 무작위 `jti`를 포함한다. 사용자 Access Token과 Installation Token은 세션에 저장하지 않는다.

로그아웃은 브라우저 쿠키를 만료시킨다. Stateless Session은 탈취된 쿠키를 서버에서 즉시 폐기할 수 없으므로 이 한계를 수용한다. 즉시 폐기가 필요해지면 KV 또는 D1 기반 세션 폐기 목록을 도입한다.

### 5.4 저장소 접근 흐름

```mermaid

sequenceDiagram

    participant Worker

    participant GitHubApp as GitHub App

    participant GitHubAPI as GitHub API

    Worker->>GitHubApp: App JWT 생성

    Worker->>GitHubAPI: Installation Token 요청

    GitHubAPI-->>Worker: Installation Token

    Worker->>GitHubAPI: Repository API 요청

    GitHubAPI-->>Worker: 파일 또는 Commit 결과

```

GitHub App 권한은 필요한 저장소로 제한한다.

필요 권한:

- Contents: Read and write

- Metadata: Read-only

Private Key와 관련 시크릿은 Worker Secrets에 저장한다.

### 5.5 관리자 API 보안

모든 관리자 API는 다음 순서로 처리한다.

1. 요청 출처 및 CORS 정책 확인

2. 세션 검증

3. 관리자 권한 확인

4. CSRF 검증

5. 요청 데이터 Zod 검증

6. 비즈니스 로직 실행

7. 응답 반환

CORS는 허용된 포트폴리오 Origin만 지정한다.

인증 쿠키를 사용하는 요청에는 `credentials: include`를 적용하고, Worker는 정확한 허용 Origin과 credentials 정책을 설정한다.

**실제 (2026-12-01).** 사용자 도메인을 쓰지 않는다. 공개 사이트는 `qbuzxj370-crypto.github.io/portfolio/`, 관리자 화면과 API는 `portfolio-api.qbuzxj370.workers.dev` 한 출처다(DD-017). 공개 사이트는 API를 부르지 않아 두 출처가 달라도 쿠키 문제가 없다. 아래는 처음 설계(채택하지 않음)다.

가능하면 공개 사이트와 API에 동일한 사용자 지정 도메인의 하위 도메인을 사용한다.

예시:

```text

portfolio.example.com

api.example.com

```

이 구성은 서로 다른 기본 도메인에서 발생할 수 있는 서드파티 쿠키 제한을 피하는 데 유리하다.

## 6. 데이터 저장 구조

### 6.1 단일 원본

GitHub Repository를 콘텐츠의 단일 원본으로 사용한다.

- 프로젝트 JSON: `apps/web/src/content/projects/{id}.json`
- 옵션 JSON: `apps/web/src/content/options/{type}.json`
- 원본 이미지: `apps/web/public/images/projects/{filename}`
- 파생 이미지: 빌드 과정에서 생성하며 원본 데이터로 취급하지 않음

### 6.2 공개 사이트 데이터 접근

공개 사이트는 빌드 시 Repository의 콘텐츠 파일을 읽어 SSG 산출물을 생성한다. 일반 방문자의 브라우저는 Worker API를 호출하지 않는다.

### 6.3 관리자 데이터 접근

Worker는 GitHub App Installation Token을 사용해 콘텐츠를 조회하고 변경한다. 브라우저에는 GitHub 토큰을 전달하지 않는다.

### 6.4 이미지 저장

프로젝트 JSON에는 공개 URL 기준 원본 경로 하나만 저장한다.

예: `/images/projects/plotter-a1b2c3.webp`

실제 Repository 경로는 `apps/web/public` 아래에 매핑한다.

```text
apps/web/public/images/projects/
├── plotter-a1b2c3.webp
└── generated/
    ├── plotter-a1b2c3-480.webp
    └── plotter-a1b2c3-960.webp
```

파일명은 서버가 생성하며 사용자 입력 파일명을 저장 경로로 직접 사용하지 않는다. 파생 이미지는 GitHub Actions에서 Sharp로 생성한다.

## 7. 콘텐츠 변경 및 Commit 구조

### 7.1 공통 Repository Write Service

모든 저장소 변경은 Git Data API 기반 Commit으로 통일한다. Contents API는 조회 용도로 사용할 수 있지만 쓰기 경로로 사용하지 않는다.

적용 대상:

- Project 생성·수정·삭제
- Project Reorder
- Option 수정
- 이미지 업로드 (이미지 삭제는 MVP 제외, 도입 시 동일 방식 적용)

처리 순서:

1. Branch HEAD 조회 및 요청의 기준 SHA 확인
2. 기준 Commit의 Tree 조회
3. 변경할 Blob 생성
4. 기존 Tree를 기준으로 변경 사항을 반영한 Tree 생성
5. 기준 Commit을 Parent로 하는 Commit 생성
6. Branch Reference를 `force=false`로 갱신
7. Reference 갱신 성공 여부 확인
8. 성공한 Commit SHA 반환

여러 파일을 변경하는 작업은 하나의 Tree와 하나의 Commit으로 처리한다. Blob 또는 Commit 객체 생성과 Reference 갱신은 별도 API 호출이므로, 최종 Reference 갱신 성공을 저장소 반영의 기준으로 삼는다.

### 7.2 프로젝트 변경

- 생성: 프로젝트 ID 중복을 확인하고 서버가 `max(order) + 1`을 할당한다.
- 수정: ID는 변경할 수 없으며, 일반 수정 API에서 `order`를 변경하지 않는다.
- 삭제: 대상 JSON 삭제와 나머지 프로젝트의 order 재정렬을 하나의 Commit으로 처리한다.
- 모든 변경 전 전체 데이터의 참조 무결성과 스키마를 검증한다.

### 7.3 일괄 정렬

Reorder는 모든 프로젝트 ID와 새로운 order를 요청받는다.

- 요청 ID 집합과 현재 프로젝트 ID 집합이 정확히 일치해야 한다.
- 중복 ID와 누락 ID를 거부한다.
- order는 1부터 N까지 연속된 정수여야 한다.
- 모든 변경 파일을 하나의 Commit으로 처리한다.

### 7.4 동시 수정 충돌

모든 쓰기 요청은 `If-Match`에 조회 시점의 Repository HEAD를 포함한다.

- Worker는 현재 HEAD와 요청의 기준 SHA를 비교한다.
- 사전 비교에서 불일치하면 `412 Precondition Failed`를 반환한다.
- 비교 이후 다른 Commit이 먼저 반영되면 `force=false` Reference 갱신이 거부될 수 있다. 이 경쟁 충돌은 `409 Conflict`로 반환한다.
- 충돌 시 기존 데이터를 덮어쓰지 않는다.
- 쓰기 성공 응답은 갱신된 HEAD를 `ETag`로 반환하며, 클라이언트는 이를 다음 쓰기의 `If-Match`로 사용한다.
- 자동 재시도는 최신 상태를 다시 읽고 사용자의 변경 의도를 안전하게 재적용할 수 있는 경우에만 수행한다.

파일 SHA는 진단 및 개별 파일 변경 확인을 위한 메타데이터로 반환할 수 있지만, 쓰기 요청의 기준점은 Repository HEAD 하나로 통일한다.

### 7.5 이미지 업로드와 정리

Worker Upload API는 이미지 파일을 검증하고 Git Data API를 통해 원본 이미지를 Commit한다. 프로젝트 JSON 변경은 별도 요청 및 별도 Commit으로 수행한다.

이미지 업로드 후 프로젝트 JSON 저장이 실패하면 미참조 이미지가 남을 수 있다. 미참조 이미지 정리는 별도 정리 작업으로 수행하며, 다른 프로젝트의 참조 여부를 확인하지 않고 이미지를 삭제하지 않는다.

### 7.6 Commit 메시지

Commit 메시지는 변경 유형과 대상을 식별할 수 있도록 작성한다.

```text
content: add project plotter
content: update project plotter
content: delete project plotter
content: reorder projects
content: update categories
image: upload project plotter
```

Commit 메시지에는 시크릿이나 인증 정보가 포함되어서는 안 된다.

## 8. API 통신 구조

### 8.1 기본 규칙

- 모든 관리자 API는 HTTPS 사용

- JSON 요청 및 응답 사용

- 요청 데이터는 Zod로 검증

- 오류 응답은 일관된 형식 사용

- 인증이 필요한 API는 세션 검증 필수

### 8.2 API 경로

```text
/api
├── /auth
│   ├── GET  /me
│   ├── GET  /login
│   ├── GET  /callback
│   └── POST /logout
├── /projects
│   ├── GET    /
│   ├── GET    /:id
│   ├── POST   /
│   ├── PUT    /:id
│   ├── DELETE /:id
│   └── PUT    /reorder
├── /options
│   ├── GET /:type
│   └── PUT /:type
└── /images
    └── POST /
```

`/auth/login`과 `/auth/callback`은 인증 절차를 위한 경로이므로 일반 관리자 API와 다른 전처리를 적용한다. `POST /images`는 `multipart/form-data`를 사용하며 나머지 데이터 API는 JSON을 사용한다.

### 8.3 오류 응답

기본 응답 형식:

```json

{

  "error": {

    "code": "PROJECT_NOT_FOUND",

    "message": "Project does not exist.",

    "details": null,

    "requestId": "req_123456"

  }

}

```

주요 상태 코드 (전체 목록은 `API_SPEC.md` 4장 기준):

| Status | 의미 |

|---|---|

| 200 | 요청 성공 |

| 201 | 리소스 생성 성공 |

| 204 | 삭제 성공 |

| 400 | 잘못된 요청 |

| 401 | 인증되지 않음 |

| 403 | 권한 없음 |

| 404 | 리소스 없음 |

| 409 | ID 충돌 또는 Reference 갱신 경쟁 충돌 |

| 412 | If-Match의 Repository HEAD 불일치 |

| 422 | 데이터 검증 실패 |

| 428 | If-Match 헤더 누락 |

| 500 | 서버 내부 오류 |

| 502 | 외부 서비스 오류 |

## 9. CI/CD 구조

### 9.1 배포 흐름

```mermaid

flowchart TD

    A["GitHub Repository 변경"] --> B["GitHub Actions 실행"]

    B --> C["Dependency Install"]

    C --> D["Type Check"]

    D --> E["Content Validation"]

    E --> F["Image Generation"]

    F --> G["Static Build"]

    G --> H["Build Artifact Upload"]

    H --> I["GitHub Pages Deploy"]

```

### 9.2 검증 단계

배포 전에 다음 항목을 검사한다.

- TypeScript 타입 검사

- Zod 스키마 검증

- JSON 파일명과 ID 일치

- 중복 프로젝트 ID

- 프로젝트 정렬 값

- 외부 링크 형식

- 이미지 파일 존재 여부

- 이미지 파생 파일 생성 성공

- 정적 페이지 생성 성공

검증에 실패하면 배포하지 않는다.

### 9.3 Worker 배포

Worker는 공개 사이트와 별도로 배포한다.

```text

Worker Source Change

    |

    v

GitHub Actions

    |

    v

Type Check

    |

    v

Worker Tests

    |

    v

Wrangler Deploy

```

Worker의 시크릿은 GitHub Repository에 저장하지 않는다.

Cloudflare 대시보드 또는 Wrangler Secret 관리 기능을 이용한다.

### 9.4 콘텐츠 변경 후 공개 반영

관리자 변경 사항은 GitHub Repository에 Commit된 시점에 원본에 반영된다.

그러나 공개 페이지는 즉시 변경되지 않는다.

GitHub Actions가 성공적으로 빌드하고 GitHub Pages에 배포한 이후 공개 사이트에 반영된다.

따라서 관리자 UI에서는 다음 상태를 구분하는 것이 바람직하다.

- 저장 중

- 저장 성공

- 배포 대기

- 배포 중

- 배포 완료

- 배포 실패

GitHub Commit 성공과 Pages 배포 성공은 서로 다른 상태다.

관리자 화면은 저장 성공(Commit) 뒤 공개 사이트의 `version.json`(DD-020)을 5초 간격으로 읽어 저장한 커밋이 보이면 "반영됨"으로 표시한다. 10분 안에 보이지 않으면 확인하지 못했다고 안내한다. 그동안 머리글의 진행 막대가 경과 시간과 배포 단계(대기·빌드·PDF 생성·배포)를 보이고 실패와 취소를 알린다. 단계는 공개 저장소의 GitHub Actions 기록을 브라우저가 로그인 없이 읽으므로 GitHub App 권한을 더하지 않는다. 로그인 없는 조회는 IP당 시간당 60번으로 제한되므로 단계마다 실측한 최소 소요 시간이 지난 뒤에만 10초 간격(평소보다 오래 걸리면 30초 간격)으로 조회한다. 한도를 넘으면 단계 대신 보통 걸리는 시간으로 진행을 예상한다. 연속 저장은 Pages 배포 대기열에서 마지막 커밋만 배포되므로 마지막으로 저장한 커밋을 기다린다. Pages는 `max-age=600`이라 이미 열어 둔 공개 페이지는 강력 새로고침이 필요할 수 있다.

## 10. 장애 및 예외 처리

| 상황 | 처리 |

|---|---|

| GitHub OAuth 실패 | 로그인 실패 안내 |

| Allowlist 불일치 | 403 반환 |

| 세션 만료 | 401 반환 및 재로그인 유도 |

| GitHub App Token 발급 실패 | 502 외부 서비스 오류 처리 |

| 저장소 파일 없음 | 404 반환 |

| JSON 검증 실패 | 422 반환 |

| Repository HEAD 불일치 | 412 반환 |

| Reference 갱신 경쟁 충돌 | 409 반환 |

| GitHub API Rate Limit | 재시도 가능 여부 판단 후 오류 반환 |

| GitHub Actions 실패 | 배포 실패 상태 표시 |

| 이미지 파일 없음 | 빌드 검증 실패 |

외부 API 오류를 내부 오류로 무조건 변환하지 않는다.

오류 코드와 로그를 통해 원인을 구분할 수 있어야 한다.

## 11. 보안 경계

### 11.1 브라우저에 노출 가능한 정보

- 공개 프로젝트 데이터

- 공개 프로필 정보

- 공개 GitHub 링크

- 공개 Notion 링크

- 관리자 화면의 UI 코드

### 11.2 브라우저에 노출하면 안 되는 정보

- GitHub App Private Key

- GitHub OAuth Client Secret

- 세션 서명 키

- Installation Token

- 관리자 API 내부 권한 검증 정보

### 11.3 저장소 변경 보호

- 파일 경로를 서버에서 결정한다.

- 사용자 입력으로 임의의 GitHub 경로를 지정할 수 없도록 한다.

- 프로젝트 ID 형식을 검증한다.

- JSON 파일을 쓰기 전에 스키마 검증을 수행한다.

- 삭제 및 수정 대상의 존재 여부를 확인한다.

- Git SHA를 이용해 동시 수정 충돌을 방지한다.

## 12. 확장 가능성 및 제약

### 12.1 현재 구조의 장점

- 별도 DB 운영 비용 없음

- GitHub Commit 기반 변경 이력 확보

- 정적 페이지로 빠른 공개 사이트 제공

- 관리자 기능과 공개 기능의 실행 경계 분리

- 콘텐츠 추가 및 수정 절차 단순화

### 12.2 현재 구조의 한계

- GitHub API Rate Limit에 영향을 받음

- 콘텐츠 변경 후 빌드 및 배포 시간이 필요함

- GitHub Pages 배포 상태에 따라 공개 반영 지연 발생

- 정적 페이지이므로 방문자별 동적 콘텐츠 제공에 적합하지 않음

- Stateless 세션은 즉시 폐기 기능에 제약이 있음

### 12.3 확장 기준

다음 요구가 발생하면 구조 변경을 검토한다.

| 요구 사항 | 검토 대상 |

|---|---|

| 관리자 및 사용자 증가 | 별도 인증 시스템 |

| 즉시 세션 폐기 | KV 또는 세션 저장소 |

| 콘텐츠 변경 빈도 증가 | 별도 CMS 또는 DB |

| 검색 및 필터 복잡도 증가 | 검색 인덱스 |

| 대량 이미지 관리 | Object Storage |

| 배포 시간 단축 | 증분 빌드 또는 별도 배포 구조 |

현재 규모에서는 별도 DB를 도입하지 않는다.

## 13. 확정 사항과 구현 전 검증 사항

### 확정 사항

- GitHub Pages를 공개 사이트 호스팅으로 사용
- Cloudflare Workers를 관리자 API로 사용
- GitHub Repository를 콘텐츠 원본으로 사용
- GitHub App User Authorization으로 사용자 인증
- Installation Access Token으로 Repository 접근
- OAuth State 및 PKCE S256 적용
- OAuth 임시 데이터는 AES-GCM 암호화된 단기 HttpOnly 쿠키에 저장
- Stateless Session은 8시간 유효
- 공개 상세 페이지는 프로젝트 ID별 SSG
- 관리자 페이지는 `/admin/` 단일 진입점과 Fragment Routing 사용
- 모든 Repository 변경은 Git Data API 기반 Commit으로 처리
- Branch Reference 갱신은 `force=false`
- 모든 쓰기 요청의 기준 SHA는 `If-Match`로 전달
- 이미지 업로드는 Worker가 담당하고 파생 이미지는 GitHub Actions에서 생성
- 콘텐츠 변경 후 GitHub Actions를 통한 재빌드 및 배포

### 구현 전 검증 사항

- React Router 정적 사전 렌더링과 Vite 빌드 설정
- GitHub Pages의 프로젝트별 정적 경로 직접 접근
- `/admin/` 단일 진입점 및 Fragment Routing
- 사용자 지정 도메인과 Worker API 간 쿠키·CORS 동작
- GitHub App OAuth 및 Installation Token 발급
- AES-GCM OAuth 상태 쿠키의 암호화·복호화 및 만료 처리
- Git Data API의 Tree·Commit·Reference 갱신 충돌 처리
- Worker 업로드 요청 크기 및 GitHub API 제한
- GitHub Actions 배포 실패 상태 확인 방식

이 항목들은 실제 개발 환경에서 통합 테스트를 수행한 뒤 최종 확정한다.
