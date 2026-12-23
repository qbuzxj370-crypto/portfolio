import type { Profile } from "@portfolio/shared";
import { Icon } from "./Icon";

/** 첫 화면. pdf: 제출용 PDF는 메인 화면의 내용이라 직무별 화면에서는 버튼을 뺀다 (DD-025) */
export function Hero({ profile, pdf = false }: { profile: Profile; pdf?: boolean }) {
  return (
    <section className="hero">
      <h1 className="stack measure">
        <span className="t-2">{profile.name}</span>
        <span className="t-display">{profile.headline}</span>
      </h1>
      {profile.status && (
        <dl className="kv kv--wide measure">
          <div>
            <dt className="t-caption t-muted">상태</dt>
            <dd>{profile.status}</dd>
          </div>
        </dl>
      )}
      <div className="cluster cluster--lg">
        {/* 배포 때 만드는 제출용 PDF (scripts/pdf.ts, DD-024) */}
        {pdf && (
          <a className="btn btn--primary" href={`${import.meta.env.BASE_URL}portfolio.pdf`} download={`${profile.name}_Backend_Portfolio.pdf`}>
            포트폴리오 PDF
            <Icon name="download" />
          </a>
        )}
        {profile.resume && (
          <a className="btn" href={profile.resume}>
            이력서 PDF
            <Icon name="external" />
          </a>
        )}
        {profile.github && (
          <a className="btn" href={profile.github}>
            GitHub
            <Icon name="external" />
          </a>
        )}
      </div>
    </section>
  );
}
