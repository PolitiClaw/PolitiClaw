import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  resetGatewayCronAdapterForTests,
  setGatewayCronAdapterForTests,
  type CronAddInput,
  type CronUpdatePatch,
  type GatewayCronAdapter,
  type GatewayCronJob,
} from "./gatewayAdapter.js";
import {
  MonitoringSetupError,
  pauseMonitoring,
  resumeMonitoring,
  setupMonitoring,
} from "./setup.js";
import {
  ELECTION_PROXIMITY_ALERT_TEMPLATE,
  POLITICLAW_CRON_NAMES,
  POLITICLAW_CRON_TEMPLATES,
  REP_REPORT_TEMPLATE,
  REP_VOTE_WATCH_TEMPLATE,
  TRACKED_HEARINGS_TEMPLATE,
  templatesForMode,
  WEEKLY_SUMMARY_TEMPLATE,
  type MonitoringMode,
} from "./templates.js";

/**
 * In-memory gateway cron service. Mirrors the production gateway enough to
 * exercise setup / pause / resume without opening a real websocket. Records
 * the calls it saw so individual tests can assert call shape, not just
 * end-state.
 */
function createInMemoryAdapter(initialJobs: GatewayCronJob[] = []): {
  adapter: GatewayCronAdapter;
  jobs: GatewayCronJob[];
  calls: Array<
    | { method: "list"; args: { includeDisabled?: boolean } | undefined }
    | { method: "add"; args: CronAddInput }
    | { method: "update"; args: { id: string; patch: CronUpdatePatch } }
  >;
} {
  const jobs: GatewayCronJob[] = initialJobs.map((job) => ({ ...job }));
  const calls: Array<
    | { method: "list"; args: { includeDisabled?: boolean } | undefined }
    | { method: "add"; args: CronAddInput }
    | { method: "update"; args: { id: string; patch: CronUpdatePatch } }
  > = [];
  let nextId = initialJobs.length + 1;

  const adapter: GatewayCronAdapter = {
    async list(opts) {
      calls.push({ method: "list", args: opts });
      return jobs.map((job) => ({ ...job }));
    },
    async add(job) {
      calls.push({ method: "add", args: job });
      const created: GatewayCronJob = {
        id: `cron_${nextId++}`,
        name: job.name,
        description: job.description,
        enabled: job.enabled ?? true,
        schedule: job.schedule,
        sessionTarget: job.sessionTarget,
        wakeMode: job.wakeMode,
        payload: job.payload,
        delivery: job.delivery,
      };
      jobs.push(created);
      return { ...created };
    },
    async update(id, patch) {
      calls.push({ method: "update", args: { id, patch } });
      const index = jobs.findIndex((job) => job.id === id);
      if (index < 0) throw new Error(`no job with id ${id}`);
      const current = jobs[index]!;
      const next: GatewayCronJob = {
        ...current,
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(patch.description !== undefined
          ? { description: patch.description }
          : {}),
        ...(patch.enabled !== undefined ? { enabled: patch.enabled } : {}),
        ...(patch.schedule !== undefined ? { schedule: patch.schedule } : {}),
        ...(patch.sessionTarget !== undefined
          ? { sessionTarget: patch.sessionTarget }
          : {}),
        ...(patch.wakeMode !== undefined ? { wakeMode: patch.wakeMode } : {}),
        ...(patch.payload !== undefined ? { payload: patch.payload } : {}),
        ...(patch.delivery !== undefined ? { delivery: patch.delivery } : {}),
      };
      jobs[index] = next;
      return { ...next };
    },
  };
  return { adapter, jobs, calls };
}

function cloneJobFromTemplate(
  template: (typeof POLITICLAW_CRON_TEMPLATES)[number],
  overrides: Partial<GatewayCronJob> = {},
): GatewayCronJob {
  return {
    id: overrides.id ?? "cron_existing",
    name: template.name,
    description: template.description,
    enabled: true,
    schedule: template.schedule,
    sessionTarget: template.sessionTarget,
    wakeMode: template.wakeMode,
    payload: template.payload,
    delivery: template.delivery,
    ...overrides,
  };
}

afterEach(() => {
  resetGatewayCronAdapterForTests();
  vi.restoreAllMocks();
});

describe("cron/templates", () => {
  it("declares every template with namespaced names", () => {
    expect(POLITICLAW_CRON_TEMPLATES).toHaveLength(5);
    for (const template of POLITICLAW_CRON_TEMPLATES) {
      expect(template.name.startsWith("politiclaw.")).toBe(true);
      expect(template.payload.kind).toBe("agentTurn");
      expect(template.delivery.mode).toBe("announce");
      expect(template.sessionTarget).toBe("isolated");
    }
    expect(POLITICLAW_CRON_NAMES).toEqual([
      "politiclaw.weekly_summary",
      "politiclaw.rep_vote_watch",
      "politiclaw.tracked_hearings",
      "politiclaw.rep_report",
      "politiclaw.election_proximity_alert",
    ]);
  });

  it("uses distinct schedule intervals", () => {
    const weeklyMs =
      WEEKLY_SUMMARY_TEMPLATE.schedule.kind === "every"
        ? WEEKLY_SUMMARY_TEMPLATE.schedule.everyMs
        : 0;
    const repMs =
      REP_VOTE_WATCH_TEMPLATE.schedule.kind === "every"
        ? REP_VOTE_WATCH_TEMPLATE.schedule.everyMs
        : 0;
    const hearingMs =
      TRACKED_HEARINGS_TEMPLATE.schedule.kind === "every"
        ? TRACKED_HEARINGS_TEMPLATE.schedule.everyMs
        : 0;
    const reportMs =
      REP_REPORT_TEMPLATE.schedule.kind === "every" ? REP_REPORT_TEMPLATE.schedule.everyMs : 0;
    const proximityMs =
      ELECTION_PROXIMITY_ALERT_TEMPLATE.schedule.kind === "every"
        ? ELECTION_PROXIMITY_ALERT_TEMPLATE.schedule.everyMs
        : 0;
    expect(weeklyMs).toBe(7 * 24 * 60 * 60 * 1000);
    expect(repMs).toBe(6 * 60 * 60 * 1000);
    expect(hearingMs).toBe(12 * 60 * 60 * 1000);
    expect(reportMs).toBe(30 * 24 * 60 * 60 * 1000);
    expect(proximityMs).toBe(24 * 60 * 60 * 1000);
    expect(new Set([weeklyMs, repMs, hearingMs, reportMs, proximityMs]).size).toBe(5);
  });

  it("maps each mode to the documented template subset", () => {
    expect(templatesForMode("off").map((t) => t.name)).toEqual([]);
    expect(templatesForMode("quiet_watch").map((t) => t.name)).toEqual([
      "politiclaw.rep_vote_watch",
      "politiclaw.tracked_hearings",
    ]);
    expect(templatesForMode("weekly_digest").map((t) => t.name)).toEqual([
      "politiclaw.rep_vote_watch",
      "politiclaw.tracked_hearings",
      "politiclaw.weekly_summary",
      "politiclaw.rep_report",
    ]);
    expect(templatesForMode("action_only").map((t) => t.name)).toEqual([
      "politiclaw.rep_vote_watch",
      "politiclaw.tracked_hearings",
      "politiclaw.election_proximity_alert",
    ]);
    expect(templatesForMode("full_copilot").map((t) => t.name).sort()).toEqual(
      [...POLITICLAW_CRON_NAMES].sort(),
    );
  });
});

describe("setupMonitoring", () => {
  beforeEach(() => {
    resetGatewayCronAdapterForTests();
  });

  it("creates every default job on a first run with mode 'full_copilot'", async () => {
    const { adapter, jobs, calls } = createInMemoryAdapter();
    setGatewayCronAdapterForTests(adapter);

    const result = await setupMonitoring({ mode: "full_copilot" });

    expect(result.outcomes).toHaveLength(5);
    expect(result.outcomes.map((o) => o.action)).toEqual([
      "created",
      "created",
      "created",
      "created",
      "created",
    ]);
    expect(jobs.map((j) => j.name)).toEqual(POLITICLAW_CRON_NAMES);
    expect(calls.filter((c) => c.method === "add")).toHaveLength(5);
    expect(calls.filter((c) => c.method === "update")).toHaveLength(0);
  });

  it("is idempotent: a second run with matching jobs is all-unchanged", async () => {
    const { adapter } = createInMemoryAdapter();
    setGatewayCronAdapterForTests(adapter);

    await setupMonitoring({ mode: "full_copilot" });
    const again = await setupMonitoring({ mode: "full_copilot" });

    expect(again.outcomes.every((o) => o.action === "unchanged")).toBe(true);
    expect(again.outcomes).toHaveLength(5);
  });

  it("patches an existing job in place when the template drifts", async () => {
    const driftedJob = cloneJobFromTemplate(WEEKLY_SUMMARY_TEMPLATE, {
      id: "cron_weekly_old",
      description: "stale description from an earlier plugin version",
    });
    const { adapter, jobs, calls } = createInMemoryAdapter([driftedJob]);
    setGatewayCronAdapterForTests(adapter);

    const result = await setupMonitoring({ mode: "full_copilot" });

    const weeklyOutcome = result.outcomes.find(
      (o) => o.name === WEEKLY_SUMMARY_TEMPLATE.name,
    );
    expect(weeklyOutcome?.action).toBe("updated");
    expect(weeklyOutcome?.jobId).toBe("cron_weekly_old");
    const updatedWeekly = jobs.find((j) => j.name === WEEKLY_SUMMARY_TEMPLATE.name);
    expect(updatedWeekly?.description).toBe(WEEKLY_SUMMARY_TEMPLATE.description);
    expect(calls.some((c) => c.method === "update")).toBe(true);
  });

  it("re-enables a disabled PolitiClaw job during setup", async () => {
    const disabled = cloneJobFromTemplate(REP_VOTE_WATCH_TEMPLATE, {
      id: "cron_rep_paused",
      enabled: false,
    });
    const { adapter, jobs } = createInMemoryAdapter([disabled]);
    setGatewayCronAdapterForTests(adapter);

    const result = await setupMonitoring({ mode: "full_copilot" });

    const repOutcome = result.outcomes.find(
      (o) => o.name === REP_VOTE_WATCH_TEMPLATE.name,
    );
    expect(repOutcome?.action).toBe("updated");
    expect(jobs.find((j) => j.id === "cron_rep_paused")?.enabled).toBe(true);
  });

  it("does not touch non-politiclaw jobs already in the gateway", async () => {
    const unrelated: GatewayCronJob = {
      id: "cron_unrelated",
      name: "user.daily_brief",
      enabled: true,
      schedule: { kind: "every", everyMs: 86_400_000 },
      sessionTarget: "main",
      wakeMode: "next-heartbeat",
      payload: { kind: "agentTurn", message: "user job" },
    };
    const { adapter, jobs } = createInMemoryAdapter([unrelated]);
    setGatewayCronAdapterForTests(adapter);

    await setupMonitoring({ mode: "full_copilot" });

    const preserved = jobs.find((j) => j.id === "cron_unrelated");
    expect(preserved).toBeDefined();
    expect(preserved?.name).toBe("user.daily_brief");
  });

  const modeMatrix: Array<{
    mode: MonitoringMode;
    installed: string[];
    paused: string[];
  }> = [
    {
      mode: "off",
      installed: [],
      paused: [...POLITICLAW_CRON_NAMES],
    },
    {
      mode: "quiet_watch",
      installed: ["politiclaw.rep_vote_watch", "politiclaw.tracked_hearings"],
      paused: [
        "politiclaw.weekly_summary",
        "politiclaw.rep_report",
        "politiclaw.election_proximity_alert",
      ],
    },
    {
      mode: "weekly_digest",
      installed: [
        "politiclaw.rep_vote_watch",
        "politiclaw.tracked_hearings",
        "politiclaw.weekly_summary",
        "politiclaw.rep_report",
      ],
      paused: ["politiclaw.election_proximity_alert"],
    },
    {
      mode: "action_only",
      installed: [
        "politiclaw.rep_vote_watch",
        "politiclaw.tracked_hearings",
        "politiclaw.election_proximity_alert",
      ],
      paused: ["politiclaw.weekly_summary", "politiclaw.rep_report"],
    },
    {
      mode: "full_copilot",
      installed: [...POLITICLAW_CRON_NAMES],
      paused: [],
    },
  ];

  for (const row of modeMatrix) {
    it(`mode '${row.mode}' installs ${row.installed.length} jobs and pauses ${row.paused.length}`, async () => {
      const { adapter, jobs } = createInMemoryAdapter();
      setGatewayCronAdapterForTests(adapter);

      // Start from "everything installed + enabled" so pauses are observable.
      await setupMonitoring({ mode: "full_copilot" });
      const result = await setupMonitoring({ mode: row.mode });

      const enabledNames = jobs.filter((j) => j.enabled).map((j) => j.name).sort();
      const disabledNames = jobs.filter((j) => !j.enabled).map((j) => j.name).sort();
      expect(enabledNames).toEqual([...row.installed].sort());
      expect(disabledNames).toEqual([...row.paused].sort());

      // Jobs outside the mode's set should render as 'paused' (they were enabled).
      const pausedOutcomes = result.outcomes.filter((o) => o.action === "paused");
      expect(pausedOutcomes.map((o) => o.name).sort()).toEqual(
        [...row.paused].sort(),
      );
    });
  }

  it("renders 'missing' for templates outside the mode that were never installed", async () => {
    const { adapter } = createInMemoryAdapter();
    setGatewayCronAdapterForTests(adapter);

    const result = await setupMonitoring({ mode: "action_only" });

    const missing = result.outcomes.filter((o) => o.action === "missing");
    expect(missing.map((o) => o.name).sort()).toEqual(
      ["politiclaw.weekly_summary", "politiclaw.rep_report"].sort(),
    );
    expect(missing.every((o) => o.jobId === null)).toBe(true);
  });

  it("defaults to 'action_only' when no mode is provided", async () => {
    const { adapter } = createInMemoryAdapter();
    setGatewayCronAdapterForTests(adapter);

    const result = await setupMonitoring();

    const created = result.outcomes.filter((o) => o.action === "created");
    expect(created.map((o) => o.name).sort()).toEqual(
      [
        "politiclaw.rep_vote_watch",
        "politiclaw.tracked_hearings",
        "politiclaw.election_proximity_alert",
      ].sort(),
    );
  });
});

describe("setupMonitoring failure", () => {
  beforeEach(() => {
    resetGatewayCronAdapterForTests();
  });

  it("rejects with the outcomes collected before a failing gateway call", async () => {
    const { adapter } = createInMemoryAdapter();
    let addCalls = 0;
    setGatewayCronAdapterForTests({
      ...adapter,
      async add(job) {
        addCalls += 1;
        if (addCalls === 2) throw new Error("cron.add refused");
        return adapter.add(job);
      },
    });

    const error = await setupMonitoring({ mode: "full_copilot" }).then(
      () => null,
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(MonitoringSetupError);
    const setupError = error as MonitoringSetupError;
    expect(setupError.message).toBe("cron.add refused");
    expect(setupError.outcomes).toHaveLength(1);
    expect(setupError.outcomes[0]).toMatchObject({
      name: POLITICLAW_CRON_TEMPLATES[0]!.name,
      action: "created",
    });
  });

  it("rejects with no outcomes when the job list cannot be read", async () => {
    setGatewayCronAdapterForTests({
      async list() {
        throw new Error("cron.list refused");
      },
      async add() {
        throw new Error("unused");
      },
      async update() {
        throw new Error("unused");
      },
    });

    const error = await setupMonitoring({ mode: "weekly_digest" }).then(
      () => null,
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(MonitoringSetupError);
    expect((error as MonitoringSetupError).message).toBe("cron.list refused");
    expect((error as MonitoringSetupError).outcomes).toEqual([]);
  });
});

describe("pauseMonitoring / resumeMonitoring", () => {
  beforeEach(() => {
    resetGatewayCronAdapterForTests();
  });

  it("pauses every PolitiClaw-owned job and leaves others alone", async () => {
    const unrelated: GatewayCronJob = {
      id: "cron_unrelated",
      name: "user.daily_brief",
      enabled: true,
      schedule: { kind: "every", everyMs: 86_400_000 },
      sessionTarget: "main",
      wakeMode: "next-heartbeat",
      payload: { kind: "agentTurn", message: "user job" },
    };
    const { adapter, jobs } = createInMemoryAdapter([unrelated]);
    setGatewayCronAdapterForTests(adapter);

    await setupMonitoring({ mode: "full_copilot" });
    const paused = await pauseMonitoring();

    expect(paused.outcomes).toHaveLength(POLITICLAW_CRON_NAMES.length);
    expect(paused.outcomes.every((o) => o.action === "paused")).toBe(true);
    for (const job of jobs) {
      if (job.name === "user.daily_brief") {
        expect(job.enabled).toBe(true);
      } else {
        expect(job.enabled).toBe(false);
      }
    }
  });

  it("reports 'missing' when nothing is installed yet", async () => {
    const { adapter } = createInMemoryAdapter();
    setGatewayCronAdapterForTests(adapter);

    const paused = await pauseMonitoring();
    expect(paused.outcomes.every((o) => o.action === "missing")).toBe(true);
    expect(paused.outcomes.every((o) => o.jobId === null)).toBe(true);
  });

  it("is idempotent on re-pause and re-resume", async () => {
    const { adapter } = createInMemoryAdapter();
    setGatewayCronAdapterForTests(adapter);

    await setupMonitoring({ mode: "full_copilot" });
    await pauseMonitoring();
    const paused = await pauseMonitoring();
    expect(paused.outcomes.every((o) => o.action === "unchanged")).toBe(true);

    await resumeMonitoring();
    const resumed = await resumeMonitoring();
    expect(resumed.outcomes.every((o) => o.action === "unchanged")).toBe(true);
  });

  it("resume re-enables paused jobs", async () => {
    const { adapter, jobs } = createInMemoryAdapter();
    setGatewayCronAdapterForTests(adapter);

    await setupMonitoring({ mode: "full_copilot" });
    await pauseMonitoring();
    const resumed = await resumeMonitoring();

    expect(resumed.outcomes).toHaveLength(POLITICLAW_CRON_NAMES.length);
    expect(resumed.outcomes.every((o) => o.action === "resumed")).toBe(true);
    for (const job of jobs) {
      expect(job.enabled).toBe(true);
    }
  });

  it("resume with a mode re-enables only that mode's jobs", async () => {
    const { adapter, jobs } = createInMemoryAdapter();
    setGatewayCronAdapterForTests(adapter);

    await setupMonitoring({ mode: "full_copilot" });
    await pauseMonitoring();
    const resumed = await resumeMonitoring({ mode: "action_only" });

    const inMode = new Set(templatesForMode("action_only").map((t) => t.name));
    expect(resumed.outcomes).toHaveLength(POLITICLAW_CRON_NAMES.length);
    for (const outcome of resumed.outcomes) {
      expect(outcome.action).toBe(inMode.has(outcome.name) ? "resumed" : "unchanged");
    }
    for (const job of jobs) {
      expect(job.enabled).toBe(inMode.has(job.name));
    }
  });

  it("resume with a mode leaves an enabled out-of-mode job as it is", async () => {
    const { adapter, jobs } = createInMemoryAdapter();
    setGatewayCronAdapterForTests(adapter);

    await setupMonitoring({ mode: "full_copilot" });
    const resumed = await resumeMonitoring({ mode: "off" });

    expect(resumed.outcomes.every((o) => o.action === "unchanged")).toBe(true);
    expect(jobs.every((job) => job.enabled)).toBe(true);
  });
});
