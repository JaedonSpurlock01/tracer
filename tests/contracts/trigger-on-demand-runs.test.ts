/**
 * -------------------------------------------------------------------------
 * @file   trigger-on-demand-runs.test.ts
 * @brief  Verifies the Trigger.dev requests behind Sync and Check Rankings.
 *
 * @description
 *  Checks that an Operator's Sync triggers the Site sync task for the
 *  Organization and Check Rankings triggers the rank check task for one
 *  Site through the Trigger.dev REST API, each with a minute-scoped
 *  idempotency key so a double press starts one run.
 *
 * @remarks
 *  The ids and secret key are synthetic test data, and the response reuses
 *  the Trigger.dev trigger fixture.
 *
 * @see
 *  data/on-demand-runs.ts
 *  https://trigger.dev/docs/management/tasks/trigger
 *
 * @author Jaedon Spurlock
 * -------------------------------------------------------------------------
 */
import { describe, expect, it, vi } from "vitest";

import { createTriggerOnDemandRuns } from "@/data/on-demand-runs";

import fixture from "./fixtures/trigger/trigger-task.json";

const secretKey = "tr_dev_synthetic-secret-key";
const now = new Date("2026-11-29T18:30:42.000Z");

function response(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

describe("Trigger.dev on-demand runs", () => {
  it("triggers the Site sync for one Organization with a minute-scoped idempotency key", async () => {
    const fetch = vi.fn().mockResolvedValue(response(fixture.response));
    await createTriggerOnDemandRuns({ secretKey, fetch, baseUrl: "https://trigger.test" }).requestSiteSync("org-1", now);
    const [url, init] = fetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://trigger.test/api/v1/tasks/site-sync-request/trigger");
    expect(JSON.parse(init.body as string)).toEqual({ payload: { organizationId: "org-1" }, options: { idempotencyKey: "site-sync:org-1:2026-11-29T18:30", ttl: "7d" } });
  });

  it("triggers the rank check for one Site with a minute-scoped idempotency key", async () => {
    const fetch = vi.fn().mockResolvedValue(response(fixture.response));
    await createTriggerOnDemandRuns({ secretKey, fetch, baseUrl: "https://trigger.test" }).requestRankCheck("site-1", now);
    const [url, init] = fetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://trigger.test/api/v1/tasks/rank-check-request/trigger");
    expect(JSON.parse(init.body as string)).toEqual({ payload: { siteId: "site-1" }, options: { idempotencyKey: "rank-check:site-1:2026-11-29T18:30", ttl: "7d" } });
  });
});
