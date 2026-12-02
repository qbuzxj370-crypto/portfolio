# 2026-12-01 관리자 화면의 첫 저장이 403으로 거부됨

- 증상: 관리자 편집 화면에서 프로젝트를 만들면 `403 FORBIDDEN`("CSRF token is missing or invalid."). 로그인과 조회(GET)는 정상이었다.
- 확인: 화면에서 `/api/auth/me`를 직접 불러 보니 `csrfToken`이 `null`이었다. 처음에는 HMR이 API 모듈을 다시 읽어 메모리의 토큰이 지워진 줄 알았지만, 새로 고침한 뒤에도 같았다.
- 원인: Worker는 `/auth/me` 요청의 `Origin` 헤더로 토큰을 만든다. 브라우저는 동일 출처 GET에 `Origin`을 붙이지 않는다. 관리자 화면을 Worker와 동일 출처로 옮긴 뒤(DD-017)로는 토큰이 늘 비어 있었다. 지난 PR의 로그인 시험은 GET만 해서 드러나지 않았다.
- 해결: `Origin`이 없고 `Sec-Fetch-Site: same-origin`이면 화면 출처(`FRONTEND_ORIGIN`)로 토큰을 만든다. 이 헤더는 브라우저가 정해 스크립트가 바꿀 수 없다. 둘 다 없으면 지금처럼 주지 않는다.
- 다시 생기지 않게: Worker 테스트에 "Origin 없는 동일 출처 GET에도 같은 토큰을 준다"를 더했다. SECURITY 6.2와 API_SPEC 2.4에 발급 조건을 적었다. 인증 흐름을 바꾸면 GET뿐 아니라 쓰기 요청 하나까지 실제로 해 본다.
