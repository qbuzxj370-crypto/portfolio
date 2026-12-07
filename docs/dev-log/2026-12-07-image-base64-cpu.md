# 이미지 업로드 base64 변환의 CPU 시간 초과

## 증상

IMPLEMENTATION_PLAN 16장의 "이미지 최대 파일 크기" 항목을 실측했다. 이 항목은 Workers Free CPU 한도 10ms 안에서 2MB 이미지를 처리할 수 있는지 확인하는 것이다. 업로드 처리(`prepareImage`)의 base64 변환에만 2MB 기준으로 120~160ms가 걸렸다. 운영에서 2MB에 가까운 이미지를 올리면 CPU 한도 초과로 실패할 수 있는 상태였다.

## 원인

바이트를 32KB씩 `String.fromCharCode`로 문자열에 이어 붙인 뒤 `btoa`로 변환했다. `btoa` 자체는 3~4ms였고 나머지 시간은 모두 문자열을 만드는 데 들었다.

## 해결

내장 `Uint8Array.prototype.toBase64()`로 바꿨다. 같은 2MB 변환이 1ms 안팎으로 줄었다. workerd(호환성 날짜 2026-11-11)에서 이 함수가 있고 기존 방식과 결과가 같다는 것을 임시 Worker로 확인했다.

측정 환경은 Node 26.13(로컬)이다. Workers 안에서는 `performance.now()`가 요청 중에 멈춰 있어 같은 V8 엔진인 Node에서 쟀다.

| 구간 (2MB) | 이전 | 이후 |
|---|---|---|
| base64 변환 | 120~160ms | 약 1ms |
| 멀티파트 파싱 + base64 + 요청 JSON 직렬화 | 약 130ms 이상 | 5~12ms |

멀티파트 파싱은 Node에서 JS로 동작하지만 workerd에서는 네이티브 코드로 동작하므로 운영에서는 이보다 적을 것으로 본다.

## 다시 생기지 않게 한 것

- 업로드 테스트에서 GitHub에 보낸 blob 내용이 원본 바이트의 base64와 같은지 검사한다.
- 2MB 한도는 아직 잠정이다. 운영에서 2MB에 가까운 이미지를 올린 뒤 Cloudflare 대시보드의 Workers CPU 시간으로 확정한다.
