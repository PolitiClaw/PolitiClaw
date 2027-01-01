import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Kv } from "../storage/kv.js";
import {
  configureStorage,
  resetStorageConfigForTests,
  setPluginConfigForTests,
  setStorageForTests,
} from "../storage/context.js";
import { openMemoryDb } from "../storage/sqlite.js";
import { searchBillsTool } from "./bills.js";
import { checkUpcomingVotesTool } from "./monitoring.js";
import { ingestVotesTool } from "./voteIngest.js";

/**
 * Records every requested URL and answers with an empty JSON body, so a
 * test can assert which Congress a tool asked the provider for without
 * depending on what the provider would have returned.
 */
function recordingFetch(requestedUrls: string[]) {
  return vi.fn(async (input: URL | string | Request) => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : (input as Request).url;
    requestedUrls.push(url);
    return {
      ok: true,
      status: 200,
      async json() {
        return {};
      },
    } as unknown as Response;
  });
}

let requestedUrls: string[];

beforeEach(() => {
  const db = openMemoryDb();
  configureStorage(() => "/tmp/politiclaw-tests");
  setStorageForTests({ db, kv: new Kv(db) });
  setPluginConfigForTests({ apiKeys: { apiDataGov: "k" } });

  requestedUrls = [];
  vi.stubGlobal("fetch", recordingFetch(requestedUrls));
  vi.useFakeTimers({ toFake: ["Date"] });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  resetStorageConfigForTests();
});

describe("default Congress when the caller does not pass one", () => {
  describe("after the 120th Congress opens", () => {
    beforeEach(() => {
      vi.setSystemTime(new Date("2027-02-01T15:00:00Z"));
    });

    it("politiclaw_search_bills asks for bills from the 120th Congress", async () => {
      await searchBillsTool.execute!("call-1", { billType: "HR" }, undefined, undefined);

      expect(requestedUrls.some((url) => url.includes("/bill/120/hr"))).toBe(true);
      expect(requestedUrls.some((url) => url.includes("/bill/119/"))).toBe(false);
    });

    it("politiclaw_ingest_votes asks for House votes from the 120th Congress", async () => {
      await ingestVotesTool.execute!("call-1", { chamber: "House" }, undefined, undefined);

      expect(requestedUrls.some((url) => url.includes("/house-vote/120"))).toBe(true);
      expect(requestedUrls.some((url) => url.includes("/house-vote/119"))).toBe(false);
    });

    it("politiclaw_check_upcoming_votes asks for bills and meetings from the 120th Congress", async () => {
      await checkUpcomingVotesTool.execute!("call-1", { billType: "HR" }, undefined, undefined);

      expect(requestedUrls.some((url) => url.includes("/bill/120/hr"))).toBe(true);
      expect(requestedUrls.some((url) => url.includes("/committee-meeting/120"))).toBe(true);
      expect(requestedUrls.some((url) => url.includes("/119"))).toBe(false);
    });
  });

  it("still asks for the 119th Congress before its term ends", async () => {
    vi.setSystemTime(new Date("2027-01-02T15:00:00Z"));

    await searchBillsTool.execute!("call-1", { billType: "HR" }, undefined, undefined);

    expect(requestedUrls.some((url) => url.includes("/bill/119/hr"))).toBe(true);
  });

  it("keeps an explicit congress argument over the date-derived default", async () => {
    vi.setSystemTime(new Date("2027-02-01T15:00:00Z"));

    await searchBillsTool.execute!(
      "call-1",
      { congress: 118, billType: "HR" },
      undefined,
      undefined,
    );

    expect(requestedUrls.some((url) => url.includes("/bill/118/hr"))).toBe(true);
    expect(requestedUrls.some((url) => url.includes("/bill/120/"))).toBe(false);
  });
});
