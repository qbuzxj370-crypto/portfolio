import type { Profile } from "@portfolio/shared";
import { CopyButton } from "./CopyButton";
import { Icon } from "./Icon";

/** 연락 수단 목록. 홈 연락처 섹션과 프로젝트 상세 끝에서 같이 쓴다 */
export function Contact({ profile }: { profile: Profile }) {
  // 값이 없는 줄은 숨긴다. 자리 표시([이력서] 등)를 공개 화면에 내보내지 않는다
  return (
    <dl className="kv kv--ruled measure">
      {profile.email && (
        <>
          <dt>이메일</dt>
          <dd>
            <span className="cluster">
              <a className="link" href={`mailto:${profile.email}`}>
                {profile.email}
              </a>
              <CopyButton text={profile.email} label="이메일 주소 복사" />
            </span>
          </dd>
        </>
      )}
      {profile.github && (
        <>
          <dt>GitHub</dt>
          <dd>
            <a className="link" href={profile.github}>
              {profile.github}
              <Icon name="external" />
            </a>
          </dd>
        </>
      )}
      {profile.blog && (
        <>
          <dt>글</dt>
          <dd>
            <a className="link" href={profile.blog}>
              기술 글
              <Icon name="external" />
            </a>
          </dd>
        </>
      )}
      {profile.notion && (
        <>
          <dt>Notion</dt>
          <dd>
            <a className="link" href={profile.notion}>
              Notion
              <Icon name="external" />
            </a>
          </dd>
        </>
      )}
      {profile.resume && (
        <>
          <dt>이력서</dt>
          <dd>
            <a className="link" href={profile.resume}>
              이력서 PDF
              <Icon name="external" />
            </a>
          </dd>
        </>
      )}
    </dl>
  );
}
