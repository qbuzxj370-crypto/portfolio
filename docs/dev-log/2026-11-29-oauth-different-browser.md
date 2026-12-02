# 2026-11-29 첫 실제 로그인이 oauth_failed로 끝남

- 증상: `/api/auth/login`으로 GitHub 로그인을 마쳤는데 관리자 화면 주소에 `#/login?error=oauth_failed`가 붙었다. Worker 로그의 원인은 `missing_or_tampered_tx`(콜백에 OAuth 상태 쿠키가 없음).
- 확인: 같은 흐름을 브라우저 밖(Node fetch)에서 재현하니 쿠키 발급·복호화·state 검증이 정상이었다. 내장 브라우저도 `localhost`의 `__Host-`·`Secure` 쿠키를 저장했다. 대신 내장 브라우저는 GitHub에 로그인되어 있지 않았다.
- 원인: 로그인을 내장 브라우저에서 시작하고 GitHub 승인은 평소 쓰는 Chrome에서 마쳤다. OAuth 상태 쿠키는 시작한 브라우저에만 있어서 콜백에 실리지 않았다. 코드 문제가 아니라 설계대로의 거부였다.
- 해결: Chrome에서 `/api/auth/login`부터 다시 열어 같은 브라우저에서 끝냈다. 로그 `admin login`과 함께 관리자 화면으로 이동했다.
- 다시 생기지 않게: SECURITY 4.4에 "로그인은 시작한 브라우저에서 끝나야 한다"를 적었다. 관리자 화면의 로그인 버튼은 같은 창에서 `/api/auth/login`으로 이동하게 만든다(새 창·다른 브라우저로 열지 않는다).
