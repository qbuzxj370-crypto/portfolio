# 2026-11-29 의존성 설치와 기본 점검에서 막힌 것

## 1. pnpm install이 실패: ERR_PNPM_IGNORED_BUILDS

- 증상: 패키지는 받았는데 `Ignored build scripts: esbuild, workerd`로 설치가 실패했다.
- 원인: pnpm 12는 의존성의 postinstall 스크립트를 기본으로 막고, 막힌 스크립트가 있으면 실패로 끝낸다. `pnpm-workspace.yaml`에 예전 이름인 `onlyBuiltDependencies`를 적었더니 인식하지 않았다.
- 해결: `pnpm approve-builds esbuild workerd`. pnpm이 `pnpm-workspace.yaml`에 `allowBuilds:` 목록을 직접 써 준다.
- 다시 생기지 않게: 새 의존성이 설치 스크립트를 요구하면 같은 명령으로 허용 목록에 추가한다. 무엇을 허용했는지는 `allowBuilds`에서 본다.

## 2. biome migrate가 권장 규칙을 꺼 버림

- 증상: `biome migrate --write` 후 `"recommended": true`가 `"preset": "none"`으로 바뀌어 lint가 아무것도 검사하지 않았다(에러 0건).
- 원인: 마이그레이션이 옛 설정을 새 키로 옮기면서 값을 그대로 옮기지 않았다.
- 해결: `"preset": "recommended"`로 직접 고쳤다.
- 다시 생기지 않게: 설정 마이그레이션 뒤에는 일부러 틀린 코드로 lint가 실제로 잡는지 한 번 확인한다.

## 3. React Router 라우트 타입을 찾지 못함 (TS2307)

- 증상: `tsc`가 `.react-router/types/...`에서 `../root.js`, `../home.js`를 찾지 못했다.
- 원인: typegen이 만든 타입 폴더와 실제 소스 폴더를 같은 경로처럼 보게 하는 `rootDirs` 설정이 없었다.
- 해결: `apps/web/tsconfig.json`에 `"rootDirs": [".", "./.react-router/types"]`.

## 4. Tailwind의 container 유틸리티와 클래스 이름 충돌 (미리 막음)

- 프로토타입의 본문 폭 클래스가 `.container`였다. Tailwind 4에도 같은 이름의 유틸리티가 있고, 유틸리티 층이 컴포넌트 층보다 우선해서 폭이 깨진다.
- 해결: `.wrap`으로 이름을 바꾸고, 같은 이유로 `.sr-only`는 Tailwind 것을 그대로 쓴다. 규칙은 DD-016에 적었다.
