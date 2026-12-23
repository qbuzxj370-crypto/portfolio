# Data Model

## 1. 문서 목적

본 문서는 포트폴리오 콘텐츠의 데이터 구조, 파일 관리 규칙, 스키마 검증 및 데이터 무결성 기준을 정의한다.

### 설계 목표

- 프로젝트별 JSON 파일 독립 관리
- 파일명과 프로젝트 ID의 일관성 유지
- Zod 기반 런타임 데이터 검증
- 공개 사이트와 관리자 API 간 동일한 데이터 계약 사용
- 옵션 데이터와 프로젝트 데이터 분리
- 이미지 원본과 파생 이미지 관리
- 관리자 CRUD 및 일괄 정렬 지원

## 2. 데이터 저장 구조

### 2.1 디렉터리 구조

```text
apps/web/
├── public/
│   └── images/
│       └── projects/
│           ├── plotter.webp
│           └── team-blackbox.webp
│
└── src/
    └── content/
        ├── projects/
        │   ├── plotter.json
        │   ├── team-blackbox.json
        │   └── daily-recall.json
        │
        ├── options/
        │   ├── categories.json
        │   └── tech-stack.json
        │
        ├── tracks/
        │   └── system-engineer.json
        │
        ├── applications/
        │   └── se-7k2m.json
        │
        ├── profile.json
        └── sections.json
```

### 2.2 데이터 종류

| 데이터 | 저장 방식 | 관리 주체 |
|---|---|---|
| Projects | 프로젝트별 JSON | 관리자 |
| Categories | 옵션 JSON | 관리자 |
| Tech Stack | 옵션 JSON | 관리자 |
| Profile | 단일 JSON | Git 직접 편집 |
| Experiences | 단일 JSON | Git 직접 편집 |
| Tracks (직무별 화면) | 직무별 JSON | Git 직접 편집 |
| Applications (지원 화면) | 화면별 JSON | 관리자 |
| Project Images | 이미지 파일 | 관리자 |

기술 역량은 `tech-stack.json` 한 곳에서 관리한다. 프로젝트의 기술 참조, Home 기술 섹션, 프로젝트 섹션의 기술 필터가 모두 이 파일을 쓴다. 별도의 `skills.json`은 두지 않는다 (DD-012).

"관리자"는 관리자 UI와 Worker API를 통한 편집을 뜻한다. Profile, Experiences는 MVP에서 관리자 API를 제공하지 않으며 저장소에서 JSON을 직접 수정해 Commit한다. 이 파일들도 빌드 시 Zod 스키마로 검증한다.

프로젝트 데이터와 옵션 데이터는 별도 파일로 관리한다.

프로젝트 파일은 개별적으로 추가·수정·삭제할 수 있어야 한다.

## 3. 공통 데이터 규칙

### 3.1 ID 규칙

모든 프로젝트와 옵션 항목은 고유 ID를 가진다.

허용 형식:

```regex
^[a-z0-9]+(?:-[a-z0-9]+)*$
```

예시:

```text
plotter
team-blackbox
daily-recall
spring-boot
```

규칙:

- 소문자 영문, 숫자, 하이픈만 사용
- 첫 글자와 마지막 글자는 영문 또는 숫자
- 연속된 하이픈 사용 금지
- 프로젝트 ID는 생성 후 변경하지 않음
- 옵션 ID도 생성 후 변경하지 않음
- 표시 이름 변경은 `label` 또는 `title`만 수정

ID는 데이터 식별자이므로 화면에 표시되는 이름과 분리한다.

### 3.2 문자열 규칙

- 필수 문자열은 공백만 입력된 값을 허용하지 않는다.
- 선택 문자열은 빈 문자열 대신 `null`을 사용한다.
- HTML을 직접 저장하지 않는다.
- 사용자 입력은 출력 시 적절하게 이스케이프한다.
- 줄바꿈을 허용하는 필드는 별도로 정의한다.

### 3.3 날짜 규칙

프로젝트 기간은 `YYYY-MM` 형식을 사용한다.

```json
{
  "start": "2026-01",
  "end": null
}
```

- `start`: 프로젝트 시작 월
- `end`: 종료 월
- `end: null`: 진행 중인 프로젝트

종료 월이 존재한다면 시작 월보다 빠를 수 없다.

## 4. Project Schema

### 4.1 프로젝트 JSON

파일 위치:

```text
apps/web/src/content/projects/{id}.json
```

예시:

```json
{
  "id": "plotter",
  "title": "Plotter",
  "description": "AI 기반 영상 기획 도구",
  "flow": [],
  "glossary": [],
  "period": { "start": "2026-01", "end": null },
  "type": "personal",
  "teamSize": null,
  "categories": ["side"],
  "role": ["백엔드 개발", "AI 기능 통합"],
  "techStack": ["fastapi", "postgresql", "supabase", "pgvector"],
  "projectTech": [],
  "availability": { "state": "live", "note": null },
  "problems": [
    { "title": "[누가 무엇이 불편했나]", "detail": "[구체적인 상황과 목표를 1~2문장으로]" }
  ],
  "features": [
    { "title": "[기능 이름]", "description": "[무엇을 하는 기능인가]", "image": null, "evidence": null }
  ],
  "highlights": ["6-node FSM 기반 워크플로 구현", "SSE 기반 스트리밍 API 구현"],
  "figures": [
    { "title": "시스템 아키텍처", "description": null, "image": "/images/projects/plotter-arch.webp" }
  ],
  "decisions": [],
  "troubleshooting": [],
  "results": [],
  "verification": [],
  "collaboration": [],
  "retrospective": { "keep": [], "problem": [], "try": [] },
  "aiUsage": [],
  "recognition": [],
  "hiddenSections": ["problems"],
  "links": {
    "notion": null,
    "github": null,
    "demo": null,
    "video": null,
    "extra": [{ "label": "발표자료", "url": "https://example.com/plotter.pdf" }]
  },
  "image": "/images/projects/plotter.webp",
  "diagram": {
    "nodes": [
      { "label": "AI 서비스", "sub": null, "emphasis": false },
      { "label": "상태 기계", "sub": "6개 노드", "emphasis": true },
      { "label": "스트리밍 API", "sub": "SSE", "emphasis": false }
    ]
  },
  "visible": true,
  "featured": true,
  "order": 1
}
```

### 4.2 필드 정의

| 필드 | 타입 | 필수 | 설명 |
|---|---|---|---|
| id | string | O | 프로젝트 고유 ID |
| title | string | O | 프로젝트 이름 |
| description | string | O | 한 줄 소개. 무엇인지 명사구로, 40자 이하, 마침표 없음. 카드·상세 제목 아래·공유 미리보기에 쓴다 |
| flow | string[] | O | 사용 흐름. 사용자가 하는 일을 순서대로 한 문장씩, 최대 5개, 항목마다 100자 이하. 상세 개요의 첫 줄에 번호 목록으로 보이고 비면 숨긴다. 팀 구성·개발 경위는 쓰지 않는다 |
| glossary[].term | string | O | 핵심 용어. 주요 기능을 읽기 전에 알아야 할 서비스 고유 용어, 20자 이하. 최대 5개, 비면 상세 개요에서 숨긴다 |
| glossary[].meaning | string | O | 용어 풀이, 100자 이하 |
| period.start | string | O | 시작 월 |
| period.end | string \| null | O | 종료 월 |
| type | enum | O | personal 또는 team |
| teamSize | integer \| null | O | 팀 인원(본인 포함). team일 때만 값, personal이면 null |
| categories | string[] | O | 프로젝트 카테고리 ID (기술과 무관한 구분) |
| role | string[] | O | 수행 역할 |
| techStack | string[] | O | 내가 직접 쓴 기술(기술 스택 옵션 ID). 홈 기술 섹션·필터·카드에 쓴다 |
| projectTech | string[] | O | 프로젝트에서 쓰였지만 내가 다루지 않은 기술. 상세 개요에만 흐리게 표시 (DD-022) |
| availability | object \| null | O | 서비스 상태 `{state: live \| offline \| archived, note \| null}`. null이면 표시하지 않음 |
| problems | object[] | O | 배경과 목표 `{title, detail}`. 0~3개 |
| features | object[] | O | 주요 기능 `{title, description, image \| null, evidence \| null}`. 0~8개 |
| highlights | string[] | O | 담당 업무. 팀 프로젝트에서 본인이 구현한 범위 |
| figures | object[] | O | 설계 문서 `{title, description \| null, image}`. 0~12개 |
| decisions | object[] | O | 기술적 의사결정 `{choice, alternatives[], reason, evidence \| null}`. 0~6개 (DD-018) |
| troubleshooting | object[] | O | 트러블슈팅 `{title, symptom, cause, solution, result \| null, evidence \| null}`. 0~6개 |
| results | object[] | O | 성과 지표 `{metric, before \| null, after, condition}`. 0~6개, 측정 조건 필수 (DD-018) |
| verification | string[] | O | 테스트·검증. 0~8개 |
| collaboration | string[] | O | 협업. 0~6개 |
| retrospective | object | O | 회고 `{keep[], problem[], try[]}`. 각 0~5개 |
| aiUsage | object[] | O | AI 활용 `{tool, usage, verification}`. 0~6개 |
| recognition | string[] | O | 수상·외부 평가. 0~5개 |
| hiddenSections | string[] | O | 꺼 둔 상세 섹션 키 (DD-022) |
| links.notion | URL \| null | O | Notion 상세 문서 |
| links.github | URL \| null | O | GitHub 저장소 |
| links.demo | URL \| null | O | 배포·데모 주소 |
| links.video | URL \| null | O | 시연 영상 |
| links.extra | object[] | O | 그 밖의 자료 `{label, url}`. 발표자료·보고서·기술 글 등 0~6개 |
| image | string \| null | O | 대표 이미지 공개 경로 |
| diagram | object \| null | O | 이미지가 없을 때 카드에 그리는 구조도 |
| visible | boolean | O | 공개 사이트 표시 여부 |
| featured | boolean | O | 대표 프로젝트 여부 |
| order | integer | O | 사용자 지정 정렬 순서 |

### 4.3 필드별 검증 규칙

#### id

- 공통 ID 규칙 적용
- 파일명과 JSON 내부 ID 일치
- 프로젝트 간 중복 금지

#### title

- 공백이 아닌 문자열
- 화면 표시용 프로젝트 이름

#### description

- 공백이 아닌 문자열
- 프로젝트 목록 카드에서 사용
- 상세 설명을 대신하지 않는 간결한 요약

#### period

- `YYYY-MM` 형식 검증
- 실제 월 범위는 01~12
- 종료 월은 시작 월보다 빠를 수 없음

#### type

허용 값:

```text
personal
team
```

프로젝트 카테고리를 구분하는 고정 enum이다.

#### teamSize

- 본인을 포함한 팀 인원. 2 이상의 정수
- `type`이 `team`일 때만 값을 넣고, `personal`이면 null이어야 한다
- 카드에 "팀 4명", 상세 개요에 "팀 프로젝트 (4명)"으로 표시한다. 역할(`role`)과 함께 보여 기여 범위를 가늠하게 한다

#### categories

- 화면 이름은 "카테고리"이다. 사이드 프로젝트, 공모전·해커톤, 수업·교육과정, 실서비스 운영처럼 **기술로 드러나지 않는 구분**에 쓴다
- 기술 분야(백엔드, AI 등)는 넣지 않는다. 기술 분야는 `tech-stack.json`의 그룹으로 이미 계산된다
- 카테고리 옵션에 등록된 ID만 허용
- 중복 ID 금지
- 빈 배열 허용 여부는 프로젝트 등록 정책에서 결정
- 비활성 옵션은 기존 프로젝트 데이터에 유지 가능

#### role

- 자유 입력 문자열 배열
- 중복 항목 금지
- 역할 표현은 프로젝트마다 다를 수 있으므로 고정 enum으로 제한하지 않음
- 그 프로젝트에서 **맡은 범위**를 짧은 한국어 구절로 쓴다. 예: "백엔드 개발", "서버·배포 파이프라인 관리", "결제 기능 개발"
- 구체적으로 구현한 내용은 `highlights`(담당 업무)에 쓴다. `role`은 짧은 이름, `highlights`는 그 범위에서 실제로 만든 것이다
- 프로젝트 카드와 상세 화면에 모두 표시한다. 팀 프로젝트에서는 본인이 한 일을 드러내는 핵심 정보다

#### techStack, projectTech

- 기술 스택 옵션에 등록된 ID 사용
- 중복 ID 금지
- 옵션의 `label`은 화면에 표시
- 옵션 ID는 데이터 참조에 사용
- `techStack`은 내가 직접 쓴 기술, `projectTech`는 팀 프로젝트에서 다른 사람이 맡아 쓴 기술이다. 같은 기술을 두 목록에 함께 넣을 수 없다 (DD-022)
- 내 스택이 아닌 기술은 옵션에서 `active: false`로 등록한다. 홈 기술 섹션과 필터는 활성 기술만 보여 준다

#### highlights (담당 업무)

- 문자열 배열
- 팀 프로젝트에서 본인이 구현한 범위를 항목마다 하나씩 쓴다. 개인 프로젝트에서는 핵심 구현 내용이다
- 빈 문자열 및 중복 항목 금지

#### problems, features, figures

- `problems`: 누가 무엇이 불편했고 무엇을 목표로 했는가. 제목 60자, 설명 200자, 최대 3개
- `features`: 사용자에게 보이는 기능. 화면 캡처(`image`)와 근거 링크(`evidence`)는 선택
- `figures`: 시스템·배포 아키텍처, ERD, 유즈케이스 같은 설계 그림. 상세 페이지에서 누르면 원본 크기로 연다. ERD처럼 큰 그림은 글자가 읽히는 해상도로 올린다. 앞의 4장이 먼저 보이고 나머지는 "나머지 N장 보기"로 펼친다(순서는 관리자 화면에서 바꾼다)
- 이미지 경로 규칙은 `image`와 같고, 실제 파일 존재를 Worker와 빌드가 확인한다

#### troubleshooting

- 증상(`symptom`) → 원인(`cause`) → 해결(`solution`)을 각 300자 이하로 쓴다
- `result`는 `results`와 같은 형식이고 측정 조건이 필수다. 재지 않았으면 null
- 순서가 곧 첫 화면 노출 순서다. 첫 번째 항목이 대표로 홈 프로젝트 섹션 아래의 트러블슈팅 색인에 보이고 나머지는 펼쳐서 본다(DD-023). 제목은 증상을 한 줄로 쓴다

#### evidence (근거 링크)

- `features`, `decisions`, `troubleshooting` 항목마다 그 내용을 구현한 코드·PR·커밋 링크 하나. HTTPS URL 또는 null
- 긴 코드 조각을 페이지에 붙이지 않고 링크로 대신한다(코드가 바뀌어도 페이지를 고칠 필요가 없다)

#### verification, collaboration, aiUsage, recognition

- `verification`: 테스트 종류, CI, 측정 방법처럼 "어떻게 확인했나"
- `collaboration`: 브랜치 전략, 코드 리뷰, 일정 관리 방식. 팀 프로젝트에서 쓴다
- `aiUsage`: 도구(`tool`), 쓴 곳(`usage`), 결과를 어떻게 검증했는지(`verification`)
- `recognition`: 수상·외부 평가. 실제로 있는 사실만 쓴다. 상세 제목 아래에 보이고 목록 카드에 "수상" 표시가 붙는다

#### availability

- 서비스 상태. `live`(운영 중), `offline`(서비스 종료), `archived`(보관). `note`에 "시연 영상 참고" 같은 안내를 쓴다
- 진행 중·완료(기간에서 계산)와 다른 값이다. 수업 프로젝트처럼 서버를 내린 경우 링크가 끊긴 이유를 알린다

#### hiddenSections (섹션 켜고 끄기)

- 켜고 끌 수 있는 섹션: `problems`, `features`, `highlights`, `figures`, `decisions`, `troubleshooting`, `results`, `verification`, `collaboration`, `retrospective`, `aiUsage`, `recognition` (화면 순서, `PROJECT_SECTIONS`)
- 섹션은 **내용이 있고 이 목록에 없을 때만** 보인다. 비어 있는 섹션은 켜져 있어도 숨는다
- 내용을 채우는 중이면 이 목록에 넣어 둔 채 저장하고, 준비되면 뺀다
- 개요·대표 화면·다음 프로젝트는 항상 보인다. 섹션 순서는 고정이다 (DD-022)
- 관리자 편집 화면은 섹션마다 상태(표시 중·꺼짐·내용 없음)와 "상세 페이지에 표시" 설정을 보여 준다. 상태는 저장 전 입력으로 `sectionStates`가 산출한다

#### links

- URL 또는 null
- HTTPS를 기본으로 허용
- 빈 문자열 대신 null 사용
- 링크가 없는 경우 null
- 상세 페이지 제목 아래에 버튼으로 표시한다. 순서는 데모(주요 버튼) → 시연 영상 → GitHub → Notion → `extra`
- `demo`는 서비스가 내려가면 null로 바꾼다. 깨진 링크를 남기지 않는다

#### image

- 프로젝트 원본 이미지의 공개 경로 또는 null
- 외부 URL을 직접 저장하지 않음
- `/images/projects/` 바로 아래 파일 경로만 허용
- 파일명은 서버 생성 slug 및 무작위 suffix 사용
- MVP 허용 확장자: `.jpg`, `.jpeg`, `.png`, `.webp`
- SVG 및 GIF는 MVP에서 제외
- Repository 실제 경로는 `apps/web/public/images/projects/`에 매핑
- 실제 파일 존재 여부는 Worker 및 빌드 검증 단계에서 확인

#### diagram

- 프로젝트 카드에 그리는 한 방향 흐름도 또는 null
- `nodes`는 2개 이상 6개 이하. 배열 순서가 흐름 순서다
- 각 노드는 `label`(필수, 24자 이하), `sub`(보조 설명 또는 null, 24자 이하), `emphasis`(강조 여부)로 구성
- `emphasis: true`인 노드는 최대 1개
- 분기와 되돌아가는 전이는 표현하지 않는다. 전체 구조는 Project Detail과 Notion 문서에서 다룬다
- 카드에 표시되는 우선순위는 9.6을 따른다

#### decisions

- 무엇을 골랐고(`choice`), 무엇과 비교했고(`alternatives`), 왜 골랐는지(`reason`)를 쓴다
- "Kafka를 썼다"에서 멈추지 않고 대안 대신 고른 근거를 적는다. 면접 질문이 가장 많이 나오는 곳이다
- 이유(`reason`)는 필수다

#### results

- 측정한 결과만 쓴다. `condition`(측정 환경·도구·부하·기간)은 필수라 조건 없는 숫자는 스키마가 막는다
- `before`가 없으면 전후 비교가 아닌 단일 측정값이다
- 값은 단위를 포함한 문자열로 쓴다 (예: `"1.2s"`, `"200ms"`, `"테스트 47건 통과"`)

#### retrospective

- KPT 형식. `keep`(유지할 점), `problem`(문제점), `try`(시도할 점)를 각 0~5개
- 이미 시도해 해결한 일은 `troubleshooting`에 쓴다. 세 목록이 모두 비면 섹션을 숨긴다

#### visible

- 공개 사이트 표시 여부
- `false`면 홈 프로젝트 목록·상세 페이지·다음 프로젝트 링크·기술 섹션의 사용 프로젝트에서 모두 빠진다. 상세 페이지도 생성하지 않는다
- 내용을 지우지 않고 잠시 내릴 때 쓴다. ID·`order`·참조 검증은 숨긴 프로젝트까지 포함해 한다

#### featured

- 대표 프로젝트 여부
- 프로젝트 섹션에서 조건(필터·검색)이 없을 때 `order` 순으로 최대 3개를 맨 앞에 두고, 한 줄 전체를 차지하며(넓은 화면에서는 이미지 왼쪽·정보 오른쪽) "대표" 표시를 한다 (DD-018). 목록·필터는 그대로다

#### order

- 1 이상의 정수
- 프로젝트 간 중복 금지
- 1부터 N까지 연속 (DD-006)
- 작은 값이 먼저 표시
- 파일명이나 ID와 무관하게 정렬 순서를 결정

## 5. Option Schema

### 5.1 옵션 데이터 구조

카테고리와 기술 스택은 별도 JSON으로 관리한다.

예시:

`categories.json` (프로젝트 카테고리. 기술과 무관한 구분이며 값은 관리자가 정한다. 아래는 예시)

```json
{
  "items": [
    { "id": "side", "label": "사이드 프로젝트", "active": true, "order": 1 },
    { "id": "contest", "label": "공모전·해커톤", "active": true, "order": 2 },
    { "id": "course", "label": "수업·교육과정", "active": true, "order": 3 },
    { "id": "service", "label": "실서비스 운영", "active": true, "order": 4 }
  ]
}
```

`tech-stack.json`

기술 스택은 화면에서 그룹(백엔드, 데이터, AI 통합 등)으로 나뉘어 표시되므로 `groups`를 함께 가진다.

```json
{
  "groups": [
    { "id": "backend", "label": "백엔드", "order": 1 },
    { "id": "data", "label": "데이터", "order": 2 },
    { "id": "ai", "label": "AI 통합", "order": 3 }
  ],
  "items": [
    {
      "id": "fastapi",
      "label": "FastAPI",
      "icon": "fastapi",
      "group": "backend",
      "active": true,
      "order": 1
    },
    {
      "id": "postgresql",
      "label": "PostgreSQL",
      "icon": "postgresql",
      "group": "data",
      "active": true,
      "order": 1
    }
  ]
}
```

### 5.2 옵션 필드

| 필드 | 타입 | 필수 | 설명 |
|---|---|---|---|
| id | string | O | 옵션 고유 ID |
| label | string | O | 화면 표시 이름 |
| active | boolean | O | 신규 선택 가능 여부 |
| order | integer | O | 옵션 목록 정렬 순서 |

`tech-stack.json`의 항목은 다음 필드를 추가로 가진다.

| 필드 | 타입 | 필수 | 설명 |
|---|---|---|---|
| icon | string \| null | O | 로고의 Simple Icons slug(예: `fastapi`). 공식 로고가 없으면 null |
| group | string | O | 소속 그룹 ID (`groups[].id` 참조) |

`tech-stack.json`의 그룹(`groups`) 필드:

| 필드 | 타입 | 필수 | 설명 |
|---|---|---|---|
| id | string | O | 그룹 고유 ID |
| label | string | O | 화면 표시 이름 |
| order | integer | O | 그룹 정렬 순서 |

항목의 `order`는 같은 그룹 안에서의 순서다.

`icon`에는 로고 파일이 아니라 이름(slug)만 저장한다. 빌드 시 `simple-icons` 패키지에서 slug로 SVG 경로를 찾아 단색으로 그린다. `icon`이 null이면 기술 이름의 영문·숫자 앞 두 글자를 같은 크기의 상자에 표시한다. 로고는 장식으로 처리하고(`aria-hidden`) 기술 이름은 항상 글자로 함께 표시한다.

### 5.3 옵션 관리 규칙

#### 추가

- 고유 ID 생성
- ID 중복 검사
- 표시 이름 입력
- 기본 `active: true`
- 기존 옵션과 중복되는 표시 이름 확인

#### 수정

- `label` 변경 가능
- `active` 변경 가능
- `order` 변경 가능
- ID 변경 불가

#### 삭제

- 어떤 프로젝트에서도 참조하지 않는 옵션은 삭제 가능
- 기존 프로젝트에서 참조 중인 옵션은 삭제 대신 비활성화
- 비활성 옵션은 신규 프로젝트에서 선택할 수 없음
- 기존 프로젝트에서는 기존 값과 표시 이름을 유지

옵션의 `active`는 신규 입력 가능 여부를 의미한다. 기존 프로젝트의 참조 유효성을 의미하지 않는다. 비활성 기술은 Home 기술 섹션과 프로젝트 필터에서도 제외한다. 활성 기술이라도 공개 중인(`visible`) 프로젝트가 쓰지 않으면 Home 기술 섹션에 보이지 않는다. 근거가 되는 프로젝트 없이 기술만 나열되지 않게 하기 위해서다.

#### 기술 그룹

- 그룹 ID는 생성 후 변경하지 않는다
- 기술 항목이 하나라도 참조하는 그룹은 삭제할 수 없다
- 항목이 없는 그룹은 화면에 표시하지 않는다

### 5.4 옵션 참조 무결성

프로젝트 JSON의 `categories`와 `techStack`은 각각 옵션 데이터의 ID를 참조한다.

검증 기준:

1. 참조하는 ID가 옵션 데이터에 존재해야 한다.
2. 비활성 옵션도 기존 데이터에서 참조할 수 있다.
3. 신규 입력 시에는 활성 옵션만 선택할 수 있다.
4. 참조 중인 옵션은 삭제할 수 없다.
5. 옵션 ID가 변경되면 참조하는 모든 프로젝트를 함께 변경해야 하므로 MVP에서는 ID 변경을 허용하지 않는다.

## 6. Zod Schema 설계

### 6.1 공통 스키마

공통 스키마는 `packages/shared`에서 관리한다.

```text
packages/shared/src/schemas/
├── common.ts
├── project.ts
└── option.ts
```

### 6.2 Common Schema

```ts
import { z } from "zod";

export const idSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

export const monthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/);

export const urlSchema = z
  .string()
  .url()
  .refine((value) => value.startsWith("https://"));
```

### 6.3 Project Schema

정의는 `packages/shared/src/schemas/project.ts`가 단일 진실 공급원이다. 필드와 규칙은 4장에 있고, 문서에 코드 사본을 두지 않는다(사본은 고칠 때마다 어긋났다).

- `projectSchema`: 저장된 프로젝트. 개인 프로젝트의 `teamSize`는 null, `projectTech`와 `techStack`은 겹치지 않는다
- `projectCreateSchema`: 생성 요청. `order`를 빼고 같은 규칙을 쓴다
- `PROJECT_SECTIONS`: 켜고 끌 수 있는 상세 섹션의 키·이름·화면 순서

### 6.4 Option Schema

```ts
import { z } from "zod";
import { idSchema } from "./common";

export const optionItemSchema = z
  .object({
    id: idSchema,
    label: z.string().trim().min(1),
    active: z.boolean(),
    order: z.number().int().positive()
  })
  .strict();

export const optionListSchema = z
  .object({
    items: z.array(optionItemSchema)
  })
  .strict()
  .refine(
    ({ items }) =>
      new Set(items.map((item) => item.id)).size === items.length,
    {
      message: "Option IDs must be unique."
    }
  );

export type OptionItem = z.infer<typeof optionItemSchema>;
export type OptionList = z.infer<typeof optionListSchema>;

export const techGroupSchema = z
  .object({
    id: idSchema,
    label: z.string().trim().min(1),
    order: z.number().int().positive()
  })
  .strict();

export const techStackItemSchema = optionItemSchema
  .extend({
    icon: z.string().regex(/^[a-z0-9]+$/).nullable(),
    group: idSchema
  })
  .strict();

export const techStackListSchema = z
  .object({
    groups: z.array(techGroupSchema).min(1),
    items: z.array(techStackItemSchema)
  })
  .strict()
  .superRefine(({ groups, items }, ctx) => {
    const groupIds = new Set(groups.map((group) => group.id));

    if (groupIds.size !== groups.length) {
      ctx.addIssue({ code: "custom", message: "Group IDs must be unique." });
    }

    if (new Set(items.map((item) => item.id)).size !== items.length) {
      ctx.addIssue({ code: "custom", message: "Option IDs must be unique." });
    }

    items.forEach((item, index) => {
      if (!groupIds.has(item.group)) {
        ctx.addIssue({
          code: "custom",
          path: ["items", index, "group"],
          message: "Unknown group."
        });
      }
    });
  });
```

`categories.json`은 `optionListSchema`, `tech-stack.json`은 `techStackListSchema`로 검증한다.

### 6.5 런타임 참조 검증

개별 JSON의 Zod 검증과 프로젝트 간 참조 검증은 구분한다.

개별 스키마 검증:

- 필드 타입
- 필수 필드
- 문자열 형식
- enum
- 배열 중복
- 날짜 및 URL 형식

전체 데이터 검증:

- 프로젝트 ID 중복
- 프로젝트 파일명과 ID 일치
- 프로젝트 order 중복 및 연속성
- 카테고리 참조 존재 여부
- 기술 스택 참조 존재 여부(`techStack`, `projectTech`)
- 이미지 파일 존재 여부(대표 이미지, 기능 화면, 설계 문서)
- 옵션 ID 중복
- 옵션 order 중복
- 기술 스택 항목의 그룹 참조 존재 여부
- 기술 스택 항목의 `icon` slug가 `simple-icons` 패키지에 존재하는지

전체 데이터 검증은 별도 콘텐츠 검증 스크립트에서 수행한다.

## 7. 프로젝트 자동 탐색

### 7.1 탐색 방식

Vite의 `import.meta.glob()`을 사용한다.

```ts
const projectModules = import.meta.glob(
  "./projects/*.json",
  {
    eager: true,
    import: "default"
  }
);
```

프로젝트 JSON은 빌드 시 자동으로 수집한다.

새 프로젝트 파일을 추가하면 별도 코드 수정 없이 목록에 포함되어야 한다.

### 7.2 데이터 처리 흐름

```text
Project JSON Files
        |
        v
import.meta.glob()
        |
        v
Zod Schema Validation
        |
        v
Cross-file Validation
        |
        v
Project Collection
        |
        v
Sort by order
        |
        v
Public Pages
```

### 7.3 정렬

기본 정렬:

```ts
projects.sort(
  (a, b) => a.order - b.order
);
```

중복 `order`는 콘텐츠 검증 단계에서 오류로 처리하므로 보조 정렬 기준을 두지 않는다.

### 7.4 계산 값

다음 값은 JSON에 저장하지 않고 빌드 시 콘텐츠에서 계산한다. 관리자가 따로 관리하지 않으며, 프로젝트를 추가·수정하면 자동으로 바뀐다.

| 값 | 계산 방법 | 사용 화면 |
|---|---|---|
| 기술별 사용 프로젝트 목록과 수 | 각 프로젝트의 `techStack`을 모아 기술 ID별로 그룹 | Home 기술 스택 |
| 필터 조건과 순서 | 기술 분야(`tech-stack.json` 그룹 순서, 그 그룹의 활성 기술을 쓴 프로젝트가 있는 그룹만) → 세부 기술(고른 분야의 기술, 분야를 골랐을 때만) → 카테고리(`categories`) → 유형(`type`: 개인·팀) → 상태(진행 중·완료). 처음에는 기술 분야와 세부 기술만 보이고 나머지는 "조건 더 보기"로 펼친다(나머지가 한 줄뿐이면 접지 않는다) | Home 프로젝트 섹션 |
| 상태 | `period.end`가 null이면 진행 중, 값이 있으면 완료. `period.start`가 없으면 어느 쪽에도 넣지 않는다 | Home 프로젝트 섹션 |
| 필터 칩 항목 | 각 조건의 값 중 프로젝트가 1건 이상인 것만. 칩이 없는 조건 행은 숨긴다 | Home 프로젝트 섹션 |
| 필터 칩의 수 | 다른 조건(카테고리·유형·상태·기술·검색어)은 그대로 두고 그 칩을 골랐을 때의 결과 수. 예: 유형 "팀"을 고른 상태에서 "FastAPI" 칩은 팀 프로젝트이면서 FastAPI를 쓴 프로젝트 수. 기술 분야 칩은 분야를 바꾸면 세부 기술 선택이 풀리므로 세부 기술 조건을 빼고 센다. 브라우저에서 계산 | Home 프로젝트 섹션 |
| 검색 결과 수 | 모든 조건을 함께 적용한 결과 수. 조건이 있으면 "조건에 맞는 프로젝트 m건 / 전체 n건", 없으면 "전체 n건" | Home 프로젝트 섹션 머리 |
| 프로젝트 첫 표시 개수 | `order` 순 앞에서 6건, "더 보기"마다 6건 추가 | Home 프로젝트 섹션 |
| 상세 섹션 표시 | 내용이 있고 `hiddenSections`에 없는 섹션 (`visibleSections`, `sectionStates`) | Project Detail, 관리자 |
| 상단 요약 | 보이는 `problems`의 첫 항목 + `role` + 보이는 `results`의 첫 항목. 문제와 결과가 모두 없으면 생략 | Project Detail |
| 최종 수정일 | 프로젝트 JSON 파일의 최종 커밋 일자(빌드 때 `git log`). 알 수 없으면 생략 | Project Detail |
| 공유 미리보기 | `og:title`·`og:description`은 제목·설명, `og:image`는 대표 이미지 또는 첫 설계 문서(절대 주소, `SITE_ORIGIN`) | Project Detail |
| 메인 페이지 공유 미리보기 | `og:title`·`og:description`은 `profile`의 이름·소개, `og:image`는 메인 페이지의 이름·소개를 1200×630으로 캡처한 `og-image.png`(`pnpm pdf`가 생성) | Home |

같은 종류의 UI는 하나의 컴포넌트를 공유하고 위 데이터를 props로 받는다(DEVELOPMENT.md 6.3).

## 8. 프로젝트 정렬 데이터

### 8.1 저장 방식

각 프로젝트 JSON의 `order` 필드로 정렬 순서를 관리한다.

파일명은 ID 기반으로 고정한다.

```text
plotter.json
team-blackbox.json
daily-recall.json
```

정렬 순서를 파일명에 포함하지 않는다.

### 8.2 정렬 변경 규칙

관리자에서 드래그 앤 드롭으로 순서를 변경한다.

정렬 결과는 모든 프로젝트 ID와 새로운 order 값을 포함해야 한다.

예시 요청:

```json
{
  "items": [
    {
      "id": "plotter",
      "order": 1
    },
    {
      "id": "daily-recall",
      "order": 2
    },
    {
      "id": "team-blackbox",
      "order": 3
    }
  ]
}
```

### 8.3 정렬 검증

서버에서 다음 조건을 검증한다.

- 모든 프로젝트 ID가 존재해야 한다.
- 중복 ID가 없어야 한다.
- 현재 프로젝트 전체 ID와 요청 ID 집합이 일치해야 한다.
- order는 1부터 시작하는 연속된 정수여야 한다.
- 중복 order가 없어야 한다.

정렬 변경은 Git Data API를 사용해 하나의 Commit으로 처리한다.

## 9. 이미지 데이터

### 9.1 저장 원칙

프로젝트 JSON에는 원본 이미지의 공개 경로 하나만 저장한다. 파생 이미지 경로는 저장하지 않는다.

```json
{
  "image": "/images/projects/plotter-a1b2c3.webp"
}
```

공개 경로와 Repository 경로는 다음과 같이 매핑한다.

| 구분 | 경로 |
|---|---|
| JSON에 저장하는 공개 경로 | `/images/projects/{filename}` |
| Repository 원본 경로 | `apps/web/public/images/projects/{filename}` |
| 파생 이미지 경로 | `apps/web/public/images/projects/generated/` |

이미지 파일명은 Worker가 생성한다. 업로드 요청에서 전달된 원본 파일명을 경로에 직접 사용하지 않는다.

### 9.2 업로드 및 저장

관리자 UI는 Worker의 `POST /api/images`로 `multipart/form-data` 요청을 보낸다.

Worker는 인증, CSRF, 파일 크기, MIME Type 및 파일 시그니처를 검증한 뒤 Git Data API를 통해 원본 이미지를 Commit한다. 실제 이미지 디코딩은 GitHub Actions의 Sharp 단계에서 검증한다.

이미지 업로드와 프로젝트 JSON 수정은 별도 Commit으로 처리한다. 업로드 후 JSON 저장이 실패하면 미참조 이미지가 남을 수 있으므로 별도 정리 작업에서 참조 여부를 확인한다.

MVP 허용 형식은 JPEG, PNG, WebP로 제한한다. SVG와 GIF는 제외한다. 최대 파일 크기는 Worker 요청 제한과 GitHub API 전송 크기를 확인한 뒤 구현 전에 확정한다.

### 9.3 파생 이미지

Sharp를 이용해 GitHub Actions의 Node.js 환경에서 빌드 과정 중 생성한다.

```text
apps/web/public/images/projects/
├── plotter-a1b2c3.webp
└── generated/
    ├── plotter-a1b2c3-480.webp
    └── plotter-a1b2c3-960.webp
```

- 480px: 작은 카드 및 모바일
- 960px: 일반 카드 및 중간 크기 화면
- 원본보다 큰 이미지 생성 금지
- 종횡비 유지
- 원본 파일은 변경하지 않음
- 빌드 시작 시 이전 파생 산출물을 정리한 후 다시 생성
- 파생 이미지 생성 실패 시 빌드 중단
- 구현: `apps/web/scripts/images.ts`. `pnpm build`가 먼저 실행한다(`pnpm generate:images`로 따로 실행 가능)
- 원본 크기와 만든 파생 크기는 `generated/manifest.json`에 쓴다. 화면은 이 파일로 `srcset`과 `width`·`height`를 만든다. 프로젝트 JSON에는 여전히 원본 경로 하나만 저장한다
- `generated/`는 빌드 산출물이라 커밋하지 않는다(.gitignore)

### 9.4 브라우저 출력

`srcset`과 `sizes`를 사용해 브라우저가 화면 크기에 맞는 파생 이미지를 선택하도록 한다.

### 9.5 이미지 검증

- 파일 존재 여부
- 허용된 실제 이미지 형식
- MIME Type과 파일 시그니처 일치
- GitHub Actions의 Sharp 이미지 디코딩 가능 여부
- 파일 크기 및 가로·세로 크기 제한 (잠정: 2MB, 가로·세로 각 6000px. Worker 업로드 한도 실측 후 확정)
- 파생 이미지 생성 성공 여부
- 프로젝트 JSON의 공개 경로와 원본 파일 매핑 일치

### 9.6 대표 시각 자료의 우선순위

프로젝트 카드는 다음 순서로 하나만 표시한다.

1. `image`가 있으면 대표 이미지
   - 대표 이미지가 세로형(가로÷세로 < 1.2, 앱 화면)이면 `features[].image` 중 세로형을 함께 골라 최대 3장을 한 틀에 나란히 보인다. 합친 파일은 만들지 않고 빌드 때의 이미지 크기 정보로 판정한다. 상세 페이지의 대표 화면도 같다. 공유 미리보기(`og:image`)는 대표 이미지 한 장을 쓴다
2. 없고 `diagram`이 있으면 구조도
3. 둘 다 없으면 글만 표시

이미지 유무에 따라 카드가 비거나 깨지지 않도록 세 경우 모두 같은 컴포넌트가 처리한다.

## 10. 기타 콘텐츠 모델

### 10.1 Profile

`profile.json`

개인 소개 및 연락처 정보를 관리한다.

예시:

```json
{
  "name": "Developer",
  "headline": "백엔드 개발자 포트폴리오",
  "status": "2027년 2월 졸업 예정 · 신입",
  "email": null,
  "github": null,
  "notion": null,
  "resume": null,
  "blog": null
}
```

| 필드 | 타입 | 필수 | 설명 |
|---|---|---|---|
| name | string | O | 이름 |
| headline | string | O | 페이지 소개. 첫 화면의 큰 글씨. 40자 이하. 지원하는 직무 이름을 포함한다(예: 백엔드 개발자 포트폴리오) |
| status | string \| null | X | 신입·경력, 졸업 시기, 근무 가능 시기 등 서류 검토에 필요한 상태를 한 줄로. null이면 표시하지 않는다 |
| email | string \| null | X | 연락 이메일 |
| github | string \| null | X | GitHub 프로필 URL |
| notion | string \| null | X | Notion URL |
| resume | string \| null | X | 이력서 PDF URL. null이면 버튼을 숨긴다 |
| blog | string \| null | X | 직접 쓴 기술 글 모음(블로그 등) URL. 연락 섹션에 표시, null이면 숨긴다 |

- `status`는 구직 상황이 바뀔 때 관리자가 직접 고친다. 졸업 시기만 필요하면 `sections.json`의 학력 항목 종료일과 어긋나지 않게 한다.
- `resume`의 PDF는 공개 사이트에서 누구나 받을 수 있다. 전화번호·주소를 지운 공개용 이력서를 연결한다.
- 자기소개 문단(`introduction`)은 2026-12-08에 없앴다. 두세 문장 자기소개는 상투적인 문구가 되기 쉬워 첫 화면에는 페이지 소개만 두고 기본 정보는 프로필 섹션(10.2)에 항목으로 적는다.
- 개발자 전체의 분야(예: "백엔드 · AI 통합")를 나타내는 필드는 두지 않는다. headline, 기술 스택 그룹과 내용이 겹쳐 함께 고쳐야 하는 곳만 늘어난다. 프로젝트별 역할은 프로젝트의 `role`(4장)에 쓴다.

```ts
export const profileSchema = z.object({
  name: z.string().trim().min(1),
  headline: z.string().trim().min(1).max(40),
  status: z.string().trim().min(1).nullable(),
  email: z.string().email().nullable(),
  github: urlSchema.nullable(),
  notion: urlSchema.nullable(),
  resume: urlSchema.nullable(),
  blog: urlSchema.nullable(),
});
```

기술 역량은 별도 파일 없이 `tech-stack.json`(5장)에서 관리한다. 숙련도를 별점이나 백분율로 표시하지 않는다.

### 10.2 홈 섹션 목록 (Sections)

`sections.json` (DD-021). 2026-12-01 `experiences.json`을 이 파일의 `timeline` 섹션으로 옮겼다.

맨 위 첫 화면(이름·페이지 소개)은 섹션이 아니라 고정이다. 트러블슈팅 색인(DD-023)은 프로젝트 섹션이 보일 때 그 바로 아래에 따라 붙고 메뉴에는 넣지 않는다. 그 아래 섹션은 이 배열의 순서대로 보이고, 머리글 메뉴도 보이는 섹션으로 만든다(메뉴 이름 = 섹션 제목).

| 필드 | 타입 | 설명 |
|---|---|---|
| id | string | 화면 앵커(`#id`)와 메뉴 연결. 영문 소문자·숫자·하이픈, 중복 금지, `top` 금지 |
| type | `profile` \| `tech` \| `projects` \| `contact` \| `timeline` \| `text` \| `links` | 섹션 종류 |
| title | string | 섹션 제목이자 메뉴 이름. 20자 이하 |
| visible | boolean | false면 화면과 메뉴에서 숨긴다 |

종류별 내용:

| 종류 | 개수 | 내용 |
|---|---|---|
| `profile` | 0..1 | `items`: `{label(20자 이하), value(100자 이하)}` 0~20개. 학력·희망 직무 등 기본 정보. 항목명은 자유 |
| `tech` | 0..1 | 없음. 기술 스택(5장)에서 그린다 |
| `projects` | 0..1 | 없음. 프로젝트(4장)에서 그린다 |
| `contact` | 0..1 | 없음. 프로필(10.1)의 연락처에서 그린다 |
| `timeline` | 여러 개 | `items`: `{title, organization \| null, label \| null, period, description \| null}` 0~50개. 경력·교육·활동·수상 |
| `text` | 여러 개 | `paragraphs`: 문단 1~10개, 각 1000자 이하 |
| `links` | 여러 개 | `items`: `{title, url(https), description \| null}` 0~50개. 기술 글·발표 |

- 순서는 배열 위치로 정한다. 파일이 하나라 `order` 필드를 따로 두지 않는다(계산할 수 있는 값은 저장하지 않는다, DD-012).
- 새 종류는 스키마(`packages/shared/src/schemas/section.ts`)와 화면 컴포넌트(`apps/web/app/routes/home.tsx`)에 함께 더한다. 자유 배치는 하지 않는다.

예시:

```json
{
  "sections": [
    { "id": "profile", "type": "profile", "title": "프로필", "visible": true, "items": [{ "label": "희망 직무", "value": "백엔드 개발자" }] },
    { "id": "stack", "type": "tech", "title": "기술", "visible": true },
    { "id": "projects", "type": "projects", "title": "프로젝트", "visible": true },
    {
      "id": "experience",
      "type": "timeline",
      "title": "경험",
      "visible": true,
      "items": [
        { "title": "Computer Science", "organization": null, "label": "교육", "period": { "start": "2024-03", "end": null }, "description": null }
      ]
    },
    { "id": "contact", "type": "contact", "title": "연락", "visible": true }
  ]
}
```

### 10.3 직무별 화면 (Tracks)

`tracks/{id}.json` (DD-025). 파일명 = `id` = 주소(`/{id}/`). 스키마는 `trackSchema`이고 파일을 추가하면 화면·상세 페이지·공유 이미지·제출용 PDF가 함께 만들어진다.

| 필드 | 내용 |
|---|---|
| `headline` | 첫 화면 소개. `profile.headline` 대신 쓴다 |
| `desiredRole` | 프로필 섹션의 "희망 직무" 값 대신 쓴다 |
| `environment` | 운영 환경: 프로젝트 ID, 설계 그림 제목, 사양 목록 |
| `results` | 운영 지표. 프로젝트의 `results`와 같은 형식이며 측정 조건이 필수다 |
| `deployment` | 배포 자동화: 설계 그림 제목, 단계 목록 |
| `incidents` | 트러블슈팅. 프로젝트의 `troubleshooting`과 같은 형식에 프로젝트 ID를 더한다 |
| `safeguards` | 백업·보안 조치와 근거 링크 |
| `techGroups` | 앞에 보일 기술 그룹 ID. 적지 않은 그룹은 원래 순서로 뒤에 온다 |
| `projects` | 보일 프로젝트 ID와 순서, 관련 담당 업무 |

그림은 프로젝트의 설계 문서 제목으로 찾는다. 숨긴 프로젝트와 없는 그림은 화면에서 빼고 빌드 로그에 남긴다.

### 10.4 지원 화면 (Applications)

`applications/{id}.json` (DD-026). 파일명 = `id` = 주소(`/{id}/`). 스키마는 `applicationSchema`이고 기준 화면에서 바꾸는 값만 둔다. 파일을 추가하면 직무별 화면과 같은 산출물이 만들어진다.

업체 이름과 메모는 이 파일에 넣지 않는다. Workers KV(`APPLICATION_NOTES`)에 주소를 키로 `{ company(60자 이하), memo(1000자 이하) }`를 저장한다. 스키마는 `applicationNoteSchema`다.

| 필드 | 내용 |
|---|---|
| `base` | 기준 화면. 직무별 화면의 ID이며 `null`이면 메인 화면(백엔드 개발자)이다 |
| `headline` | 첫 화면 소개. 40자 이하 |
| `desiredRole` | 희망 직무이자 PDF 표지의 직무. 40자 이하 |
| `techGroups` | 앞에 보일 기술 그룹 ID |
| `projects` | 보일 프로젝트 ID와 순서, 관련 담당 업무(`null`이면 표시하지 않음). 첫 번째가 대표 프로젝트다 |

```json
{
  "id": "se-7k2m",
  "base": "system-engineer",
  "headline": "클라우드 엔지니어 포트폴리오",
  "desiredRole": "클라우드 엔지니어",
  "techGroups": ["infra"],
  "projects": [{ "id": "blackbox", "summary": null }]
}
```

저장소가 공개이므로 업체 이름은 어느 필드에도 적지 않는다. 직무별 화면과 주소가 겹치거나 기준 화면이 없으면 빌드가 실패한다. 프로젝트를 빼면 그 프로젝트의 트러블슈팅도 함께 빠진다.

## 11. 데이터 변경 및 무결성

### 11.1 프로젝트 생성

1. 프로젝트 ID 중복 확인
2. 생성 입력 데이터 Zod 검증
3. 카테고리 및 기술 스택 참조 검증
4. 이미지 경로 및 파일 존재 여부 검증
5. Worker가 현재 최대 order + 1 할당
6. 프로젝트 JSON Blob 생성
7. Git Data API로 단일 Commit 생성
8. Branch Reference를 `force=false`로 갱신

생성 요청에서 클라이언트가 `order`를 지정하지 않는다.

### 11.2 프로젝트 수정

1. 현재 Repository HEAD와 요청의 `If-Match` 비교
2. 기존 파일 조회
3. URL ID와 JSON 내부 ID 일치 확인
4. 수정 데이터 Zod 검증
5. 옵션 참조 검증
6. 이미지 경로 및 파일 존재 여부 검증
7. 기존 order 유지
8. Git Data API로 Commit 생성
9. Branch Reference를 `force=false`로 갱신

ID와 order는 일반 수정 API에서 변경할 수 없다.

### 11.3 프로젝트 삭제

1. 현재 Repository HEAD 검증
2. 대상 프로젝트 조회
3. 삭제 후 전체 프로젝트 데이터 구성
4. 삭제 대상 JSON 제거
5. 나머지 프로젝트 order를 1부터 N까지 재할당
6. 모든 변경을 하나의 Git Tree 및 Commit으로 처리
7. Branch Reference를 `force=false`로 갱신

이미지 파일은 다른 프로젝트에서 참조할 수 있으므로 JSON 삭제와 동시에 무조건 삭제하지 않는다.

### 11.4 옵션 변경 및 삭제

1. 옵션 파일 조회
2. 현재 Repository HEAD 검증
3. 옵션 스키마 검증
4. 전체 프로젝트의 참조 여부 확인
5. 참조 중인 옵션 삭제 거부
6. 참조가 없는 옵션만 삭제 허용
7. Git Data API로 Commit 생성
8. Branch Reference를 `force=false`로 갱신

옵션 변경은 기존 프로젝트 참조 무결성을 유지해야 한다.

### 11.5 공통 Commit 규칙

Project, Option, Image 등 저장소 변경은 공통 Repository Write Service를 사용한다.

- 모든 쓰기 요청은 `If-Match`로 기준 Repository HEAD를 전달한다.
- 사전 HEAD 불일치는 `412 Precondition Failed`로 처리한다.
- Reference 갱신 경쟁 충돌은 `409 Conflict`로 처리한다.
- Branch Reference 갱신은 `force=false`로 수행한다.
- 여러 파일 변경은 하나의 Commit으로 처리한다.
- Reference 갱신 성공 전에는 저장 성공 응답을 반환하지 않는다.

## 12. 데이터 검증 실행 시점

| 시점 | 검증 대상 |
|---|---|
| 관리자 입력 | 필드 형식, 필수 값, 옵션 선택 |
| Worker API | 요청 스키마, ID, 참조 무결성 |
| GitHub Commit 전 | 전체 데이터 일관성, Repository HEAD 충돌 |
| GitHub Actions | 전체 JSON, 이미지, 정렬, 빌드 검증 |
| 공개 사이트 빌드 | 정적 페이지 생성 가능 여부 |

브라우저 검증은 사용자 편의를 위한 것이다.

데이터 무결성의 최종 책임은 Worker와 빌드 검증 스크립트에 있다.

## 13. 확정 사항

- 프로젝트는 개별 JSON 파일로 저장
- 파일명은 프로젝트 ID 기반
- 프로젝트 ID는 변경 불가
- 정렬은 JSON의 `order` 필드 사용
- 옵션은 별도 JSON으로 관리
- 옵션 ID는 프로젝트 데이터에서 참조
- 옵션 비활성화는 기존 데이터 참조를 유지
- Zod를 공통 패키지에서 관리
- 프로젝트 간 참조 검증은 별도 검증 로직으로 수행
- 이미지 JSON에는 원본 경로 하나만 저장
- Sharp로 파생 이미지 생성
- 이미지 파일은 사용 여부를 확인한 후 정리
- 모든 저장소 변경은 Git Data API 기반 Commit으로 처리
- 프로젝트 생성 시 order는 서버가 할당
- 프로젝트 삭제 시 나머지 order를 하나의 Commit으로 재정렬
- 이미지 공개 경로와 Repository 경로의 매핑을 명시
- 기술 스택은 그룹(`groups`)과 항목의 `group`을 가진다. 기술별 설명은 두지 않는다(DD-012 2026-12-14 변경)
- 기술 역량은 `tech-stack.json` 한 곳에서 관리하고 `skills.json`은 두지 않는다
- 기술 로고는 `icon`에 Simple Icons slug만 저장하고 빌드 시 단색 SVG로 그린다
- 프로젝트는 이미지가 없을 때 쓰는 선택 구조도 `diagram`을 가진다 (노드 2~6개, 한 방향)
- 기술별 사용 프로젝트, 필터 항목, 프로젝트 첫 표시 개수는 저장하지 않고 빌드 시 계산한다

## 14. 구현 전 검증 사항

- Zod 4 API 기준 스키마 실제 구현
- 프로젝트 전체 데이터 검증 스크립트
- Vite `import.meta.glob()`의 JSON 자동 탐색
- React Router 정적 생성 경로와 프로젝트 ID 연동
- Sharp 파생 이미지 생성 및 파일 정리
- Git Data API를 통한 일괄 Commit 및 Repository HEAD 충돌 처리
- 옵션 비활성화 및 삭제 시 참조 무결성 검증
