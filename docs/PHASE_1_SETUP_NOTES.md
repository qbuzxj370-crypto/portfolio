# Phase 1 Setup Notes

## 현재 상태

- Monorepo 디렉터리 구성 완료
- pnpm workspace 선언 완료
- Node.js 26.13.0 및 pnpm 12.19.0 고정
- React Router Framework Mode 기반 Web scaffold 구성
- Cloudflare Worker scaffold 구성
- Shared workspace package 및 양쪽 앱의 import 예시 구성
- 린터는 Biome 사용 (DD-011). 루트 `package.json`에 `@biomejs/biome`과 `lint` 스크립트 추가
- 개발 문서 9개 보존

## 미완료 및 차단 사항

현재 실행 환경에는 Node.js 22.16.0이 설치되어 있고, 네트워크에서 pnpm 12.19.0 패키지를 내려받을 수 없어 의존성 설치 및 lockfile 생성을 실행하지 못했다. 따라서 `pnpm-lock.yaml`, 실제 typecheck, build, Worker local run, CI 검증은 완료되지 않았다. ESLint는 최신 typescript-eslint 8.72.2가 TypeScript `<6.1.0`을 peer dependency로 요구해 TypeScript 7과 함께 쓸 수 없으므로, `typescript` 패키지에 의존하지 않는 Biome으로 대체했다.

Node.js 26.13.0 환경에서 다음 명령을 실행한다.

```bash
corepack enable
corepack prepare pnpm@12.19.0 --activate
pnpm install
pnpm typecheck
pnpm build
pnpm --filter @portfolio/worker dev
```

설치 중 패키지 존재 여부 및 버전 호환성 문제가 발생하면 해당 버전을 조정한 뒤 lockfile을 생성한다.
