# 아키텍처 다이어그램

UML 2.5 표기로 그린 다이어그램이다. 관리자 화면 `#/architecture`에서 설명과 함께 본다 (DD-019).

| 파일 | 종류 | 내용 |
|---|---|---|
| `component.drawio.svg` | 컴포넌트 | web·admin·worker·shared와 GitHub, 제공·요구 인터페이스 |
| `deployment.drawio.svg` | 배치 | 브라우저, Cloudflare Workers, GitHub(저장소·Actions·Pages) |
| `seq-login.drawio.svg` | 시퀀스 | GitHub OAuth(PKCE) 관리자 로그인 |
| `seq-save.drawio.svg` | 시퀀스 | If-Match 조건부 저장, 412·409 충돌, 배포 |
| `class.drawio.svg` | 클래스 | 프로젝트·옵션·프로필·직무별 화면·지원 화면 데이터 모델 |

## 파일 형식

`.drawio.svg` 하나가 두 가지를 담는다.

- 그림: 보통의 SVG. 관리자 화면과 GitHub이 이미지로 보인다.
- 원본: 루트 `<svg>`의 `content` 속성에 든 draw.io(mxGraph) XML. 편집기가 이걸 읽는다.

둘이 어긋나면 `apps/admin/src/architecture.test.ts`가 실패한다(원본의 라벨이 그림에 모두 있는지 본다).

## 고치는 방법

- 브라우저: [app.diagrams.net](https://app.diagrams.net/)에서 파일을 열고(장치에서 열기) 고친 뒤 같은 이름의 `.drawio.svg`로 저장한다. 설치가 필요 없다.
- VS Code: Draw.io Integration 확장으로 열면 그 자리에서 고쳐진다.
- AI·직접 편집: 원본 XML(`content`)과 그림(SVG 본문)을 **같이** 고친다. 한쪽만 고치면 테스트가 막는다.

## 규칙

- UML 2.5 표기만 쓴다: 키워드(`«component»`, `«device»`, `«executionEnvironment»`, `«artifact»`, `«dataType»`), 3D 상자 노드, 생명선, 결합 조각(`alt`), 의존(점선 + 열린 화살표), 동기 메시지(채운 화살표), 응답(점선 + 열린 화살표).
- 코드에서 확인한 사실만 그린다. 구조가 바뀌면 같은 PR에서 다이어그램과 관리자 화면의 설명(`apps/admin/src/Architecture.tsx`)을 함께 고친다.
- 다이어그램을 더하면 테스트의 파일 목록과 관리자 화면의 목록에도 더한다.
