/**
 * -------------------------------------------------------------------------
 * @file   site-uptime.test.ts
 * @brief  Verifies the hourly uptime checks that keep the database asleep.
 *
 * @description
 *  Runs the uptime checks against an in-memory object store, a fake
 *  uptime fetch, and PostgreSQL as the runtime role: the Site sync writes
 *  the list of Sites to check, the first check of a Site and every failure
 *  or recovery is written as a `site_check` row, an hour where every Site
 *  answers writes nothing, two failures in a row mark the Site Down, and
 *  the run in the shared daily window writes one summary row per Site for
 *  each finished day so the 30-day uptime counts every check.
 *
 * @see
 *  data/site-uptime.ts
 *  data/site-sync.ts
 *  data/site-health-query.ts
 *
 * @author Jaedon Spurlock
 * -------------------------------------------------------------------------
 */
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from "@testcontainers/postgresql";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createTestDatabase } from "./test-database";

import type { OpenedDatabase } from "@/data/database";
import type { Actor } from "@/data/authorization";
import { migrateDatabase } from "@/data/migrate";
import { provisionRuntimeRole, runtimeRole } from "@/data/runtime-role";
import { createSites } from "@/data/sites";
import { checkSiteUptime, writeUptimeTargets, type UptimeObjects } from "@/data/site-uptime";

let container: StartedPostgreSqlContainer | undefined;
let owner: OpenedDatabase | undefined;
let runtime: OpenedDatabase | undefined;
let opened = 0;

const stored = new Map<string, Uint8Array>();
const objects: UptimeObjects = {
  async get(key) { return stored.get(key) ?? null; },
  async put(key, body) { stored.set(key, body); },
};

const status = new Map<string, number | "unreachable">();
const checked: string[] = [];
const uptimeFetch: typeof fetch = async (input) => {
  const hostname = new URL(String(input)).hostname;
  checked.push(hostname);
  const answer = status.get(hostname) ?? 200;
  if (answer === "unreachable") throw new TypeError("fetch failed: getaddrinfo ENOTFOUND");
  return new Response("<html></html>", { status: answer });
};

function run(now: string) {
  return checkSiteUptime({
    objects,
    fetch: uptimeFetch,
    now: new Date(now),
    openDatabase: () => { opened += 1; return runtime!; },
  });
}

async function checks(siteId: string) {
  return (await owner!.query<{ checked_at: Date; ok: boolean; status_code: number | null; check_count: number; error: string | null }>(
    "select checked_at, ok, status_code, check_count, error from site_check where site_id = $1 order by checked_at", [siteId],
  )).rows;
}

function operator(): Actor {
  return { userId: "fleet-operator", organizationId: "fleet", name: "Fleet Operator", email: "fleet-operator@example.com", timezone: "UTC", state: "Active", role: "Operator" };
}

beforeAll(async () => {
  container = await new PostgreSqlContainer("postgres:17-alpine").start();
  await migrateDatabase(container.getConnectionUri());
  owner = createTestDatabase(container.getConnectionUri());
  const password = "E".repeat(64);
  await provisionRuntimeRole(owner, password);
  const runtimeUrl = new URL(container.getConnectionUri());
  runtimeUrl.username = runtimeRole;
  runtimeUrl.password = password;
  runtime = createTestDatabase(runtimeUrl.toString());
  await owner.query("insert into organization (id, name, slug, created_at) values ('fleet', 'fleet', 'fleet', now())");
  await owner.query(`insert into "user" (id, name, email, email_verified, state, timezone, created_at, updated_at) values ('fleet-operator', 'Fleet Operator', 'fleet-operator@example.com', true, 'Active', 'UTC', now(), now())`);
  await owner.query("insert into member (id, organization_id, user_id, role, created_at) values ('fleet-operator-membership', 'fleet', 'fleet-operator', 'owner', now())");
  await owner.query("insert into workspace (id, organization_id, name, reporting_timezone, state, created_at, updated_at) values ('north', 'fleet', 'North Paving', 'UTC', 'Active', now(), now())");
  await owner.query(
    `insert into site (id, organization_id, script_name, primary_hostname, zone_id, first_seen_at, last_seen_at, created_at, updated_at, removed_at) values
       ('site-paving', 'fleet', 'paving', 'pocatelloasphaltpaving.com', 'zone-1', now(), now(), now(), now(), null),
       ('site-roofing', 'fleet', 'roofing', 'pocatelloroofing.com', 'zone-2', now(), now(), now(), now(), null),
       ('site-gone', 'fleet', 'gone', 'gone.example', 'zone-3', now(), now(), now(), now(), now())`,
  );
  await owner.query(
    `insert into cloudflare_connection (id, organization_id, account_id, api_token_ciphertext, connected_by_user_id, connected_at, last_verified_at, last_synced_at, created_at, updated_at)
     values ('fleet-connection', 'fleet', '0123456789abcdef0123456789abcdef', 'synthetic-ciphertext', 'fleet-operator', now(), now(), now(), now(), now())`,
  );
  await owner.query("insert into site_link (id, organization_id, site_id, workspace_id, started_at, started_by_user_id) values ('north-link', 'fleet', 'site-roofing', 'north', now(), 'fleet-operator')");
}, 120_000);

afterAll(async () => {
  await runtime?.close();
  await owner?.close();
  await container?.stop();
});

describe.sequential("Site uptime", () => {
  it("checks every Site the sync listed, skips removed Sites, and writes each Site's first check", async () => {
    await writeUptimeTargets(runtime!, objects);
    expect(await run("2026-11-30T10:29:00Z")).toEqual({ sites: 2, written: 2 });
    expect(checked.sort()).toEqual(["pocatelloasphaltpaving.com", "pocatelloroofing.com"]);
    expect(await checks("site-paving")).toEqual([{ checked_at: new Date("2026-11-30T10:29:00Z"), ok: true, status_code: 200, check_count: 1, error: null }]);
    expect(await createSites(runtime!, operator()).findLinked("north")).toMatchObject({ health: "Healthy" });
  });

  it("writes nothing and never opens the database in an hour where every Site answers", async () => {
    opened = 0;
    expect(await run("2026-11-30T11:29:00Z")).toEqual({ sites: 2, written: 0 });
    expect(await run("2026-11-30T12:29:00Z")).toEqual({ sites: 2, written: 0 });
    expect(opened).toBe(0);
    expect(await checks("site-paving")).toHaveLength(1);
  });

  it("marks a Site Down after two failed checks in a row and writes the recovery so it leaves Down", async () => {
    status.set("pocatelloroofing.com", 503);
    expect(await run("2026-11-30T13:29:00Z")).toEqual({ sites: 2, written: 1 });
    status.set("pocatelloroofing.com", "unreachable");
    expect(await run("2026-11-30T14:29:00Z")).toEqual({ sites: 2, written: 1 });
    const sites = createSites(runtime!, operator());
    expect(await sites.findLinked("north")).toMatchObject({ health: "Down", healthReason: "Two consecutive checks failed" });
    expect((await checks("site-roofing")).at(-1)).toMatchObject({ ok: false, status_code: null, error: "fetch failed: getaddrinfo ENOTFOUND" });
    status.clear();
    expect(await run("2026-11-30T15:29:00Z")).toEqual({ sites: 2, written: 1 });
    expect(await sites.findLinked("north")).toMatchObject({ health: "Healthy" });
    expect(await run("2026-11-30T16:29:00Z")).toEqual({ sites: 2, written: 0 });
  });

  it("writes each finished day's checks in the shared daily window so the 30-day uptime counts every check", async () => {
    expect(await run("2026-12-01T07:29:00Z")).toEqual({ sites: 2, written: 0 });
    expect(await run("2026-12-01T08:29:00Z")).toEqual({ sites: 2, written: 2 });
    expect((await checks("site-paving")).at(-1)).toEqual({ checked_at: new Date("2026-11-30T16:29:00Z"), ok: true, status_code: 200, check_count: 6, error: null });
    expect((await checks("site-roofing")).at(-1)).toEqual({ checked_at: new Date("2026-11-30T16:29:00Z"), ok: true, status_code: 200, check_count: 3, error: null });
    const roofing = await createSites(runtime!, operator()).findLinked("north");
    expect(roofing?.uptime30d).toMatchObject({ ratio: 0.7143, checks: 7 });
    expect(await run("2026-12-01T09:29:00Z")).toEqual({ sites: 2, written: 0 });
  });

  it("judges the two-day traffic Warning against the days stored at the last weekly sync", async () => {
    await owner!.query(
      `insert into site_metric_day (id, site_id, day, visits, page_views, requests, errors, top_paths, referrers, devices, synced_at)
       select 'roofing-' || d::text, 'site-roofing', d, 10, 20, 100, 0, '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, now()
         from generate_series(current_date - 12, current_date - 5, interval '1 day') d`,
    );
    expect(await createSites(runtime!, operator()).findLinked("north")).toMatchObject({ health: "Healthy", healthReason: null });
    await owner!.query("update site_metric_day set visits = 0 where site_id = 'site-roofing' and day >= current_date - 6");
    expect(await createSites(runtime!, operator()).findLinked("north")).toMatchObject({ health: "Warning", healthReason: "No visits for 48 hours" });
  });

  it("drops a Site the next sync no longer lists", async () => {
    await owner!.query("update site set removed_at = now() where id = 'site-paving'");
    await writeUptimeTargets(runtime!, objects);
    checked.length = 0;
    expect(await run("2026-12-01T10:29:00Z")).toEqual({ sites: 1, written: 0 });
    expect(checked).toEqual(["pocatelloroofing.com"]);
  });

  it("counts a 403 or 404 as up because the Site answered, so a bot block on the checker is not an outage", async () => {
    status.set("pocatelloroofing.com", 403);
    expect(await run("2026-12-01T11:29:00Z")).toEqual({ sites: 1, written: 0 });
    status.set("pocatelloroofing.com", 404);
    expect(await run("2026-12-01T12:29:00Z")).toEqual({ sites: 1, written: 0 });
    status.clear();
    expect(await createSites(runtime!, operator()).findLinked("north")).not.toMatchObject({ health: "Down" });
  });
});
