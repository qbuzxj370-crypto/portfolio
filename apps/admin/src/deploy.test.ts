import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BUILD_JOB, DEPLOY_JOB, formatSeconds, type Job, PDF_STEP, progressOf, readDelay, readDeploy, stageOf, USUAL_SECONDS } from "./deploy";

const job = (name: string, status: string, conclusion: string | null = null, pdf = "queued"): Job => ({
  name, status, conclusion, steps: [{ name: PDF_STEP, status: pdf, conclusion: null }],
});

describe("배포 단계", () => {
  it("작업 상태를 화면의 단계로 옮긴다", () => {
    expect(stageOf([])).toEqual({ stage: 0 });
    expect(stageOf([job("build", "queued")])).toEqual({ stage: 0 });
    expect(stageOf([job("build", "in_progress")])).toEqual({ stage: 1 });
    expect(stageOf([job("build", "in_progress", null, "in_progress")])).toEqual({ stage: 2 });
    expect(stageOf([job("build", "completed", "success"), job("deploy", "queued")])).toEqual({ stage: 3 });
    expect(stageOf([job("build", "completed", "failure"), job("deploy", "completed", "skipped")])).toEqual({ stopped: "failure" });
    expect(stageOf([job("build", "completed", "cancelled")])).toEqual({ stopped: "cancelled" });
  });

  it("작업·단계 이름이 배포 워크플로에 있다", () => {
    const yml = readFileSync(new URL("../../../.github/workflows/deploy-web.yml", import.meta.url), "utf8");
    for (const line of [`  ${BUILD_JOB}:`, `  ${DEPLOY_JOB}:`, `- name: ${PDF_STEP}`]) expect(yml).toContain(line);
  });

  it("막대는 확인된 단계 안에서만 움직이고, 단계를 못 읽으면 시간으로 예상하되 끝까지 차지 않는다", () => {
    expect(progressOf(1, true, 0, 60)).toBeCloseTo(8 / USUAL_SECONDS);
    expect(progressOf(1, true, 500, 500)).toBeLessThan(38 / USUAL_SECONDS);
    expect(progressOf(2, false, 0, 10)).toBeCloseTo(38 / USUAL_SECONDS);
    expect(progressOf(0, false, 0, USUAL_SECONDS / 2)).toBeCloseTo(0.5);
    expect(progressOf(0, false, 0, 999)).toBeLessThan(1);
  });

  it("조회: 새 단계에 들어가면 최소 시간만큼 쉬고, 그 뒤 10초마다, 오래 걸리면 30초마다", () => {
    expect([0, 1, 2, 3].map((stage) => readDelay(stage, true, 0))).toEqual([6, 25, 25, 15]);
    expect(readDelay(1, false, 60)).toBe(10);
    expect(readDelay(1, false, USUAL_SECONDS * 2)).toBe(30);
  });

  it("시간 표기", () => {
    expect([formatSeconds(8), formatSeconds(92)]).toEqual(["8초", "1분 32초"]);
  });
});

describe("GitHub Actions 조회", () => {
  afterEach(() => vi.unstubAllGlobals());
  const reply = (body: unknown, status = 200) => {
    const fetch = vi.fn(async (_url: string) => new Response(JSON.stringify(body), { status }));
    vi.stubGlobal("fetch", fetch);
    return fetch;
  };
  const run = (status: string, conclusion: string | null = null) => ({ workflow_runs: [{ id: 7, html_url: "u", status, conclusion }] });

  it("시작 전에는 실행 목록을, 시작한 뒤에는 그 실행의 작업을 읽는다", async () => {
    reply({ workflow_runs: [] });
    expect(await readDeploy("c", null)).toEqual({ run: null, at: { stage: 0 } });
    reply(run("queued"));
    expect(await readDeploy("c", null)).toEqual({ run: null, at: { stage: 0 } });
    const list = reply(run("in_progress"));
    expect(await readDeploy("c", null)).toEqual({ run: { id: 7, url: "u" }, at: { stage: 1 } });
    expect(list.mock.calls[0]?.[0]).toContain("head_sha=c");
    const jobs = reply({ jobs: [job("build", "completed", "success")] });
    expect(await readDeploy("c", { id: 7, url: "u" })).toEqual({ run: { id: 7, url: "u" }, at: { stage: 3 } });
    expect(jobs.mock.calls[0]?.[0]).toContain("runs/7/jobs");
  });

  it("대기열에서 취소된 실행, 조회 한도, 일시적인 실패를 구분한다", async () => {
    reply(run("completed", "cancelled"));
    expect(await readDeploy("c", null)).toEqual({ run: { id: 7, url: "u" }, at: { stopped: "cancelled" } });
    reply({}, 403);
    expect(await readDeploy("c", null)).toBe("limited");
    reply({}, 500);
    expect(await readDeploy("c", null)).toBeNull();
  });
});
