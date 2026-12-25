# Security

## 1. 문서 목적

본 문서는 포트폴리오 사이트의 보안 경계, 인증 및 인가 정책, 데이터 보호 규칙, 공격 대응 방식을 정의한다.

보안 설계의 핵심 목표:

- 관리자만 콘텐츠를 변경할 수 있도록 제한
- GitHub 저장소 접근 권한 최소화
- 사용자 인증과 저장소 접근 인증 분리
- 브라우저에 시크릿이 노출되지 않도록 방지
- 위조 요청 및 비인가 API 호출 차단
- 잘못된 입력으로 인한 데이터 손상 방지
- GitHub Actions 및 배포 환경의 권한 최소화

## 2. 보안 원칙

### 2.1 기본 원칙

| 원칙 | 적용 내용 |
|---|---|
| Least Privilege | 각 구성요소에 필요한 최소 권한만 부여 |
| Defense in Depth | 하나의 보안 장치에 의존하지 않고 여러 방어 계층 적용 |
| Separation of Duties | 사용자 인증과 저장소 접근 인증 분리 |
| Server-side Validation | 클라이언트 검증과 별개로 서버에서 재검증 |
| Secret Isolation | 시크릿은 서버 환경에만 보관 |
| Fail Closed | 인증 및 권한 검증 실패 시 요청 거부 |
| Auditability | 주요 변경 작업의 수행 주체와 결과 추적 |

### 2.2 보안 경계

```text
[ Public Browser ]
       |
       | HTTPS
       v
[ GitHub Pages ]
       |
       | API Request
       v
[ Cloudflare Worker ]
       |
       +---- Authentication
       |
       +---- Authorization
       |
       +---- CSRF Validation
       |
       +---- Input Validation
       |
       v
[ GitHub API ]
       |
       v
[ Portfolio Repository ]
```

각 구성요소의 책임:

- GitHub Pages: 공개 화면과 관리자 UI 제공
- Cloudflare Worker: 인증, 인가, 입력 검증 및 저장소 변경
- GitHub App: 저장소 접근 권한 제공
- GitHub Repository: 콘텐츠 원본과 변경 이력 보관

브라우저는 GitHub API에 직접 쓰기 요청을 보내지 않는다.

## 3. 위협 모델

### 3.1 보호 대상

| 대상 | 보호 목적 |
|---|---|
| GitHub App Private Key | App 인증 및 Installation Token 발급 보호 |
| GitHub Client Secret | OAuth 인증 정보 보호 |
| Session Secret | 세션 위조 방지 |
| Cloudflare API Token | Worker 배포 권한 보호 |
| Project JSON | 콘텐츠 무결성 보호 |
| Option JSON | 분류 데이터 무결성 보호 |
| 업체 메모 (Workers KV) | 지원 업체와 진행 상황의 비공개 유지. 관리자 인증을 거친 API만 읽고 저장소·커밋·로그에 남기지 않음 |
| GitHub Repository | 무단 변경 및 삭제 방지 |
| 관리자 계정 | 관리자 권한 탈취 방지 |

### 3.2 주요 위협

| 위협 | 공격 방식 | 대응 |
|---|---|---|
| Account Impersonation | 타인의 GitHub 계정으로 위장 | OAuth 검증 및 관리자 allowlist |
| OAuth CSRF | 위조된 OAuth callback 유도 | State 검증 및 PKCE |
| Session Hijacking | 세션 쿠키 탈취 | HTTPS, HttpOnly, Secure, 만료 |
| Session Fixation | 공격자가 지정한 세션 재사용 | 로그인 성공 시 세션 재발급 |
| CSRF | 관리자 브라우저를 이용한 위조 요청 | CSRF Token 및 Origin 검증 |
| XSS | 악성 스크립트 실행 | 출력 인코딩 및 CSP |
| Path Traversal | 파일 경로 조작 | 서버 측 ID 및 경로 검증 |
| Unauthorized Write | 비관리자의 저장소 변경 | API 인증 및 권한 검사 |
| Data Tampering | JSON 데이터 변조 | Zod 검증 및 Git History |
| Secret Leakage | 시크릿 노출 | Cloudflare Secrets 및 로그 필터링 |
| Supply Chain Attack | 악성 패키지 또는 Action 사용 | Lockfile 및 SHA 고정 |

### 3.3 보안 우선순위

MVP 구현에서 다음 순서로 방어한다.

1. 관리자 인증 및 인가
2. 세션과 CSRF 방어
3. GitHub 저장소 접근 권한 제한
4. 서버 측 입력 검증
5. 동시 수정 및 데이터 무결성 보호
6. CI/CD 공급망 보안
7. 운영 로그 및 보안 점검

## 4. 인증 구조

### 4.1 인증 주체 구분

GitHub App은 세 가지 인증 주체를 지원한다.

| 인증 주체 | 인증 수단 | 목적 |
|---|---|---|
| GitHub App | App JWT | Installation Token 발급 |
| App Installation | Installation Access Token | 저장소 API 접근 |
| GitHub User | User Access Token | 로그인 사용자 식별 및 사용자 대리 작업 |

본 프로젝트에서는 다음 구조를 사용한다.

- GitHub User 인증: GitHub App User Authorization의 Web Application Flow
- 관리자 권한: 서버 측 allowlist
- 저장소 접근: GitHub App Installation Access Token

사용자 인증 토큰을 저장소 접근 토큰으로 대체하지 않는다.

### 4.2 GitHub OAuth 로그인

인증 흐름:

```text
[Admin Browser]
      |
      | GET /auth/login
      v
[Cloudflare Worker]
      |
      +---- Generate state
      |
      +---- Generate PKCE verifier
      |
      +---- Generate code_challenge
      |
      +---- Store temporary OAuth context
      |
      v
[GitHub Authorization]
      |
      | User Authorization
      v
[Worker Callback]
      |
      +---- Verify state
      |
      +---- Verify PKCE
      |
      +---- Exchange authorization code
      |
      +---- Retrieve GitHub User
      |
      +---- Check Admin Allowlist
      |
      +---- Issue Session
      |
      v
[Admin Browser]
```

### 4.3 OAuth 요청

GitHub App의 사용자 인증 URL:

```text
https://github.com/login/oauth/authorize
```

요청 파라미터:

| 파라미터 | 목적 |
|---|---|
| client_id | GitHub App 식별 |
| redirect_uri | 인증 callback 주소 |
| state | OAuth 요청 위조 방지 |
| code_challenge | PKCE 검증 |
| code_challenge_method | S256 사용 |

`scope` 파라미터는 보내지 않는다. GitHub App 사용자 인증은 scope를 사용하지 않으며 권한은 App 설정으로 정해진다. User Access Token은 사용자 식별 직후 폐기하고 저장하거나 갱신하지 않는다.

`state`는 암호학적으로 안전한 난수로 생성한다.

`code_verifier`는 충분한 엔트로피를 가진 난수로 생성하고 S256 방식으로 `code_challenge`를 계산한다.

OAuth 임시 데이터는 인증 시도마다 생성한 `state`, PKCE `code_verifier`, 발급 시각을 하나의 객체로 묶는다.

MVP에서는 이 객체를 256-bit AES-GCM으로 암호화한 `__Host-oauth_tx` HttpOnly 쿠키에 저장한다.

- `Secure`
- `HttpOnly`
- `SameSite=Lax`
- `Path=/`
- `Domain` 미지정
- `Max-Age=600` (10분)
- AES-GCM nonce는 암호화마다 새로 생성
- 암호화 키는 Cloudflare Secrets에 저장

서명만 적용한 평문 쿠키는 기밀성을 제공하지 않으므로 PKCE `code_verifier` 저장 방식으로 사용하지 않는다. 브라우저가 임의로 전달한 `state` 또는 `code_verifier`를 신뢰하지 않는다.

### 4.4 OAuth Callback 검증

callback에서 다음 순서로 검증한다.

1. `code` 및 `state` 존재 여부 확인
2. 저장된 OAuth 요청 정보 조회
3. 전달된 `state`와 저장된 값 비교
4. OAuth 요청 만료 여부 확인
5. PKCE `code_verifier` 검증
6. GitHub에 authorization code 교환 요청
7. GitHub User API로 사용자 식별
8. 관리자 allowlist 검사
9. 신규 세션 발급

검증에 실패하면 세션을 발급하지 않는다.

구현(Phase 6): 사용자 조회가 끝나면 성공·실패와 관계없이 `DELETE /applications/{client_id}/token`으로 User Access Token을 폐기한다. 실패 원인은 `requestId`와 함께 Worker 로그에만 남기고, 토큰·코드·쿠키 값은 로그에 쓰지 않는다.

로그인은 시작한 브라우저에서 끝나야 한다. OAuth 상태 쿠키는 `/auth/login`을 연 브라우저에만 있으므로, 다른 브라우저에서 GitHub 승인을 마치면 `oauth_failed`가 된다.

OAuth `state`는 인증 시도에 결합해 검증한다. Callback 처리 후 성공·실패와 관계없이 OAuth 상태 쿠키를 만료 처리한다. Authorization Code 자체도 GitHub에서 일회성으로 교환한다.

### 4.5 관리자 allowlist

GitHub 계정 이름만으로 관리자를 식별하지 않는다.

GitHub User API에서 반환되는 변경되지 않는 사용자 ID를 기준으로 관리자를 확인한다.

예시:

```text
ADMIN_USER_IDS=12345678,23456789
```

쉼표로 구분한 GitHub User ID 목록이며 Worker 환경 변수(`vars`)로 설정한다. 값이 비어 있거나 파싱할 수 없으면 모든 로그인을 거부한다.

검증 규칙:

- 사용자 ID가 allowlist에 존재해야 한다.
- allowlist에 없는 계정은 로그인 거부
- 관리자 계정의 사용자 이름 변경은 권한에 영향을 주지 않음
- allowlist는 Worker 환경 변수 `ADMIN_USER_IDS`로 관리
- 브라우저에서 전달한 관리자 여부는 신뢰하지 않음

관리자 계정이 여러 개로 늘어날 경우 역할 기반 권한 관리(RBAC)를 별도 검토한다.

## 5. 세션 관리

### 5.1 세션 발급

OAuth 인증과 관리자 권한 검증이 완료된 후 세션을 발급한다.

세션에 포함할 정보:

```json
{
  "sub": "github-user-id",
  "iat": 1790000000,
  "exp": 1790028800,
  "jti": "random-session-id"
}
```

- `sub`: GitHub 사용자 ID
- `iat`: 발급 시각
- `exp`: 만료 시각
- `jti`: 세션 식별용 난수

세션 쿠키는 서명으로 무결성을 보장한다. payload에는 시크릿을 포함하지 않는다.

세션 서명에 사용하는 키는 Cloudflare Secrets에 저장한다.

### 5.2 쿠키 정책

세션 쿠키:

```http
Set-Cookie: __Host-admin_session=...;
  Path=/;
  Secure;
  HttpOnly;
  SameSite=Lax
```

적용 규칙:

| 속성 | 목적 |
|---|---|
| Secure | HTTPS에서만 전송 |
| HttpOnly | JavaScript 접근 차단 |
| SameSite=Lax | 교차 사이트 요청 제한 |
| Path=/ | 전체 API 경로에 적용 |
| __Host- | Domain 미지정 및 Secure 강제 |

`Domain` 속성은 지정하지 않는다.

세션 쿠키는 API 호스트에 한정한다.

### 5.3 세션 검증

보호 대상 API 요청마다 다음을 확인한다.

1. 세션 쿠키 존재 여부
2. 서명 검증
3. 만료 시각 확인
4. 세션 발급 시각 검증
5. 사용자 ID 확인
6. 현재 allowlist 포함 여부 확인

인증이 필요한 API에서 세션 검증이 실패하면 `401 Unauthorized`를 반환한다.

관리자 권한이 없으면 `403 Forbidden`을 반환한다.

### 5.4 세션 만료 및 갱신

MVP 정책:

- 세션 유효 시간: 8시간
- 만료된 세션은 재사용하지 않음
- 로그인 성공 시 새로운 세션 발급
- 로그아웃 시 브라우저 쿠키 삭제
- 세션 만료 후 재인증 요구

세션 갱신은 만료 전후의 사용자 활동을 기준으로 별도 정책을 적용할 수 있다.

### 5.5 Stateless Session의 한계

서버 측 세션 저장소 없이 서명된 쿠키만 사용하는 방식은 구현이 간단하지만 다음 한계가 있다.

- 쿠키를 탈취한 공격자의 세션을 서버에서 즉시 폐기하기 어려움
- 로그아웃은 브라우저 쿠키 삭제일 뿐, 탈취된 쿠키의 무효화를 보장하지 않음
- 세션별 강제 만료 및 관리 기능이 제한됨

MVP에서는 짧은 세션 만료 시간과 allowlist 재검증으로 위험을 줄인다.

향후 즉시 세션 폐기가 필요하면 Cloudflare KV 또는 D1을 이용한 서버 측 세션 저장 구조를 도입한다.

이 경우 세션 ID만 쿠키에 저장하고 서버에서 세션 유효성을 조회하는 방식을 사용한다.

## 6. CSRF 방어

### 6.1 적용 대상

세션 쿠키를 사용하는 상태 변경 API에 적용한다.

대상:

- POST
- PUT
- PATCH
- DELETE

GET 요청은 상태를 변경하지 않아야 한다.

### 6.2 CSRF Token

MVP에서는 세션에 결합된 HMAC 기반 Synchronizer Token 방식을 사용한다.

- `GET /auth/me` 응답에서 인증된 세션에 대한 CSRF Token을 반환한다.
- Token에 묶는 Origin은 요청의 `Origin` 헤더다. 동일 출처 GET에는 브라우저가 `Origin`을 붙이지 않으므로(DD-017로 관리자 화면이 동일 출처), `Sec-Fetch-Site: same-origin`이면 화면 출처(`FRONTEND_ORIGIN`)를 쓴다. 이 헤더는 브라우저가 정하고 스크립트가 바꿀 수 없다. 둘 다 없으면 Token을 주지 않는다.
- 관리자 프론트엔드는 Token을 메모리에 보관한다.
- 상태 변경 요청에 `X-CSRF-Token` 헤더로 전달한다.
- Worker는 SHA-256 HMAC을 사용해 현재 세션의 `jti` 및 허용 Origin을 입력으로 Token을 계산·검증한다.
- 비교는 timing-safe 방식으로 수행한다.
- 로그아웃 및 세션 만료 시 클라이언트 메모리의 Token도 폐기한다.

처음 설계는 관리자 화면이 API와 다른 출처(Pages)에 있어 Double Submit Cookie 방식을 쓸 수 없었다. 동일 출처로 바꾼 뒤(DD-017)에도 세션 바인딩 토큰을 유지한다: 쿠키를 스크립트가 읽을 필요가 없고, CSRF Token은 인증 세션 없이는 유효하지 않다.

### 6.3 Origin 검증

상태 변경 요청은 다음 Origin만 허용한다.

```text
https://portfolio.example.com
```

검증 규칙:

- `Origin` 헤더가 있으면 정확히 일치해야 함
- `Origin`이 없는 경우 `Referer`를 보조적으로 확인
- 둘 다 확인할 수 없으면 상태 변경 요청 거부
- `Origin: null` 거부
- 문자열 부분 일치 방식 금지
- 임의의 하위 도메인 허용 금지

다음과 같은 Origin은 허용하지 않는다.

```text
https://portfolio.example.com.attacker.com
https://attacker-portfolio.example.com
http://portfolio.example.com
```

### 6.4 Fetch Metadata

가능한 경우 `Sec-Fetch-Site`도 확인한다.

상태 변경 요청에서 다음 값은 거부한다.

```text
cross-site
```

Fetch Metadata는 보조 방어 계층으로 사용한다.

브라우저가 해당 헤더를 제공하지 않는 경우에도 Origin 및 CSRF Token 검증을 수행한다.

## 7. CORS 정책

### 7.1 허용 Origin

관리자 화면과 API가 Worker 한 출처라(DD-017) 운영에서 교차 출처 요청은 없다. 허용 Origin(`FRONTEND_ORIGIN`)은 Origin 검증·CSRF 토큰 계산·CORS에 함께 쓰인다.

```text
운영: https://portfolio-api.qbuzxj370.workers.dev   (Worker 자신)
로컬: http://localhost:5174                         (관리자 개발 서버)
```

와일드카드 `*`는 사용하지 않는다.

### 7.2 허용 설정

허용 Origin에서 온 교차 출처 요청에만 붙는 헤더 (예: 로컬에서 출처가 다른 도구로 API를 부를 때). 동일 출처 요청에는 쓰이지 않는다.

```http
Access-Control-Allow-Origin: http://localhost:5174
Access-Control-Allow-Credentials: true
Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS
Access-Control-Allow-Headers: Content-Type, X-CSRF-Token, If-Match
Access-Control-Expose-Headers: ETag
Vary: Origin
```

`ETag`는 CORS 기본 노출 헤더가 아니므로 `Access-Control-Expose-Headers`로 명시한다. 누락하면 프론트엔드가 `If-Match` 값을 얻을 수 없다.

실제 사용하지 않는 HTTP Method는 제거한다.

### 7.3 CORS 검증

- 허용 목록과 정확히 일치하는 Origin만 응답
- 허용되지 않은 Origin에는 CORS 허용 헤더를 반환하지 않음
- `Access-Control-Allow-Credentials: true`와 와일드카드 Origin을 함께 사용하지 않음
- OPTIONS Preflight 요청을 별도로 처리
- CORS를 인증이나 인가의 대체 수단으로 사용하지 않음

CORS는 브라우저의 응답 접근 제어이며 서버 API 자체의 접근 권한을 보장하지 않는다.

## 8. GitHub App 권한 관리

### 8.1 App 권한

GitHub App은 전용 저장소에만 설치한다.

필요한 권한만 부여한다.

| 권한 | 접근 수준 | 목적 |
|---|---|---|
| Contents | Read and Write | JSON 및 이미지 변경 |
| Metadata | Read-only | Repository 메타데이터 조회 |

Issues, Pull Requests, Administration 등 프로젝트 운영에 필요하지 않은 권한은 부여하지 않는다.

### 8.2 Installation 범위

- 대상 Repository만 선택적으로 설치
- 모든 Repository 접근 권한 사용 금지
- Installation ID는 서버 설정으로 관리
- 사용자 입력으로 Installation ID를 변경하지 못하도록 제한

### 8.3 Installation Access Token

발급 흐름:

```text
[Cloudflare Worker]
       |
       v
[GitHub App Private Key]
       |
       v
[Generate App JWT]
       |
       v
[GitHub API]
       |
       v
[Installation Access Token]
       |
       v
[Repository Contents API]
```

보안 규칙:

- App JWT는 RS256으로 서명
- JWT 만료 시간은 10분 이내
- Installation Token은 1시간 유효
- 필요한 Repository와 Permission만 지정
- Token은 브라우저에 전달하지 않음
- Token은 로그에 기록하지 않음
- 만료된 Token은 새로 발급

가능하면 Installation Token 발급 시 대상 Repository와 Contents 권한만 명시적으로 제한한다.

### 8.4 사용자 권한과 App 권한의 차이

GitHub App Installation Token은 설치된 App의 권한으로 동작한다.

따라서 현재 관리자 브라우저에서 로그인한 GitHub 사용자의 개별 Repository 권한과 동일하다고 간주하지 않는다.

이 프로젝트에서는 서버 측 관리자 allowlist가 관리자 API 사용자를 제한하고, GitHub App Installation 권한이 저장소 접근 범위를 제한한다.

사용자 개인의 GitHub 권한을 반드시 그대로 반영해야 하는 요구사항이 생기면 User Access Token 기반 접근으로 변경하거나 별도의 권한 검증을 추가한다.

## 9. API 접근 제어

### 9.1 인증 불필요 API

인증 없이 접근 가능한 API:

| API | 접근 정책 |
|---|---|
| GET `/auth/me` | 세션 상태 확인 |
| GET `/auth/login` | OAuth 인증 시작 |
| GET `/auth/callback` | OAuth callback (State 및 PKCE 검증) |

`GET /auth/me`는 인증되지 않은 경우에도 정상 응답을 반환한다.

Worker는 공개 콘텐츠 조회 API를 제공하지 않는다. 공개 사이트는 빌드 산출물만 사용한다.

### 9.2 관리자 전용 API

관리자 인증이 필요한 API:

| API | 접근 정책 |
|---|---|
| POST `/auth/logout` | 인증된 세션 종료 |
| GET `/projects` | 프로젝트 목록 조회 |
| GET `/projects/:id` | 프로젝트 상세 조회 |
| GET `/options/:type` | 옵션 목록 조회 |
| POST `/projects` | 프로젝트 생성 |
| PUT `/projects/:id` | 프로젝트 수정 |
| DELETE `/projects/:id` | 프로젝트 삭제 |
| PUT `/projects/reorder` | 프로젝트 정렬 |
| PUT `/options/:type` | 분류 목록 변경 |
| POST `/images` | 이미지 업로드 |

모든 관리자 API는 서버 측 세션 검증과 관리자 allowlist 검증을 수행한다.

상태 변경 API는 CSRF 검증도 수행한다.

### 9.3 API 보호 미들웨어

권장 처리 순서:

```text
Request
   |
   v
Method / Path Validation
   |
   v
CORS Validation
   |
   v
Session Validation
   |
   v
Admin Authorization
   |
   v
CSRF Validation
   |
   v
Input Validation
   |
   v
Business Logic
   |
   v
GitHub API
```

`/auth/me`, `/auth/login`, `/auth/callback`은 인증이 필요하지 않은 별도 경로로 처리한다.

모든 API에 무조건 관리자 인증을 적용하지 않는다.

## 10. 입력값 검증

### 10.1 기본 규칙

모든 외부 입력은 신뢰하지 않는다.

검증 대상:

- URL Path Parameter
- Query Parameter
- Request Body
- HTTP Header
- JSON 파일
- 이미지 파일
- OAuth Callback Parameter

클라이언트 측 검증은 사용자 편의를 위한 것이며 보안 검증은 서버에서 수행한다.

### 10.2 Zod 검증

공유 데이터 모델은 Zod 스키마로 검증한다.

서버에서 다음 작업을 수행하기 전에 반드시 검증한다.

- Project 생성
- Project 수정
- Project 삭제 대상 확인
- Project Reorder
- Option 변경

검증 실패 시 GitHub API를 호출하지 않는다.

### 10.3 ID 검증

프로젝트 ID는 다음 패턴을 적용한다.

```regex
^[a-z0-9]+(?:-[a-z0-9]+)*$
```

ID를 파일 경로에 직접 연결하기 전에 검증한다.

사용자 입력을 이용해 임의의 Repository 경로를 구성하지 않는다.

### 10.4 Path Traversal 방어

다음 입력은 거부한다.

```text
../
..
/
\
%2e%2e
%2f
```

단, 단순 문자열 필터만으로 경로 조작 방어를 완료했다고 간주하지 않는다.

서버가 허용한 ID를 기준으로 파일 경로를 결정한다.

예시:

```ts
function getProjectPath(id: string): string {
  const parsed = projectIdSchema.safeParse(id);

  if (!parsed.success) {
    throw new Error("INVALID_PROJECT_ID");
  }

  return `apps/web/src/content/projects/${parsed.data}.json`;
}
```

파일 경로를 클라이언트가 직접 지정하도록 하는 API는 제공하지 않는다.

### 10.5 JSON 검증

JSON 파일은 다음을 검증한다.

- 스키마 적합성
- ID와 파일명 일치
- 필수 필드 존재
- 허용되지 않은 필드 차단
- Option 참조 유효성
- order 중복 및 연속성
- 날짜 형식
- 링크 형식
- 이미지 경로 유효성

검증 실패 시 Commit을 생성하지 않는다.

### 10.6 이미지 검증

`POST /api/images`에 다음을 적용한다.

- 인증, Origin 및 CSRF 검증
- JPEG, PNG, WebP만 허용
- MIME Type, 확장자 및 파일 시그니처 일치 검증
- 최대 파일 크기 제한
- 서버에서 고유 파일명 및 저장 경로 생성
- SVG 및 GIF는 MVP에서 제외
- 업로드된 원본은 Git Data API로 저장
- GitHub Actions의 Sharp 단계에서 실제 이미지 디코딩 및 가로·세로 크기 검증
- 파생 이미지 생성 실패 시 배포 중단

Content-Type 헤더만으로 파일 형식을 신뢰하지 않는다. 최대 파일 크기는 Worker 요청 제한과 GitHub API 전송 크기를 확인한 뒤 구현 전에 확정한다.

## 11. 데이터 무결성

### 11.1 Repository HEAD 검증

모든 저장소 변경 요청은 조회 응답의 `ETag`를 `If-Match` 헤더로 전달한다.

```http
ETag: "repository-head-sha"
If-Match: "repository-head-sha"
```

`If-Match`는 Repository HEAD 하나만 표현한다. `X-Repository-Head`는 중복 헤더이므로 사용하지 않는다.

- `If-Match` 누락: `428 Precondition Required`
- 사전 HEAD 불일치: `412 Precondition Failed`
- 사전 검증 이후 Reference 갱신 경쟁 충돌: `409 Conflict`
- GitHub Reference 갱신은 `force=false`
- 충돌 시 기존 Commit을 덮어쓰지 않음

파일 SHA는 서버 내부의 대상 파일 검증 및 진단용 메타데이터로 사용할 수 있지만 API의 조건부 요청 기준으로 중복 전달하지 않는다.

### 11.2 Reorder 검증

정렬 API는 다음을 확인한다.

- 요청에 포함된 ID 집합이 현재 프로젝트 전체 ID 집합과 동일
- 중복 ID 없음
- 존재하지 않는 ID 없음
- order 값 중복 없음
- order 값이 1부터 시작하는 연속 정수
- Repository HEAD 일치

검증에 실패하면 Commit을 생성하지 않는다.

### 11.3 Option 참조 무결성

Option 변경 시 기존 Project에서 사용 중인 Option을 삭제할 수 없도록 한다.

기존 참조를 유지해야 하는 항목은 삭제 대신 비활성화한다.

서버에서 전체 Project 참조를 검사한 후 변경한다.

### 11.4 Commit 처리

모든 저장소 쓰기는 Git Data API 기반으로 처리한다.

1. 기준 Branch HEAD 조회
2. `If-Match` 검증
3. 변경 Blob 생성
4. 기준 Tree를 바탕으로 새 Tree 생성
5. 기준 Commit을 Parent로 하는 Commit 생성
6. Branch Reference를 `force=false`로 갱신

Blob 및 Commit 생성과 Reference 갱신은 별도 API 호출이다. Reference 갱신 성공을 실제 저장소 반영의 최종 기준으로 삼는다.

여러 파일을 변경하는 작업은 하나의 Tree 및 Commit으로 처리한다. GitHub API 호출 실패 또는 Reference 갱신 실패 시 성공 응답을 반환하지 않는다. 동시 수정 충돌은 사용자에게 명시적으로 반환하고 최신 데이터를 다시 불러오도록 한다.

## 12. XSS 및 콘텐츠 보안

### 12.1 출력 처리

Project JSON에 저장된 문자열을 HTML로 직접 삽입하지 않는다.

React의 기본 텍스트 렌더링을 우선 사용한다.

다음 기능은 별도 검증 없이 사용하지 않는다.

- `dangerouslySetInnerHTML`
- 임의 HTML 렌더링
- 외부 스크립트 삽입
- 검증되지 않은 Markdown HTML 변환

### 12.2 외부 링크

외부 링크는 허용 프로토콜을 제한한다.

기본 허용:

- `https:`
- 필요 시 `http:`는 개발 환경에서만 허용

다음 프로토콜은 거부한다.

- `javascript:`
- `data:`
- `vbscript:`
- `file:`

새 탭으로 여는 외부 링크는 다음 속성을 적용한다.

```html
<a
  href="https://example.com"
  target="_blank"
  rel="noopener noreferrer"
>
  External Link
</a>
```

### 12.3 Content Security Policy

GitHub Pages는 HTTP 응답 헤더를 설정할 수 없으므로 Web의 CSP는 HTML의 `<meta http-equiv="Content-Security-Policy">`로 적용한다. `<meta>` CSP에서는 `frame-ancestors`, `report-uri`, `sandbox`가 무시된다.

정책 예시 (`<meta>`의 `content` 값):

```http
Content-Security-Policy:
  default-src 'self';
  script-src 'self';
  style-src 'self';
  img-src 'self' data:;
  connect-src 'self' https://api.example.com;
  object-src 'none';
  base-uri 'self';
  form-action 'self' https://github.com
```

실제 빌드 결과와 OAuth 이동 흐름을 확인한 후 적용한다.

인라인 스크립트 또는 스타일이 필요한 경우 무분별하게 `unsafe-inline`을 허용하지 않는다.

React Router 사전 렌더링은 인라인 스크립트를 삽입하므로 `script-src 'self'`만으로는 동작하지 않을 수 있다. 정적 호스팅에서는 nonce를 쓸 수 없으므로 hash 기반 정책을 사용한다.

### 12.4 보안 헤더

관리자 화면은 Worker가 내보내므로(DD-017) 관리자 화면 응답에도 Worker가 헤더를 직접 붙인다. CSP는 `<meta>`가 아니라 헤더로 걸고 `frame-ancestors 'none'`을 포함한다. `connect-src`는 `'self'`에 공개 사이트 출처(`https://qbuzxj370-crypto.github.io`)와 GitHub API 출처(`https://api.github.com`)만 더한다. 저장 뒤 `version.json`으로 배포 반영을, 공개된 GitHub Actions 기록으로 배포 단계를 확인하기 위해서이며, 이 요청에는 쿠키와 사용자 정의 헤더를 싣지 않는다.

Worker API 응답에 다음 헤더를 적용한다. GitHub Pages가 제공하는 Web 응답에는 적용할 수 없으며, 이 한계를 수용한다.

```http
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
X-Frame-Options: DENY
Permissions-Policy: camera=(), microphone=(), geolocation=()
```

HTTPS를 기본으로 사용한다.

HSTS는 Worker API 호스트에만 적용할 수 있다. Web은 GitHub Pages의 Enforce HTTPS 설정을 사용한다.

(DD-017 이전 판단, 관리자 화면을 Pages에 둘 경우) Web에 `X-Frame-Options`를 적용할 수 없어도 관리자 UI의 클릭재킹 위험은 낮다. 다른 사이트의 iframe 안에서 발생한 API 요청에는 `SameSite=Lax` 세션 쿠키가 전송되지 않으며, Worker가 Origin을 검증한다. 이 판단은 통합 테스트에서 확인한다.

## 13. Secrets 관리

### 13.1 저장 위치

| 시크릿 | 저장 위치 |
|---|---|
| GitHub Client Secret | Cloudflare Secrets |
| GitHub App Private Key | Cloudflare Secrets |
| Session Secret | Cloudflare Secrets |
| OAuth Transaction Encryption Key | Cloudflare Secrets |
| CSRF Secret | Cloudflare Secrets |
| Cloudflare API Token | GitHub Actions Secrets |
| Local 개발용 시크릿 | `.dev.vars` |

운영 시크릿 관리 규칙:

- 운영 GitHub App Private Key는 `wrangler secret put`으로 등록한 뒤 로컬 사본을 삭제한다. Cloudflare Secrets는 등록 후 다시 읽을 수 없다.
- 로컬 `.dev.vars`에는 테스트 저장소에만 설치한 별도 GitHub App의 키를 사용한다. 운영 키를 로컬에 두지 않는다.
- `CLOUDFLARE_API_TOKEN`은 이 Worker의 배포에 필요한 범위로 제한한다. 계정 전체 권한 토큰을 사용하지 않는다.

### 13.2 금지 사항

다음 행위를 금지한다.

- 시크릿을 Git Repository에 Commit
- 시크릿을 프론트엔드 환경 변수에 저장
- 시크릿을 빌드 산출물에 포함
- API 응답으로 토큰 반환
- 로그에 Authorization Header 기록
- 오류 메시지에 Private Key 포함
- 테스트 코드에 운영 시크릿 사용

### 13.3 시크릿 유출 대응

시크릿이 노출되면 다음 절차를 수행한다.

1. 해당 토큰 또는 키 폐기
2. 새 시크릿 발급
3. Cloudflare 또는 GitHub Secrets 갱신
4. 관련 세션 및 토큰 무효화
5. GitHub Actions 및 Worker 로그 확인
6. 유출 경로 확인 및 수정

Git History에서 시크릿을 삭제하는 것만으로 유출 대응이 완료되지 않는다.

노출된 시크릿은 반드시 폐기하거나 교체한다.

## 14. GitHub Actions 보안

### 14.1 Workflow 권한

각 Workflow에 필요한 최소 권한만 선언한다.

기본값:

```yaml
permissions:
  contents: read
```

Pages 배포 Workflow에만 필요한 권한을 추가한다.

```yaml
permissions:
  contents: read
  pages: write
  id-token: write
```

불필요한 `write` 권한을 전역으로 부여하지 않는다.

### 14.2 Action 고정

GitHub Actions는 전체 Commit SHA로 고정한다.

```yaml
uses: actions/checkout@<FULL_COMMIT_SHA>
```

버전 태그만 사용하는 방식은 공급망 공격 위험이 있으므로 운영 Workflow에서는 피한다.

Action 업데이트 시 공식 저장소의 릴리스 및 Commit을 확인한다.

### 14.3 Pull Request 보안

- 외부 기여자의 Pull Request에서 운영 Secrets 사용 금지
- `pull_request_target` 사용 금지
- Pull Request 검증 단계에서 배포 권한 부여 금지
- 운영 배포는 보호된 기본 브랜치에서만 실행
- Workflow에서 임의 코드 실행 여부 검토

### 14.4 Dependency 보안

- Lockfile 필수
- CI에서 `--frozen-lockfile` 사용
- 패키지 업데이트 전 변경 사항 확인
- 의존성 취약점 점검
- 사용하지 않는 패키지 제거
- 설치 스크립트 및 실행 권한 검토

## 15. 로그 및 오류 처리

### 15.1 로그 기록 대상

기록 가능한 정보:

- Request ID
- 요청 경로 및 HTTP Method
- 요청 시각
- 처리 결과
- 오류 코드
- GitHub Commit SHA
- 관리자 GitHub User ID
- 인증 실패 횟수

### 15.2 로그 기록 금지 대상

다음 값은 기록하지 않는다.

- Session Cookie
- CSRF Token
- OAuth Authorization Code
- GitHub User Access Token
- Installation Access Token
- GitHub App Private Key
- Client Secret
- Session Secret
- 전체 Authorization Header

요청 Body는 기본적으로 로그에 남기지 않는다.

### 15.3 오류 응답

외부에 반환하는 오류 메시지는 내부 구현 세부사항을 노출하지 않는다.

예시:

```json
{
  "error": {
    "code": "UNAUTHORIZED",
    "message": "Authentication is required.",
    "details": null,
    "requestId": "req_123456"
  }
}
```

Stack Trace, GitHub API 응답 원문, 내부 경로, 시크릿을 반환하지 않는다.

내부 로그에는 Request ID를 기준으로 오류를 추적할 수 있도록 한다.

## 16. 요청 제한 및 남용 방지

### 16.1 Rate Limiting

다음 API에 요청 제한을 적용한다.

- OAuth 로그인 시작
- OAuth callback
- 로그인 실패가 반복되는 요청
- 프로젝트 생성 및 수정
- 프로젝트 삭제
- 프로젝트 일괄 정렬
- 옵션 변경

특히 OAuth 로그인 시도는 IP 및 요청 패턴을 기준으로 제한한다.

단, IP만으로 관리자를 식별하거나 권한을 판단하지 않는다.

### 16.2 요청 크기 제한

Request Body와 이미지 업로드에는 최대 크기를 설정한다.

JSON 요청은 예상 데이터 크기를 초과하면 거부한다.

이미지 업로드는 이미지 파일 크기 및 해상도 제한을 별도로 적용한다.

### 16.3 재시도

GitHub API 오류가 발생했을 때 무조건 재시도하지 않는다.

- 401: 인증 정보 확인
- 403: 권한 또는 API 제한 확인
- 404: 대상 데이터 존재 여부 확인
- 409: 충돌 여부 확인
- 422: 입력값 또는 API 요청 검증
- 429: Rate Limit 및 Retry-After 확인
- 5xx: 제한적인 재시도

Commit 요청이 타임아웃된 경우 실제 Commit 생성 여부를 먼저 확인한다.

결과를 확인하지 않은 채 같은 변경 요청을 반복하면 중복 Commit이 발생할 수 있다.

## 17. 보안 테스트

### 17.1 인증 테스트

- 비로그인 사용자의 관리자 API 접근 차단
- allowlist에 없는 GitHub 계정 차단
- 위조된 OAuth state 거부
- 잘못된 PKCE verifier 거부
- 만료된 OAuth 요청 거부
- 만료된 세션 거부
- 세션 위조 거부
- 로그아웃 이후 브라우저 세션 쿠키 삭제 확인

### 17.2 인가 테스트

- 일반 사용자의 프로젝트 생성 거부
- 일반 사용자의 프로젝트 수정 거부
- 일반 사용자의 프로젝트 삭제 거부
- 일반 사용자의 정렬 변경 거부
- 일반 사용자의 옵션 변경 거부
- `GET /auth/me`의 비인증 정상 응답

### 17.3 CSRF 및 CORS 테스트

- 허용되지 않은 Origin 거부
- `Origin: null` 거부
- CSRF Token 누락 요청 거부
- 잘못된 CSRF Token 거부
- 다른 세션의 CSRF Token 재사용 거부
- `cross-site` 상태 변경 요청 거부
- 허용되지 않은 Preflight 요청 거부

### 17.4 입력값 테스트

- 잘못된 Project ID 거부
- Path Traversal 입력 거부
- 잘못된 JSON 거부
- 허용되지 않은 필드 거부
- Option 참조 오류 거부
- 중복 order 거부
- 잘못된 이미지 형식 거부
- 과도한 Request Body 거부
- `javascript:` URL 거부

### 17.5 데이터 무결성 테스트

- `If-Match` 누락 요청 거부
- 오래된 Repository HEAD 요청 거부
- 중복 ID가 포함된 Reorder 요청 거부
- 프로젝트 일부만 포함한 Reorder 요청 거부
- 존재하지 않는 프로젝트 삭제 요청 거부
- 참조 중인 Option 삭제 거부
- GitHub Commit 실패 시 성공 응답 미반환

## 18. 사고 대응

### 18.1 관리자 계정 탈취

1. 관리자 allowlist에서 해당 사용자 ID 제거
2. 기존 세션 무효화
3. GitHub 계정의 인증 및 보안 설정 확인
4. GitHub App 접근 및 권한 확인
5. Repository 변경 이력 확인
6. 비정상 Commit 복구

### 18.2 GitHub App Private Key 유출

1. 유출된 Private Key 폐기
2. 새 Private Key 발급
3. Cloudflare Secrets 갱신
4. Installation Token 재발급
5. 비정상 GitHub API 요청 확인
6. 저장소 변경 이력 점검

### 18.3 Cloudflare API Token 유출

1. 기존 API Token 폐기
2. 새 API Token 발급
3. GitHub Actions Secrets 갱신
4. Worker 배포 이력 확인
5. 비정상 배포 여부 확인

### 18.4 콘텐츠 변조

1. GitHub Commit History 확인
2. 변조된 파일 식별
3. 정상 Commit 기준 데이터 복구
4. 콘텐츠 검증 및 빌드
5. GitHub Pages 재배포
6. 변조 원인 확인

## 19. 확정 사항

- GitHub App 사용자 인증 흐름 사용
- OAuth `state` 및 PKCE(S256) 적용
- GitHub User ID 기반 관리자 allowlist
- OAuth 임시 State 및 PKCE 데이터의 AES-GCM 암호화 쿠키 저장
- 사용자 인증과 Installation Token 기반 저장소 접근 분리
- GitHub App Private Key는 Cloudflare Secrets에 저장
- Installation Token은 Worker 내부에서만 사용
- 세션 쿠키는 HttpOnly, Secure, SameSite=Lax 적용
- 세션 쿠키에 `__Host-` 접두사 사용
- 세션 유효 시간은 MVP 기준 8시간
- 세션 바인딩 HMAC CSRF Token 및 Origin 검증 병행
- CORS 허용 Origin은 운영 포트폴리오 도메인으로 제한
- 모든 입력은 서버에서 Zod로 검증
- 프로젝트 ID와 파일 경로를 서버에서 검증
- `If-Match`의 Repository HEAD 기반 동시 수정 방지
- Git Data API 및 `force=false` Reference 갱신
- GitHub Actions 권한 최소화 및 Action SHA 고정
- 시크릿 로그 기록 금지
- 오류 응답에서 내부 구현 정보 제거

## 20. 구현 전 검증 사항

- GitHub App 사용자 인증 설정 및 callback URL 확정
- OAuth PKCE 및 AES-GCM OAuth 상태 쿠키 구현 검증
- HMAC Synchronizer Token의 세션 바인딩 및 timing-safe 검증 구현
- `<meta>` CSP와 React Router 사전 렌더링 인라인 스크립트(hash)의 호환 확인
- iframe 내 관리자 UI에서 세션 쿠키가 전송되지 않는지 확인
- Cloudflare Workers Rate Limiting 적용 방식 검토
- GitHub App Installation Token 발급 시 Repository 및 Permission 제한 확인
- GitHub App Private Key 교체 절차 테스트
- GitHub Actions 외부 Pull Request 보안 설정 확인
- 이미지 업로드 파일 검증 및 업로드 제한 구현
