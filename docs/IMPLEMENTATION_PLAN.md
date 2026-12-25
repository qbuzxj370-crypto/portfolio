# Implementation Plan

## 1. 문서 목적

본 문서는 포트폴리오 사이트의 구현 순서, 작업 범위, 의존 관계 및 단계별 완료 조건을 정의한다.

기존 개발 문서를 실제 개발 작업으로 전환하고, 구현 과정에서 발생할 수 있는 누락과 설계 변경을 관리하는 것을 목적으로 한다.

### 구현 원칙

- 선행 의존성이 있는 작업부터 구현한다.
- 데이터 모델과 API 계약을 먼저 확정한다.
- 공개 사이트와 관리자 기능을 분리해 구현한다.
- 각 단계에서 테스트 가능한 산출물을 만든다.
- 기능 구현과 테스트를 병행한다.
- 미확정 설계는 구현 전에 결정한다.
- 기존 문서와 실제 구현의 차이를 지속적으로 동기화한다.

## 2. 전체 구현 단계

| Phase | 단계 | 주요 산출물 |
|---|---|---|
| 1 | 프로젝트 기반 환경 구축 | Monorepo 및 개발 환경 |
| 2 | 공유 데이터 계층 구현 | Schema, Validation, 콘텐츠 로더 |
| 3 | 이미지 처리 및 빌드 파이프라인 | 이미지 파생 파일 및 SSG |
| 4 | 공개 포트폴리오 구현 | 공개 페이지 |
| 5 | Worker 기반 구축 | API 서버 및 공통 미들웨어 |
| 6 | GitHub App 인증 구현 | 관리자 인증 및 세션 |
| 7 | Repository Write Service 및 프로젝트 API | Git Data API 기반 Commit 및 Project CRUD/Reorder |
| 8 | 옵션 및 이미지 API 구현 | Option 관리 및 원본 이미지 업로드 |
| 9 | 관리자 UI 구현 | 관리자 화면 및 편집 기능 |
| 10 | 통합 및 보안 검증 | E2E 및 보안 테스트 |
| 11 | 운영 배포 | GitHub Pages 및 Workers 운영 |

## 3. Phase 1: 프로젝트 기반 환경 구축

### 목표

개발과 빌드에 필요한 기본 환경을 구성하고 Monorepo 구조를 확립한다.

### 작업 항목

- Git Repository 생성 및 기본 브랜치 설정
- pnpm Workspace 구성
- Node.js 버전 설정
- TypeScript 설정
- Biome 린트 설정
- Vite 설정
- React 프로젝트 생성
- Cloudflare Worker 프로젝트 생성
- 공유 패키지 생성
- 공통 개발 명령어 정의
- Git Ignore 설정
- GitHub Actions 기본 CI 구성

### 디렉터리 구조

```text
portfolio/
├── apps/
│   ├── web/
│   └── worker/
│
├── packages/
│   └── shared/
│
├── scripts/
├── docs/
├── .github/
│   └── workflows/
│
├── package.json
├── pnpm-workspace.yaml
├── pnpm-lock.yaml
├── tsconfig.base.json
├── .nvmrc
└── .gitignore
```

### 산출물

- 실행 가능한 React 애플리케이션
- 실행 가능한 Cloudflare Worker
- 공유 TypeScript 패키지
- pnpm Workspace
- 기본 CI Workflow

### 완료 조건

- `pnpm install` 성공
- Web 개발 서버 실행 성공
- Worker 로컬 실행 성공
- Web과 Worker에서 공유 패키지 import 성공
- TypeScript 검사 성공
- Biome 린트 검사 성공
- CI Workflow 정상 실행

## 4. Phase 2: 공유 데이터 계층 구현

### 목표

Web과 Worker가 동일한 데이터 계약을 사용하도록 공유 Schema 및 Validation을 구현한다.

### 작업 항목

- Project Schema 구현
- Option Schema 구현 (`tech-stack.json`의 그룹과 로고 slug 포함)
- 기술 로고 조회 (`simple-icons` slug → SVG 경로, 빌드 시)
- Profile Schema 구현
- Experience Schema 구현
- ID Validation 구현
- Date Validation 구현
- URL Validation 구현
- Order Validation 구현
- Image Path Validation 구현
- 공통 오류 타입 정의
- 콘텐츠 계산 값 생성 (기술별 사용 프로젝트, 필터 항목, 프로젝트 첫 표시 개수)
- 테스트 Fixture 작성

### 데이터 파일 구조

```text
apps/web/src/content/
├── projects/
│   ├── plotter.json
│   └── team-blackbox.json
│
├── options/
│   ├── categories.json
│   └── tech-stack.json
│
├── profile.json
└── experiences.json
```

(계획 당시 구조. 실제는 `experiences.json` 대신 `sections.json`이다 — DATA_MODEL 10.2, DEVELOPMENT 5장.)

저장 구조의 기준은 `DATA_MODEL.md`다. 프로젝트 `type`은 고정 enum이므로 옵션 파일을 두지 않는다.

### 산출물

- 공유 Zod Schema
- 데이터 검증 함수
- 공통 TypeScript 타입
- 테스트 Fixture
- Schema 단위 테스트

### 완료 조건

- 모든 데이터 모델의 정상 입력 검증
- 잘못된 입력 거부
- ID 및 파일명 일치 검증
- Option 참조 검증
- order 중복 및 연속성 검증
- Schema 테스트 통과

## 5. Phase 3: 이미지 처리 및 빌드 파이프라인

### 목표

프로젝트 이미지의 원본을 관리하고 파생 이미지를 자동 생성하는 빌드 과정을 구현한다.

### 작업 항목

- 이미지 원본 디렉터리 구성
- Sharp 이미지 처리 스크립트 작성
- 원본 이미지 검증
- GitHub Actions의 Sharp 이미지 디코딩 검사
- 480px 파생 이미지 생성
- 960px 파생 이미지 생성
- 생성 파일 경로 관리
- 콘텐츠 JSON과 이미지 파일 연결 검증
- 빌드 전 Validation 실행
- 빌드 실패 처리

### 처리 흐름

```text
Project JSON
     |
     v
Image Path Validation
     |
     v
Original Image
     |
     v
Sharp Processing
     |
     +---- 480px
     |
     +---- 960px
     |
     v
Generated Assets
     |
     v
Static Build
```

### 산출물

- 이미지 처리 스크립트
- 이미지 검증 스크립트
- 파생 이미지
- 빌드 전 콘텐츠 검증 파이프라인

### 완료 조건

- 정상 이미지 파생 파일 생성
- 잘못된 이미지 파일 빌드 차단
- 존재하지 않는 이미지 경로 검증 실패
- 동일 입력에 대해 일관된 결과 생성
- 전체 빌드 과정에서 이미지 처리 자동 실행

## 6. Phase 4: 공개 포트폴리오 구현

### 목표

관리자 로그인 없이 누구나 접근할 수 있는 공개 포트폴리오 사이트를 구현한다.

### 작업 항목

- 공통 레이아웃 구현
- Header 및 섹션 이동 메뉴 구현 (같은 화면 안 앵커, 현재 섹션 표시)
- Footer 구현
- Home 한 화면 구현 (히어로, 기술, 프로젝트, 경험, 연락 섹션)
- 프로젝트 탐색 구현 (분류·기술 필터, 검색, 격자·목록 보기, 더 보기, 빈 결과 상태)
- 공유 컴포넌트 구현 (기술 그룹, 기술 스택, 프로젝트 탐색, 프로젝트 카드)
- Project Detail 구현
- 기술 스택 구현 (그룹 행과 고정 상세 패널, `tech-stack.json` 사용)
- Experiences 구현
- 반응형 레이아웃
- 접근성 기본 대응
- SEO Metadata
- React Router SSG 설정
- 프로젝트별 HTML 생성

### 페이지 구성

| 경로 | 페이지 | 주요 내용 |
|---|---|---|
| `/` | Home | 한 화면. 히어로(한 줄 소개, 자기소개, 상태, 이력서·GitHub) → `#stack` 기술 → `#projects` 프로젝트(필터·검색·더 보기) → `#experience` 경험 → `#contact` 연락 |
| `/projects/:id/` | Project Detail | 프로젝트 상세 (유일한 별도 페이지) |
| `/admin/` | Admin Entry | 관리자 진입점 |

실제 경로는 `ARCHITECTURE.md`의 라우팅 정책과 일치시킨다.

### 공개 페이지 데이터 흐름

```text
JSON Files
    |
    v
Content Loader
    |
    v
Schema Validation
    |
    v
Data Aggregation
    |
    v
React Router SSG
    |
    v
Static HTML
    |
    v
GitHub Pages
```

### 산출물

- 공개 포트폴리오 UI
- 프로젝트 목록 및 상세 페이지
- 프로필 페이지
- 정적 HTML 산출물
- SEO Metadata

### 완료 조건

- 모든 공개 페이지 정상 렌더링
- JSON 데이터 변경 시 페이지에 반영
- 프로젝트 ID 기반 상세 페이지 생성
- 직접 URL 접근 및 새로고침 정상 동작
- 이미지 파생 파일 정상 로드
- 모바일 및 데스크톱 레이아웃 확인
- 공개 페이지에서 Worker API 호출이 발생하지 않음

## 7. Phase 5: Worker 기반 구축

### 목표

관리자 인증과 콘텐츠 관리 API를 처리할 Worker의 기본 구조를 구현한다.

### 작업 항목

- Worker 프로젝트 구조 구성
- 라우터 구현
- 공통 응답 처리
- 공통 오류 처리
- Request ID 생성
- 환경 변수 관리
- Secrets 접근 구조 구성
- CORS 미들웨어 구현
- 입력 검증 미들웨어 구현
- API 공통 테스트 환경 구성

### Worker 내부 구조

`ARCHITECTURE.md` 4.2의 계층 구조(`routes/`, `middleware/`, `services/`, `lib/`)를 따른다.

실제 디렉터리는 구현 과정에서 책임과 의존성을 기준으로 조정할 수 있다.

### 산출물

- Worker 라우팅 구조
- 공통 미들웨어
- 공통 오류 응답
- 환경 설정
- API 테스트 기반

### 완료 조건

- 로컬 Worker 실행
- 인증 불필요 경로 요청 처리
- 공통 오류 응답 적용
- CORS 허용 Origin 검증
- Request ID 생성
- 단위 및 통합 테스트 통과

## 8. Phase 6: GitHub App 인증 구현

### 목표

GitHub 계정으로 관리자 인증을 수행하고, 인증된 관리자에게만 관리자 API 접근을 허용한다.

### 작업 항목

- GitHub App 설정
- OAuth Callback URL 등록
- 관리자 allowlist 구성
- OAuth State 생성 및 검증
- PKCE S256 구현
- AES-GCM 암호화 OAuth 상태 쿠키 구현
- Authorization Code 교환
- GitHub User 정보 조회
- GitHub User ID 기반 관리자 검사
- 세션 발급
- 세션 검증
- 로그아웃
- 세션 바인딩 HMAC Synchronizer CSRF Token 발급 및 검증
- 세션 만료 처리

### 인증 흐름

```text
Admin Browser
      |
      v
GET /auth/login
      |
      v
GitHub Authorization
      |
      v
GET /auth/callback
      |
      v
State / PKCE Validation
      |
      v
GitHub User Verification
      |
      v
Admin Allowlist
      |
      v
Session Issuance
      |
      v
Authenticated Admin
```

### 선행 결정 (`DESIGN_DECISIONS.md` DD-001~DD-004에서 확정)

- GitHub App User Authorization 설정
- OAuth 임시 상태 저장 방식
- Session 저장 방식
- CSRF Token 서명 및 검증 방식
- Session 만료 및 폐기 정책

### 산출물

- GitHub App 인증 모듈
- 관리자 allowlist 검증
- 세션 관리 모듈
- CSRF 보호 모듈
- 인증 API 테스트

### 완료 조건

- 정상 관리자 로그인
- 비관리자 로그인 거부
- 잘못된 State 및 PKCE 거부
- 세션 위조 및 만료 검증
- CSRF Token 검증
- 로그아웃 처리
- 인증 관련 테스트 통과

## 9. Phase 7: Repository Write Service 및 프로젝트 API 구현

### 목표

공통 Repository Write Service를 구현하고, 관리자가 프로젝트 데이터를 생성·조회·수정·삭제하고 정렬할 수 있도록 API를 구현한다.

### 작업 항목

- GitHub App JWT 생성
- Installation Access Token 발급
- Repository Contents 조회
- Project 목록 조회
- Project 상세 조회
- Project 생성
- Project 수정
- Project 삭제
- Project Reorder
- Repository HEAD 및 `If-Match` 검증
- Git Data API Blob, Tree, Commit 연동
- Reference 갱신 `force=false` 적용
- 동시 수정 충돌 처리

### API 구현 순서

| 순서 | API | 기능 |
|---|---|---|
| 1 | GET `/projects` | 목록 조회 |
| 2 | GET `/projects/:id` | 상세 조회 |
| 3 | POST `/projects` | 생성 |
| 4 | PUT `/projects/:id` | 수정 |
| 5 | DELETE `/projects/:id` | 삭제 |
| 6 | PUT `/projects/reorder` | 일괄 정렬 |

### 구현 원칙

- 데이터 검증에 실패하면 GitHub API 호출 금지
- 프로젝트 ID와 파일명 일치
- Repository HEAD를 `If-Match`로 검증
- Git Data API로 Blob, Tree, Commit 생성
- Reference는 `force=false`로 갱신
- Reorder는 Git Data API로 단일 Commit 생성
- Commit 성공 여부 확인 후 성공 응답 반환
- GitHub API 오류를 공통 오류 구조로 변환
- 전체 콘텐츠 조회는 GraphQL 단일 요청으로 수행 (파일별 Contents API 호출 금지)
- Tree 생성 시 텍스트 파일은 인라인 `content`로 전달해 파일별 Blob 생성 호출을 생략
- 위 두 규칙으로 요청당 GitHub API 호출 수를 프로젝트 수와 무관하게 유지 (Workers Free Subrequest 한도 대응)

### 산출물

- Project Repository 모듈
- Project Service
- Project API
- Reorder API
- GitHub API Mock 테스트
- 공통 Repository Write Service 구현
- Blob, Tree, Commit 생성 및 Reference 갱신 구현
- Reference 갱신은 `force=false` 적용
- 모든 쓰기 API의 `If-Match` Repository HEAD 검증

### 완료 조건

- Project CRUD 정상 동작
- Reorder 정상 동작
- 프로젝트 생성 시 서버 측 order 할당
- 프로젝트 삭제 시 나머지 order 재정렬
- 다중 파일 변경의 단일 Commit 처리
- 데이터 무결성 검증
- 동시 수정 충돌 방지
- GitHub API 오류 처리
- API 테스트 통과

## 10. Phase 8: 옵션 및 이미지 API 구현

### 목표

관리자가 프로젝트 분류와 기술 스택 등의 선택 항목을 관리하고 프로젝트 원본 이미지를 업로드할 수 있도록 구현한다.

### 작업 항목

- Option 목록 조회
- Option 전체 교체
- Option 추가
- Option 수정
- Option 비활성화
- Option 참조 검사
- Option ID 중복 검사
- Option order 검증
- Git Data API 기반 Commit
- `If-Match` Repository HEAD 검증
- `POST /images` 구현
- Worker에서 이미지 MIME Type, 시그니처 및 크기 검증
- GitHub Actions Sharp 단계의 이미지 디코딩 및 해상도 검증
- 서버 측 파일명 및 저장 경로 생성
- 이미지 원본 Commit

### 구현 원칙

- 비활성 Option은 신규 선택 대상에서 제외
- 기존 Project의 참조는 유지
- 사용 중인 Option 삭제 금지
- Option 파일 변경은 전체 교체 방식
- 오래된 데이터를 기준으로 한 덮어쓰기 방지

### 산출물

- Option Service
- Option API
- Option Validation
- Option 테스트
- Image Upload API 테스트

### 완료 조건

- Option 목록 조회
- Option 추가 및 수정
- Option 비활성화
- 참조 중인 Option 삭제 방지
- 동시 수정 충돌 처리
- API 테스트 통과
- 정상 이미지 업로드 및 잘못된 파일 거부
- 이미지 업로드 Commit 성공 여부 확인

## 11. Phase 9: 관리자 UI 구현

### 목표

관리자가 별도의 GitHub 저장소 편집 없이 브라우저에서 콘텐츠를 관리할 수 있도록 구현한다.

### 화면 구성

| 경로 | 화면 | 기능 |
|---|---|---|
| `/admin/#/login` | Login | GitHub 로그인 |
| `/admin/#/projects` | Project List | 프로젝트 목록, 정렬, 삭제 (로그인 뒤 첫 화면) |
| `/admin/#/projects/new`, `/admin/#/projects/:id` | Project Editor | 프로젝트 생성·편집, 이미지 업로드 |
| `/admin/#/applications` | Applications | 지원 화면 목록·추가·수정·삭제 (DD-026) |
| `/admin/#/options` | Option Manager | 카테고리·기술(그룹 포함) 관리 |
| `/admin/#/site` | Site | 내 정보(프로필)와 홈 섹션 목록 편집 (DD-021) |
| `/admin/#/architecture` | Architecture | UML 다이어그램과 구조 설명 (DD-019) |

대시보드는 두지 않았다. 보여 줄 현황(프로젝트 수, 대표 여부)이 목록에 이미 있어 화면 하나를 더 만들 이유가 없다.

### 작업 항목

- 관리자 진입점 구성
- Fragment 기반 라우팅
- 로그인 화면
- 세션 상태 확인
- 인증되지 않은 사용자 리다이렉트
- 프로젝트 목록
- 프로젝트 생성 폼
- 프로젝트 수정 폼
- 프로젝트 삭제 확인
- Drag and Drop 정렬
- 옵션 관리 화면
- 이미지 업로드 및 미리보기
- 저장 성공 및 실패 상태 표시
- 충돌 발생 시 최신 데이터 다시 불러오기
- 로그아웃

### UI 구현 원칙

- API 응답을 기준으로 화면 상태 갱신
- 저장 중 중복 요청 방지
- 저장 실패 시 입력 데이터 유지
- 충돌 발생 시 기존 입력을 자동으로 덮어쓰지 않음
- 삭제 작업은 사용자 확인 후 실행
- 비활성 Option과 활성 Option을 시각적으로 구분

### 구현 메모

- 조건부 요청의 기준인 저장소 HEAD는 응답마다 받은 `ETag`를 기억해 다음 쓰기의 `If-Match`로 보낸다. 쓰기 응답의 `ETag`가 새 커밋이라 이미지 업로드 직후 프로젝트 저장도 충돌 없이 된다.
- 충돌(412·409)이면 입력을 그대로 두고 두 버튼을 보인다: "최신 내용 불러오기 (입력 버림)", "최신 기준으로 다시 저장 (덮어쓰기)". 어느 쪽이든 사용자가 눌러야 하고 자동으로 덮어쓰지 않는다.
- 저장 전에 공유 Zod 스키마로 먼저 검사하고, 서버 422의 필드 오류도 같은 자리에 보인다.
- 정렬은 드래그 앤 드롭과 ↑↓ 버튼(키보드·스크린 리더용) 둘 다 되고, "순서 저장"으로 한 번에 커밋한다.
- 이미지 미리보기는 방금 고른 파일만 보인다. 저장소에 있는 이미지는 공개 사이트 출처에 있어 관리자 CSP(`img-src 'self'`)로 불러오지 않는다. 경로만 보인다.
- 저장하지 않은 변경이 있으면 다른 메뉴로 이동하거나 로그아웃하거나 창을 닫을 때 묻는다. 이동을 취소하면 입력이 그대로 남는다.
- 프로젝트 편집 화면은 섹션마다 접는다. 처음에는 "기본"만 펼치고 접힌 제목 옆에 표시 상태와 항목 수를 보인다. 입력 오류가 있는 섹션은 펼친다.

### 산출물

- 관리자 UI
- Project Editor
- Option Manager
- 관리자 API 연동
- 관리자 E2E 테스트

### 완료 조건

- GitHub 로그인 및 로그아웃
- 프로젝트 CRUD
- Drag and Drop 정렬
- 옵션 추가 및 비활성화
- 이미지 업로드
- API 오류 및 충돌 상태 표시
- 관리자 E2E 테스트 통과

## 12. Phase 10: 통합 및 보안 검증

### 목표

Web, Worker, GitHub API 간 통합을 검증하고 운영 환경에 적용할 수 있는 품질을 확보한다.

### 작업 항목

- 전체 테스트 실행
- E2E 시나리오 검증
- OAuth 보안 테스트
- 세션 보안 테스트
- CSRF 및 CORS 테스트
- XSS 및 Path Traversal 테스트
- GitHub API 권한 검증
- Git Data API Reference 충돌 테스트
- 이미지 업로드 악성 파일 및 크기 제한 테스트
- 데이터 무결성 테스트
- 빌드 산출물 검사
- Secrets 노출 검사
- 접근성 점검
- 성능 점검
- 회귀 테스트

### 주요 시나리오

#### 공개 사용자

1. 홈페이지 접근
2. 프로젝트 목록 조회
3. 프로젝트 상세 접근
4. GitHub 링크 이동
5. Notion 상세 문서 이동

#### 관리자

1. GitHub 로그인
2. 프로젝트 목록 접근
3. 프로젝트 생성
4. 프로젝트 수정
5. 프로젝트 삭제
6. 프로젝트 정렬
7. Option 추가
8. Option 비활성화
9. 로그아웃

#### 보안

1. 비관리자 로그인 시도
2. 인증 없이 관리자 API 요청
3. 잘못된 CSRF Token 전송
4. 허용되지 않은 Origin 요청
5. 잘못된 프로젝트 ID 전송
6. 오래된 SHA로 수정 요청
7. GitHub API 권한 오류 발생

### 산출물

- 통합 테스트 결과
- 보안 테스트 결과
- 성능 및 접근성 점검 결과
- 수정 사항 목록

### 완료 조건

- 필수 테스트 전체 통과
- 주요 보안 테스트 통과
- 콘텐츠 검증 통과
- Web 및 Worker 빌드 성공
- 공개 페이지와 관리자 기능 정상 동작
- 치명적인 보안 및 데이터 무결성 문제 없음

## 13. Phase 11: 운영 배포

### 목표

GitHub Pages와 Cloudflare Workers에 서비스를 배포하고 운영 환경을 검증한다.

### 작업 항목

- GitHub Pages 설정
- 사용자 지정 도메인 설정
- Cloudflare Worker 배포
- Worker 사용자 지정 도메인 설정
- GitHub App 운영 설정
- Production Secrets 등록
- CORS Origin 설정
- HTTPS 확인
- CSP 및 보안 헤더 적용
- GitHub Actions 배포 Workflow 활성화
- 배포 후 Smoke Test
- 복구 절차 검증

### 진행 메모 (2026-12-01)

- 사용자 도메인은 쓰지 않는다. 공개 사이트는 `qbuzxj370-crypto.github.io/portfolio/`, 관리자 화면과 API는 `portfolio-api.qbuzxj370.workers.dev`(DEPLOYMENT 2.3).
- Worker 첫 배포, 운영 시크릿 등록, GitHub Secret·Variable 등록 완료. 운영 주소에서 스모크 테스트(보안 헤더·비인증 차단·CORS) 통과, 관리자 로그인과 main 읽기 확인.
- 운영 쓰기(관리자 CRUD)는 실제 배포를 일으키므로 실제 콘텐츠를 넣을 때 확인한다.
- Lighthouse 기준선(2026-12-02): 모바일 성능 98~99, 접근성·권장사항·SEO 100 (dev-log/2026-12-02-lighthouse-baseline.md).

### 배포 순서

1. Worker 운영 환경 배포
2. Worker API 정상 동작 확인
3. Web 정적 빌드
4. GitHub Pages 배포
5. 도메인 및 HTTPS 확인
6. OAuth 로그인 확인
7. 관리자 CRUD 확인
8. 공개 사이트 최종 점검

### 산출물

- 운영 서비스
- CI/CD Workflow
- 운영 환경 설정
- 배포 및 복구 절차

### 완료 조건

- 공개 사이트 정상 접근
- Worker API 정상 응답
- OAuth 로그인 정상 동작
- 관리자 CRUD 정상 동작
- 정적 페이지 직접 접근 및 새로고침 정상
- 배포 후 Smoke Test 통과
- 이전 정상 버전 복구 절차 확인

## 14. 작업 의존성

전체 작업의 주요 의존 관계:

```mermaid
flowchart TD
    A["Phase 1: 프로젝트 기반 환경"]
    B["Phase 2: 공유 데이터 계층"]
    C["Phase 3: 이미지 및 빌드"]
    D["Phase 4: 공개 포트폴리오"]
    E["Phase 5: Worker 기반"]
    F["Phase 6: GitHub 인증"]
    G["Phase 7: 프로젝트 API"]
    H["Phase 8: 옵션 API"]
    I["Phase 9: 관리자 UI"]
    J["Phase 10: 통합 및 보안 검증"]
    K["Phase 11: 운영 배포"]

    A --> B
    B --> C
    C --> D

    A --> E
    E --> F
    F --> G
    F --> H
    B --> G
    B --> H

    G --> I
    H --> I
    D --> I

    D --> J
    I --> J
    J --> K
```

Worker 기반과 인증(Phase 5~6)은 Phase 1 이후 Web 작업과 병렬 진행할 수 있다. 프로젝트·옵션 API(Phase 7~8)는 공유 데이터 계층(Phase 2)에 의존한다.

다만 관리자 UI의 최종 통합은 인증과 Project 및 Option API가 준비된 후 수행한다.

## 15. 구현 우선순위

### P0: 필수

MVP 운영에 반드시 필요한 기능:

- Monorepo 및 개발 환경
- 데이터 모델 및 검증
- 공개 포트폴리오
- 정적 페이지 생성
- GitHub App 인증
- OAuth State 및 PKCE 임시 데이터 보호
- 관리자 allowlist
- 세션 및 CSRF 방어
- Project CRUD
- Project Reorder
- Git Data API 기반 공통 저장소 변경
- 이미지 업로드
- Option 관리
- 관리자 UI
- GitHub Pages 배포
- Cloudflare Workers 배포

### P1: 품질 및 안정성

MVP 배포 전후로 적용할 기능:

- E2E 테스트
- 보안 테스트 자동화
- GitHub API 오류 복구
- 동시 수정 충돌 UI
- 이미지 처리 최적화
- 배포 상태 표시
- Rate Limiting
- 운영 로그 및 요청 추적

### P2: 향후 확장

MVP 범위에서 제외하고 필요 시 도입:

- 서버 측 세션 저장 및 즉시 폐기
- 관리자 역할 세분화
- 배포 이력 관리 화면
- 프로젝트 변경 이력 조회 UI
- 이미지 삭제 및 미사용 이미지 정리
- 자동 백업 및 복구 자동화
- 고급 콘텐츠 편집 기능

## 16. 구현 전 의사결정 및 검증 항목

핵심 설계 결정은 `DESIGN_DECISIONS.md`에 기록한다. 다음 항목은 구체적인 값 또는 운영 정책을 구현 전에 확정하거나 통합 테스트로 검증한다.

| 항목 | 남은 결정 또는 검증 | 관련 Phase |
|---|---|---|
| 이미지 최대 파일 크기 | 잠정 2MB. 로컬 실측(2026-12-07)에서 base64 변환을 내장 `toBase64`로 바꿔 처리 시간을 130ms 이상에서 5~12ms로 줄였다(dev-log/2026-12-07-image-base64-cpu.md). 운영에서 2MB에 가까운 이미지를 올려 Workers CPU 시간을 확인한 뒤 확정 | 8 |
| 이미지 허용 포맷 | JPEG, PNG, WebP로 확정. 실제 처리 호환성 검증 | 8 |
| 미참조 이미지 정리 | 빌드 경고로 확인한 뒤 수동 정리하는 방식으로 확정(2026-12-25, DEVELOPMENT 7.5) | 8, 11 |
| GitHub API 재시도 | 타임아웃 후 Commit 존재 확인 및 안전한 재시도 정책 | 7, 8 |
| SSG 라우팅 구성 | GitHub Pages 직접 접근 및 Base Path 검증 | 3, 4 |
| Preview 환경 | 운영 Repository와 테스트 Repository 분리 | 10, 11 |
| 배포 상태 추적 | Commit과 Pages 배포 상태 연결 방식 | 11 |
| Stateless Session | MVP 8시간 만료 제약 수용 및 KV/D1 도입 기준 | 6 |

## 17. 문서 및 구현 동기화

구현 과정에서 설계 변경이 발생하면 관련 문서를 함께 수정한다.

| 변경 대상 | 함께 검토할 문서 |
|---|---|
| 기술 스택 변경 | DEVELOPMENT.md |
| 시스템 구성 변경 | ARCHITECTURE.md |
| JSON 구조 변경 | DATA_MODEL.md |
| API 계약 변경 | API_SPEC.md |
| 배포 방식 변경 | DEPLOYMENT.md |
| 인증 및 권한 변경 | SECURITY.md |
| 테스트 범위 변경 | TESTING.md |
| 작업 순서 변경 | IMPLEMENTATION_PLAN.md |

구현 코드와 문서가 서로 다른 상태로 유지되지 않도록 한다.

## 18. 최종 완료 기준

다음 조건을 모두 충족하면 MVP 구현을 완료한 것으로 판단한다.

### 공개 서비스

- 홈페이지 정상 렌더링
- 프로젝트 목록 및 상세 페이지 정상 동작
- 프로필 및 기술 스택 표시
- Notion 및 GitHub 링크 정상 이동
- 정적 페이지 직접 접근 가능

### 관리자 서비스

- GitHub 로그인
- 관리자 권한 검증
- 프로젝트 CRUD
- 프로젝트 정렬
- 옵션 관리
- 이미지 업로드
- 로그아웃

### 데이터 및 보안

- JSON Schema 검증
- 데이터 무결성 유지
- 동시 수정 충돌 방지
- CSRF 및 CORS 방어
- 시크릿 노출 방지
- GitHub App 최소 권한

### 배포 및 운영

- GitHub Pages 배포
- Cloudflare Workers 배포
- CI/CD 자동화
- 테스트 자동화
- 배포 실패 복구 가능
- 운영 환경 점검 완료
