# 포트폴리오 프로젝트 지침

설계 문서는 `docs/`에 있다. 구현 전에 관련 문서(ARCHITECTURE, DATA_MODEL, DEVELOPMENT, DESIGN_DECISIONS)를 읽고, 구현이 문서와 달라지면 문서를 같이 고친다.

## 형상관리 정책 (2026-11-29 결정)

- 기본 브랜치는 `main`. `main`에는 직접 커밋하지 않는다(초기 커밋 제외).
- 작업은 Phase 또는 기능 단위 브랜치에서 한다. 이름: `feat/…`, `fix/…`, `docs/…`, `chore/…`
- 브랜치는 PR로 `main`에 합친다. 머지 전 CI(`ci.yml`의 `check`: typecheck + lint + test + 빌드)가 통과해야 한다. 브랜치 하나가 끝나면 바로 `main` 대상 PR을 연다(PR을 쌓지 않는다).
- 커밋과 푸시는 사용자가 요청할 때만 한다.
- 커밋은 원자적으로 나눈다(2026-11-29 사용자 지시). 커밋 하나는 한 가지 논리적 변경만 담고(설정 / 기능 / 워크플로 / 문서 등), 각 커밋에서 `pnpm check`가 통과해야 한다. PR 하나에 여러 관심사를 한 커밋으로 몰아넣지 않는다. 확인: `git rebase --exec "pnpm check" main`
- 커밋 메시지는 Conventional Commits 형식(`feat(web):`, `fix(worker):`, `ci:`, `docs:` 등)에 본문으로 이유를 적는다.
- `docs/references/`는 다른 사람의 자료라 커밋하지 않는다(.gitignore).

## 개발 기록 정책 (2026-11-29 결정)

- **트러블슈팅 로그**: 막혔던 문제는 발생한 시점에 `docs/dev-log/YYYY-MM-DD-주제.md`로 남긴다. 형식: 증상 → 원인 → 해결 → 다시 생기지 않게 한 것.
- **결정 기록**: 되돌리기 어려운 결정은 `docs/DESIGN_DECISIONS.md`에 DD-번호로 추가한다.
- **회고**: Phase가 끝나 PR을 만들 때 `docs/dev-log/`에 짧게(잘된 것, 막힌 것, 다음에 바꿀 것) 쓴다.

## 구현 규칙 요약

- 스타일: Tailwind CSS 4. 디자인 토큰은 `@theme`, 공통 UI는 `@layer components`의 클래스로 정의한다. 화면 코드에는 공통 클래스와 토큰 기반 배치 유틸리티만 쓰고, 임의 값(`p-[13px]` 등)과 인라인 스타일은 쓰지 않는다 (DEVELOPMENT.md 6.3, 11장).
- 같은 종류의 UI는 하나의 컴포넌트를 공유하고, 콘텐츠는 `apps/web/src/content/`의 JSON에서 읽는다. 계산할 수 있는 값은 저장하지 않는다 (DD-012).
- 측정하지 않은 수치나 지어낸 내용은 콘텐츠에 넣지 않는다. 모르는 값은 `[…]` 자리 표시로 둔다.
- 구조(구성요소·배치·인증·저장 흐름·데이터 모델)가 바뀌면 `docs/architecture/*.drawio.svg`와 관리자 구조 설명(`apps/admin/src/Architecture.tsx`)을 같은 PR에서 고친다. 원본 XML과 그림을 함께 고친다 (DD-019, `docs/architecture/README.md`). 로컬 생성 도구가 있으면 `.claude/tools/drawio/`(저장소에 올리지 않음)를 쓴다.
