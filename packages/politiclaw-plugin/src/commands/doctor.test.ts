import type { PluginCommandContext } from "openclaw/plugin-sdk/plugin-entry";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  resetGatewayCronAdapterForTests,
  setGatewayCronAdapterForTests,
  type GatewayCronAdapter,
  type GatewayCronJob,
} from "../cron/gatewayAdapter.js";
import { upsertPreferences } from "../domain/preferences/index.js";
import {
  configureStorage,
  resetStorageConfigForTests,
  setPluginConfigForTests,
  setStorageForTests,
} from "../storage/context.js";
import { Kv } from "../storage/kv.js";
import { openMemoryDb, type PolitiClawDb } from "../storage/sqlite.js";
import { doctorCommand } from "./doctor.js";

const fakeCtx = {} as unknown as PluginCommandContext;

function textOf(result: unknown): string {
  return (result as { text: string }).text;
}

function adapterListing(jobs: GatewayCronJob[]): GatewayCronAdapter {
  return {
    async list() {
      return jobs;
    },
    async add() {
      throw new Error("not implemented in test");
    },
    async update() {
      throw new Error("not implemented in test");
    },
  };
}

function cronJob(name: string, enabled: boolean): GatewayCronJob {
  return {
    id: `cron_${name}`,
    name,
    enabled,
    schedule: { kind: "every", everyMs: 60_000 },
    sessionTarget: "isolated",
    wakeMode: "next-heartbeat",
    payload: { kind: "agentTurn", message: "ok" },
  };
}

let db: PolitiClawDb;

beforeEach(() => {
  db = openMemoryDb();
  configureStorage(() => "/tmp/politiclaw-tests");
  setStorageForTests({ db, kv: new Kv(db) });
  setPluginConfigForTests({ apiKeys: {} });
  setGatewayCronAdapterForTests(adapterListing([]));
});

afterEach(() => {
  resetStorageConfigForTests();
  resetGatewayCronAdapterForTests();
});

describe("politiclaw-doctor command", () => {
  it("renders an overall worst status header and per-check markers on a bare install", async () => {
    const text = textOf(await doctorCommand.handler(fakeCtx));
    expect(text).toContain("PolitiClaw doctor — overall:");
    expect(text).toContain("[fail]");
    expect(text).toContain("API keys");
  });

  it("surfaces actionable hints for non-ok checks", async () => {
    const text = textOf(await doctorCommand.handler(fakeCtx));
    expect(text).toContain("politiclaw_configure");
  });

  it("reads cron job state from the gateway instead of reporting it unavailable", async () => {
    setGatewayCronAdapterForTests(
      adapterListing([cronJob("politiclaw.rep_vote_watch", true)]),
    );

    const text = textOf(await doctorCommand.handler(fakeCtx));
    expect(text).toContain("[ok] Monitoring cron jobs: 1 cron job(s) active.");
    expect(text).not.toContain("Gateway cron adapter not available");
  });

  it("reports overall OK when every check passes", async () => {
    upsertPreferences(db, { address: "123 Main", zip: "94110", state: "CA" });
    db.prepare(
      `INSERT INTO reps (id, name, office, party, jurisdiction, district, state, contact,
                         last_synced, source_adapter_id, source_tier, raw)
       VALUES ('P1', 'Rep One', 'US House', 'D', 'US-CA', '11', 'CA', NULL,
               @synced, 'geocodio', 2, '{}')`,
    ).run({ synced: Date.now() });
    setPluginConfigForTests({
      apiKeys: { apiDataGov: "k", geocodio: "k", googleCivic: "k" },
    });
    setGatewayCronAdapterForTests(
      adapterListing([cronJob("politiclaw.weekly_summary", true)]),
    );

    const text = textOf(await doctorCommand.handler(fakeCtx));
    expect(text).toContain("PolitiClaw doctor — overall: OK");
    expect(text).not.toContain("[warn]");
    expect(text).not.toContain("[fail]");
  });

  it("renders a package diagnostic when storage cannot initialize", async () => {
    resetStorageConfigForTests();

    const text = textOf(await doctorCommand.handler(fakeCtx));
    expect(text).toContain("install/package check failed");
    expect(text).toContain("Storage initialization error:");
    expect(text).toContain("/politiclaw-version");
  });
});
