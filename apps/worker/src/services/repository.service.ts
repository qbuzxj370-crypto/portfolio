/**
 * 콘텐츠 저장소 읽기·쓰기 (API_SPEC 10~11장).
 * - 읽기: GraphQL 한 번으로 HEAD와 콘텐츠 파일 전체를 가져온다 (프로젝트 수와 무관하게 호출 1회)
 * - 쓰기: Git Data API. 텍스트는 Tree에 인라인으로 넣어 Blob 호출을 생략하고,
 *   HEAD를 부모로 Commit을 만든 뒤 Reference를 force=false로 갱신한다. 갱신 실패 = 409
 */
import { ApiError } from "../lib/errors.ts";
import { type AppCredentials, GITHUB_API, githubHeaders, installationToken } from "./github-app.service.ts";

export const CONTENT_DIR = "apps/web/src/content";
export const PROJECTS_DIR = `${CONTENT_DIR}/projects`;
export const IMAGES_DIR = "apps/web/public/images/projects";

export interface RepoTarget extends AppCredentials {
  branch: string;
}

export interface RepoFile {
  path: string;
  text: string;
}

export interface Snapshot {
  /** 현재 HEAD 커밋 SHA. 조건부 요청의 기준 (ETag) */
  head: string;
  /** 파일명(확장자 포함) → 내용 */
  projects: Map<string, string>;
  categories: string;
  techStack: string;
  profile: string;
  sections: string;
  /** 직무별 화면과 지원 화면. 파일명(확장자 포함) → 내용 */
  tracks: Map<string, string>;
  applications: Map<string, string>;
  /** public/images/projects 아래 파일 이름 */
  images: Set<string>;
}

interface TreeEntry {
  name: string;
  object: { text?: string | null } | null;
}

const QUERY = `query($owner: String!, $name: String!, $ref: String!, $projects: String!, $categories: String!, $techStack: String!, $profile: String!, $sections: String!, $tracks: String!, $applications: String!, $images: String!) {
  repository(owner: $owner, name: $name) {
    ref(qualifiedName: $ref) { target { oid } }
    projects: object(expression: $projects) { ... on Tree { entries { name object { ... on Blob { text } } } } }
    categories: object(expression: $categories) { ... on Blob { text } }
    techStack: object(expression: $techStack) { ... on Blob { text } }
    profile: object(expression: $profile) { ... on Blob { text } }
    sections: object(expression: $sections) { ... on Blob { text } }
    tracks: object(expression: $tracks) { ... on Tree { entries { name object { ... on Blob { text } } } } }
    applications: object(expression: $applications) { ... on Tree { entries { name object { ... on Blob { text } } } } }
    images: object(expression: $images) { ... on Tree { entries { name } } }
  }
}`;

async function github(target: RepoTarget, path: string, init: RequestInit = {}): Promise<Response> {
  const token = await installationToken(target);
  return fetch(`${GITHUB_API}${path}`, {
    ...init,
    headers: { ...githubHeaders(token), "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
}

/** GitHub 오류는 그대로 노출하지 않고 502로 바꾼다. 원인은 로그에만 (API_SPEC 4장) */
async function expectOk(response: Response, step: string): Promise<unknown> {
  if (!response.ok) {
    console.error(`github ${step} failed: ${response.status}`);
    throw new ApiError("UPSTREAM_ERROR", "GitHub request failed.");
  }
  return response.json();
}

export async function readSnapshot(target: RepoTarget): Promise<Snapshot> {
  // 같은 ref 이름으로 경로를 읽는다. HEAD와 파일이 같은 시점이 되도록 SHA로 다시 읽는 대신 한 질의에 묶는다
  const at = (path: string) => `${target.branch}:${path}`;
  const response = await github(target, "/graphql", {
    method: "POST",
    body: JSON.stringify({
      query: QUERY,
      variables: {
        owner: target.owner,
        name: target.repository,
        ref: `refs/heads/${target.branch}`,
        projects: at(PROJECTS_DIR),
        categories: at(`${CONTENT_DIR}/options/categories.json`),
        techStack: at(`${CONTENT_DIR}/options/tech-stack.json`),
        profile: at(`${CONTENT_DIR}/profile.json`),
        sections: at(`${CONTENT_DIR}/sections.json`),
        tracks: at(`${CONTENT_DIR}/tracks`),
        applications: at(`${CONTENT_DIR}/applications`),
        images: at(IMAGES_DIR),
      },
    }),
  });
  const body = (await expectOk(response, "graphql")) as {
    data?: {
      repository: {
        ref: { target: { oid: string } } | null;
        projects: { entries: TreeEntry[] } | null;
        categories: { text: string } | null;
        techStack: { text: string } | null;
        profile: { text: string } | null;
        sections: { text: string } | null;
        tracks: { entries: TreeEntry[] } | null;
        /** 지원 화면이 하나도 없으면 폴더가 없어 null이다 */
        applications: { entries: TreeEntry[] } | null;
        images: { entries: { name: string }[] } | null;
      } | null;
    };
    errors?: unknown[];
  };
  const repo = body.data?.repository;
  if (body.errors?.length || !repo?.ref) {
    console.error("github graphql returned errors or no ref");
    throw new ApiError("UPSTREAM_ERROR", "GitHub request failed.");
  }
  const jsonFiles = (tree: { entries: TreeEntry[] } | null) =>
    new Map((tree?.entries ?? []).flatMap((e) => (e.name.endsWith(".json") && typeof e.object?.text === "string" ? [[e.name, e.object.text] as const] : [])));
  return {
    head: repo.ref.target.oid,
    projects: jsonFiles(repo.projects),
    categories: repo.categories?.text ?? "",
    techStack: repo.techStack?.text ?? "",
    profile: repo.profile?.text ?? "",
    sections: repo.sections?.text ?? "",
    tracks: jsonFiles(repo.tracks),
    applications: jsonFiles(repo.applications),
    images: new Set((repo.images?.entries ?? []).map((e) => e.name)),
  };
}

/** 텍스트 파일(인라인으로 Tree에 넣음) 또는 바이너리 파일(Blob을 먼저 만듦) */
export type Change =
  | {
      path: string;
      /** null이면 삭제 */
      text: string | null;
    }
  | { path: string; base64: string };

export interface CommitResult {
  commitSha: string;
  commitUrl: string;
}

/**
 * 여러 파일 변경을 커밋 하나로 만든다 (API_SPEC 11.2, 11.4).
 * baseHead는 요청 시작 때 확인한 HEAD. 그 사이 다른 커밋이 들어오면 Reference 갱신이 fast-forward가 아니라 실패한다 → 409
 */
export async function commitChanges(target: RepoTarget, baseHead: string, changes: Change[], message: string): Promise<CommitResult> {
  if (changes.length === 0) throw new Error("No changes to commit.");

  const base = (await expectOk(await github(target, `/repos/${target.owner}/${target.repository}/git/commits/${baseHead}`), "get commit")) as {
    tree: { sha: string };
  };

  // 바이너리(이미지)는 인라인으로 넣을 수 없어 Blob을 먼저 만든다
  const entries = [];
  for (const c of changes) {
    if ("base64" in c) {
      const blob = (await expectOk(
        await github(target, `/repos/${target.owner}/${target.repository}/git/blobs`, {
          method: "POST",
          body: JSON.stringify({ content: c.base64, encoding: "base64" }),
        }),
        "create blob",
      )) as { sha: string };
      entries.push({ path: c.path, mode: "100644", type: "blob", sha: blob.sha });
    } else if (c.text === null) {
      entries.push({ path: c.path, mode: "100644", type: "blob", sha: null });
    } else {
      entries.push({ path: c.path, mode: "100644", type: "blob", content: c.text });
    }
  }

  const tree = (await expectOk(
    await github(target, `/repos/${target.owner}/${target.repository}/git/trees`, {
      method: "POST",
      body: JSON.stringify({ base_tree: base.tree.sha, tree: entries }),
    }),
    "create tree",
  )) as { sha: string };

  const commit = (await expectOk(
    await github(target, `/repos/${target.owner}/${target.repository}/git/commits`, {
      method: "POST",
      body: JSON.stringify({ message, tree: tree.sha, parents: [baseHead] }),
    }),
    "create commit",
  )) as { sha: string; html_url: string };

  const ref = await github(target, `/repos/${target.owner}/${target.repository}/git/refs/heads/${target.branch}`, {
    method: "PATCH",
    body: JSON.stringify({ sha: commit.sha, force: false }),
  });
  if (ref.status === 422 || ref.status === 409) {
    // 다른 커밋이 먼저 들어왔다. 덮어쓰지 않는다 (API_SPEC 11.3)
    throw new ApiError("CONFLICT", "Repository changed during the update. Reload and try again.");
  }
  await expectOk(ref, "update ref");
  return { commitSha: commit.sha, commitUrl: commit.html_url };
}
