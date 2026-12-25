import { type ReactNode, useCallback, useEffect, useState } from "react";
import { fetchMe, loginUrl, logout, type Me } from "./api";
import { Applications } from "./Applications";
import { Architecture } from "./Architecture";
import { DeployBar } from "./DeployBar";
import { OptionManager } from "./OptionManager";
import { Site } from "./Site";
import { ProjectEditor } from "./ProjectEditor";
import { ProjectList } from "./ProjectList";
import { confirmLeave } from "./ui";

function readHash(): { path: string; params: URLSearchParams } {
  const [path = "/", query = ""] = window.location.hash.replace(/^#/, "").split("?");
  return { path: path || "/", params: new URLSearchParams(query) };
}

/** Fragment 라우팅: /admin/#/login, /admin/#/projects … (ARCHITECTURE 3.4) */
function useHashRoute(): { path: string; params: URLSearchParams } {
  const [route, setRoute] = useState(readHash);
  useEffect(() => {
    const onChange = (event: HashChangeEvent) => {
      // 머물기로 하면 주소만 되돌린다. 화면은 그대로라 입력이 남는다
      if (confirmLeave()) setRoute(readHash());
      else window.history.replaceState(null, "", event.oldURL);
    };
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

/**
 * 화면 경로 (IMPLEMENTATION_PLAN 11장). 따로 둔 대시보드는 없다: 프로젝트 목록이 첫 화면이다.
 * key로 경로마다 새로 그려, 다른 프로젝트로 옮길 때 이전 입력이 남지 않게 한다.
 */
function pageOf(path: string): { title: string; body: ReactNode } | null {
  if (path === "/projects") return { title: "프로젝트", body: <ProjectList /> };
  if (path === "/projects/new") return { title: "새 프로젝트", body: <ProjectEditor key="new" id={null} /> };
  const match = /^\/projects\/([a-z0-9-]+)$/.exec(path);
  if (match?.[1]) return { title: "프로젝트 수정", body: <ProjectEditor key={match[1]} id={match[1]} /> };
  const application = /^\/applications(?:\/([a-z0-9-]+))?$/.exec(path);
  if (application) {
    const id = application[1] ?? null;
    return { title: id === null ? "지원 화면" : id === "new" ? "새 지원 화면" : "지원 화면 수정", body: <Applications path={id} /> };
  }
  if (path === "/options") return { title: "옵션", body: <OptionManager /> };
  if (path === "/site") return { title: "사이트", body: <Site /> };
  if (path === "/architecture") return { title: "구조", body: <Architecture /> };
  return null;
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

  // 인증되지 않았으면 로그인 화면으로, 인증됐는데 로그인 화면이거나 모르는 경로면 프로젝트 목록으로
  const page = pageOf(route.path);
  const known = page !== null;
  useEffect(() => {
    if (!me) return;
    if (!me.authenticated && route.path !== "/login") window.location.hash = "#/login";
    if (me.authenticated && !known) window.location.hash = "#/projects";
  }, [me, route.path, known]);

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
          <a className="site-nav__brand" href="#/projects">
            관리자
          </a>
          <a href="#/projects" aria-current={route.path.startsWith("/projects") ? "page" : undefined}>
            프로젝트
          </a>
          <a href="#/applications" aria-current={route.path.startsWith("/applications") ? "page" : undefined}>
            지원 화면
          </a>
          <a href="#/options" aria-current={route.path === "/options" ? "page" : undefined}>
            옵션
          </a>
          <a href="#/site" aria-current={route.path === "/site" ? "page" : undefined}>
            사이트
          </a>
          <a href="#/architecture" aria-current={route.path === "/architecture" ? "page" : undefined}>
            구조
          </a>
          <span className="site-nav__user t-small">{me.user?.login}</span>
          <button
            type="button"
            className="btn"
            onClick={() => {
              if (confirmLeave()) logout().finally(refresh);
            }}
          >
            로그아웃
          </button>
        </nav>
        <DeployBar />
      </header>
      <main className="wrap page-head stack stack--lg">
        {page && (
          <>
            <h1 className="t-1">{page.title}</h1>
            {page.body}
          </>
        )}
      </main>
    </div>
  );
}
