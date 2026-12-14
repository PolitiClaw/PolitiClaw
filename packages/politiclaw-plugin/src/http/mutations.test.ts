import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  resetGatewayCronAdapterForTests,
  setGatewayCronAdapterForTests,
  type CronAddInput,
  type CronUpdatePatch,
  type GatewayCronAdapter,
  type GatewayCronJob,
} from "../cron/gatewayAdapter.js";
import { setupMonitoring } from "../cron/setup.js";
import { upsertPreferences } from "../domain/preferences/index.js";
import { openMemoryDb, type PolitiClawDb } from "../storage/sqlite.js";

import {
  handleLetterRedraft,
  handleMonitoringToggle,
  handlePreferencesUpdate,
  handleStanceSignalCreate,
} from "./mutations.js";

function createInMemoryAdapter(): {
  adapter: GatewayCronAdapter;
  jobs: GatewayCronJob[];
} {
  const jobs: GatewayCronJob[] = [];
  let nextId = 1;
  const adapter: GatewayCronAdapter = {
    async list() {
      return jobs.map((job) => ({ ...job }));
    },
    async add(job: CronAddInput) {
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
    async update(id: string, patch: CronUpdatePatch) {
      const idx = jobs.findIndex((j) => j.id === id);
      if (idx < 0) throw new Error(`no job with id ${id}`);
      const current = jobs[idx]!;
      const next: GatewayCronJob = {
        ...current,
        ...(patch.enabled !== undefined ? { enabled: patch.enabled } : {}),
      };
      jobs[idx] = next;
      return { ...next };
    },
  };
  return { adapter, jobs };
}

function seedLetter(db: PolitiClawDb, subject: string): number {
  const result = db
    .prepare(
      `INSERT INTO letters (rep_id, rep_name, rep_office, issue, bill_id, subject, body,
                            citations_json, stance_snapshot_hash, word_count, created_at)
       VALUES ('B000001', 'Rep One', 'US House', 'housing', NULL, @subject, 'body',
               '[]', 'hash', 42, @now)`,
    )
    .run({ subject, now: Date.now() });
  return Number(result.lastInsertRowid);
}

afterEach(() => {
  resetGatewayCronAdapterForTests();
});

describe("handlePreferencesUpdate", () => {
  it("upserts preferences on the happy path", async () => {
    const db = openMemoryDb();
    setGatewayCronAdapterForTests(createInMemoryAdapter().adapter);
    const result = await handlePreferencesUpdate(db, {
      address: "742 Evergreen Terrace",
      zip: "90001",
      state: "CA",
      district: "12",
      monitoringMode: "weekly_digest",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.status).toBe(200);
    const body = result.body as {
      preferences: { address: string; monitoringMode: string };
    };
    expect(body.preferences.address).toBe("742 Evergreen Terrace");
    expect(body.preferences.monitoringMode).toBe("weekly_digest");
  });

  it("returns 400 when the body fails validation", async () => {
    const db = openMemoryDb();
    const result = await handlePreferencesUpdate(db, {
      monitoringMode: "invalid-mode",
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.status).toBe(400);
    expect((result.body as { error: string }).error).toBe("invalid_body");
  });

  it("returns 400 when no editable fields are provided", async () => {
    const db = openMemoryDb();
    const result = await handlePreferencesUpdate(db, {});
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.status).toBe(400);
    expect((result.body as { error: string }).error).toBe("empty_update");
  });

  it("returns 409 when mode-only update runs without an address on file", async () => {
    const db = openMemoryDb();
    const result = await handlePreferencesUpdate(db, { monitoringMode: "off" });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.status).toBe(409);
    expect((result.body as { error: string }).error).toBe("no_address_on_file");
  });

  it("mode-only update succeeds when preferences already exist", async () => {
    const db = openMemoryDb();
    setGatewayCronAdapterForTests(createInMemoryAdapter().adapter);
    upsertPreferences(db, { address: "742 Evergreen", state: "CA" });
    const result = await handlePreferencesUpdate(db, { monitoringMode: "off" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const body = result.body as { monitoringMode: string };
    expect(body.monitoringMode).toBe("off");
  });

  it("upserts issue stances and returns them", async () => {
    const db = openMemoryDb();
    const result = await handlePreferencesUpdate(db, {
      issueStances: [
        { issue: "housing", stance: "support", weight: 4 },
        { issue: "climate", stance: "oppose" },
      ],
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const body = result.body as {
      upsertedIssueStances: { issue: string; weight: number }[];
    };
    expect(body.upsertedIssueStances).toHaveLength(2);
    expect(body.upsertedIssueStances[0]!.issue).toBe("housing");
    expect(body.upsertedIssueStances[0]!.weight).toBe(4);
    expect(body.upsertedIssueStances[1]!.weight).toBe(3);
  });

  it("reconciles cron jobs to a newly saved monitoring mode", async () => {
    const db = openMemoryDb();
    const { adapter, jobs } = createInMemoryAdapter();
    setGatewayCronAdapterForTests(adapter);
    upsertPreferences(db, {
      address: "742 Evergreen",
      state: "CA",
      monitoringMode: "full_copilot",
    });
    await setupMonitoring({ mode: "full_copilot" });

    const result = await handlePreferencesUpdate(db, {
      monitoringMode: "quiet_watch",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const body = result.body as {
      monitoring: { outcomes: { name: string; action: string }[] } | null;
      monitoringError: string | null;
    };
    expect(body.monitoringError).toBeNull();
    const pausedNames = (body.monitoring?.outcomes ?? [])
      .filter((o) => o.action === "paused")
      .map((o) => o.name)
      .sort();
    expect(pausedNames).toEqual([
      "politiclaw.election_proximity_alert",
      "politiclaw.rep_report",
      "politiclaw.weekly_summary",
    ]);
    const enabledNames = jobs
      .filter((job) => job.enabled)
      .map((job) => job.name)
      .sort();
    expect(enabledNames).toEqual([
      "politiclaw.rep_vote_watch",
      "politiclaw.tracked_hearings",
    ]);
  });

  it("installs the jobs a mode needs when none exist yet", async () => {
    const db = openMemoryDb();
    const { adapter, jobs } = createInMemoryAdapter();
    setGatewayCronAdapterForTests(adapter);

    const result = await handlePreferencesUpdate(db, {
      address: "742 Evergreen",
      state: "CA",
      monitoringMode: "weekly_digest",
    });
    expect(result.ok).toBe(true);
    expect(jobs.map((job) => job.name).sort()).toEqual([
      "politiclaw.rep_report",
      "politiclaw.rep_vote_watch",
      "politiclaw.tracked_hearings",
      "politiclaw.weekly_summary",
    ]);
  });

  it("leaves cron jobs alone when the request carries no monitoring mode", async () => {
    const db = openMemoryDb();
    const { adapter, jobs } = createInMemoryAdapter();
    let listCalls = 0;
    setGatewayCronAdapterForTests({
      ...adapter,
      async list(opts) {
        listCalls += 1;
        return adapter.list(opts);
      },
    });

    const result = await handlePreferencesUpdate(db, {
      address: "742 Evergreen",
      state: "CA",
      accountability: "self_serve",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect((result.body as { monitoring: unknown }).monitoring).toBeNull();
    expect(listCalls).toBe(0);
    expect(jobs).toHaveLength(0);
  });

  it("saves the mode and reports the error when the cron reconcile fails", async () => {
    const db = openMemoryDb();
    upsertPreferences(db, { address: "742 Evergreen", state: "CA" });
    setGatewayCronAdapterForTests({
      async list() {
        throw new Error("gateway unreachable");
      },
      async add() {
        throw new Error("unused");
      },
      async update() {
        throw new Error("unused");
      },
    });

    const result = await handlePreferencesUpdate(db, {
      monitoringMode: "weekly_digest",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const body = result.body as {
      monitoringMode: string;
      monitoring: unknown;
      monitoringError: string | null;
    };
    expect(body.monitoringMode).toBe("weekly_digest");
    expect(body.monitoring).toEqual({ outcomes: [] });
    expect(body.monitoringError).toBe("gateway unreachable");
  });

  it("returns the jobs already reconciled when a later job fails", async () => {
    const db = openMemoryDb();
    upsertPreferences(db, { address: "742 Evergreen", state: "CA" });
    const { adapter, jobs } = createInMemoryAdapter();
    let addCalls = 0;
    setGatewayCronAdapterForTests({
      ...adapter,
      async add(job) {
        addCalls += 1;
        if (addCalls === 3) throw new Error("gateway dropped the connection");
        return adapter.add(job);
      },
    });

    const result = await handlePreferencesUpdate(db, {
      monitoringMode: "full_copilot",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const body = result.body as {
      monitoringMode: string;
      monitoring: { outcomes: { name: string; action: string }[] } | null;
      monitoringError: string | null;
    };
    expect(body.monitoringMode).toBe("full_copilot");
    expect(body.monitoringError).toBe("gateway dropped the connection");
    expect(body.monitoring?.outcomes).toEqual([
      { name: jobs[0]!.name, jobId: jobs[0]!.id, action: "created" },
      { name: jobs[1]!.name, jobId: jobs[1]!.id, action: "created" },
    ]);
    expect(jobs).toHaveLength(2);
  });
});

describe("handleMonitoringToggle", () => {
  beforeEach(() => {
    resetGatewayCronAdapterForTests();
  });

  it("pauses every PolitiClaw job when enabled=false", async () => {
    const db = openMemoryDb();
    const { adapter, jobs } = createInMemoryAdapter();
    setGatewayCronAdapterForTests(adapter);
    await setupMonitoring({ mode: "full_copilot" });

    const result = await handleMonitoringToggle(db, { enabled: false });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.status).toBe(200);
    const body = result.body as { outcomes: { action: string }[] };
    expect(body.outcomes.every((o) => o.action === "paused")).toBe(true);
    for (const job of jobs) {
      expect(job.enabled).toBe(false);
    }
  });

  it("resumes every PolitiClaw job when the saved mode is full_copilot", async () => {
    const db = openMemoryDb();
    upsertPreferences(db, {
      address: "742 Evergreen",
      state: "CA",
      monitoringMode: "full_copilot",
    });
    const { adapter, jobs } = createInMemoryAdapter();
    setGatewayCronAdapterForTests(adapter);
    await setupMonitoring({ mode: "full_copilot" });
    await handleMonitoringToggle(db, { enabled: false });

    const result = await handleMonitoringToggle(db, { enabled: true });
    expect(result.ok).toBe(true);
    for (const job of jobs) {
      expect(job.enabled).toBe(true);
    }
  });

  it("resume re-enables only the jobs the saved mode includes", async () => {
    const db = openMemoryDb();
    upsertPreferences(db, {
      address: "742 Evergreen",
      state: "CA",
      monitoringMode: "quiet_watch",
    });
    const { adapter, jobs } = createInMemoryAdapter();
    setGatewayCronAdapterForTests(adapter);
    // All five jobs exist on the gateway (installed under an earlier mode).
    await setupMonitoring({ mode: "full_copilot" });
    await handleMonitoringToggle(db, { enabled: false });

    const result = await handleMonitoringToggle(db, { enabled: true });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const body = result.body as { outcomes: { name: string; action: string }[] };
    const resumed = body.outcomes
      .filter((o) => o.action === "resumed")
      .map((o) => o.name)
      .sort();
    expect(resumed).toEqual([
      "politiclaw.rep_vote_watch",
      "politiclaw.tracked_hearings",
    ]);
    const enabledNames = jobs
      .filter((job) => job.enabled)
      .map((job) => job.name)
      .sort();
    expect(enabledNames).toEqual([
      "politiclaw.rep_vote_watch",
      "politiclaw.tracked_hearings",
    ]);
  });

  it("resume enables nothing when the saved mode is off", async () => {
    const db = openMemoryDb();
    upsertPreferences(db, {
      address: "742 Evergreen",
      state: "CA",
      monitoringMode: "off",
    });
    const { adapter, jobs } = createInMemoryAdapter();
    setGatewayCronAdapterForTests(adapter);
    await setupMonitoring({ mode: "full_copilot" });
    await handleMonitoringToggle(db, { enabled: false });

    const result = await handleMonitoringToggle(db, { enabled: true });
    expect(result.ok).toBe(true);
    expect(jobs.every((job) => !job.enabled)).toBe(true);
  });

  it("returns 400 when the body is not {enabled: boolean}", async () => {
    const db = openMemoryDb();
    const result = await handleMonitoringToggle(db, { enabled: "nope" });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.status).toBe(400);
    expect((result.body as { error: string }).error).toBe("invalid_body");
  });
});

describe("handleStanceSignalCreate", () => {
  it("records a stance signal with source forced to 'dashboard'", () => {
    const db = openMemoryDb();
    const result = handleStanceSignalCreate(db, {
      billId: "119-hr-1",
      direction: "agree",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.status).toBe(200);
    const body = result.body as { id: number; billId: string; direction: string };
    expect(body.billId).toBe("119-hr-1");
    expect(body.direction).toBe("agree");
    expect(body.id).toBeGreaterThan(0);

    const row = db
      .prepare("SELECT source, direction FROM stance_signals WHERE id = ?")
      .get(body.id) as { source: string; direction: string };
    expect(row.source).toBe("dashboard");
    expect(row.direction).toBe("agree");
  });

  it("rejects a body without a billId", () => {
    const db = openMemoryDb();
    const result = handleStanceSignalCreate(db, { direction: "skip" });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.status).toBe(400);
    expect((result.body as { error: string }).error).toBe("invalid_body");
  });

  it("rejects an invalid direction", () => {
    const db = openMemoryDb();
    const result = handleStanceSignalCreate(db, {
      billId: "119-hr-1",
      direction: "undecided",
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.status).toBe(400);
  });
});

describe("handleLetterRedraft", () => {
  it("stamps redraft_requested_at on the happy path", () => {
    const db = openMemoryDb();
    const letterId = seedLetter(db, "Constituent position");

    const result = handleLetterRedraft(db, letterId);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const body = result.body as { status: string; redraftRequestedAt: number };
    expect(body.status).toBe("ok");
    expect(body.redraftRequestedAt).toBeGreaterThan(0);

    const row = db
      .prepare("SELECT redraft_requested_at FROM letters WHERE id = ?")
      .get(letterId) as { redraft_requested_at: number };
    expect(row.redraft_requested_at).toBe(body.redraftRequestedAt);
  });

  it("returns 404 when the letter id is not found", () => {
    const db = openMemoryDb();
    const result = handleLetterRedraft(db, 9999);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.status).toBe(404);
    expect((result.body as { error: string }).error).toBe("letter_not_found");
  });

  it("returns 400 for a non-positive id", () => {
    const db = openMemoryDb();
    const result = handleLetterRedraft(db, 0);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.status).toBe(400);
    expect((result.body as { error: string }).error).toBe("invalid_letter_id");
  });
});
