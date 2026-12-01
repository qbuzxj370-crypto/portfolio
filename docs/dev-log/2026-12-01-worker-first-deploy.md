# 2026-12-01 Worker 첫 운영 배포에서 막힌 것

## wrangler login이 localhost 연결 거부로 끝남

- 증상: `wrangler login` 뒤 브라우저에서 승인하자 `localhost:8976`에 연결할 수 없다고 나왔다.
- 원인: wrangler가 이 PC에 띄우는 임시 콜백 서버에 브라우저가 닿지 못했다(명령 종료 또는 Windows에서 localhost의 IPv6·IPv4 엇갈림으로 추정, 확인은 못 함).
- 해결: 로그인 자체를 쓰지 않기로 했다. 권한을 좁힌 API 토큰을 `.dev.vars`에 두고 스크립트가 이름으로 읽어 wrangler 자식 프로세스의 환경으로만 넘긴다. 로컬과 Actions가 같은 토큰 방식으로 인증한다.
- 다시 생기지 않게: DEPLOYMENT 6.1에 "wrangler login을 쓰지 않는다"를 적었다. 로그인이 꼭 필요하면 `wrangler login --device`(코드 입력 방식)를 쓴다.

## workers.dev 하위 도메인 없음

- 증상: 하위 도메인 조회가 404 "You do not have a workers.dev subdomain".
- 해결: 대시보드 Workers & Pages를 한 번 열면 만들어진다. `node scripts/put-worker-secrets.ts info`로 확인했다.

## `pnpm --filter … deploy`가 엉뚱한 명령을 실행함

- 증상: `ERR_PNPM_INVALID_DEPLOY_TARGET`.
- 원인: `deploy`는 pnpm 내장 명령(`pnpm deploy`)이라 패키지 스크립트보다 먼저 잡힌다.
- 해결: `pnpm --filter @portfolio/worker run deploy`. 내장 명령과 이름이 겹치는 스크립트는 `run`을 붙인다.
