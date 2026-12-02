/**
 * -------------------------------------------------------------------------
 * @file   site-uptime.ts
 * @brief  Checks every Site's uptime hourly without waking the database.
 *
 * @description
 *  The Site sync writes the list of Sites to check into one private R2
 *  object. Every hour the uptime task reads that list and each Site's last
 *  result from a second R2 object, fetches each Site's apex URL, and
 *  writes the new results back to R2. It writes a `site_check` row only
 *  for a Site's first check, a failed check, or the first success after a
 *  failure. In the shared daily window it also writes one row per Site for
 *  each finished day, counting that day's successful checks that were not
 *  written on their own, so the 30-day uptime counts every check.
 *
 * @remarks
 *  Every scheduled task shares 08:29 UTC so the database starts once a
 *  day; an hour where every Site answers opens no database connection.
 *  The two newest rows still decide Down, so two failures in a row mark a
 *  Site Down and the recovery row brings it back. A day's row carries the
 *  time and status of its last success and the median of its response
 *  times. Any answer below 500 counts as up, because a 403 or 404 means
 *  the Site answered; Cloudflare's bot protection answers 403 to the
 *  checker's data-center requests on some Sites that serve visitors
 *  normally. The rows are written before the state so a database failure
 *  repeats the check's writes on the next run rather than losing them.
 *
 * @see
 *  data/site-sync.ts
 *  data/site-health-query.ts
 *  trigger/site-uptime.ts
 *
 * @author Jaedon Spurlock
 * -------------------------------------------------------------------------
 */
import { randomUUID } from "node:crypto";

import type { Database } from "@/data/database";
import { sha256Hex, type ArtifactObjects } from "@/data/r2-objects";

export interface UptimeObjects {
  get(key: string): Promise<Uint8Array | null>;
  put(key: string, body: Uint8Array): Promise<void>;
}

export interface UptimeTarget {
  siteId: string;
  hostname: string;
}

interface UptimeDay {
  okChecks: number;
  responseMs: number[];
  lastOkAt: string;
  lastStatusCode: number;
}

interface UptimeSiteState {
  lastOk: boolean;
  days: Record<string, UptimeDay>;
}

interface UptimeState {
  sites: Record<string, UptimeSiteState>;
}

interface CheckRow {
  siteId: string;
  checkedAt: Date;
  statusCode: number | null;
  responseMs: number | null;
  ok: boolean;
  error: string | null;
  checkCount: number;
}

export interface SiteUptimeDeps {
  objects: UptimeObjects;
  fetch?: typeof fetch;
  now: Date;
  openDatabase: () => Database;
}

export interface SiteUptimeResult {
  sites: number;
  written: number;
}

export const uptimeTargetsKey = "sites/uptime-targets.json";
export const uptimeStateKey = "sites/uptime-state.json";
export const sharedScheduleHourUtc = 8;
export const siteCheckTimeoutMs = 10_000;

/** Reads and writes the uptime objects through the Trigger.dev R2 client. */
export function uptimeObjectsFromArtifacts(objects: Pick<ArtifactObjects, "get" | "put">): UptimeObjects {
  return {
    get: (key) => objects.get(key),
    async put(key, body) {
      await objects.put(key, body, { sizeBytes: body.byteLength, sha256: await sha256Hex(body) }, "application/json");
    },
  };
}

/** Keeps the uptime objects in memory, for the local full sync that runs without Trigger.dev. */
export function createMemoryUptimeObjects(): UptimeObjects {
  const stored = new Map<string, Uint8Array>();
  return {
    async get(key) { return stored.get(key) ?? null; },
    async put(key, body) { stored.set(key, body); },
  };
}

async function readJson<T>(objects: UptimeObjects, key: string, fallback: T): Promise<T> {
  const body = await objects.get(key);
  return body ? JSON.parse(new TextDecoder().decode(body)) as T : fallback;
}

async function writeJson(objects: UptimeObjects, key: string, value: unknown): Promise<void> {
  await objects.put(key, new TextEncoder().encode(JSON.stringify(value)));
}

/** Writes every Site that is not removed as the list the hourly uptime checks read. */
export async function writeUptimeTargets(database: Database, objects: UptimeObjects): Promise<void> {
  const sites = await database.query<{ id: string; primary_hostname: string }>("select id, primary_hostname from site where removed_at is null order by primary_hostname, id");
  const targets: UptimeTarget[] = sites.rows.map((row) => ({ siteId: row.id, hostname: row.primary_hostname }));
  await writeJson(objects, uptimeTargetsKey, targets);
}

async function check(request: typeof fetch, target: UptimeTarget, now: Date): Promise<Omit<CheckRow, "checkCount">> {
  const started = Date.now();
  try {
    const response = await request(`https://${target.hostname}/`, { method: "GET", redirect: "follow", signal: AbortSignal.timeout(siteCheckTimeoutMs) });
    const responseMs = Date.now() - started;
    await response.body?.cancel();
    return { siteId: target.siteId, checkedAt: now, statusCode: response.status, responseMs, ok: response.status < 500, error: null };
  } catch (caught) {
    return { siteId: target.siteId, checkedAt: now, statusCode: null, responseMs: null, ok: false, error: caught instanceof Error ? caught.message : "Request failed" };
  }
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
}

function finishedDayRows(siteId: string, site: UptimeSiteState, today: string): CheckRow[] {
  const rows: CheckRow[] = [];
  for (const [day, totals] of Object.entries(site.days)) {
    if (day >= today) continue;
    rows.push({ siteId, checkedAt: new Date(totals.lastOkAt), statusCode: totals.lastStatusCode, responseMs: median(totals.responseMs), ok: true, error: null, checkCount: totals.okChecks });
    delete site.days[day];
  }
  return rows;
}

async function insertRows(database: Database, rows: CheckRow[]): Promise<void> {
  for (const row of rows) {
    await database.query(
      "insert into site_check (id, site_id, checked_at, status_code, response_ms, ok, error, check_count) values ($1, $2, $3, $4, $5, $6, $7, $8)",
      [randomUUID(), row.siteId, row.checkedAt, row.statusCode, row.responseMs, row.ok, row.error, row.checkCount],
    );
  }
}

/** Checks every listed Site once, writing to PostgreSQL only what changes Site Health or the day's totals. */
export async function checkSiteUptime(deps: SiteUptimeDeps): Promise<SiteUptimeResult> {
  const targets = await readJson<UptimeTarget[]>(deps.objects, uptimeTargetsKey, []);
  const previous = await readJson<UptimeState>(deps.objects, uptimeStateKey, { sites: {} });
  const state: UptimeState = { sites: {} };
  const today = deps.now.toISOString().slice(0, 10);
  const flush = deps.now.getUTCHours() === sharedScheduleHourUtc;
  const rows: CheckRow[] = [];

  for (const target of targets) {
    const result = await check(deps.fetch ?? globalThis.fetch, target, deps.now);
    const site = previous.sites[target.siteId];
    const next: UptimeSiteState = { lastOk: result.ok, days: site?.days ?? {} };
    if (!site || !result.ok || !site.lastOk) {
      rows.push({ ...result, checkCount: 1 });
    } else {
      const day = next.days[today] ?? { okChecks: 0, responseMs: [], lastOkAt: result.checkedAt.toISOString(), lastStatusCode: 200 };
      day.okChecks += 1;
      if (result.responseMs !== null) day.responseMs.push(result.responseMs);
      day.lastOkAt = result.checkedAt.toISOString();
      day.lastStatusCode = result.statusCode ?? day.lastStatusCode;
      next.days[today] = day;
    }
    if (flush) rows.push(...finishedDayRows(target.siteId, next, today));
    state.sites[target.siteId] = next;
  }

  if (rows.length > 0) await insertRows(deps.openDatabase(), rows);
  await writeJson(deps.objects, uptimeStateKey, state);
  return { sites: targets.length, written: rows.length };
}
