import type { Troubleshooting } from "@portfolio/shared";
import { Icon } from "./Icon";

/** 근거 링크: 그 항목을 구현한 코드·PR·커밋 */
export function Evidence({ href }: { href: string | null }) {
  return href ? (
    <a className="link t-small" href={href}>
      코드 보기
      <Icon name="external" />
    </a>
  ) : null;
}

/** 트러블슈팅 한 건. 상세 페이지와 직무별 화면이 같이 쓴다. tag: 여러 프로젝트가 섞인 목록에서 프로젝트 이름 */
export function TroubleshootingItem({ item: t, tag }: { item: Troubleshooting; tag?: string }) {
  return (
    <span className="row__main stack">
      {tag && <span className="tag">{tag}</span>}
      <span className="row__title">{t.title}</span>
      {t.result && (
        <span className="stat">
          <span className="stat__value">
            {t.result.before ? `${t.result.before} → ${t.result.after}` : t.result.after}
          </span>
          <span className="stat__label">
            {t.result.metric} · 조건: {t.result.condition}
          </span>
        </span>
      )}
      {/* 경위는 접어 두고 제목과 결과만 먼저 보인다. 색인에서 이 항목으로 오면 펼친다 */}
      <details className="fold">
        <summary>원인과 해결</summary>
        <dl className="kv">
          <dt>증상</dt>
          <dd>{t.symptom}</dd>
          <dt>원인</dt>
          <dd>{t.cause}</dd>
          <dt>해결</dt>
          <dd>{t.solution}</dd>
        </dl>
      </details>
      <Evidence href={t.evidence} />
    </span>
  );
}
