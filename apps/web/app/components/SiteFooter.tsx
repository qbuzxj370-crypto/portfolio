/** 바닥글: 저작권과 이 사이트의 소스만 둔다. 연락처는 연락 섹션에 있다 (DD-015) */
export function SiteFooter({ name, sourceUrl }: { name: string; sourceUrl: string | null }) {
  return (
    <footer className="site-footer">
      <div className="site-footer__inner">
        <span>
          © {new Date().getFullYear()} {name}
        </span>
        {sourceUrl && (
          <a className="link" href={sourceUrl}>
            이 사이트의 소스 ↗
          </a>
        )}
      </div>
    </footer>
  );
}
