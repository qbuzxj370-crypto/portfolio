# API Specification

## 1. 문서 목적

본 문서는 포트폴리오 관리자 기능에서 사용하는 HTTP API의 계약을 정의한다.

API 구현은 `apps/worker`에서 담당하며, 프론트엔드는 정의된 요청·응답 형식에 따라 API를 호출한다.

### 설계 목표

- 관리자 인증 및 세션 관리
- 프로젝트 CRUD
- 프로젝트 일괄 정렬
- 카테고리 및 기술 스택 옵션 관리
- 요청 데이터 검증
- GitHub 저장소 변경의 일관성 보장
- 동시 수정 충돌 방지
- 일관된 HTTP 상태 코드 및 오류 응답

## 2. 공통 규칙

### 2.1 Base URL

개발 환경:

```text
http://localhost:8787/api          Worker 직접
http://localhost:5174/api          관리자 개발 서버가 Worker로 전달 (관리자 화면은 이쪽을 쓴다)
```

운영 환경 (DD-017, 관리자 화면과 동일 출처):

```text
https://portfolio-api.qbuzxj370.workers.dev/api
```

사용자 도메인은 쓰지 않는다(DEPLOYMENT 2.3).

### 2.2 HTTP 규칙

| 항목 | 규칙 |
|---|---|
| Protocol | HTTPS |
| Data Format | JSON |
| Character Encoding | UTF-8 |
| Content-Type | JSON API: application/json; image upload: multipart/form-data |
| Authentication | Session Cookie |
| API Prefix | `/api` |

GET 요청에는 요청 본문을 사용하지 않는다. 일반 데이터 API는 JSON을 사용하며, 이미지 업로드 API만 `multipart/form-data`를 사용한다.

JSON 요청에는 다음 헤더를 사용한다.

```http
Content-Type: application/json
Accept: application/json
```

### 2.3 인증

인증이 필요한 API는 세션 쿠키를 사용한다.

관리자 화면 요청 예시 (동일 출처라 상대 경로, 쿠키는 기본으로 실린다):

```ts
const response = await fetch("/api/projects", {
  credentials: "same-origin",
  headers: { Accept: "application/json" },
});
```

세션 쿠키는 브라우저 JavaScript에서 접근할 수 없도록 HttpOnly 속성을 적용한다.

### 2.4 CSRF 방어

상태를 변경하는 요청은 다음 조건을 검증한다.

- 허용된 Origin인지 확인
- 세션 유효성 확인
- CSRF 토큰 검증
- 허용된 HTTP Method인지 확인

CSRF 토큰은 `GET /auth/me` 응답으로 발급하는 세션 바인딩 HMAC Synchronizer Token이다. 동일 출처 요청처럼 `Origin` 헤더가 없으면 `Sec-Fetch-Site: same-origin`일 때만 발급한다 (SECURITY 6.2).

관리자 프론트엔드는 변경 요청에 다음 헤더를 포함한다.

```http
X-CSRF-Token: {csrf_token}
```

CORS 허용 Origin은 실제 포트폴리오 도메인으로 제한한다. 모든 쓰기 요청에는 직전 조회 또는 쓰기 응답의 `ETag` 값을 `If-Match`로 전달한다 (11.1 참조).

### 2.5 응답 규칙

성공 응답은 엔드포인트별로 정의한 JSON 형식을 사용한다.

실패 응답은 공통 오류 형식을 사용한다.

## 3. 공통 응답 구조

### 3.1 성공 응답

성공 응답은 리소스 또는 작업 결과를 반환한다.

예시:

```json
{
  "data": {
    "id": "plotter",
    "title": "Plotter"
  }
}
```

리소스가 없는 작업은 HTTP 204를 반환할 수 있다.

### 3.2 오류 응답

공통 형식:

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

| 필드 | 타입 | 설명 |
|---|---|---|
| code | string | 기계 판독용 오류 코드 |
| message | string | 사용자 또는 개발자에게 전달할 설명 |
| details | object \| null | 추가 오류 정보 |
| requestId | string | 요청 추적용 식별자 |

`requestId`는 서버 로그와 오류 응답을 연결하기 위한 값이다.

민감한 정보, 토큰, Private Key, 내부 스택 트레이스는 응답에 포함하지 않는다.

### 3.3 Validation Error

입력 데이터 검증 실패:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed.",
    "details": {
      "fields": [
        {
          "path": "title",
          "message": "Required field."
        },
        {
          "path": "period.start",
          "message": "Invalid month format."
        }
      ]
    },
    "requestId": "req_123456"
  }
}
```

필드 오류는 배열로 반환한다.

프론트엔드는 `path`를 이용해 해당 입력 필드에 오류를 표시할 수 있다.

## 4. HTTP 상태 코드

| Status | Code | 설명 |
|---|---|---|
| 200 | OK | 조회 및 수정 성공 |
| 201 | CREATED | 리소스 생성 성공 |
| 204 | NO_CONTENT | 삭제 성공 |
| 400 | BAD_REQUEST | 잘못된 요청 형식 |
| 401 | UNAUTHORIZED | 인증되지 않음 |
| 403 | FORBIDDEN | 권한 없음 또는 CSRF 검증 실패 |
| 404 | NOT_FOUND | 리소스 없음 |
| 405 | METHOD_NOT_ALLOWED | 경로는 있으나 허용하지 않는 메서드 |
| 409 | CONFLICT | ID 충돌 또는 Reference 갱신 경쟁 충돌 |
| 412 | PRECONDITION_FAILED | If-Match의 Repository HEAD 불일치 |
| 413 | PAYLOAD_TOO_LARGE | 요청 본문 또는 이미지 크기 초과 |
| 415 | UNSUPPORTED_MEDIA_TYPE | 지원하지 않는 업로드 형식 |
| 422 | VALIDATION_ERROR | 데이터 검증 실패 |
| 428 | PRECONDITION_REQUIRED | If-Match 헤더 누락 |
| 429 | RATE_LIMITED | 요청 제한 초과 |
| 500 | INTERNAL_ERROR | 내부 서버 오류 |
| 502 | UPSTREAM_ERROR | 외부 서비스 오류 |
| 503 | SERVICE_UNAVAILABLE | 외부 서비스 일시적 이용 불가 |

외부 GitHub API의 상태 코드를 그대로 프론트엔드에 노출하지 않는다. Worker가 내부 오류 코드로 변환한다.

### 4.1 공통 응답 헤더와 상태 확인

- 모든 응답에 `X-Request-Id`를 붙인다. 오류 응답 본문의 `requestId`와 같은 값이다.
- `GET /api/health`: 인증 없이 Worker 동작을 확인한다. 응답 `{"data":{"status":"ok","service":"portfolio-api"}}`

## 5. Authentication API

인증 API는 사용자 신원 확인과 세션 관리를 담당한다.

### 5.1 GET `/auth/me`

<badge color="success">인증 불필요</badge>

현재 세션 및 관리자 권한 상태를 조회한다.

요청:

```http
GET /api/auth/me
```

성공 응답:

```json
{
  "data": {
    "authenticated": true,
    "user": {
      "id": 12345678,
      "login": "github-user"
    },
    "csrfToken": "csrf-token-value",
    "expiresAt": "2026-11-10T15:00:00Z"
  }
}
```

비인증 응답:

```json
{
  "data": {
    "authenticated": false,
    "user": null,
    "csrfToken": null,
    "expiresAt": null
  }
}
```

상태 코드:

- 200: 조회 성공

인증되지 않은 상태도 정상 조회 결과이므로 401을 반환하지 않는다.

`csrfToken`은 요청의 `Origin`이 허용 Origin일 때만 준다. 토큰이 세션과 Origin에 함께 묶이기 때문이다. 주소창에서 직접 연 요청처럼 `Origin`이 없으면 `authenticated`는 true여도 `csrfToken`은 null이다.

세션이 유효해도 그 사용자가 현재 allowlist에 없으면 비인증으로 응답한다.

### 5.2 GET `/auth/login`

<badge color="success">인증 불필요</badge>

GitHub OAuth 인증을 시작한다.

요청:

```http
GET /api/auth/login
```

처리:

1. OAuth state 및 PKCE `code_verifier` 생성
2. State와 Verifier를 AES-GCM으로 암호화한 10분 유효 HttpOnly 쿠키에 저장
3. PKCE `code_challenge` 및 `code_challenge_method=S256` 생성
4. GitHub App User Authorization URL 생성
5. GitHub 로그인 페이지로 Redirect

응답:

```http
302 Found
Location: https://github.com/login/oauth/authorize?...
```

로그인 요청은 브라우저의 최상위 페이지 이동으로 수행한다.

OAuth 상태 쿠키는 10분 후 만료되며 Callback 성공 또는 실패 후 만료 처리한다.

### 5.3 GET `/auth/callback`

<badge color="success">OAuth 검증</badge>

GitHub OAuth 인증 결과를 처리한다.

요청:

```http
GET /api/auth/callback?code={authorization_code}&state={state}
```

처리:

1. 암호화된 OAuth 상태 쿠키 복호화
2. State 및 만료 시각 검증
3. Authorization Code와 PKCE Code Verifier 교환
4. GitHub User 정보 조회
5. GitHub User ID 기반 관리자 allowlist 검증
6. 세션 생성
7. 세션 쿠키 설정 및 OAuth 상태 쿠키 만료
8. 관리자 화면으로 Redirect

성공 응답:

```http
302 Found
Location: https://portfolio-api.qbuzxj370.workers.dev/admin/
Set-Cookie: __Host-admin_session=...
```

실패 상황:

- state 불일치
- Authorization Code 오류
- GitHub 사용자 정보 조회 실패
- allowlist 불일치

실패 응답:

```http
302 Found
Location: https://portfolio-api.qbuzxj370.workers.dev/admin/#/login?error={code}
```

| `error` 값 | 상황 |
|---|---|
| `oauth_failed` | state 불일치, OAuth 상태 쿠키 만료·변조, Code 교환 실패, 사용자 정보 조회 실패 |
| `not_allowed` | allowlist 불일치 |

Callback은 브라우저의 최상위 이동이므로 JSON 오류 대신 관리자 로그인 화면으로 Redirect한다. 세션 쿠키는 설정하지 않고 OAuth 상태 쿠키는 만료시킨다. 상세 원인은 응답에 노출하지 않고 `requestId`와 함께 로그에만 남긴다.

allowlist에 없는 사용자는 관리자 세션을 발급받을 수 없다.

OAuth callback에서 Access Token을 브라우저 응답 본문에 전달하지 않는다.

### 5.4 POST `/auth/logout`

<badge color="warning">인증 필요</badge>

현재 세션을 종료한다.

요청:

```http
POST /api/auth/logout
X-CSRF-Token: {csrf_token}
```

처리:

1. 세션 확인
2. CSRF 검증
3. 세션 쿠키 만료 처리

성공 응답:

```http
204 No Content
```

Stateless 세션을 사용하는 경우 쿠키 만료는 브라우저 측 세션 제거를 의미한다. 이미 발급된 세션의 즉시 강제 폐기 기능과는 구분한다.

## 6. Project API

모든 프로젝트 API는 관리자 인증과 권한 검증이 필요하다.

프로젝트 데이터 구조는 `DATA_MODEL.md`를 따른다.

### 6.1 GET `/projects`

<badge color="success">인증 필요</badge>

전체 프로젝트를 조회한다.

요청:

```http
GET /api/projects
```

응답 Header:

```http
ETag: "repository-head-sha"
```

성공 응답:

```json
{
  "data": {
    "items": [
      {
        "id": "plotter",
        "title": "Plotter",
        "description": "AI 기반 영상 기획 도구",
    "flow": [],
    "glossary": [],
        "flow": [],
        "glossary": [],
        "period": {
          "start": "2026-01",
          "end": null
        },
        "type": "personal",
        "teamSize": null,
        "categories": [
          "side"
        ],
        "role": [
          "백엔드 개발"
        ],
        "techStack": [
          "fastapi",
          "postgresql"
        ],
        "projectTech": [],
        "availability": null,
        "problems": [],
        "features": [],
        "projectTech": [],
    "availability": null,
    "problems": [],
    "features": [],
    "highlights": [
          "6-node FSM 기반 워크플로 구현"
        ],
        "figures": [],
        "decisions": [],
        "troubleshooting": [],
        "results": [],
        "verification": [],
        "collaboration": [],
        "retrospective": { "keep": [], "problem": [], "try": [] },
        "aiUsage": [],
        "recognition": [],
        "hiddenSections": [],
        "links": {
          "notion": null,
          "github": null,
          "demo": null,
          "video": null,
          "extra": []
        },
        "image": "/images/projects/plotter.webp",
        "diagram": null,
        "visible": true,
        "featured": true,
        "order": 1
      }
    ]
  }
}
```

정렬 순서는 `order` 오름차순이다.

`ETag` 응답 Header의 Repository HEAD를 후속 변경 요청의 `If-Match`에 전달한다. Repository HEAD를 조건부 요청의 단일 기준으로 사용한다.

상태 코드:

- 200: 조회 성공
- 401: 인증 실패
- 403: 권한 없음
- 502: GitHub API 오류

### 6.2 GET `/projects/:id`

<badge color="success">인증 필요</badge>

특정 프로젝트를 조회한다.

요청:

```http
GET /api/projects/plotter
```

응답 Header:

```http
ETag: "repository-head-sha"
```

성공 응답:

```json
{
  "data": {
    "id": "plotter",
    "title": "Plotter",
    "description": "AI 기반 영상 기획 도구",
    "period": {
      "start": "2026-01",
      "end": null
    },
    "type": "personal",
    "teamSize": null,
    "categories": [
      "side"
    ],
    "role": [
      "백엔드 개발"
    ],
    "techStack": [
      "fastapi"
    ],
    "highlights": [],
    "figures": [],
    "decisions": [],
    "troubleshooting": [],
    "results": [],
    "verification": [],
    "collaboration": [],
    "retrospective": { "keep": [], "problem": [], "try": [] },
    "aiUsage": [],
    "recognition": [],
    "hiddenSections": [],
    "links": {
      "notion": null,
      "github": null,
      "demo": null,
      "video": null,
      "extra": []
    },
    "image": null,
    "diagram": null,
    "visible": true,
    "featured": false,
    "order": 1
  },
  "meta": {
    "fileSha": "file-sha"
  }
}
```

구현(Phase 7)은 `meta`를 생략한다. GraphQL 한 번으로 전체 콘텐츠를 읽어 파일 SHA가 필요 없고, 조건부 요청은 `ETag`(Repository HEAD)만 쓰기 때문이다.

`fileSha`는 서버 내부 진단 및 대상 파일 식별을 위한 메타데이터다. 조건부 요청에는 응답 Header의 `ETag`에 포함된 Repository HEAD만 사용한다. `headSha` 본문 필드는 `ETag`와 중복되므로 구현에서는 생략할 수 있다.

상태 코드:

- 200: 조회 성공
- 401: 인증 실패
- 403: 권한 없음
- 404: 프로젝트 없음
- 502: GitHub API 오류

### 6.3 POST `/projects`

새 프로젝트를 생성한다. `order`는 클라이언트가 결정하지 않으며 Worker가 현재 프로젝트의 최대 order + 1로 할당한다.

요청:

```http
POST /api/projects
Content-Type: application/json
X-CSRF-Token: {csrf_token}
If-Match: "repository-head-sha"
```

요청 본문은 `DATA_MODEL.md`의 Project 생성 입력 구조를 따른다. `order`를 뺀 모든 필드(4.2)를 포함하며 `order`는 포함하지 않는다.

처리:

1. 인증, Origin 및 CSRF 검증
2. `If-Match`와 현재 Repository HEAD 비교
3. 요청 데이터 Zod 검증
4. 프로젝트 ID 중복 확인
5. 카테고리 및 기술 스택 참조 검증
6. 이미지 경로 및 파일 존재 여부 검증
7. Worker가 `max(order) + 1` 할당
8. Git Data API로 프로젝트 JSON Blob 및 Tree 생성
9. 기준 Commit을 Parent로 하는 Commit 생성
10. Branch Reference를 `force=false`로 갱신

성공 응답은 `201 Created`이며 생성된 Project와 `commitSha`, `commitUrl`을 반환한다.

상태 코드:

- 201: 생성 성공
- 401: 인증 실패
- 403: 권한 또는 CSRF 검증 실패
- 409: Reference 갱신 경쟁 충돌 또는 ID 충돌
- 412: `If-Match`의 Repository HEAD 불일치
- 422: 스키마 또는 참조 검증 실패
- 502: GitHub API 오류

파일 경로는 `apps/web/src/content/projects/{id}.json`이다.

### 6.4 PUT `/projects/:id`

기존 프로젝트를 수정한다.

요청:

```http
PUT /api/projects/plotter
Content-Type: application/json
X-CSRF-Token: {csrf_token}
If-Match: "repository-head-sha"
```

요청 본문은 `DATA_MODEL.md`의 Project 구조를 따른다. URL ID와 본문 ID가 일치해야 하며 `order`는 읽기 전용이다. 요청에 포함한다면 기존 값과 일치해야 하고, 다른 값이면 `422`로 거부한다. 일반 수정 요청으로 정렬 순서를 변경할 수 없다.

처리:

1. 인증, Origin 및 CSRF 검증
2. 현재 Repository HEAD 조회 및 `If-Match` 비교
3. URL ID와 본문 ID 일치 확인
4. 기존 프로젝트 존재 여부 확인
5. Zod 및 전체 참조 무결성 검증
6. 변경 대상 Blob 및 Tree 생성
7. 기준 Commit을 Parent로 하는 Commit 생성
8. Branch Reference를 `force=false`로 갱신

성공 응답:

```json
{
  "data": {
    "id": "plotter",
    "commitSha": "commit-sha",
    "commitUrl": "https://github.com/..."
  }
}
```

상태 코드:

- 200: 수정 성공
- 400: URL ID와 본문 ID 불일치
- 401: 인증 실패
- 403: 권한 또는 CSRF 검증 실패
- 404: 프로젝트 없음
- 409: Reference 갱신 경쟁 충돌
- 412: Repository HEAD 불일치
- 422: 데이터 검증 실패
- 502: GitHub API 오류

### 6.5 DELETE `/projects/:id`

프로젝트를 삭제한다. 삭제 후 `order` 연속성을 유지하기 위해 대상 JSON 삭제와 나머지 프로젝트의 order 재정렬을 하나의 Commit으로 처리한다.

요청:

```http
DELETE /api/projects/plotter
X-CSRF-Token: {csrf_token}
If-Match: "repository-head-sha"
```

처리:

1. 인증, Origin 및 CSRF 검증
2. Repository HEAD 검증
3. 프로젝트 존재 여부 확인
4. 나머지 프로젝트 목록 조회
5. 삭제 대상 JSON 제거 및 나머지 order 재할당
6. 모든 변경을 하나의 Git Tree 및 Commit으로 생성
7. Branch Reference를 `force=false`로 갱신

성공 응답은 `204 No Content`다.

상태 코드:

- 204: 삭제 성공
- 401: 인증 실패
- 403: 권한 또는 CSRF 검증 실패
- 404: 프로젝트 없음
- 409: Reference 갱신 경쟁 충돌
- 412: Repository HEAD 불일치
- 502: GitHub API 오류

프로젝트 삭제 시 이미지 파일은 즉시 삭제하지 않는다. 다른 프로젝트의 참조 여부를 확인한 후 별도 정리 절차를 수행한다.

## 7. Project Reorder API

### 7.1 PUT `/projects/reorder`

전체 프로젝트의 정렬 순서를 일괄 변경한다. 여러 JSON 파일을 수정하므로 Git Data API를 이용해 단일 Commit으로 처리한다.

요청:

```http
PUT /api/projects/reorder
Content-Type: application/json
X-CSRF-Token: {csrf_token}
If-Match: "repository-head-sha"
```

요청 본문:

```json
{
  "items": [
    { "id": "plotter", "order": 1 },
    { "id": "daily-recall", "order": 2 },
    { "id": "team-blackbox", "order": 3 }
  ]
}
```

### 7.2 검증 규칙

- 요청 ID에 중복이 없어야 한다.
- 현재 프로젝트 전체 ID와 요청 ID 집합이 일치해야 한다.
- 모든 프로젝트의 order가 포함되어야 한다.
- order는 1부터 시작하는 연속 정수여야 한다.
- `If-Match`의 Repository HEAD가 현재 HEAD와 일치해야 한다.

### 7.3 처리 흐름

1. 인증, Origin 및 CSRF 검증
2. 현재 Branch HEAD 조회
3. `If-Match`와 현재 HEAD 비교
4. 전체 프로젝트 목록 및 JSON 조회
5. ID 집합과 order 검증
6. 변경된 JSON의 Blob 생성
7. 하나의 Tree 및 Commit 생성
8. Branch Reference를 `force=false`로 갱신
9. Commit SHA 반환

### 7.4 성공 응답

```json
{
  "data": {
    "updatedCount": 3,
    "commitSha": "commit-sha",
    "commitUrl": "https://github.com/..."
  }
}
```

상태 코드:

- 200: 정렬 변경 성공
- 401: 인증 실패
- 403: 권한 또는 CSRF 검증 실패
- 409: Reference 갱신 경쟁 충돌
- 412: Repository HEAD 불일치
- 422: ID 집합 또는 order 검증 실패
- 502: GitHub API 오류

Reference 갱신이 실패하면 성공으로 간주하지 않는다.

요청한 순서가 현재와 같으면 커밋을 만들지 않고 `updatedCount: 0`, `commitSha`는 현재 HEAD, `commitUrl: null`을 돌려준다.

## 8. Option API

옵션 종류는 서버에서 허용한 목록으로 제한한다.

MVP에서 허용하는 값:

```text
categories
tech-stack
```

클라이언트가 임의의 파일 경로를 전달할 수 없도록 한다.

`tech-stack`은 응답 `data`와 수정 요청 본문에 `items`와 함께 `groups`를 포함하고, 각 항목은 `group`을 가진다. 구조는 `DATA_MODEL.md` 5.1~5.2를 따르며 `techStackListSchema`로 검증한다. 아래 예시는 `categories` 기준이다.

### 8.1 GET `/options/:type`

<badge color="success">인증 필요</badge>

옵션 목록을 조회한다.

요청:

```http
GET /api/options/categories
```

응답 Header:

```http
ETag: "repository-head-sha"
```

성공 응답:

```json
{
  "data": {
    "type": "categories",
    "items": [
      {
        "id": "side",
        "label": "사이드 프로젝트",
        "active": true,
        "order": 1
      },
      {
        "id": "contest",
        "label": "공모전·해커톤",
        "active": true,
        "order": 2
      }
    ]
  },
  "meta": {
    "fileSha": "file-sha"
  }
}
```

상태 코드:

- 200: 조회 성공
- 401: 인증 실패
- 403: 권한 없음
- 404: 지원하지 않는 옵션 종류
- 502: GitHub API 오류

### 8.2 PUT `/options/:type`

옵션 목록을 전체 교체한다.

요청:

```http
PUT /api/options/categories
Content-Type: application/json
X-CSRF-Token: {csrf_token}
If-Match: "repository-head-sha"
```

요청 본문:

```json
{
  "items": [
    {
      "id": "side",
      "label": "사이드 프로젝트",
      "active": true,
      "order": 1
    },
    {
      "id": "contest",
      "label": "공모전·해커톤",
      "active": true,
      "order": 2
    },
    {
      "id": "course",
      "label": "수업·교육과정",
      "active": false,
      "order": 3
    }
  ]
}
```

처리:

1. 인증, Origin 및 CSRF 검증
2. 옵션 종류 allowlist 검증
3. `If-Match`와 Repository HEAD 비교
4. Zod 스키마 및 ID/order 검증
5. 전체 프로젝트의 Option 참조 여부 확인
6. 참조 중인 Option 삭제 시도 거부
7. Git Data API로 단일 파일 Commit
8. Branch Reference를 `force=false`로 갱신

성공 응답에는 `type`, `updatedCount`, `commitSha`, `commitUrl`을 포함한다.

상태 코드:

- 200: 수정 성공
- 401: 인증 실패
- 403: 권한 또는 CSRF 검증 실패
- 404: 지원하지 않는 옵션 종류
- 409: Reference 갱신 경쟁 충돌
- 412: Repository HEAD 불일치
- 422: 옵션 검증 실패 또는 참조 중인 옵션 삭제 시도
- 502: GitHub API 오류

구현(Phase 8): 응답의 `meta`는 생략한다(6.2와 같은 이유). 요청 내용이 저장된 파일과 똑같으면 커밋하지 않고 422를 돌려준다. 기술 항목의 `icon` slug가 `simple-icons`에 있는지는 Worker가 확인하지 않고 배포 빌드에서 확인한다(Worker에 아이콘 패키지 전체를 넣지 않기 위해).

옵션 ID는 변경할 수 없다. 프로젝트에서 참조 중인 옵션은 `active: false`로 비활성화할 수 있지만 삭제할 수 없다. `tech-stack`에서 기술 항목이 참조하는 그룹은 삭제할 수 없으며, 위반 시 `422`를 반환한다.

### 8.3 프로필·홈 섹션 (DD-021)

<badge color="success">인증 필요</badge>

| 요청 | 파일 | 스키마 |
|---|---|---|
| `GET /api/profile`, `PUT /api/profile` | `apps/web/src/content/profile.json` | `profileSchema` (DATA_MODEL 10.1) |
| `GET /api/sections`, `PUT /api/sections` | `apps/web/src/content/sections.json` | `sectionListSchema` (DATA_MODEL 10.2) |

- 조회는 `data`에 파일 내용 전체, `ETag`에 저장소 HEAD.
- 수정은 파일 전체 교체. 옵션(8.2)과 같은 순서로 처리한다: 인증·Origin·CSRF → `If-Match` → 본문 Zod 검증(GitHub 호출 전) → HEAD 비교 → 바뀐 스냅샷으로 전체 콘텐츠 재검증 → 커밋 하나.
- 저장 형식은 스키마 필드 순서, 2칸 들여쓰기, 끝 줄바꿈. 내용이 같으면(서식만 달라도) 커밋하지 않고 422.
- 파일 경로는 서버가 정한다. 클라이언트는 경로를 보내지 않는다.

상태 코드: 200, 401, 403, 409, 412, 422, 428, 502 (옵션과 같다)

### 8.4 지원 화면 (DD-026)

<badge color="success">인증 필요</badge>

| 요청 | 동작 |
|---|---|
| `GET /api/applications` | `items`: 지원 화면 전체, `notes`: 주소별 업체 메모(없으면 키가 없다), `bases`: 기준으로 고를 수 있는 화면(`id`가 `null`이면 메인 화면)과 새 화면의 시작값 |
| `POST /api/applications` | 추가. 201 |
| `PUT /api/applications/:id` | 전체 교체. 본문의 `id`가 다르면 주소 변경이며 이전 파일 삭제와 새 파일 추가가 한 커밋이다 |
| `DELETE /api/applications/:id` | 삭제. 204 |

- 본문은 `applicationSaveSchema`(DATA_MODEL 10.4의 지원 화면에 `note: { company, memo }`를 더한 것)다. 처리 순서와 `ETag`·`If-Match` 규칙은 8.3과 같다.
- 겹치는 주소, 없는 기준 화면·프로젝트·기술 그룹은 422다. 공개 중인 프로젝트가 하나 이상 있어야 한다. 겹치는 주소를 409로 보내지 않는 이유는 화면이 409를 저장소 충돌로 보고 다시 저장을 권하기 때문이다.
- 커밋 기록도 공개이므로 커밋 메시지에는 주소만 적는다.
- `note`는 GitHub에 보내지 않고 Workers KV에 주소를 키로 저장한다. 두 값이 모두 비어 있으면 키를 지운다. 검증 → 메모 저장 → 커밋 순서이고 주소 변경과 삭제에서는 커밋 뒤에 이전 키를 지운다.
- 지원 화면이 그대로이고 메모만 바뀌었으면 커밋하지 않고 200과 `commitSha: null`을 돌려준다.

상태 코드: 200, 201, 204, 401, 403, 404, 409, 412, 422, 428, 502

## 9. Image API

### 9.1 POST `/images`

관리자가 프로젝트 원본 이미지를 업로드한다.

요청:

```http
POST /api/images
Content-Type: multipart/form-data
X-CSRF-Token: {csrf_token}
If-Match: "repository-head-sha"
```

Form field:

- `file`: 이미지 파일
- `projectId`: 대상 프로젝트 ID (파일명 slug 용도. 신규 프로젝트 생성 전 업로드를 허용하므로 프로젝트가 존재하지 않아도 된다)

처리:

1. 인증, Origin 및 CSRF 검증
2. Repository HEAD 검증
3. `projectId` 형식 검증 (프로젝트 존재 여부는 요구하지 않음)
4. 파일 크기 제한 확인
5. MIME Type, 확장자 및 실제 파일 시그니처 검증
6. 서버가 고유 파일명 생성
7. Git Data API로 원본 이미지 Blob 및 Commit 생성
8. Branch Reference를 `force=false`로 갱신

저장 위치:

- Repository 경로: `apps/web/public/images/projects/{generated-filename}`
- Project JSON에 저장할 공개 경로: `/images/projects/{generated-filename}`

성공 응답:

```json
{
  "data": {
    "image": "/images/projects/plotter-a1b2c3.webp",
    "commitSha": "commit-sha",
    "commitUrl": "https://github.com/..."
  }
}
```

이미지 업로드 Commit과 프로젝트 JSON 수정 Commit은 분리한다. 업로드 이후 JSON 저장이 실패하면 미참조 이미지가 남을 수 있으므로 별도 정리 작업에서 참조 여부를 확인한다.

Worker는 크기와 파일 시그니처를 검증하고, 전체 이미지 디코딩은 GitHub Actions의 Sharp 빌드 단계에서 수행한다. 허용 포맷은 JPEG, PNG, WebP이며 SVG와 GIF는 제외한다. 최대 파일 크기는 Worker 요청 제한과 GitHub API 전송 크기를 확인한 뒤 구현 전에 확정한다. 클라이언트가 제공한 파일명이나 경로를 Repository 경로로 직접 사용하지 않는다.

구현(Phase 8):

- 최대 크기는 잠정 2MB(`MAX_IMAGE_BYTES`). 빌드 검증(`scripts/images.ts`)과 같은 값이다
- 파일명은 `{projectId}-{16진수 6자리}.{jpg|png|webp}`. 확장자는 파일 시그니처로 정한다. 같은 이름이 이미 있으면 덮어쓰지 않고 409
- 브라우저가 보낸 MIME이 시그니처와 다르면 415
- 이미지는 Git Data API Blob(base64)으로 먼저 올리고 Tree에서 참조한다

상태 코드:

- 201: 업로드 성공
- 400: multipart 형식 오류
- 401: 인증 실패
- 403: 권한 또는 CSRF 검증 실패
- 409: Reference 갱신 경쟁 충돌
- 412: Repository HEAD 불일치
- 413: 파일 크기 초과
- 415: 지원하지 않는 미디어 형식
- 422: 이미지 파일 시그니처 또는 요청 데이터(`projectId` 형식 포함) 검증 실패
- 502: GitHub API 오류

## 10. API와 GitHub API 매핑

| Worker API | GitHub API | 목적 |
|---|---|---|
| GET `/projects` | Contents API / Git Data API | 프로젝트 조회 |
| GET `/projects/:id` | Contents API | 단일 프로젝트 조회 |
| POST `/projects`, PUT/DELETE `/projects/:id` | Git Data API | 프로젝트 변경 Commit |
| PUT `/projects/reorder` | Git Data API | 다중 파일 단일 Commit |
| GET `/options/:type` | Contents API | 옵션 조회 |
| PUT `/options/:type` | Git Data API | 옵션 변경 Commit |
| GET `/applications` | GraphQL API | 지원 화면 조회 |
| POST `/applications`, PUT/DELETE `/applications/:id` | Git Data API | 지원 화면 변경 Commit |
| POST `/images` | Git Data API | 이미지 Blob 및 Commit |

모든 저장소 쓰기 작업은 공통 Repository Write Service를 사용한다. Contents API는 조회에 사용할 수 있으나 쓰기에는 사용하지 않는다.

Worker는 GitHub App JWT로 Installation Access Token을 발급받아 필요한 저장소에 접근한다. 프론트엔드는 GitHub API의 구체적인 구조를 알 필요가 없다.

## 11. 동시 수정 및 충돌 처리

### 11.1 Repository HEAD 기반 조건부 요청

모든 쓰기 요청은 `If-Match` 헤더에 조회 시점의 Repository HEAD SHA를 ETag 형식으로 전달한다.

예:

```http
ETag: "repository-head-sha"
If-Match: "repository-head-sha"
```

GET `/projects`, GET `/projects/:id`, GET `/options/:type` 응답은 현재 Repository HEAD를 `ETag` 헤더로 반환한다.

모든 쓰기 성공 응답(200, 201, 204)도 갱신된 Repository HEAD를 `ETag` 헤더로 반환한다. 이 값은 응답 본문의 `commitSha`와 같다. 클라이언트는 재조회 없이 이 값을 다음 쓰기 요청의 `If-Match`로 사용한다. 예를 들어 이미지 업로드 직후의 프로젝트 저장은 업로드 응답의 `ETag`를 사용한다.

프론트엔드와 API의 Origin이 다르므로 Worker는 `Access-Control-Expose-Headers: ETag`를 설정한다. 이 헤더가 없으면 브라우저 JavaScript가 `ETag`를 읽을 수 없다.

쓰기 API는 현재 HEAD와 `If-Match`를 비교한다.

- 불일치: `412 Precondition Failed`
- 일치: Git Data API Commit 생성 절차 진행

기존 `X-Repository-Head` 헤더는 사용하지 않는다. `If-Match`와 같은 값을 중복 전달하지 않는다.

### 11.2 Git Data API Commit

쓰기 작업은 다음 순서로 처리한다.

1. 기준 Branch HEAD 조회
2. 요청의 `If-Match`와 비교
3. 변경 Blob 생성
4. 기준 Tree를 바탕으로 새 Tree 생성
5. 기준 Commit을 Parent로 하는 새 Commit 생성
6. Branch Reference 갱신 (`force=false`)

파일 SHA는 서버 내부에서 대상 파일의 존재와 변경 내용을 확인하는 데 사용할 수 있지만, API의 조건부 요청 기준은 Repository HEAD로 통일한다.

### 11.3 경쟁 상태 및 충돌

HEAD 사전 검증 이후 다른 요청이 먼저 Commit할 수 있다. 이 경우 이전 Commit을 Parent로 생성한 Commit의 Reference 갱신은 Fast-forward 조건을 만족하지 못하므로 실패할 수 있다.

- Reference 갱신 실패: `409 Conflict`
- 사전 HEAD 불일치: `412 Precondition Failed`
- 충돌 시 기존 데이터를 덮어쓰지 않음
- 최신 데이터를 다시 조회하도록 클라이언트에 안내

GitHub API의 Blob 및 Commit 객체 생성과 Reference 갱신은 하나의 원격 트랜잭션이 아니다. Reference 갱신 성공 여부를 저장소 반영의 최종 기준으로 삼는다. 실패한 시도에서 참조되지 않는 Git 객체가 남을 수 있으며, 이를 콘텐츠 파일이 반영된 것으로 취급하지 않는다.

### 11.4 다중 파일 변경

삭제 후 order 재정렬, Reorder 등 여러 파일을 변경하는 작업은 모든 변경을 하나의 Tree와 하나의 Commit으로 처리한다.

단일 Commit에 포함되지 않은 일부 파일만 반영되는 상태를 허용하지 않는다.

## 12. 배포 상태 API

관리자 변경 사항의 저장과 공개 배포는 별개의 작업이다.

MVP에서는 콘텐츠 저장 API와 배포 상태 조회 기능을 분리한다.

### 12.1 배포 상태 확인

후속 구현 대상으로 다음 API를 고려한다.

```http
GET /api/deployments/latest
```

응답 예시:

```json
{
  "data": {
    "status": "in_progress",
    "commitSha": "commit-sha",
    "createdAt": "2026-11-10T12:00:00Z",
    "completedAt": null,
    "url": null
  }
}
```

상태:

```text
queued
in_progress
success
failure
cancelled
```

Worker가 GitHub Actions 실행 상태를 조회해 반환하는 구조를 사용한다.

해당 기능은 MVP의 핵심 CRUD 이후 구현한다.

## 13. 보안 및 입력 검증

### 13.1 공통 검증

- Content-Type 확인
- JSON 파싱 오류 처리
- 요청 본문 크기 제한
- Zod 스키마 검증
- 관리자 인증
- 권한 검증
- CSRF 검증
- Origin 검증

### 13.2 경로 검증

GitHub 파일 경로는 Worker에서 결정한다.

클라이언트는 프로젝트 ID만 전달한다.

다음과 같은 입력을 거부한다.

- `../` 경로 조작
- 허용되지 않은 ID 형식
- 허용되지 않은 옵션 종류
- 임의 저장소 경로
- 허용되지 않은 파일 확장자

### 13.3 시크릿 보호

다음 정보는 응답 및 로그에 기록하지 않는다.

- GitHub App Private Key
- OAuth Client Secret
- Installation Token
- 세션 서명 키
- OAuth Access Token
- 세션 쿠키 원문

## 14. API 구현 우선순위

### 1단계: 인증

- GET `/auth/me`
- GET `/auth/login`
- GET `/auth/callback`
- POST `/auth/logout`

### 2단계: 프로젝트 조회 및 CRUD

- GET `/projects`
- GET `/projects/:id`
- POST `/projects`
- PUT `/projects/:id`
- DELETE `/projects/:id`

### 3단계: 옵션 관리

- GET `/options/:type`
- PUT `/options/:type`

### 4단계: 일괄 정렬

- PUT `/projects/reorder`

### 5단계: 이미지 관리

- POST `/images`
- 이미지 업로드 검증 및 저장소 반영

### 6단계: 운영 기능

- GET `/deployments/latest`
- GitHub Actions 상태 확인
- 배포 실패 안내

## 15. 확정 사항

- 모든 관리자 API는 Worker를 통해 접근
- 인증은 세션 쿠키 사용
- 상태 변경 요청은 CSRF 검증
- 요청 및 응답은 JSON 사용 (이미지 업로드 요청만 `multipart/form-data`)
- 모든 입력은 Worker에서 검증
- 프로젝트 ID는 URL과 요청 본문에서 일치해야 함
- 모든 쓰기 요청은 `If-Match`의 Repository HEAD 기반 충돌 검증
- 일괄 정렬은 하나의 Git Commit으로 처리
- 옵션 종류는 서버 allowlist로 제한
- GitHub Commit 성공과 Pages 배포 성공을 별도 상태로 취급
- API 오류는 공통 형식으로 반환

## 16. 구현 전 검증 사항

- Cloudflare Worker의 라우팅 및 미들웨어 구성
- OAuth state 생성·검증·만료 처리
- 세션 쿠키 및 CSRF 토큰 구현
- CORS와 credentials 설정
- Git Data API의 Blob·Tree·Commit 생성 및 Reference 갱신 충돌 처리
- GitHub API Rate Limit 처리
- 요청 본문 크기 및 입력 제한
- API 계약에 대한 단위 및 통합 테스트
