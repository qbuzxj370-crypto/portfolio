import { Icon } from "./Icon";

/** 이 사이트의 저장소. 콘텐츠가 아니라 코드의 속성이라 여기 둔다 */
const SOURCE_URL = "https://github.com/qbuzxj370-crypto/portfolio";

/** 바닥글: 저작권과 이 사이트의 소스 코드 링크만 둔다. 연락처는 연락 섹션에 있다 (DD-015) */
export function SiteFooter({ name }: { name: string }) {
  return (
    <footer className="site-footer">
      <div className="site-footer__inner">
        <span>
          © {import.meta.env.BUILD_YEAR} {name}
        </span>
        <a className="link" href={SOURCE_URL}>
          소스 코드
          <Icon name="external" />
        </a>
      </div>
    </footer>
  );
}
