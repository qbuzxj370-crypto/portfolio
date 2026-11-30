import { useCallback, useEffect, useState } from "react";
import { fetchMe, loginUrl, logout, type Me } from "./api";

function readHash(): { path: string; params: URLSearchParams } {
  const [path = "/", query = ""] = window.location.hash.replace(/^#/, "").split("?");
  return { path: path || "/", params: new URLSearchParams(query) };
}

/** Fragment 라우팅: /admin/#/login, /admin/#/dashboard … (ARCHITECTURE 3.4) */
function useHashRoute(): { path: string; params: URLSearchParams } {
  const [route, setRoute] = useState(readHash);
  useEffect(() => {
    const onChange = () => setRoute(readHash());
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return route;
}

const LOGIN_ERRORS: Record<string, string> = {
  oauth_failed: "GitHub 로그인을 확인하지 못했습니다. 로그인을 시작한 브라우저에서 다시 시도하세요.",
  not_allowed: "관리자로 등록되지 않은 GitHub 계정입니다.",
};

function Login({ error }: { error: string | null }) {
  return (
    <main className="wrap page-head stack stack--lg measure">
      <h1 className="t-1">관리자 로그인</h1>
      <p className="t-body t-muted">GitHub 계정으로 로그인합니다. 등록된 관리자만 들어올 수 있습니다.</p>
      {error && (
        <p className="panel t-small" role="alert">
          {LOGIN_ERRORS[error] ?? "로그인하지 못했습니다."}
        </p>
      )}
      <div className="cluster">
        <a className="btn btn--primary" href={loginUrl}>
          GitHub로 로그인
        </a>
      </div>
    </main>
  );
}

export function App() {
  const route = useHashRoute();
  const [me, setMe] = useState<Me | null>(null);
  const [failed, setFailed] = useState(false);

  const refresh = useCallback(() => {
    fetchMe()
      .then((value) => {
        setMe(value);
        setFailed(false);
      })
      .catch(() => setFailed(true));
  }, []);
  useEffect(refresh, [refresh]);

  // 인증되지 않았으면 로그인 화면으로, 인증됐는데 로그인 화면이면 대시보드로
  useEffect(() => {
    if (!me) return;
    if (!me.authenticated && route.path !== "/login") window.location.hash = "#/login";
    if (me.authenticated && (route.path === "/login" || route.path === "/")) window.location.hash = "#/dashboard";
  }, [me, route.path]);

  if (failed) {
    return (
      <main className="wrap page-head stack">
        <p className="t-3">관리자 서버에 연결하지 못했습니다.</p>
        <div className="cluster">
          <button type="button" className="btn" onClick={refresh}>
            다시 시도
          </button>
        </div>
      </main>
    );
  }
  if (!me) return <main className="wrap page-head t-muted">확인 중…</main>;
  if (!me.authenticated) return <Login error={route.params.get("error")} />;

  return (
    <div className="page">
      <header className="site-header">
        <nav className="site-nav" aria-label="관리자 메뉴">
          <a className="site-nav__brand" href="#/dashboard">
            관리자
          </a>
          <span className="t-small">{me.user?.login}</span>
          <button
            type="button"
            className="btn"
            onClick={() => {
              logout().finally(refresh);
            }}
          >
            로그아웃
          </button>
        </nav>
      </header>
      <main className="wrap page-head stack">
        <h1 className="t-1">대시보드</h1>
        <p className="t-body t-muted">프로젝트·옵션 관리 화면은 이어서 만든다.</p>
      </main>
    </div>
  );
}
