/** 기술 로고. 브랜드 색 대신 글자색 단색. 로고가 없으면 이니셜 상자. 장식이므로 aria-hidden (DEVELOPMENT 11장) */
export function TechIcon({ path, label }: { path: string | undefined; label: string }) {
  if (path) {
    return (
      <svg className="tile__icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d={path} />
      </svg>
    );
  }
  const initials = label.replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase();
  return (
    <span className="tile__mono" aria-hidden="true">
      {initials}
    </span>
  );
}
