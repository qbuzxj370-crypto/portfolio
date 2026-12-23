import type { Profile } from "@portfolio/shared";
import { Icon } from "./Icon";

/** 첫 화면. pdf: 이 화면의 내용으로 만든 제출용 PDF. path는 사이트 안 경로, role은 내려받는 파일 이름에 쓰는 직무 (DD-024) */
export function Hero({ profile, pdf }: { profile: Profile; pdf: { path: string; role: string } }) {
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
        <a className="btn btn--primary" href={`${import.meta.env.BASE_URL}${pdf.path}`} download={`${profile.name}_${pdf.role}_Portfolio.pdf`}>
          포트폴리오 PDF
          <Icon name="download" />
        </a>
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
