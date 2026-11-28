# Portfolio

개발자 포트폴리오 사이트. 공개 페이지는 정적 생성하고, 관리자 기능은 Cloudflare Workers API를 통해 콘텐츠를 관리한다.

## 요구 환경

- Node.js 26.13.0
- pnpm 12.19.0

## 시작

```bash
corepack enable
corepack prepare pnpm@12.19.0 --activate
pnpm install
pnpm dev:web
```

Worker 로컬 실행:

```bash
pnpm dev:worker
```

## Workspace

- `apps/web`: React Router 기반 웹 애플리케이션
- `apps/worker`: Cloudflare Workers API
- `packages/shared`: Web과 Worker가 공유하는 타입 및 유틸리티
- `docs`: 설계 및 개발 문서

> 초기 스캐폴드 단계에서는 lockfile이 생성되지 않았다. 패키지 설치가 가능한 Node.js 26 환경에서 `pnpm install`을 실행한 뒤 `pnpm-lock.yaml`을 커밋해야 한다.
