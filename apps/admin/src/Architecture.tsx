import classUrl from "../../../docs/architecture/class.drawio.svg";
import componentUrl from "../../../docs/architecture/component.drawio.svg";
import deploymentUrl from "../../../docs/architecture/deployment.drawio.svg";
import loginUrl from "../../../docs/architecture/seq-login.drawio.svg";
import saveUrl from "../../../docs/architecture/seq-save.drawio.svg";

interface Section {
  id: string;
  title: string;
  file: string;
  url: string;
  alt: string;
  points: string[];
}

/**
 * 구조 설명 (#/architecture). 다이어그램 원본은 docs/architecture/*.drawio.svg 하나뿐이다:
 * 같은 파일이 그림(SVG)이면서 draw.io 편집 원본을 담는다. 고치는 방법은 docs/architecture/README.md
 */
const SECTIONS: Section[] = [
  {
    id: "component",
    title: "구성요소",
    file: "component.drawio.svg",
    url: componentUrl,
    alt: "UML 컴포넌트 다이어그램: web·admin·worker가 shared를 쓰고, admin은 worker의 관리자 API를, worker는 GitHub의 OAuth와 REST·GraphQL, Workers KV를 쓴다",
    points: [
      "web(공개 사이트)은 빌드할 때만 콘텐츠를 읽는다. 실행 중에는 어떤 API도 부르지 않는 정적 사이트다.",
      "admin(관리자 화면)은 worker의 /api/*만 쓴다. GitHub에 직접 닿지 않는다.",
      "worker만 GitHub에 쓴다. 사용자 신원은 OAuth로, 저장소 읽기·쓰기는 GitHub App 설치 액세스 토큰으로 한다.",
      "지원 화면의 업체 메모만 Workers KV에 둔다. worker만 읽고 쓰며 GitHub에는 보내지 않는다 (DD-026).",
      "세 앱이 같은 shared 스키마로 검증해 화면·API·빌드의 규칙이 어긋나지 않는다.",
    ],
  },
  {
    id: "deployment",
    title: "배치",
    file: "deployment.drawio.svg",
    url: deploymentUrl,
    alt: "UML 배치 다이어그램: 관리자 PC 브라우저는 Cloudflare Workers에, 방문자 브라우저는 GitHub Pages에 HTTPS로 연결된다. 관리자 브라우저는 GitHub Actions 기록과 Pages의 version.json도 읽는다. Workers는 GitHub API로 저장소에 쓰고 업체 메모는 Workers KV에 두며 Actions가 Pages에 배포한다",
    points: [
      "관리자 화면(admin/dist)과 API(worker)는 Cloudflare Workers 한 곳에서 동일 출처로 나간다 (DD-017).",
      "공개 사이트는 GitHub Pages에서 정적 파일로 나간다. 서버가 없다.",
      "콘텐츠의 단일 진실 공급원은 저장소 main 브랜치의 JSON·이미지다. 공개할 수 없는 업체 메모만 Workers KV에 둔다.",
      "main에 콘텐츠가 바뀌면 Actions(deploy-web.yml)가 빌드해 Pages에 배포한다. Worker·관리자 화면이 바뀌면 deploy-worker.yml이 Workers에 배포한다.",
      "두 배포 모두 끝난 뒤 실제 주소에서 배포한 커밋과 응답을 확인한다 (DD-020).",
      "관리자 화면은 저장 뒤 GitHub Actions 기록으로 배포 단계를, Pages의 version.json으로 공개 사이트 반영을 확인한다. 관리자 CSP의 connect-src에 이 두 출처만 더했다.",
    ],
  },
  {
    id: "login",
    title: "관리자 로그인",
    file: "seq-login.drawio.svg",
    url: loginUrl,
    alt: "UML 시퀀스 다이어그램: 브라우저가 worker를 거쳐 GitHub OAuth(PKCE)로 로그인하고, 허용 목록에 있으면 세션 쿠키를 받는다",
    points: [
      "GitHub OAuth에 PKCE(S256)와 state를 쓴다. 둘은 암호화한 OAuth 상태 쿠키(10분)에만 있어 로그인을 시작한 브라우저에서만 끝난다.",
      "GitHub 사용자 토큰은 id를 확인한 뒤 바로 폐기한다. 저장하지 않는다.",
      "허용 목록에 있는 id만 서명한 세션 쿠키(8시간)를 받는다.",
      "CSRF 토큰은 /auth/me로 받아 메모리에만 둔다. 동일 출처 요청은 Sec-Fetch-Site로 확인한다.",
    ],
  },
  {
    id: "save",
    title: "프로젝트 저장",
    file: "seq-save.drawio.svg",
    url: saveUrl,
    alt: "UML 시퀀스 다이어그램: 관리자 화면이 If-Match로 저장을 요청하면 worker가 저장소 HEAD와 비교해 다르면 412, 같으면 Git Data API로 커밋하고 Actions가 배포한다. 화면은 Actions 기록에서 배포 단계를 읽고 Pages의 version.json이 새 커밋이 될 때까지 확인한다",
    points: [
      "화면은 마지막으로 받은 ETag(저장소 HEAD)를 If-Match로 보낸다. 다르면 412로 거부하고 화면은 입력을 지킨다.",
      "같으면 blob·tree·commit을 만들고 ref를 force=false로 옮긴다. 그 사이 다른 쓰기가 끼면 409다.",
      "커밋이 곧 저장이다. 공개 사이트는 Actions 배포가 끝난 뒤(보통 1~2분) 바뀐다.",
      "화면은 단계가 바뀔 수 있는 때에만 Actions 기록에서 단계(대기·빌드·PDF 생성·배포)와 실패를 읽어 진행 막대로 보인다. 완료는 5초마다 읽는 Pages의 version.json에 새 커밋이 보일 때만 표시하고, 10분 안에 보이지 않으면 Actions 기록을 보라고 안내한다.",
    ],
  },
  {
    id: "class",
    title: "콘텐츠 데이터 모델",
    file: "class.drawio.svg",
    url: classUrl,
    alt: "UML 클래스 다이어그램: Project가 Category와 TechItem을 id로 참조하고(techStack, projectTech), TechItem은 TechGroup에 속한다. Period·Decision·Result·Links·Diagram과 상세 섹션의 Problem·Feature·Figure·Troubleshooting·Retrospective·AiUsage·Availability는 데이터 타입이다. SectionKey는 켜고 끌 수 있는 상세 섹션 열거형이다. 추상 클래스 Section 아래에 섹션 종류 일곱 가지가 있다. Track은 직무별 화면으로 운영 환경·배포·트러블슈팅 데이터 타입을 가진다. Application은 지원 화면으로 기준이 되는 Track의 id와 바꿀 값만 가진다",
    points: [
      "Project는 Category·TechItem을 id로 참조한다. techStack은 내가 사용한 기술, projectTech는 팀에서 함께 사용한 기술이다(DD-022). 참조 무결성은 shared의 validateContent가 검사한다.",
      "Period·Decision·Result·Links·Diagram과 상세 섹션의 데이터 타입은 식별자가 없어 프로젝트 JSON 안에 들어 있다.",
      "상세 섹션은 내용이 있고 hiddenSections에 없을 때만 보인다. 순서는 고정이다 (DD-022).",
      "홈 섹션은 종류별 하위 클래스다. 기술·프로젝트·연락은 하나씩, 타임라인·텍스트·링크는 여러 개 둘 수 있다 (DD-021).",
      "Track은 직무별 화면이다. 그 직무에만 필요한 운영 환경·배포·트러블슈팅 내용을 담고 프로젝트는 id로 참조한다. 저장소에서 JSON을 직접 고친다 (DD-025).",
      "Application은 지원 화면이다. 기준 화면에서 바꿀 소개·희망 직무·기술 순서·프로젝트만 담는다. base가 없으면 메인 화면을 기준으로 한다. 관리자 화면에서 추가하고 고친다 (DD-026).",
      "계산할 수 있는 값(상태, 기술별 프로젝트 등)은 저장하지 않는다 (DD-012).",
    ],
  },
];

export function Architecture() {
  return (
    <div className="stack stack--lg">
      <p className="t-body t-muted measure">
        이 포트폴리오가 어떻게 나뉘고, 어디서 돌고, 로그인과 저장이 어떤 순서로 일어나는지를 UML 2.5 표기로 그렸습니다.
      </p>
      <nav aria-label="다이어그램 목록">
        <ul className="cluster">
          {SECTIONS.map((s) => (
            <li key={s.id}>
              <button type="button" className="chip" onClick={() => jump(s.id)}>
                {s.title}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      {SECTIONS.map((s) => (
        <section key={s.id} id={`diagram-${s.id}`} className="fieldset" aria-labelledby={`diagram-${s.id}-title`}>
          <div className="spread">
            <h2 className="fieldset__legend" id={`diagram-${s.id}-title`}>
              {s.title}
            </h2>
            <a className="link" href={s.url} target="_blank" rel="noreferrer">
              원본 크기로 열기
            </a>
          </div>
          <ul className="bullets t-small measure">
            {s.points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          <figure className="diagram-figure">
            <img src={s.url} alt={s.alt} loading="lazy" />
            <figcaption className="field__hint">docs/architecture/{s.file}</figcaption>
          </figure>
        </section>
      ))}

      <section className="fieldset" aria-labelledby="diagram-edit-title">
        <h2 className="fieldset__legend" id="diagram-edit-title">
          다이어그램 고치기
        </h2>
        <ul className="bullets t-small measure">
          <li>
            원본은 저장소의 <code>docs/architecture/*.drawio.svg</code>입니다. 한 파일이 그림이면서 draw.io 편집 원본을 함께 담습니다.
          </li>
          <li>
            브라우저: <a className="link" href="https://app.diagrams.net/" target="_blank" rel="noreferrer">app.diagrams.net</a>에서 파일을 열어 고치고 같은 이름으로
            저장합니다. 설치가 필요 없습니다.
          </li>
          <li>VS Code: Draw.io Integration 확장으로 파일을 열면 그 자리에서 고쳐집니다.</li>
          <li>구조가 바뀌면 다이어그램도 같은 PR에서 고칩니다. 자세한 규칙은 docs/architecture/README.md에 있습니다.</li>
        </ul>
      </section>
    </div>
  );
}

/** 해시 라우팅을 쓰므로 #diagram-… 앵커 대신 직접 스크롤한다 */
function jump(id: string) {
  document.getElementById(`diagram-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
}
