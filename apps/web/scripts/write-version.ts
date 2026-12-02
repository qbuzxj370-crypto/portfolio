/**
 * 배포 식별 정보 (DD-020). 스모크 테스트가 이 파일의 커밋을 그 배포 작업의 커밋과 비교해
 * 예전 캐시·배포 실패를 성공으로 착각하지 않게 한다. 로컬 빌드는 "local".
 */
import { writeFileSync } from "node:fs";

const commit = process.env.GITHUB_SHA ?? "local";
writeFileSync(new URL("../build/client/version.json", import.meta.url), `${JSON.stringify({ commit })}\n`);
console.log(`version.json: ${commit}`);
