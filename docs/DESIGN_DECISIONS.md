# DESIGN_DECISIONS.md

## 1. 문서 목적

개발 문서에 정의된 설계 중 구현 전에 확정해야 하는 사항과 기존 설계의 보완 내용을 기록한다.

기존 문서와 충돌하는 경우 본 문서에서 확정한 최신 결정을 기준으로 관련 문서를 수정한다.

## 2. 확정된 설계 결정

### DD-001. GitHub App 인증 방식

**결정**

GitHub App User Authorization의 Web Application Flow를 사용한다.

- OAuth State 검증
- PKCE S256 적용
- Authorization Code를 Worker에서 교환
- GitHub User ID를 기준으로 관리자 allowlist 검사
- User Access Token과 Installation Access Token 분리

**이유**

사용자 인증과 저장소 접근 권한을 분리하고 GitHub App의 세분화된 권한 모델을 활용하기 위함이다.

**적용 문서**

- ARCHITECTURE.md
- API_SPEC.md
- SECURITY.md

### DD-002. OAuth 임시 데이터 저장

**결정**

OAuth `state`, PKCE `code_verifier`, 발급 시각을 인증 시도별로 묶어 256-bit AES-GCM으로 암호화한 단기 HttpOnly 쿠키에 저장한다.

- 쿠키 이름: `__Host-oauth_tx`
- `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/`
- `Domain` 미지정
- `Max-Age=600` (10분)
- 암호화 키는 Cloudflare Secrets에 저장
- AES-GCM nonce는 매 암호화마다 새로 생성
- Callback 성공 또는 실패 후 쿠키 만료

서명만 적용한 평문 쿠키는 PKCE `code_verifier`의 기밀성을 제공하지 않으므로 사용하지 않는다.

**이유**

별도 영구 저장소 없이 OAuth 임시 데이터를 보호하면서 Callback에서 State와 PKCE를 검증하기 위함이다. OAuth Callback은 GitHub에서 Worker로 이동하는 최상위 GET 요청이므로 SameSite=Lax 쿠키를 사용할 수 있다.

### DD-003. Session 저장 방식

**결정**

MVP는 Stateless Session으로 시작한다.

- HttpOnly
- Secure
- SameSite=Lax
- `__Host-` 접두사
- Path=/
- Domain 속성 미지정
- 유효 시간 8시간
- 세션 서명 및 만료 검증

즉시 세션 폐기가 필요한 경우 KV 또는 D1 기반 폐기 목록을 추가한다.

**한계**

Stateless Session은 유효 기간이 남은 탈취 세션을 서버에서 즉시 무효화하기 어렵다.

### DD-004. CSRF 방어

**결정**

세션에 결합된 HMAC 기반 Synchronizer Token과 Origin 검증을 병행한다.

- `GET /auth/me`에서 세션에 결합된 CSRF Token 반환
- 관리자 프론트엔드는 Token을 메모리에 보관
- 상태 변경 요청에 `X-CSRF-Token` 헤더 포함
- Worker는 SHA-256 HMAC으로 세션 `jti` 및 허용 Origin을 기준으로 검증
- 비교는 timing-safe 방식으로 수행
- 허용 Origin은 `https://portfolio.example.com`으로 제한

**이유**

API가 `api.example.com`, 프론트엔드가 `portfolio.example.com`에 배포되므로 API 호스트의 쿠키를 프론트엔드 JavaScript가 직접 읽는 Double Submit Cookie 방식은 적합하지 않다. 세션 바인딩 Synchronizer Token은 이 Origin 분리 구조에 적합하다.

> 이후 변경: 도메인은 쓰지 않고(DEPLOYMENT 2.3), 관리자 화면을 Worker와 동일 출처로 옮겼다(DD-017). 허용 Origin은 Worker 자신의 출처다. 동일 출처에서도 세션 바인딩 토큰과 Origin 검증은 그대로 쓴다. 동일 출처 GET의 토큰 발급 조건은 SECURITY 6.2.

### DD-005. GitHub Repository 쓰기 방식

**결정**

저장소의 모든 변경 작업은 Git Data API 기반 Commit으로 통일한다.

적용 대상:

- Project 생성
- Project 수정
- Project 삭제
- Project Reorder
- Option 수정
- 이미지 업로드
- 이미지 삭제 (MVP 제외, 도입 시 동일 방식 적용)

**처리 순서**

1. Branch HEAD 조회
2. Base Commit SHA 확보
3. 변경할 Blob 생성
4. 변경 사항을 반영한 Tree 생성
5. Base Commit을 Parent로 하는 Commit 생성
6. Reference 업데이트
7. `force=false`로 갱신
8. 성공한 Commit SHA 반환

**이유**

단일 파일 수정과 다중 파일 수정을 동일한 Commit 모델로 처리하여 Repository 전체의 동시성 제어와 데이터 무결성을 일관되게 관리하기 위함이다.

**조건부 요청 및 충돌 처리**

- GET 응답은 Repository HEAD를 `ETag` 헤더로 반환
- 쓰기 성공 응답은 갱신된 HEAD를 `ETag` 헤더로 반환 (연속 쓰기 시 재조회 불필요)
- 모든 쓰기 요청은 해당 값을 `If-Match`로 전달
- `X-Repository-Head`는 중복 헤더이므로 사용하지 않음
- 사전 HEAD 불일치는 `412 Precondition Failed`
- Reference 갱신 경쟁 충돌은 `409 Conflict`
- Reference 갱신 실패 시 데이터 덮어쓰기 금지
- 충돌을 API 오류로 변환
- 클라이언트에 최신 데이터 재조회 요구
- 자동 재시도는 최신 상태를 다시 읽고 변경 사항을 재적용할 수 있는 경우에만 허용

### DD-006. 프로젝트 order 관리

**결정**

프로젝트 order는 1부터 시작하는 고유 연속 정수로 유지한다.

- 생성: 마지막 order + 1
- 일반 수정: order 변경 금지
- 삭제: 나머지 프로젝트 order 재정렬
- Reorder: 전체 프로젝트를 대상으로 order 재할당

생성, 삭제 및 Reorder는 필요한 JSON 파일 변경을 하나의 Commit으로 처리한다.

### DD-007. 이미지 업로드 및 처리

**결정**

이미지 원본은 GitHub Repository의 `apps/web/public/images/projects/`에 저장하고 파생 이미지는 GitHub Actions에서 생성한다.

- Project JSON에는 `/images/projects/{filename}` 형식의 공개 경로 저장
- 실제 파일명과 경로는 Worker가 생성
- `POST /api/images`에서 인증 및 파일 검증
- 업로드 Commit과 Project JSON 수정 Commit은 분리
- 업로드 시 프로젝트 존재 여부를 요구하지 않음 (신규 프로젝트 생성 전 업로드 허용, `projectId`는 파일명 slug 용도)
- 미참조 이미지 정리는 별도 작업에서 참조 여부 확인 후 수행

**업로드 흐름**

1. 관리자 UI에서 이미지 선택
2. Worker Upload API 요청
3. 인증 및 CSRF 검증
4. MIME Type, 파일 크기 및 시그니처 검증
5. GitHub Blob 생성
6. Git Data API를 통한 Commit
7. GitHub Actions에서 파생 이미지 생성
8. 빌드 및 배포

**이미지 처리**

- 원본 경로만 JSON에 저장
- Sharp를 사용해 파생 이미지 생성
- 480px 및 960px 파생 이미지 생성
- 파생 이미지의 경로는 빌드 단계에서 결정
- 실제 디코딩이 불가능한 이미지 또는 존재하지 않는 원본 경로는 빌드 실패 처리

### DD-008. 도메인 및 쿠키 정책

> **변경 (2026-11-29)**: 사용자 지정 도메인을 사지 않기로 했다. 공개 사이트는 GitHub Pages 기본 주소 `https://qbuzxj370-crypto.github.io/portfolio/`(기본 경로)로 운영한다 (DEPLOYMENT 8.2). 아래 "동일 Site" 전제는 성립하지 않는다: Pages(`github.io`)와 Worker(`workers.dev`)는 서로 다른 Site라, 관리자 화면을 Pages에 두면 세션 쿠키가 제3자 쿠키가 된다. 관리자 화면 위치는 DD-017에서 Worker의 같은 주소로 결정했다.

**결정**

다음과 같이 공개 사이트와 API를 분리한다.

- 공개 사이트: `portfolio.example.com`
- API: `api.example.com`

두 Origin은 다르지만 HTTPS를 사용하는 동일 Site에 속하도록 구성한다.

API 요청 시:

- `credentials: include`
- 명시적인 `Access-Control-Allow-Origin`
- `Access-Control-Allow-Credentials: true`
- `Access-Control-Expose-Headers: ETag`
- 허용된 요청 Header만 사용
- CSRF 및 Origin 검증 병행

### DD-009. 공개 페이지와 관리자 페이지 렌더링

**결정**

공개 페이지는 React Router SSG를 사용한다.

관리자 페이지는 `/admin/` 단일 진입점과 Fragment 기반 라우팅을 사용한다.

공개 페이지와 관리자 UI의 렌더링 및 접근 제어를 분리한다.

### DD-010. Workers 이미지 처리 책임

**결정**

Worker는 이미지 업로드 및 저장소 반영만 담당한다.

이미지 리사이징과 파생 이미지 생성은 GitHub Actions의 Node.js 환경에서 Sharp로 수행한다.

**이유**

Worker 런타임과 이미지 처리 라이브러리의 호환성 및 Free 요금제 CPU 제한을 고려한다.

### DD-011. 린터

**결정**

TypeScript 7을 유지하고 린터는 Biome을 사용한다. ESLint는 사용하지 않는다.

- `pnpm lint`는 `biome lint .`를 실행
- Biome 포맷터 도입 여부는 별도로 결정 (현재는 린트만 사용)

**이유**

2026-11-15 기준 typescript-eslint 최신판(8.72.2)의 peer dependency가 `typescript >=4.8.4 <6.1.0`이어서 TypeScript 7.0.2와 함께 설치할 수 없다. Biome은 `typescript` 패키지에 의존하지 않는다.

**재검토 조건**

typescript-eslint가 TypeScript 7을 지원하고 타입 기반 린트 규칙이 필요해지면 ESLint 복귀를 검토한다.

### DD-012. 공유 컴포넌트와 콘텐츠에서 계산하는 값

**결정**

- 같은 종류의 UI(기술 스택 그룹, 프로젝트 카드 등)는 하나의 컴포넌트를 공유하고 표시 내용은 콘텐츠 JSON에서 받는다. 디자인 프로토타입에도 적용한다.
- 기술별 사용 프로젝트, 필터 항목, 프로젝트 첫 표시 개수는 저장하지 않고 빌드 시 계산한다 (DATA_MODEL.md 7.4).
- 프로젝트 수가 늘어나는 것을 전제로 Projects에 분류·기술 필터와 검색, 격자·목록 보기를 둔다.
- `tech-stack.json`에 그룹(`groups`)과 항목의 `group`, 선택 설명 `summary`를 추가한다.
- 프로젝트에 선택 구조도 `diagram`(노드 2~6개, 한 방향)을 추가한다. 카드 표시는 이미지 > 구조도 > 글 순서다.
- 기술 역량은 `tech-stack.json` 한 곳에서 관리한다. `skills.json`은 두지 않는다. Home 기술 섹션, 프로젝트 필터, 프로젝트의 기술 참조가 모두 이 파일을 쓴다.

**이유**

- 공개 사이트를 보는 사람은 인사 담당자와 면접하는 개발자이고, 콘텐츠를 관리하는 사람은 관리자 1명이다. 인사 담당자는 Home에서 기술을 한눈에 확인해야 하고, 개발자는 그 기술의 근거 프로젝트로 이동할 수 있어야 한다.
- 계산 가능한 값을 저장하면 관리자가 같은 사실을 여러 곳에서 고쳐야 하고 값이 어긋난다.
- 실제 화면 캡처가 없는 백엔드 프로젝트도 카드가 비지 않아야 한다.
- 기술 목록을 두 파일에 두면 같은 기술을 두 곳에서 고쳐야 하고, Home·About의 기술 표시와 프로젝트의 기술 참조가 어긋난다.

### DD-013. 기술 로고와 강조색

**결정**

- 기술 스택 항목에 단색 로고를 표시한다. `tech-stack.json`에는 Simple Icons slug(`icon`)만 저장하고, 빌드 시 `simple-icons` 패키지에서 SVG 경로를 찾는다. 공식 로고가 없으면 이니셜 상자로 대신한다.
- 강조색은 크림 옐로우(`#FFF0B3`) 하나로 하고 "선택됨, 현재 위치"에만 채움색으로 쓴다. 항상 검은 테두리나 오프셋 그림자와 함께 쓴다. (바탕 색은 DD-014에서 모눈 미색으로 바뀌었다.)
- 세부 색 규칙은 DEVELOPMENT.md 11장 "색과 아이콘"을 따른다.

**이유**

- 인사 담당자는 글자보다 로고로 기술을 먼저 알아본다. 로고는 사용 프로젝트 수와 상세 패널에 연결된 항목 안에 있으므로, 근거 없이 로고를 나열하는 방식과 다르다.
- 브랜드 색을 그대로 쓰면 색이 섞인 로고 나열이 되어 흔한 모습으로 돌아간다.
- slug만 저장하면 관리자가 로고 파일을 관리하지 않아도 된다.
- 크림 옐로우는 밝은 바탕에서 대비가 낮아 글자·선 색으로 쓸 수 없다. 색을 구별하기 어려운 사용자를 위해 테두리를 함께 둔다.
- 바탕까지 따뜻한 색으로 바꾸면 이전에 거부된 미색 바탕 조합이 된다. (DD-014에서 모눈과 흑백 대비를 함께 쓰는 조건으로 바꿨다.)

**참고**

- Simple Icons는 CC0이지만 각 로고의 상표권은 해당 회사에 있다. 기술을 표시하는 용도로만 쓴다.
- Java는 Simple Icons에 Oracle Java 로고가 없어 OpenJDK 로고(`openjdk`)를 쓴다.

### DD-014. 시각 방향: 흑백 브루탈

**결정**

- 공개 페이지의 시각 방향을 흑백 브루탈로 한다. 순백·순흑 면, 2px 검은 윤곽, 번지지 않는 오프셋 그림자, 0px 모서리를 쓴다.
- 페이지 바탕은 미색(`#F3F3EF`)에 32px 모눈을 깐다. 글은 흰 면이나 검은 면 위에만 둔다.
- 머리글·바닥글은 화면 폭 전체의 검은 띠로 한다.
- ~~Home 히어로 오른쪽의 검은 기술 스택 패널~~ → DD-015에서 기술을 별도 섹션으로 옮겼다.
- 버튼과 필터에 포인터를 따라가는 크림 옐로우 스포트라이트를 둔다.
- 세부 규칙은 DEVELOPMENT.md 11장 "색과 아이콘", "모양과 움직임"을 따른다.

**검토한 시안** (oh-my-design.kr의 DESIGN.md 아카이브와 사용자가 제공한 참고 HTML)

| 시안 | 참고 | 결과 |
|---|---|---|
| A 편집형 | 29CM | 큰 메뉴가 화면 위쪽을 많이 차지함 |
| B 기술 문서형 | Vercel | 개발자 포트폴리오에서 흔히 복제되는 모양이라 템플릿 느낌이 남음 |
| C 흑백 대비형 | 무신사, 현대카드 | 방향으로 선택됨 |
| C2 흑백 브루탈 | C + 참고 HTML | 채택 |

**이유**

- 이전 안이 AI가 만든 것처럼 보인 원인은 옅은 회색 바탕, 16px 둥근 흰 카드, 연한 1px 테두리, 알약 칩, 모든 내용을 상자에 넣는 구성이었다. 이는 흔한 UI 템플릿 모양과 같다. 0px 모서리, 2px 검은 윤곽, 오프셋 그림자는 이 모양과 확실히 구별된다.
- 미색 바탕은 단독으로 쓰면 이전에 거부된 "따뜻한 미색" 조합이 되지만, 모눈과 순흑 면을 함께 쓰면 흑백 대비가 중심이 된다.
- 기술 스택을 히어로에 두면 인사 담당자가 첫 화면에서 능력을 확인할 수 있다.

**채택하지 않은 것** (참고 HTML)

- 형광 라임 강조색: 강조색은 DD-013의 크림 옐로우 하나로 유지한다.
- 고정폭 글꼴의 영문 대문자 라벨(`// 01.` 등): 이전에 거부된 외형이다.
- 모의 터미널, 좌표, 지어낸 지표(가동률, 지연 시간 등): 측정하지 않은 수치는 쓰지 않는다.
- 연락 폼: 공개 사이트는 정적이라 받을 서버가 없다.
- 모달 상세: 상세는 주소를 공유할 수 있는 별도 페이지로 둔다.

**주의**

- 스포트라이트와 오프셋 그림자는 장식이다. 터치와 Reduced Motion에서 사라져도 정보가 빠지지 않아야 한다.
- 브루탈 외형도 유행을 타므로, 지어낸 수치·과한 장식을 더해 "템플릿 브루탈"로 흐르지 않게 한다.

### DD-015. 공개 페이지 구조: 한 화면 + 프로젝트 상세

**결정**

- 공개 페이지는 Home 한 화면(`/`)과 프로젝트 상세(`/projects/:id/`)만 둔다. Projects, About 페이지는 없앤다.
- Home 섹션 순서: 히어로 → 기술(`#stack`) → 프로젝트(`#projects`) → 경험(`#experience`) → 연락(`#contact`) → 바닥글.
- 머리글 메뉴는 "기술 · 프로젝트 · 경험 · 연락"이며 메뉴 이름과 섹션 제목을 같게 한다. 모든 섹션이 메뉴에 있다.
- 현재 섹션은 화면 세로 가운데를 지나는 섹션으로 판정해 메뉴에 `aria-current="true"`와 크림 옐로우 밑줄로 표시한다. 모바일에서도 메뉴를 숨기지 않고 가로로 밀리는 줄로 둔다.
- 같은 정보는 한 섹션에만 둔다. 예외는 히어로의 이력서·GitHub 버튼 하나(첫 화면에서 바로 써야 함)이며, 연락 섹션과 겹치는 것을 허용한다.
- 기술 섹션: 그룹마다 한 행(왼쪽 그룹 이름, 오른쪽 기술 칸이 줄바꿈되며 늘어남), 오른쪽에 화면을 따라 내려오는 상세 패널(한 일, 사용 프로젝트). 그룹과 기술이 늘어도 행이 늘어날 뿐 배치가 바뀌지 않는다.
- 프로젝트 섹션: 검색, 격자·목록 전환, 처음 6건 후 "더 보기". 필터는 기술과 무관한 조건(카테고리·유형·상태)을 먼저, 그 아래 기술을 그룹별 행으로 둔다. 한 조건 안에서는 하나만 고르고 다시 누르면 해제하며, 조건끼리는 함께 적용한다. `categories`는 기술 분야가 아니라 "카테고리"(사이드, 공모전, 수업, 실서비스 등)으로 쓴다. 기술 분야는 기술 그룹 행이 대신한다. 카드를 누르면 상세 페이지로 간다. 모달로 열지 않는다(주소 공유).
- 정렬: 모든 요소가 `.container` 하나의 왼쪽 선에서 시작한다. 섹션마다 여백을 따로 주지 않는다. 섹션 머리는 "제목 + 보조 정보 + 2px 검은 선"으로 같다. 문단은 최대 40em.

**이유**

- 이전 구조는 Home·Projects·About이 이름·소개, 기술, 프로젝트, 연락을 배치만 바꿔 되풀이했다.
- 참고한 원페이지 포트폴리오들에서 "한 화면 + 상세 페이지" 구조는 잘 동작했고, 섹션마다 왼쪽 선이 어긋나거나 같은 정보를 여러 섹션에 반복한 것이 가장 큰 약점이었다.
- 상세를 별도 페이지로 두면 면접관에게 특정 프로젝트 주소를 보낼 수 있다.
- 기술 그룹과 상세 기술은 실제 데이터에서 늘어나므로, 그룹 수가 3개일 때만 맞는 가로 3칸 배치를 쓰지 않는다.

**`featured` 필드**

- 유지한다(2026-11-24 사용자 결정). DD-018에서 쓰임새를 정했다: 프로젝트 섹션 앞자리 대표 표시.

### DD-016. 스타일: Tailwind CSS 유지, 공통 클래스는 components 층

**결정**

- Tailwind CSS 4를 유지한다(2026-11-29 사용자 결정).
- 디자인 토큰은 `@theme`과 `:root`, 공통 UI는 `@layer components`의 클래스로 둔다. 화면 코드에는 공통 클래스와 토큰 기반 유틸리티만 쓰고, 임의 값과 인라인 스타일은 쓰지 않는다.
- 세부 규칙은 DEVELOPMENT.md 2.2를 따른다.

**이유**

- 디자인 프로토타입의 `styles.css`(토큰 + 공통 클래스)를 그대로 옮길 수 있고, 필요하면 토큰 기반 유틸리티로 배치를 조정할 수 있다.
- 유틸리티를 화면마다 자유롭게 쓰면 "화면마다 다른 간격·크기"가 다시 생긴다. 그래서 반복되는 UI는 반드시 공통 클래스로 둔다.

**주의**

- Tailwind 유틸리티(`container`, `sr-only` 등)와 같은 이름의 클래스를 만들면 유틸리티 층이 이긴다. 이름이 겹치지 않게 한다.

### DD-017. 관리자 화면은 Worker가 같은 주소로 내보낸다

**결정** (2026-11-30)

- 관리자 화면(`/admin/`)은 GitHub Pages가 아니라 Worker가 정적 에셋으로 내보낸다. 관리자 화면과 API가 동일 출처(`https://portfolio-api.<계정>.workers.dev`)가 된다.
- 공개 사이트(Pages)는 Worker를 부르지 않는 정적 사이트로 남는다. 관리자 코드는 공개 사이트 빌드에 들어가지 않는다.
- `FRONTEND_ORIGIN`(허용 Origin)은 Worker 자신의 출처다. 로컬은 관리자 개발 서버가 `/api`를 Worker로 넘겨 동일 출처처럼 동작한다.
- 세션 쿠키는 1st-party라 `SameSite=Lax`를 유지한다. 인증 코드(Origin 검사, CSRF 토큰)는 그대로 쓴다.
- 관리자 화면 응답에는 Worker가 보안 헤더를 붙인다: CSP(`frame-ancestors 'none'` 포함), `X-Frame-Options: DENY`, `X-Content-Type-Options`, `Referrer-Policy`.

**이유**

- GitHub Pages 프로젝트 사이트는 계정의 모든 저장소가 동일 출처(`https://<계정>.github.io`)를 쓴다. 관리자 화면을 그 출처에 두면 CORS 허용 Origin도 그 출처가 되어, 같은 계정의 다른 Pages 페이지(XSS가 있는 연습용 사이트 등)가 관리자 쿠키로 API를 부를 수 있다. Worker 출처는 이 Worker만 쓴다.
- Pages(`github.io`)와 Worker(`workers.dev`)는 서로 다른 Site라, Pages에 두면 쿠키를 `SameSite=None`으로 바꿔야 한다. SameSite 방어가 사라지고 브라우저의 제3자 쿠키 차단으로 로그인이 실패할 수 있다.
- Pages는 HTTP 헤더를 설정할 수 없어 클릭재킹 방어(`frame-ancestors`, `X-Frame-Options`)를 걸 수 없다. Worker는 가능하다.

**대가**

- Worker가 관리자 화면 정적 파일도 내보낸다(Workers 정적 에셋, 무료 범위).
- 관리자 화면 배포는 Worker 배포와 함께 움직인다.

### DD-018. 프로젝트 상세의 선택과 이유·결과·회고, 대표 프로젝트 표시

**결정** (2026-12-01, 외부 AI의 포트폴리오 정리를 검토한 뒤)

- 프로젝트에 선택 필드 세 개를 더한다: `decisions`(선택·검토한 대안·이유), `results`(지표·전·후·**측정 조건 필수**), `retrospective`(회고 2~3줄). 상세 페이지에 "선택과 이유", "결과", "회고" 섹션으로 보이고, 비어 있으면 섹션을 숨긴다.
- `featured` 프로젝트는 조건 없는 프로젝트 섹션에서 최대 3개를 맨 앞에 두고 넓은 화면에서 두 칸을 차지한다. 목록과 필터는 그대로다.
- 연락 섹션에 이메일 복사 버튼과 기술 글(`profile.blog`)·Notion 링크를 둔다.

**이유**

- 면접 질문은 대부분 "왜 그것을 골랐나"와 "어떻게 확인했나"에서 나온다. 지금까지는 담을 곳이 없었다.
- 측정 결과는 숫자만 두면 근거 없는 수치가 들어오기 쉽다. 조건을 필수로 해 스키마가 막게 했다(측정하지 않은 수치는 쓰지 않는다).
- "정예 프로젝트 2~3개만"이라는 제안은 "프로젝트 증가를 전제로 하고 기능을 빼지 않는다"는 요구와 충돌한다. 수를 줄이는 대신 앞자리만 바꿨다.
- `mailto`는 메일 앱이 없으면 동작하지 않는다.

**채택하지 않은 것**

- 요약/상세 소개 토글: 첫 화면이 이미 짧다.
- 강점 3축(Highlights): headline과 기술 그룹이 같은 역할이고, 근거 없는 형용사가 되기 쉽다.
- 회사별 트래픽, 프로덕션 장애 로그, 추천사: 경력을 전제로 한 항목이다. 대신 이 프로젝트의 `docs/dev-log`(실제 증상·원인·해결 기록)를 기술 글로 연결할 수 있다.

### DD-019. 아키텍처 다이어그램은 draw.io(`.drawio.svg`)로 둔다

**결정** (2026-12-01)

- 구성요소·배치·시퀀스 2개(로그인, 저장)·클래스 다이어그램을 UML 2.5 표기로 그려 `docs/architecture/*.drawio.svg`에 둔다. 관리자 화면 `#/architecture`에서 설명과 함께 보인다.
- 파일 하나가 그림(SVG)이면서 draw.io 원본(`content` 속성의 mxGraph XML)을 담는다. 원본은 이 파일 하나뿐이다.
- 원본과 그림이 어긋나면(한쪽만 고침) 관리자 테스트가 실패한다.

**이유**

- 사용자는 설치 없이 브라우저(app.diagrams.net)나 VS Code 확장에서 GUI로 고칠 수 있고, AI는 텍스트(XML·SVG)로 고칠 수 있다.
- 따로 렌더링 단계가 없다. 같은 파일을 관리자 화면과 GitHub이 그대로 이미지로 보인다.

**채택하지 않은 것**

- PlantUML: UML 표기는 가장 엄격하지만 GUI 편집기가 없어 사람이 고치기 어렵고, 그림을 만들려면 Java와 실행 파일이 필요하다.
- Mermaid: 브라우저에서 바로 그려지지만 컴포넌트·배치 다이어그램이 UML 표기가 아니다.
- 손으로 쓴 SVG만: 편집기에서 열 수 없다.

### DD-020. 테스트 전략: 위험 기반 테스트: 위험마다 비용이 가장 낮은 계층에서 막는다

**결정** (2026-12-01, Phase 10. 외부 AI 분석 세 건을 저장소 사실과 대조해 정리)

테스트 도구를 먼저 고르지 않고, 막아야 할 위험을 먼저 적은 뒤 그 위험을 비용이 가장 낮고 결과가 확정적인 계층에 둔다. 추적성 매트릭스는 TESTING 2.4.

| 계층 | 맡는 위험 | 도구 | 의존성 |
|---|---|---|---|
| shared 단위 | 스키마 위반, `javascript:` 같은 URL, 참조 무결성 | Vitest | 없음 |
| Worker API | 인증·세션·OAuth(state·OAuth 상태 쿠키)·CSRF·Origin, 경로 조작, 412·409, 업로드 | Vitest + 모의 GitHub | 없음 |
| 관리자 API 경계 | 화면이 CSRF·If-Match를 싣고, 412·409·401을 실패로 다루고, 충돌 뒤 오래된 HEAD로 덮어쓰지 않음 | Vitest + 모의 fetch | 없음 |
| 공개 화면 렌더링 | 저장된 `<script>` 등이 글자로만 나옴 | Vitest + react-dom/server | 없음 |
| 빌드 산출물 | 프로젝트 페이지 누락, 기본 경로에서 안 풀리는 에셋·링크, 번들 속 시크릿 | Node 스크립트 | 없음 |
| CI 빌드 | 관리자·Worker가 빌드되지 않음 | 기존 CI에 관리자 빌드·`wrangler deploy --dry-run` 추가 | 없음 |
| 스모크 테스트 | Pages 배포 실패, 예전 캐시, 실제 주소의 404 | 배포 워크플로의 fetch + `version.json` 커밋 비교 | 없음 |
| 공개 사이트 E2E | 필터·상세 동작, 모바일 페이지 가로 넘침, 자동 판별 가능한 접근성 위반 | Playwright(Chromium 하나) + axe, 5~7개 | 있음 |
| 관리자 컴포넌트 | 입력 유지, 중복 저장 방지 | React Testing Library | 문제가 생기면 그때 |
| 성능 기준선 | 느린 첫 화면 | Lighthouse 1회 측정(LCP·CLS·TBT와 조건 기록) | 없음 |

**이유**

- 공개 사이트는 인사 담당자가 보는 유일한 화면이고, 고장을 방문자가 알려 주지 않는다. 지난 기본 경로 CSS 404처럼 "배포는 됐는데 화면이 깨진" 상태를 빌드 산출물 검사·스모크 테스트·E2E가 각각 다른 단계에서 잡는다.
- 관리자 화면의 고장은 콘텐츠 무결성 문제로 이어지지만, 그 경계는 브라우저 없이 `api.ts`에서 확인할 수 있다. 관리자 전체 E2E는 모의 API와 실제 Worker가 어긋날 위험에 비해 얻는 것이 적다.
- 보안 경계는 Worker에 있다. 화면 라우팅 가드는 보안 경계가 아니다.
- 테스트 수가 아니라 "어떤 실패를 막는가"로 관리한다.

**세 가지 질문에 대한 답**

1. Playwright가 보지 않는 관리자 데이터 무결성은? Worker API 테스트(조건부 요청, 참조 검증, 커밋 하나로 묶기)와 관리자 API 경계 테스트(실패를 성공으로 오인하지 않음, 충돌 뒤 자동 덮어쓰기 없음)가 맡는다.
2. Pages가 예전 커밋을 돌려주면? 빌드 때 `version.json`에 커밋 SHA를 쓰고, 스모크 테스트가 캐시를 피하는 쿼리로 받아 그 배포 작업의 `GITHUB_SHA`와 비교한다. 다르면 정해진 횟수만큼 기다렸다 다시 확인하고, 끝까지 다르면 실패로 표시한다. 배포는 `concurrency: pages`로 차례로 돌아 기대값이 하나다.
3. Worker 검증을 통과한 악성 문자열이 화면에서 실행되지 않는가? 공개 컴포넌트를 HTML로 렌더링해 이스케이프를 확인하고, Biome 권장 규칙(`noDangerouslySetInnerHtml`)이 HTML 직접 삽입을 막는다. URL은 shared가 https만 허용한다.

**채택하지 않은 것**

- 관리자 전체 E2E(모의 API): 위와 같은 이유.
- CI를 Web·Worker·배포·전체로 나누기: 혼자 운영하기에 과하고, 경로 조건으로 건너뛴 필수 상태 검사는 PR을 대기 상태로 남긴다.
  - 2026-12-03 변경: 경로 조건 없이 `typecheck-lint-unit`(타입 검사·린트·단위 테스트)과 `build-e2e`(빌드·산출물 검사·E2E)를 병렬 잡으로 나누고, 둘을 기다리는 `check`를 필수 상태 검사로 둔다. `playwright install --with-deps`의 apt 설치가 몇 분씩 멈추는 일이 있어 `build-e2e`는 Playwright 공식 이미지에서 돌린다. 이미지 태그는 `@playwright/test` 버전과 함께 올린다.
- 배포 후 Pages 응답의 보안 헤더 검사: Pages는 헤더를 설정할 수 없다. 보안 헤더는 Worker 테스트와 Phase 11의 Worker 스모크 테스트에서 본다.
- Secret Scanning 도입: 이미 켜져 있다(push protection 포함).
- Lighthouse INP: 실험실 측정으로는 잴 수 없다. TBT로 대신한다.
- 모바일 검사에서 의도한 가로 스크롤 예외 처리: 안에서 스크롤하는 요소는 문서 폭을 늘리지 않아 페이지 단위 검사로 충분하다.

**한계**

- axe 통과는 WCAG 준수를 뜻하지 않는다. 키보드 이동·스크린 리더 경험은 수동으로 점검하고 결과를 dev-log에 남긴다.
- 실제 GitHub OAuth와 저장소 쓰기는 자동 테스트에 넣지 않는다. 구조가 바뀌면 샌드박스 브랜치에서 직접 확인한다.

### DD-021. 홈 섹션을 데이터로: 종류는 코드, 구성은 관리자 화면

**결정** (2026-12-01)

- 홈 화면의 섹션을 `sections.json` 하나로 관리한다. 관리자 화면(`#/site`)에서 순서, 표시 여부, 제목, 섹션 추가·삭제, 섹션 내용을 고친다. 머리글 메뉴도 이 목록으로 만든다.
- 섹션 종류는 코드로 정한다: 하나만 두는 `tech`·`projects`·`contact`(내용은 다른 데이터에서), 여러 개 두는 `timeline`·`text`·`links`. 새 종류는 스키마와 화면 컴포넌트를 함께 더한다.
- 맨 위 첫 화면(이름·한 줄 소개·이력서)은 섹션이 아니라 고정이다. 내용은 관리자 화면의 "내 정보"(`profile.json`)로 고친다.
- `experiences.json`은 없애고 `timeline` 섹션 "경험"으로 옮겼다.

**이유**

- 관리자인 사용자가 코드를 고치지 않고 화면 구성을 바꿀 수 있어야 한다(사용자 요구).
- 인사 담당자에게는 일관된 화면이 중요하다. 자유 배치(페이지 빌더)는 간격·크기 규칙(DEVELOPMENT 6.3)을 깨기 쉬워, 종류는 코드가 정하고 조합만 데이터로 둔다.
- 첫 화면이 실수로 아래로 내려가면 "누구인가"가 첫 인상에서 빠진다.
- 경험은 타임라인의 한 사례라 같은 종류로 합치면 수상·활동도 같은 방법으로 늘릴 수 있다.

**채택하지 않은 것**

- 자유 페이지 편집(블록 배치): 위 이유.
- 첫 화면도 이동 가능한 섹션으로: 위 이유.

## 3. 구현 전 추가 검증 항목

| 항목 | 검증 내용 |
|---|---|
| OAuth Cookie | Callback 요청에서 OAuth 상태 쿠키 전달 여부, AES-GCM 복호화 및 만료 검증 |
| Session Cookie | 서로 다른 Origin의 Fetch 요청에서 전달 여부 및 만료·서명 검증 |
| CSRF | HMAC Synchronizer Token의 세션 바인딩 및 검증 |
| Git Data API | Blob, Tree, Commit, Reference API 권한 및 응답 |
| 동시성 | Reference 갱신 충돌 시나리오 |
| 이미지 업로드 | 최대 파일 크기(잠정 2MB), Workers Free CPU 한도 내 처리 실측, GitHub API 전송 제한 |
| 이미지 검증 | MIME Type과 실제 파일 형식 불일치 및 Sharp 디코딩 |
| SSG | GitHub Pages Base Path 및 직접 접근 |
| CSP | 공개 페이지와 관리자 UI의 API 연결 |
| Preview | 운영 저장소와 테스트 저장소 분리 |

## 4. 관련 문서 동기화

본 문서의 결정을 반영할 문서:

- DEVELOPMENT.md
- ARCHITECTURE.md
- DATA_MODEL.md
- API_SPEC.md
- DEPLOYMENT.md
- SECURITY.md
- TESTING.md
- IMPLEMENTATION_PLAN.md

설계 변경이 발생하면 관련 문서와 테스트 기준을 함께 갱신한다.
