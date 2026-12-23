# Testing

## 1. 문서 목적

본 문서는 포트폴리오 사이트의 테스트 전략, 테스트 범위, 테스트 환경, 테스트 데이터 및 품질 기준을 정의한다.

테스트의 주요 목적:

- 기능 요구사항 충족 여부 확인
- 데이터 모델 및 JSON 무결성 검증
- API 요청과 응답 계약 검증
- 인증 및 인가 정책 검증
- GitHub API 연동 동작 검증
- 정적 빌드 및 배포 결과 검증
- 변경 사항으로 인한 회귀 오류 방지

테스트는 개발 완료 후 수행하는 별도 작업이 아니라 기능 구현과 함께 작성하고 실행하는 것을 원칙으로 한다.

## 2. 테스트 전략

### 2.1 테스트 계층

| 테스트 종류 | 검증 대상 | 주요 목적 |
|---|---|---|
| Unit Test | 함수 및 모듈 | 개별 로직의 정확성 |
| Integration Test | 모듈 간 연동 | 구성요소 간 계약 검증 |
| API Test | HTTP API | 요청·응답 및 권한 검증 |
| E2E Test | 브라우저 사용자 흐름 | 실제 사용 시나리오 검증 |
| Build Test | 빌드 산출물 | 정적 콘텐츠 및 배포 파일 검증 |
| Deployment Test | 운영 환경 | 배포 및 서비스 정상 동작 확인 |

### 2.2 테스트 피라미드

```text
                 /\
                /  \
               / E2E\
              /------\
             /  API   \
            /----------\
           / Integration\
          /--------------\
         /   Unit Tests   \
        /__________________\
```

Unit Test를 가장 많이 작성하고, 테스트 실행 비용이 높은 E2E Test는 핵심 사용자 흐름에 집중한다.

### 2.3 테스트 원칙

- 테스트는 결정론적으로 실행되어야 한다.
- 외부 서비스의 응답에 의존하지 않는 테스트를 우선한다.
- 시간, 네트워크, 파일 시스템 등 외부 의존성은 격리하거나 제어한다.
- 성공 경로뿐 아니라 실패 경로도 검증한다.
- 테스트 간 데이터와 상태가 서로 영향을 주지 않도록 한다.
- 테스트 코드도 운영 코드와 동일한 품질 기준을 적용한다.
- 테스트 실패를 무시하거나 임의로 비활성화하지 않는다.

### 2.4 위험-테스트 추적성 매트릭스 (DD-020)

테스트는 개수가 아니라 막는 위험으로 관리한다. 새 위험이 생기면 이 표에 줄을 더하고, 비용이 가장 낮고 결과가 확정적인 계층에 테스트를 둔다. 상태: ✅ 있음, ⏸ 보류.

| 위험 | 막는 테스트 | 위치 | 상태 |
|---|---|---|---|
| 인증 없이·허용 목록 밖 계정이 쓰기 | 세션 없음 401, allowlist 제외, 위조·만료 세션 | Worker `auth.routes.test.ts`, `projects.routes.test.ts` | ✅ |
| OAuth 로그인 가로채기 | PKCE S256과 state 발급, OAuth 상태 쿠키 만료(10분) | Worker `auth.routes.test.ts` | ✅ |
| 〃 | state 불일치(다른 시도의 OAuth 상태 쿠키 재사용 포함), OAuth 상태 쿠키 없음, OAuth 상태 쿠키 변조 | 〃 | ✅ |
| 쿠키 속성 약화 | `__Host-`, `Secure`, `HttpOnly`, `SameSite=Lax` | 〃 | ✅ |
| CSRF·다른 출처의 쓰기 | 토큰 없음·다른 세션 토큰 거부, Origin 허용 목록, `null`, `cross-site`, Referer 대체 | Worker `index.test.ts`, `auth.routes.test.ts` | ✅ |
| 경로 조작으로 다른 파일 접근 | 업로드 `projectId`의 `../` | Worker `options-images.routes.test.ts` | ✅ |
| 〃 | URL 프로젝트 ID의 `..%2F`, `%2e%2e`, `..\` | Worker `projects.routes.test.ts` | ✅ |
| 위험한 링크 저장 | `javascript:`·`data:`·`http:` 링크 거부 | shared `content.test.ts` | ✅ |
| 저장된 문자열이 화면에서 실행 | 공개 컴포넌트 렌더링 결과의 이스케이프, `dangerouslySetInnerHTML` 금지(Biome) | web 렌더링 테스트(react-dom/server), lint | ✅ |
| 다른 곳의 변경을 덮어씀 | If-Match 없음 428·다름 412, ref 경쟁 409, 커밋 없음 | Worker `projects.routes.test.ts` | ✅ |
| 화면이 거부를 성공으로 오인 | 412·409·401·422를 실패로, 쓰기에 CSRF·If-Match 실림, 쓰기 응답 ETag를 다음 쓰기에 | 관리자 `api.test.ts` | ✅ |
| 충돌 뒤 자동 덮어쓰기 | 412 뒤 다시 저장해도 예전 HEAD를 보냄(다시 412), 최신 조회 뒤에만 새 HEAD | 관리자 `api.test.ts` | ✅ |
| 참조가 깨진 콘텐츠 저장·배포 | 스키마, 없는 카테고리·기술, 쓰이는 옵션 삭제, order 연속성 | shared `content.test.ts`, Worker 옵션 테스트, 빌드 | ✅ |
| 악성·과대 이미지 | 시그니처, MIME 불일치 415, 2MB 초과 413, SVG 거부 | Worker 이미지 테스트, `images.test.ts` | ✅ |
| GitHub 오류 원인 노출 | 502이고 응답에 원인 없음 | Worker `projects.routes.test.ts` | ✅ |
| 잘못된 홈 섹션 구성(같은 종류 중복, ID 중복·예약어, 모르는 종류, http 링크) | 섹션 스키마, 프로필·섹션 API 422·412·428·401, 저장 형식 | shared `content.test.ts`, Worker `site.routes.test.ts` | ✅ |
| 잘못된 지원 화면(겹치는 주소, 없는 기준·프로젝트, 업체 이름 같은 정의하지 않은 필드) | 지원 화면 스키마, API 422·412·428·401·404, 주소 변경이 한 커밋, 커밋 메시지에 주소만 기록, 업체 메모가 저장소에 전송되지 않음 | shared `content.test.ts`, Worker `applications.routes.test.ts`, 관리자 `applicationDraft.test.ts` | ✅ |
| 섹션 내용이 화면에서 실행 | 홈의 모든 섹션 종류와 메뉴 렌더링 이스케이프 | web `render-safety.test.tsx` | ✅ |
| 꺼 둔·빈 상세 섹션이 보이거나 보일 섹션이 숨음 | 내용 있음 + 꺼지지 않음일 때만 표시, 없는 섹션 키 거부, 상세의 모든 섹션 렌더링 이스케이프 | shared `content.test.ts`, web `render-safety.test.tsx` | ✅ |
| 함께 사용한 기술이 내 역량으로 집계 | `projectTech`의 없는 기술 거부, `techStack`과 겹치면 거부. 홈 집계·필터는 `techStack`만 사용 | shared `content.test.ts` | ✅ |
| 상세 그림 파일 누락 | 기능 화면·설계 문서 이미지가 저장소에 없으면 422, 빌드도 실패 | Worker `projects.routes.test.ts`, 빌드 | ✅ |
| 상세 필드가 관리자 저장에서 바뀌거나 사라짐 | 모든 상세 필드를 폼으로 바꿨다가 되돌려도 같음, 결과 칸을 비우면 결과 없음, 설계 문서 이미지 누락은 스키마 오류 | 관리자 `draft.test.ts` | ✅ |
| 다이어그램 원본과 그림 불일치 | 원본 라벨이 그림에 모두 있음 | 관리자 `architecture.test.ts` | ✅ |
| 관리자·Worker가 빌드되지 않음 | CI에서 관리자 빌드, `wrangler deploy --dry-run` | `ci.yml` | ✅ |
| 프로젝트 페이지 누락, 기본 경로의 깨진 참조 | 프로젝트마다 HTML, HTML·CSS가 참조하는 로컬 파일이 기본 경로에서 존재 | 빌드 산출물 검사 스크립트 | ✅ |
| 번들 속 시크릿 | 공개·관리자·Worker 번들에서 키·토큰 형식 검색 (+ GitHub Secret Scanning) | 〃 | ✅ |
| 배포 실패·예전 캐시·실제 주소 404 | `version.json` 커밋 = 배포 커밋(재시도), 첫 화면·에셋·상세 200 | `deploy-web.yml` 스모크 테스트 | ✅ |
| 공개 화면 동작·모바일·접근성 회귀 | 홈, 필터, 상세, 모바일 페이지 가로 넘침, axe(홈·상세·404) | Playwright(Chromium) | ✅ |
| 깨진 링크로 온 방문자가 막힘 | 없는 주소는 상태 404 + 사이트 모양의 안내(스타일, 스크립트 없음), 홈으로 이동. `404.html` 존재는 산출물 검사 | Playwright, `check-artifacts.ts` | ✅ |
| 콘텐츠의 외부 링크 깨짐(저장소 삭제·이름 변경) | 콘텐츠 JSON의 http(s) 주소마다 응답 확인. 404·410·연결 실패는 실패, 401·403·429·5xx는 경고 | `check-links.ts`(`check-links.yml`: 콘텐츠 변경 푸시·매주) | ✅ |
| 관리자 입력 유실·중복 저장 | 실패 시 입력 유지, 저장 중 재요청 막기 | React Testing Library | ⏸ 문제가 생기면 |
| 느린 첫 화면 | LCP·CLS·TBT 기준선(측정 조건 함께) | Lighthouse 수동 1회 | ⏸ Phase 11 뒤 |

자동 테스트가 보지 않는 것: 실제 GitHub OAuth·저장소 쓰기(샌드박스 브랜치에서 수동), 키보드·스크린 리더 경험(수동 점검 후 dev-log).

## 3. 테스트 도구

### 3.1 기본 도구

| 대상 | 도구 | 목적 |
|---|---|---|
| Unit Test | Vitest | 단위 및 모듈 테스트 |
| Component Test | React Testing Library | React 컴포넌트 검증 |
| E2E Test | Playwright | 브라우저 기반 시나리오 검증 |
| API Test | Vitest + Worker Test Utilities | Worker API 검증 |
| Schema Test | Zod | 데이터 검증 |
| Build Test | Vite | 정적 빌드 검증 |
| Worker Test | Cloudflare Vitest Integration | Worker 런타임 검증 |

Worker 테스트는 Vitest만 쓴다(2026-12-02 기준). 요청 처리 함수가 `Request → Response` 순수 함수이고 Cloudflare 바인딩은 KV의 읽기·쓰기·삭제만 써서 모의 객체로 대신한다(`test/fake-github.ts`). 다른 바인딩이나 Workers 전용 API를 쓰게 되면 Cloudflare Vitest Integration으로 옮긴다.

실제 설치 시 각 도구의 최신 GA 버전과 React, Vite, Cloudflare Workers 간 호환성을 확인한다.

### 3.2 테스트 명령

프로젝트 루트에서 쓰는 명령 (2026-12-02 실제):

```bash
pnpm check            # 타입 검사 + 린트 + 테스트. 모든 PR의 필수 상태 검사 (CI check)
pnpm test             # 패키지별 Vitest: 단위·통합·API 테스트를 함께 (shared, worker, admin, web)
pnpm typecheck
pnpm lint             # Biome

pnpm build            # 공개 사이트 빌드. 콘텐츠·이미지 검증 포함 (실패하면 빌드 중단)
pnpm build:admin
pnpm build:worker     # wrangler deploy --dry-run (운영 설정)

pnpm pdf              # 메인 화면과 직무별 화면·지원 화면의 제출용 PDF(버튼이 가리키는 파일)와 공유 이미지 출력
pnpm check:artifacts  # 빌드 산출물 검사 (위 세 빌드와 PDF 출력 뒤)
pnpm test:e2e         # 공개 사이트 E2E + axe (같은 BASE_PATH로 pnpm build 한 뒤)
```

처음 계획한 `test:unit`·`test:integration`·`test:api`·`validate:content`·`test:coverage`는 따로 두지 않았다. 계층별 테스트는 `pnpm test` 하나로 돌고(TESTING 2.4의 추적성 매트릭스가 계층을 나눈다), 콘텐츠 검증은 빌드가 한다. 커버리지 지표는 아직 쓰지 않는다(14장).

## 4. 테스트 디렉터리 구조

테스트는 대상 모듈 옆에 둔다(별도 `tests/` 디렉터리 없음). 2026-12-02 실제 위치:

```text
packages/shared/src/content.test.ts          스키마·파일 간 검증·계산 값·섹션 규칙
apps/worker/src/index.test.ts                라우팅·CORS·Origin·입력 검증·보안 헤더
apps/worker/src/routes/*.routes.test.ts      인증·프로젝트·옵션·이미지·사이트 API (모의 GitHub: src/test/fake-github.ts)
apps/admin/src/*.test.ts                     API 경계(모의 fetch), 폼 상태 변환, 다이어그램 원본·그림 일치
apps/web/app/render-safety.test.tsx          저장된 문자열의 렌더링 이스케이프
apps/web/scripts/images.test.ts              이미지 검증·변환
apps/web/e2e/*.e2e.ts                        공개 사이트 E2E (Playwright)
scripts/check-artifacts.ts, smoke-*.ts       빌드 산출물 검사, 스모크 테스트 (CI·배포 워크플로가 실행)
```

이름 규칙: Vitest는 `*.test.ts(x)`, Playwright는 `*.e2e.ts`(Vitest가 잡지 않게).

## 5. Unit Test

### 5.1 Shared Package

공유 패키지는 Web과 Worker 양쪽에서 사용하므로 데이터 모델과 검증 로직을 집중적으로 테스트한다.

검증 대상:

- Project Schema
- Option Schema
- Profile Schema
- Experience Schema
- ID Validation
- Date Validation
- URL Validation
- Order Validation
- Image Path Validation

### 5.2 Project Schema

정상 입력:

- 필수 필드가 모두 존재
- ID 형식이 유효
- 날짜 형식이 유효
- 허용된 Project Type 사용
- 배열 데이터 형식이 유효
- 이미지 경로가 허용 규칙을 충족
- order가 양의 정수

비정상 입력:

- 필수 필드 누락
- 잘못된 ID
- 잘못된 날짜
- 허용되지 않은 Type
- 잘못된 URL
- 음수 order
- 중복 또는 누락된 필드
- 잘못된 이미지 경로

### 5.3 Option Schema

검증 대상:

- Option ID 형식
- Label 존재 여부
- Active Boolean 여부
- Order 정수 여부
- ID 중복 여부
- Order 중복 여부
- 기술 스택 항목의 그룹(`group`) 참조 존재 여부, 그룹 ID 중복 여부
- 기술 스택 `icon` slug의 형식과 `simple-icons` 패키지 내 존재 여부, null일 때 이니셜 표시
- 프로젝트 `diagram`의 노드 수(2~6), 강조 노드 1개 이하

계산 값(기술별 사용 프로젝트, 필터 항목, 프로젝트 첫 표시 개수)은 고정 Fixture로 입력과 기대 결과를 비교한다.

비활성 Option도 기존 Project에서 참조할 수 있어야 한다.

비활성 Option을 신규 선택 대상으로 제공하지 않는 정책은 별도 비즈니스 로직에서 검증한다.

### 5.4 정렬 로직

검증 대상:

- order 오름차순 정렬
- 동일 order 발생 시 오류 처리
- 연속된 order 검증
- 프로젝트 수가 0인 경우
- 프로젝트 수가 1인 경우
- 프로젝트 추가 및 삭제 이후 정렬

정렬 결과는 동일한 입력에 대해 항상 동일해야 한다.

### 5.5 파일 경로 생성

검증 대상:

- 정상 ID의 파일 경로 생성
- 잘못된 ID 거부
- Path Traversal 입력 거부
- URL 인코딩된 우회 입력 거부
- 경로 구분자 포함 입력 거부

파일 경로는 서버에서 생성하며 사용자 입력으로 임의의 Repository 경로를 구성하지 않는다.

## 6. Integration Test

### 6.1 Web

검증 대상:

- JSON 파일 자동 탐색
- 프로젝트 목록 집계
- 프로젝트 정렬
- 상세 페이지 데이터 연결
- 이미지 파생 파일 연결
- 옵션 목록 연결
- SSG HTML 생성

### 6.2 Worker

검증 대상:

- 인증 미들웨어
- 관리자 권한 검사
- CSRF 검증
- CORS 처리
- Project CRUD
- Project Reorder
- Option 변경
- GitHub API 호출
- `If-Match` Repository HEAD 검증
- 오류 응답 변환

### 6.3 GitHub API Mock

외부 GitHub API는 기본 테스트에서 Mock 처리한다.

Mock 대상:

- 사용자 정보 조회
- Authorization Code 교환
- App JWT 발급
- Installation Token 발급
- Repository Contents 조회
- Git Data API Blob 생성
- Git Data API Tree 생성
- Git Data API Commit 생성
- Reference 갱신 (`force=false`)
- Reference 갱신 실패 및 non-fast-forward 충돌

Mock은 실제 GitHub API 계약과 일치하도록 유지한다.

응답 형식이나 오류 코드를 임의로 단순화하지 않는다.

### 6.4 동시성 테스트

다음 상황을 검증한다.

1. 두 관리자가 동일한 Repository HEAD를 기준으로 변경 요청
2. 첫 번째 요청이 Git Data API Commit 생성 및 Reference 갱신 성공
3. 두 번째 요청이 이전 HEAD를 기준으로 Reference 갱신 시도
4. 두 번째 요청의 `force=false` 갱신이 거부됨

기대 결과:

- 첫 번째 변경만 Branch에 반영
- 두 번째 요청은 `409 Conflict`
- 기존 Commit 및 데이터 덮어쓰기 없음
- 일부 파일만 반영되는 상태 없음

추가 검증:

- `If-Match` 누락 시 `428 Precondition Required`
- `If-Match`가 오래된 경우 `412 Precondition Failed`
- 사전 HEAD 검사 이후 발생한 경쟁 충돌은 `409 Conflict`
- 여러 파일 변경은 하나의 Tree 및 Commit으로 처리
- Reference 갱신 실패 시 API 성공 응답을 반환하지 않음
- 실패한 Blob/Commit 객체가 콘텐츠 변경으로 간주되지 않음

Reorder, 프로젝트 삭제 후 order 재정렬, Option 변경 및 이미지 업로드에도 동일한 Repository HEAD 및 Reference 갱신 정책을 적용한다.

### 6.5 GitHub API 오류 테스트

| 오류 | 기대 동작 |
|---|---|
| 401 | 인증 정보 오류 처리 |
| 403 | 권한 부족 또는 API 제한 처리 |
| 404 | 대상 데이터 없음 처리 |
| 409 | 충돌 처리 |
| 422 | 요청 검증 오류 처리 |
| 429 | Rate Limit 처리 |
| 500 | 외부 서비스 오류 처리 |
| Timeout | 결과 확인 및 제한적 재시도 |

Commit 요청 Timeout은 실제 Commit이 생성되었는지 먼저 확인한다.

결과를 확인하지 않고 동일한 변경 요청을 반복하지 않는다.

## 7. API Test

### 7.1 Authentication API

| API | 테스트 항목 |
|---|---|
| GET `/auth/me` | 인증 상태 조회 |
| GET `/auth/login` | OAuth URL 생성 및 State 발급 |
| GET `/auth/callback` | State 및 PKCE 검증 |
| POST `/auth/logout` | 세션 종료 |

검증 항목:

- 정상 인증
- 비인증 상태
- 잘못된 OAuth State
- 만료된 OAuth 요청
- 위조 또는 변조된 OAuth 상태 쿠키
- AES-GCM 인증 태그 검증 실패
- 잘못된 PKCE
- allowlist 미등록 계정
- 만료된 세션
- 위조된 세션
- 로그아웃 후 세션 쿠키 삭제

### 7.2 Project API

| API | 테스트 항목 |
|---|---|
| GET `/projects` | 전체 프로젝트 조회 |
| GET `/projects/:id` | 단일 프로젝트 조회 |
| POST `/projects` | 프로젝트 생성 |
| PUT `/projects/:id` | 프로젝트 수정 |
| DELETE `/projects/:id` | 프로젝트 삭제 |
| PUT `/projects/reorder` | 프로젝트 정렬 |

검증 항목:

- 정상 요청
- 비인증 요청
- 비관리자 요청
- 잘못된 JSON
- 잘못된 ID
- 중복 ID
- 존재하지 않는 프로젝트
- `If-Match` 누락 및 오래된 Repository HEAD
- 사전 검증 이후 Reference 갱신 경쟁 충돌
- 프로젝트 생성 시 서버 측 order 할당
- 일반 수정 요청에서 order 변경 거부
- 프로젝트 삭제 후 order 연속성 유지
- GitHub API 실패

### 7.3 Image API

| API | 테스트 항목 |
|---|---|
| POST `/images` | 이미지 업로드 |

검증 항목:

- 인증 및 CSRF 검증
- 정상 multipart 요청
- 프로젝트 ID 형식 오류
- 아직 존재하지 않는 프로젝트 ID로 업로드 성공
- 업로드 응답의 `ETag`로 이어지는 프로젝트 저장 성공
- 파일 크기 초과
- MIME Type과 실제 파일 시그니처 불일치
- 확장자 위조
- SVG, GIF 등 지원하지 않는 이미지 형식
- 파일 시그니처 불일치
- 파일명 및 저장 경로 서버 생성
- Repository HEAD 불일치
- Reference 갱신 경쟁 충돌
- 업로드 Commit 성공 및 실패
- 업로드 후 Project JSON 저장 실패 시 미참조 이미지 유지 (자동 삭제 없음)

### 7.4 Option API

| API | 테스트 항목 |
|---|---|
| GET `/options/:type` | 옵션 목록 조회 |
| PUT `/options/:type` | 옵션 목록 변경 |

검증 항목:

- 정상 옵션 조회
- 잘못된 옵션 타입
- 중복 ID
- 중복 order
- 비활성 Option 참조 유지
- 사용 중인 Option 삭제 차단
- `If-Match` 누락 및 오래된 Repository HEAD 요청 거부
- Commit 실패 처리

### 7.5 HTTP 응답 검증

API는 `API_SPEC.md`의 응답 계약을 준수해야 한다.

주요 상태 코드:

| 상태 코드 | 의미 |
|---|---|
| 200 | 정상 처리 |
| 201 | 리소스 생성 |
| 204 | 정상 처리, 응답 본문 없음 |
| 400 | 잘못된 요청 |
| 401 | 인증 실패 |
| 403 | 권한 부족 |
| 404 | 리소스 없음 |
| 409 | 충돌 |
| 412 | 사전 조건 불일치 |
| 413 | 요청 본문 또는 이미지 크기 초과 |
| 415 | 지원하지 않는 업로드 형식 |
| 422 | 입력값 검증 실패 |
| 428 | If-Match 헤더 누락 |
| 429 | 요청 제한 초과 |
| 500 | 내부 오류 |
| 502 | 외부 서비스 오류 |
| 503 | 외부 서비스 일시적 이용 불가 |

모든 오류 응답은 공통 오류 구조를 사용한다.

## 8. Security Test

### 8.1 인증 및 인가

- 비로그인 사용자의 관리자 API 접근 차단
- allowlist 미등록 사용자 접근 차단
- 위조 세션 거부
- 만료 세션 거부
- 로그인 후 세션 재발급
- 로그아웃 후 세션 쿠키 삭제

### 8.2 CSRF 및 CORS

- CSRF Token 누락 요청 거부
- 잘못된 CSRF Token 거부
- 다른 세션의 Token 재사용 거부
- 허용되지 않은 Origin 거부
- Origin 누락 요청의 상태 변경 차단
- `Origin: null` 거부
- 허용되지 않은 Preflight 거부
- `Access-Control-Expose-Headers: ETag` 응답 확인
- `cross-site` 상태 변경 요청 거부

### 8.3 XSS

검증 대상 입력:

```text
<script>alert(1)</script>
<img src=x onerror=alert(1)>
javascript:alert(1)
```

기대 결과:

- 일반 문자열로 안전하게 렌더링
- 스크립트 실행 차단
- 허용되지 않은 URL 거부
- HTML 직접 삽입 방지

### 8.4 Path Traversal

검증 입력:

```text
../secret
../../package.json
%2e%2e%2f
..\..\secret
```

기대 결과:

- 모든 비정상 ID 거부
- 파일 경로 외부 접근 불가
- GitHub API 호출 전 검증 실패

### 8.5 Secrets

- 브라우저 번들에 시크릿 미포함
- API 응답에 토큰 미포함
- Worker 로그에 토큰 미포함
- GitHub Actions 로그에 시크릿 미노출
- `.dev.vars` Git 추적 제외
- 운영 Secrets와 Preview Secrets 분리

## 9. E2E Test

### 9.1 공개 사용자 흐름

1. 홈페이지 접근
2. 프로젝트 목록 확인
3. 프로젝트 상세 페이지 접근
4. GitHub 링크 이동
5. Notion 상세 문서 이동
6. 브라우저 새로고침
7. 직접 URL 접근

기대 결과:

- 정상적인 정적 페이지 렌더링
- 프로젝트 데이터 표시
- 이미지 로드
- 링크 정상 이동
- 새로고침 이후에도 상세 페이지 접근 가능

### 9.2 관리자 흐름

1. `/admin/` 접근
2. 로그인 버튼 선택
3. GitHub 인증
4. callback 처리
5. 프로젝트 목록(첫 화면) 확인
6. 프로젝트 생성
7. 프로젝트 수정
8. 프로젝트 삭제
9. 프로젝트 순서 변경
10. 옵션 추가
11. 로그아웃

각 단계에서 서버 응답과 UI 상태가 일치하는지 확인한다.

### 9.3 권한 거부 흐름

- 비관리자 GitHub 계정 로그인
- allowlist에 없는 계정의 접근
- 로그아웃 상태에서 관리자 URL 접근
- 만료된 세션으로 API 호출
- CSRF Token 없이 저장 요청

기대 결과:

- 관리자 화면 접근 제한
- 관리자 API 호출 거부
- 오류 상태가 UI에 명확히 표시

### 9.4 동시 수정 흐름

- 관리자 A가 프로젝트 수정 화면 진입
- 관리자 B가 동일 프로젝트 수정 및 저장
- 관리자 A가 오래된 데이터를 저장 시도
- 서버가 충돌 반환
- UI에서 최신 데이터 다시 불러오기

기대 결과:

- 최신 데이터 덮어쓰기 방지
- 사용자에게 충돌 상태 표시
- 자동으로 다른 사용자의 변경 내용을 삭제하지 않음

## 10. Build Test

### 10.1 콘텐츠 검증

빌드 전에 모든 콘텐츠 JSON을 검사한다.

- JSON 파싱 성공
- Zod Schema 통과
- 파일명과 Project ID 일치
- ID 중복 없음
- order 중복 없음
- order 연속성 유지
- Option 참조 유효
- 이미지 파일 존재
- 링크 형식 유효

하나라도 실패하면 빌드를 중단한다.

### 10.2 이미지 검증

- 원본 이미지 존재
- GitHub Actions에서 Sharp 이미지 디코딩 성공
- 허용된 파일 형식
- 이미지 크기 제한 준수
- 파생 이미지 생성 성공
- 참조 경로와 실제 Repository 원본 경로 매핑 일치
- 업로드 파일의 실제 형식 검증
- 파생 이미지 생성 실패 시 빌드 중단
- 원본 파일과 파생 파일 분리

### 10.3 SSG 검증

- 공개 페이지 HTML 생성
- 프로젝트별 상세 HTML 생성
- 관리자 진입점 생성
- 정적 자산 경로 정상
- Base Path 정상
- 이미지 경로 정상
- 페이지 제목 및 Metadata 정상

### 10.4 Build Artifact 검증

빌드 산출물에서 다음을 확인한다.

- 시크릿 미포함
- `.env` 파일 미포함
- `.dev.vars` 미포함
- 테스트 코드 미포함
- 불필요한 소스 파일 미포함
- 필요한 정적 자산 존재

## 11. Deployment Test

### 11.1 GitHub Pages

검증 항목:

- HTTPS 접속
- 홈페이지 응답
- 프로젝트 목록 조회
- 프로젝트 상세 페이지 직접 접근
- 새로고침
- 이미지 로드
- 정적 자산 경로
- 사용자 지정 도메인
- 캐시 및 배포 결과

### 11.2 Cloudflare Workers

검증 항목:

- Worker 정상 배포
- API 응답
- CORS 정책
- OAuth callback
- Session Cookie 발급
- CSRF 검증
- GitHub App 인증
- Installation Token 발급
- GitHub Repository 읽기 및 쓰기

### 11.3 배포 후 Smoke Test

배포 직후 최소한 다음 항목을 확인한다.

1. 공개 홈페이지 접근
2. 프로젝트 목록 조회
3. 프로젝트 상세 접근
4. Worker Health Check
5. 관리자 인증
6. 관리자 권한 검사
7. GitHub API 연결 확인

운영 저장소에 실제 변경을 발생시키는 테스트는 일반 Smoke Test에서 제외한다.

필요하면 전용 테스트 저장소를 이용한다.

## 12. 테스트 데이터

### 12.1 데이터 분리

테스트 데이터는 운영 데이터와 분리한다.

| 환경 | 데이터 |
|---|---|
| Unit Test | 코드 내부 Fixture |
| Integration Test | Mock 및 임시 데이터 |
| API Test | 테스트용 Worker 설정 |
| E2E Test | 테스트용 콘텐츠 |
| Production | 실제 프로젝트 JSON |

### 12.2 Fixture 관리

Fixture는 테스트 목적이 명확하도록 작성한다.

예시:

```text
fixtures/
├── projects/
│   ├── valid-project.json
│   ├── invalid-project.json
│   └── duplicate-order.json
│
└── options/
    ├── valid-options.json
    └── invalid-options.json
```

Fixture를 수정할 때 관련 테스트의 기대 결과도 함께 검토한다.

운영 데이터 복사본에 민감한 정보가 포함되지 않도록 한다.

## 13. CI/CD 테스트 정책

### 13.1 Pull Request

Pull Request에서 다음 작업을 수행한다.

1. 의존성 설치
2. TypeScript 검사
3. Biome 린트
4. Unit Test
5. Integration Test
6. API Test
7. 콘텐츠 검증
8. Web Build
9. Worker Build

모든 필수 상태 검사가 성공해야 Merge를 허용한다.

### 13.2 Main Branch

기본 브랜치에 반영된 변경 사항은 다음 작업을 수행한다.

- 전체 검증
- Web 배포
- Worker 배포
- 배포 결과 확인

Web과 Worker는 변경 경로에 따라 독립적으로 배포할 수 있다.

공유 패키지가 변경되면 해당 패키지를 사용하는 모든 대상의 테스트와 빌드를 실행한다.

### 13.3 테스트 실패

테스트 실패 시:

- 배포 중단
- 실패 단계 확인
- 원인 수정
- 전체 필수 테스트 재실행
- 성공 후 재배포

테스트를 임시로 비활성화해 배포를 강행하지 않는다.

## 14. 테스트 커버리지

### 14.1 커버리지 지표

커버리지는 테스트 품질을 평가하는 참고 지표로 사용한다.

| 대상 | 목표 |
|---|---:|
| Shared Schema 및 Validation | 95% 이상 |
| Worker Business Logic | 90% 이상 |
| 인증 및 인가 로직 | 핵심 분기 100% |
| CRUD 및 Reorder | 핵심 분기 90% 이상 |
| UI Components | 핵심 컴포넌트 중심 |
| 전체 Line Coverage | 80% 이상 |

### 14.2 커버리지 해석

커버리지 수치만으로 테스트 품질을 판단하지 않는다.

다음 사항을 함께 검토한다.

- 정상 경로 검증 여부
- 실패 경로 검증 여부
- 경계값 검증 여부
- 예외 처리 검증 여부
- 보안 관련 분기 검증 여부
- 실제 요구사항과 테스트의 연결 여부

실행되지 않는 코드를 늘려 커버리지 수치를 높이는 방식은 사용하지 않는다.

## 15. 테스트 완료 기준

다음 조건을 모두 충족해야 기능 구현을 완료한 것으로 판단한다.

### 15.1 기능

- 요구사항에 정의된 기능 정상 동작
- 정상 입력과 비정상 입력 처리
- 예외 상황에 대한 명확한 오류 응답
- 데이터 저장 결과 검증

### 15.2 보안

- 인증 및 인가 테스트 통과
- CSRF 및 CORS 테스트 통과
- 시크릿 노출 테스트 통과
- 입력값 검증 테스트 통과
- Path Traversal 및 XSS 테스트 통과

### 15.3 품질

- TypeScript 검사 통과
- Biome 린트 통과
- 필수 테스트 통과
- 콘텐츠 검증 통과
- Web Build 성공
- Worker Build 성공

### 15.4 배포

- GitHub Pages 정상 접근
- Cloudflare Worker 정상 응답
- OAuth 로그인 정상 동작
- 관리자 CRUD 정상 동작
- 배포 후 Smoke Test 통과

## 16. 확정 사항

- Vitest 기반 Unit 및 Integration Test
- React Testing Library 기반 컴포넌트 테스트
- Playwright 기반 E2E Test
- Cloudflare Worker 테스트 환경 사용
- GitHub API는 기본적으로 Mock 처리
- 실제 GitHub API 연동은 별도 테스트 환경에서 검증
- 인증·인가·CSRF·CORS는 독립적인 보안 테스트 수행
- 콘텐츠 JSON 및 이미지 검증을 빌드 필수 단계로 지정
- Pull Request에서 테스트 및 빌드 검증
- 필수 상태 검사 실패 시 배포 금지
- 커버리지는 품질 지표 중 하나로 사용

## 17. 구현 전 검증 사항

- Vitest와 Cloudflare Workers 테스트 환경 호환성 확인
- React Testing Library와 React 버전 호환성 확인
- Playwright 브라우저 실행 환경 구성
- GitHub API Mock 응답의 실제 API 계약 일치 여부 확인
- Git Data API Reference 갱신의 `force=false` 충돌 동작 검증
- Worker 이미지 업로드 요청 제한 및 multipart 처리 검증
- SSG 산출물 검증 스크립트 구현
- Worker API 테스트에서 쿠키 및 CSRF 처리 방식 확정
- 테스트용 GitHub Repository 구성
- 테스트용 GitHub App 설치 및 권한 제한
- ~~CI에서 E2E 테스트를 실행할 시점과 범위 결정~~ → DD-020: 공개 사이트만, 기존 `check`에서 모든 PR
- 커버리지 기준을 실제 구현 규모에 맞게 조정
