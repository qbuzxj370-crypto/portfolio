/** 근거 링크 이름: 주소에서 무엇을 가리키는지 읽는다 (PR #273, 커밋 b1afeda, 문서, 코드) */
export function evidenceLabel(url: string): string {
  const m = /\/(pull|commit|issues|blob)\/([^/#?]+)/.exec(url);
  if (!m) return "링크";
  const [, kind, id] = m;
  if (kind === "pull") return `PR #${id}`;
  if (kind === "issues") return `이슈 #${id}`;
  if (kind === "commit") return `커밋 ${id.slice(0, 7)}`;
  return url.endsWith(".md") ? "문서" : "코드";
}
