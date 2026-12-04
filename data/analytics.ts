/**
 * -------------------------------------------------------------------------
 * @file   analytics.ts
 * @brief  Computes the dashboard KPIs, trends, Workspace performance, and Workspace health.
 *
 * @description
 *  One query service backs Home, Workspace Overview, and the Workspaces
 *  list, so every surface shares the KPI definitions. A summary covers one
 *  readable Workspace in its reporting timezone, or every readable
 *  Workspace in the user's timezone, over a dashboard range. Total Calls
 *  counts every Call started in the range, In Progress included. Answer
 *  Rate divides the Answered Calls among Calls with a Forwarding attempted
 *  event by those Calls, so Abandoned, Missed, and Failed forwards count
 *  against it while Voicemail, Blocked, and spam-gate failures do not.
 *  Good Leads count the effective Lead classification, Lead Review before
 *  Lead Assessment. Average Connected Duration averages the connected
 *  duration of Answered Calls only. Each KPI compares with the immediately
 *  preceding window of equal length, except for All Time. Counts and
 *  durations change by the relative difference, null when the prior value
 *  is zero or absent, and Answer Rate changes by the difference in
 *  percentage points, null when either rate is absent, so a view shows a
 *  dash. Trend points count Total Calls, Answered Calls,
 *  Good Leads (Calls and Form Submissions together), and Form Submissions
 *  per zero-filled bucket. A period's activity lists its Calls and Form
 *  Submissions newest first, at most 500, each with where it came from and
 *  its effective Lead classification (a Held Form Submission has none),
 *  for the chart's period dialog. Workspace performance lists Total
 *  Calls, Answer Rate, Good Leads, and Lead Rate (Good Leads over Total
 *  Calls) per readable Workspace, Total Calls descending, and is withheld
 *  entirely unless the actor reads more than one Workspace. The Workspaces
 *  list reads each Workspace's Calls and Good Leads for the last 30 days in
 *  its reporting timezone, its last Call, and its webhook health, and
 *  Workspace Overview reads its last successful inbound Call (the newest
 *  Call not ending Failed) and the same webhook health as its routing
 *  health. A stats failure leaves the Workspace list readable with its stat
 *  columns unavailable.
 *
 * @remarks
 *  Every aggregate reads the Calls list source, readable Workspace
 *  condition, effective classification, and Started date filter, so the
 *  same scope and dates always give the Calls list's Total Calls and Good
 *  Leads; the connected duration reuses the Call Detail rule. Dates are
 *  calendar dates resolved at local midnight in the scope timezone, and the
 *  trend reads Call counts per local day and assigns them to buckets with
 *  the shared range module, so midnight and daylight saving changes fall
 *  on the right day. An All Time trend starts at the first Call's day.
 *  Webhook health comes from recorded provider events, never a live Twilio
 *  check: an Active Workspace warns while its current Number Assignment has
 *  no accepted voice webhook, and other Workspace States are not
 *  applicable. Signature rejections are not part of it, because the
 *  webhook handler answers a bad signature with a 403 and records no
 *  provider event. The clock is injectable so ranges resolve against a
 *  fixed today in tests. The aggregates take the Workspace condition they
 *  read within, so the dashboard uses the actor's readable Workspaces and
 *  a report, which generates in Trigger.dev without an actor, uses its
 *  job's Organization and Workspace ids; the download rechecks access.
 *
 * @see
 *  data/analytics-range.ts
 *  data/calls.ts
 *  data/call-details.ts
 *  data/workspace-authorization.ts
 *  DESIGN.md
 *
 * @author Jaedon Spurlock
 * -------------------------------------------------------------------------
 */
import type { Database } from "@/data/database";

import {
  analyticsBucketStart,
  analyticsTrendBuckets,
  analyticsTrendInterval,
  analyticsWindow,
  calendarDateInTimeZone,
  previousAnalyticsWindow,
  type AnalyticsRange,
  type AnalyticsTrendBucket,
  type AnalyticsTrendInterval,
  type AnalyticsWindow,
} from "@/data/analytics-range";
import type { Actor } from "@/data/authorization";
import { connectedSecondsSql } from "@/data/call-details";
import { outcomeKinds, type OutcomeKind } from "@/data/call-flow";
import { emptyCallFilters } from "@/data/call-list-query";
import { callSource, effectiveClassificationSql, filterConditions } from "@/data/calls";
import { formGoodLeadSql, formSubmissionSource } from "@/data/form-submissions";
import { leadClassifications, type LeadClassification } from "@/data/lead-classification";
import type { SiteHealth } from "@/data/site-health";
import { siteHealthForWorkspaces } from "@/data/site-health-query";
import type { WorkspaceListResult } from "@/data/workspaces";
import type { WorkspaceState } from "@/data/workspace-policy";
import { createReadableWorkspaces, readableWorkspaceSql } from "@/data/workspace-authorization";

export interface AnalyticsComparison {
  previous: number | null;
  change: number | null;
  unit: "relative" | "points";
}

export interface AnalyticsKpi {
  value: number | null;
  comparison: AnalyticsComparison | null;
}

export interface AnalyticsKpis {
  totalCalls: AnalyticsKpi;
  answerRate: AnalyticsKpi;
  goodLeads: AnalyticsKpi;
  averageConnectedSeconds: AnalyticsKpi;
}

export interface AnalyticsTrendPoint extends AnalyticsTrendBucket {
  totalCalls: number;
  answeredCalls: number;
  goodLeads: number;
  /** Every Form Submission received in the bucket, Held and reviewed ones included. */
  formSubmissions: number;
}

export interface WorkspacePerformanceRow {
  workspace: { id: string; name: string };
  trackingNumber: string | null;
  totalCalls: number;
  answerRate: number | null;
  goodLeads: number;
  leadRate: number | null;
}

export interface AnalyticsSummary {
  timeZone: string;
  workspace: { id: string; name: string } | null;
  window: AnalyticsWindow;
  previousWindow: AnalyticsWindow | null;
  kpis: AnalyticsKpis;
  /** How many of the Good Leads are Form Submissions rather than Calls. */
  goodLeadForms: number;
  trend: { interval: AnalyticsTrendInterval; points: AnalyticsTrendPoint[] };
  workspacePerformance: WorkspacePerformanceRow[] | null;
}

export interface AnalyticsQuery {
  workspaceId?: string;
  range: AnalyticsRange;
}

export interface WebhookHealth {
  status: "Healthy" | "Warning" | "Not applicable";
  lastAcceptedVoiceWebhookAt: string | null;
}

/** The one Workspace-level roll-up the list triages by: why an Operator should look. */
export interface WorkspaceAttention {
  status: "Healthy" | "Needs attention" | "Not applicable";
  reason: string | null;
}

export interface WorkspaceListStats {
  callsLast30Days: number;
  goodLeadsLast30Days: number;
  lastCallAt: string | null;
  lastSuccessfulInboundCallAt: string | null;
  integrationHealth: WebhookHealth;
  siteHealth: SiteHealth | null;
  attention: WorkspaceAttention;
}

export function describeWorkspaceAttention(integrationHealth: WebhookHealth, siteHealth: SiteHealth | null): WorkspaceAttention {
  if (siteHealth === "Warning" || siteHealth === "Down") return { status: "Needs attention", reason: `Site ${siteHealth}` };
  if (integrationHealth.status === "Warning") return { status: "Needs attention", reason: "No accepted Twilio webhook yet" };
  if (integrationHealth.status === "Healthy") return { status: "Healthy", reason: null };
  return { status: "Not applicable", reason: null };
}

export type WorkspaceListWithStats = WorkspaceListResult & { stats: Record<string, WorkspaceListStats> };

export interface WorkspaceRoutingHealth {
  lastSuccessfulInboundCallAt: string | null;
  webhook: WebhookHealth;
}

export type AnalyticsActivityEntry =
  | { kind: "Call"; id: string; workspace: { id: string; name: string }; at: string; callerNumber: string | null; outcome: OutcomeKind | null; classification: LeadClassification | null }
  | { kind: "Form"; id: string; workspace: { id: string; name: string }; at: string; name: string; hostname: string; page: string | null; classification: LeadClassification | null };

export interface AnalyticsActivity {
  timeZone: string;
  entries: AnalyticsActivityEntry[];
}

export interface Analytics {
  summary(query: AnalyticsQuery): Promise<AnalyticsSummary | null>;
  activity(query: AnalyticsWindow & { workspaceId?: string }): Promise<AnalyticsActivity | null>;
  workspaceListStats(workspaceIds: string[]): Promise<Record<string, WorkspaceListStats>>;
  routingHealth(workspaceId: string): Promise<WorkspaceRoutingHealth | null>;
}

const answeredSql = "c.outcome = 'Answered'";
const forwardedSql = "exists (select 1 from call_event e where e.organization_id = c.organization_id and e.call_id = c.id and e.kind = 'forwarding_attempted')";
const goodLeadSql = `${effectiveClassificationSql} = 'Good Lead'`;

const aggregateColumns = `count(*)::int as total_calls,
       count(*) filter (where ${forwardedSql})::int as forwarded_calls,
       count(*) filter (where ${answeredSql} and ${forwardedSql})::int as answered_forwarded_calls,
       count(*) filter (where ${goodLeadSql})::int as good_leads,
       (avg(${connectedSecondsSql}) filter (where ${answeredSql}))::float8 as average_connected_seconds`;

type AggregateRow = { total_calls: number; forwarded_calls: number; answered_forwarded_calls: number; good_leads: number; good_lead_forms: number; average_connected_seconds: number | null };

const recentWindowDays = 30;
const activityLimit = 500;
const formClassificationSql = "case when fs.review_classification is not null then fs.review_classification when fs.held then null else 'Good Lead' end";

function ratio(numerator: number, denominator: number): number | null {
  return denominator === 0 ? null : numerator / denominator;
}

function kpi(value: number | null, previous: number | null | undefined): AnalyticsKpi {
  if (previous === undefined) return { value, comparison: null };
  const change = value === null || previous === null || previous === 0 ? null : (value - previous) / previous;
  return { value, comparison: { previous, change, unit: "relative" } };
}

function rateKpi(value: number | null, previous: number | null | undefined): AnalyticsKpi {
  if (previous === undefined) return { value, comparison: null };
  const change = value === null || previous === null ? null : value - previous;
  return { value, comparison: { previous, change, unit: "points" } };
}

function kpiValues(row: AggregateRow) {
  return {
    totalCalls: row.total_calls,
    answerRate: ratio(row.answered_forwarded_calls, row.forwarded_calls),
    goodLeads: row.good_leads,
    averageConnectedSeconds: row.average_connected_seconds,
  };
}

function webhookHealth(state: WorkspaceState, lastAccepted: Date | null): WebhookHealth {
  const lastAcceptedVoiceWebhookAt = lastAccepted?.toISOString() ?? null;
  if (state !== "Active") return { status: "Not applicable", lastAcceptedVoiceWebhookAt };
  return { status: lastAccepted ? "Healthy" : "Warning", lastAcceptedVoiceWebhookAt };
}

export async function withWorkspaceListStats(analytics: Analytics, result: WorkspaceListResult): Promise<WorkspaceListWithStats> {
  try {
    return { ...result, stats: await analytics.workspaceListStats(result.workspaces.map((workspace) => workspace.id)) };
  } catch (error) {
    // The list stays usable; its stat columns render as unavailable.
    console.error("Workspace list stats failed", error);
    return { ...result, stats: {} };
  }
}

// The Workspace condition a surface reads within: the actor's readable Workspaces, or a report job's Workspaces.
type ScopeSql = (values: unknown[]) => string;

function scopeConditions(scope: ScopeSql, values: unknown[], workspaceId: string | null, window: AnalyticsWindow | null, timeZone: string): string {
  const conditions = [scope(values)];
  if (workspaceId) {
    values.push(workspaceId);
    conditions.push(`c.workspace_id = $${values.length}`);
  }
  if (window) conditions.push(...filterConditions({ ...emptyCallFilters, startedFrom: window.from, startedTo: window.to }, values, { scoped: workspaceId !== null, timeZone }));
  return conditions.join(" and ");
}

// Form Submissions share the Workspace scope and calendar-date window of Calls, keyed on the day they were received.
function formConditions(scope: ScopeSql, values: unknown[], workspaceId: string | null, window: AnalyticsWindow | null, timeZone: string, goodLeadsOnly = true): string {
  const conditions = goodLeadsOnly ? [scope(values), formGoodLeadSql] : [scope(values)];
  if (workspaceId) {
    values.push(workspaceId);
    conditions.push(`fs.workspace_id = $${values.length}`);
  }
  if (window) {
    values.push(timeZone, window.from, window.to);
    conditions.push(`(fs.received_at at time zone $${values.length - 2})::date between $${values.length - 1}::date and $${values.length}::date`);
  }
  return conditions.join(" and ");
}

async function aggregate(database: Database, scope: ScopeSql, workspaceId: string | null, window: AnalyticsWindow | null, timeZone: string): Promise<AggregateRow> {
  const values: unknown[] = [];
  const where = scopeConditions(scope, values, workspaceId, window, timeZone);
  const formValues: unknown[] = [];
  const formWhere = formConditions(scope, formValues, workspaceId, window, timeZone);
  const [calls, forms] = await Promise.all([
    database.query<Omit<AggregateRow, "good_lead_forms">>(`select ${aggregateColumns} from ${callSource} where ${where}`, values),
    database.query<{ good_lead_forms: number }>(`select count(*)::int as good_lead_forms from ${formSubmissionSource} where ${formWhere}`, formValues),
  ]);
  const goodLeadForms = forms.rows[0]?.good_lead_forms ?? 0;
  return { ...calls.rows[0], good_leads: calls.rows[0].good_leads + goodLeadForms, good_lead_forms: goodLeadForms };
}

async function trend(database: Database, scope: ScopeSql, workspaceId: string | null, window: AnalyticsWindow | null, timeZone: string, interval: AnalyticsTrendInterval, today: string) {
  const values: unknown[] = [];
  const where = scopeConditions(scope, values, workspaceId, window, timeZone);
  values.push(timeZone);
  const rows = await database.query<{ day: string; total_calls: number; answered_calls: number; good_leads: number }>(
    `select to_char((c.started_at at time zone $${values.length})::date, 'YYYY-MM-DD') as day,
            count(*)::int as total_calls,
            count(*) filter (where ${answeredSql})::int as answered_calls,
            count(*) filter (where ${goodLeadSql})::int as good_leads
       from ${callSource}
      where ${where}
      group by 1
      order by 1`,
    values,
  );
  const formValues: unknown[] = [];
  const formWhere = formConditions(scope, formValues, workspaceId, window, timeZone, false);
  formValues.push(timeZone);
  const formRows = await database.query<{ day: string; good_leads: number; submissions: number }>(
    `select to_char((fs.received_at at time zone $${formValues.length})::date, 'YYYY-MM-DD') as day,
            count(*) filter (where ${formGoodLeadSql})::int as good_leads,
            count(*)::int as submissions
       from ${formSubmissionSource}
      where ${formWhere}
      group by 1
      order by 1`,
    formValues,
  );
  const firstDay = [rows.rows[0]?.day, formRows.rows[0]?.day].filter((day): day is string => Boolean(day)).sort()[0];
  const first = firstDay;
  const trendWindow = window ?? { from: first && first < today ? first : today, to: today };
  const points = analyticsTrendBuckets(interval, trendWindow).map((bucket): AnalyticsTrendPoint => ({ ...bucket, totalCalls: 0, answeredCalls: 0, goodLeads: 0, formSubmissions: 0 }));
  const byStart = new Map(points.map((point) => [analyticsBucketStart(interval, point.start), point]));
  for (const row of rows.rows) {
    const point = byStart.get(analyticsBucketStart(interval, row.day));
    if (!point) continue;
    point.totalCalls += row.total_calls;
    point.answeredCalls += row.answered_calls;
    point.goodLeads += row.good_leads;
  }
  for (const row of formRows.rows) {
    const point = byStart.get(analyticsBucketStart(interval, row.day));
    if (!point) continue;
    point.goodLeads += row.good_leads;
    point.formSubmissions += row.submissions;
  }
  return { window: trendWindow, points };
}

async function workspacePerformance(database: Database, scope: ScopeSql, window: AnalyticsWindow | null, timeZone: string): Promise<WorkspacePerformanceRow[] | null> {
  const readable: unknown[] = [];
  const listed = await database.query<{ id: string; name: string; tracking_number: string | null }>(
    `select w.id, w.name, na.phone_number as tracking_number
       from workspace w
       left join number_assignment na on na.workspace_id = w.id and na.organization_id = w.organization_id and na.ended_at is null
      where ${scope(readable)}`,
    readable,
  );
  if (listed.rows.length <= 1) return null;
  const values: unknown[] = [];
  const where = scopeConditions(scope, values, null, window, timeZone);
  const formValues: unknown[] = [];
  const formWhere = formConditions(scope, formValues, null, window, timeZone);
  const [aggregates, forms] = await Promise.all([
    database.query<Omit<AggregateRow, "good_lead_forms"> & { workspace_id: string }>(
      `select c.workspace_id, ${aggregateColumns} from ${callSource} where ${where} group by c.workspace_id`,
      values,
    ),
    database.query<{ workspace_id: string; good_lead_forms: number }>(
      `select fs.workspace_id, count(*)::int as good_lead_forms from ${formSubmissionSource} where ${formWhere} group by fs.workspace_id`,
      formValues,
    ),
  ]);
  const byWorkspace = new Map(aggregates.rows.map((row) => [row.workspace_id, row]));
  const formsByWorkspace = new Map(forms.rows.map((row) => [row.workspace_id, row.good_lead_forms]));
  return listed.rows
    .map((workspace): WorkspacePerformanceRow => {
      const row = byWorkspace.get(workspace.id);
      const totalCalls = row?.total_calls ?? 0;
      const goodLeads = (row?.good_leads ?? 0) + (formsByWorkspace.get(workspace.id) ?? 0);
      return {
        workspace: { id: workspace.id, name: workspace.name },
        trackingNumber: workspace.tracking_number,
        totalCalls,
        answerRate: row ? ratio(row.answered_forwarded_calls, row.forwarded_calls) : null,
        goodLeads,
        leadRate: ratio(goodLeads, totalCalls),
      };
    })
    .sort((a, b) => b.totalCalls - a.totalCalls || a.workspace.name.localeCompare(b.workspace.name) || a.workspace.id.localeCompare(b.workspace.id));
}

function summaryKpis(current: AggregateRow, previous: AggregateRow | null): AnalyticsKpis {
  const values = kpiValues(current);
  const prior = previous ? kpiValues(previous) : undefined;
  return {
    totalCalls: kpi(values.totalCalls, prior?.totalCalls),
    answerRate: rateKpi(values.answerRate, prior?.answerRate),
    goodLeads: kpi(values.goodLeads, prior?.goodLeads),
    averageConnectedSeconds: kpi(values.averageConnectedSeconds, prior?.averageConnectedSeconds),
  };
}

export function createAnalytics(database: Database, actor: Actor, options: { now?: () => Date } = {}): Analytics {
  const workspaces = createReadableWorkspaces(database, actor);
  const now = options.now ?? (() => new Date());
  const readableScope: ScopeSql = (values) => readableWorkspaceSql(actor, values);

  async function workspaceListStats(workspaceIds: string[]): Promise<Record<string, WorkspaceListStats>> {
    if (workspaceIds.length === 0) return {};
    const values: unknown[] = [];
    const readable = readableWorkspaceSql(actor, values);
    values.push(workspaceIds, now().toISOString(), recentWindowDays - 1);
    const [ids, at, daysBack] = [`$${values.length - 2}`, `$${values.length - 1}::timestamptz`, `$${values.length}::int`];
    const localToday = `(${at} at time zone w.reporting_timezone)::date`;
    const recent = `c.started_at >= (${localToday} - ${daysBack})::timestamp at time zone w.reporting_timezone and c.started_at < (${localToday} + 1)::timestamp at time zone w.reporting_timezone`;
    const [health, calls, siteHealthByWorkspace, formLeads] = await Promise.all([
      database.query<{ id: string; state: WorkspaceState; last_accepted_voice_at: Date | null }>(
        `select w.id, w.state,
                (select max(pe.received_at)
                   from number_assignment na
                   join provider_event pe on pe.number_assignment_id = na.id and pe.organization_id = na.organization_id
                  where na.workspace_id = w.id and na.organization_id = w.organization_id and na.ended_at is null
                    and pe.kind = 'voice' and pe.disposition = 'accepted') as last_accepted_voice_at
           from workspace w
          where ${readable} and w.id = any(${ids}::text[])`,
        values.slice(0, values.length - 2),
      ),
      database.query<{ workspace_id: string; calls: number; good_leads: number; last_call_at: Date | null; last_successful_at: Date | null }>(
        `select c.workspace_id,
                count(*) filter (where ${recent})::int as calls,
                count(*) filter (where ${recent} and ${goodLeadSql})::int as good_leads,
                max(c.started_at) as last_call_at,
                max(c.started_at) filter (where c.outcome is distinct from 'Failed') as last_successful_at
           from ${callSource}
          where ${readable} and c.workspace_id = any(${ids}::text[])
          group by c.workspace_id`,
        values,
      ),
      siteHealthForWorkspaces(database, actor.organizationId, workspaceIds),
      database.query<{ workspace_id: string; good_leads: number }>(
        `select fs.workspace_id, count(*)::int as good_leads
           from ${formSubmissionSource}
          where ${readable} and fs.workspace_id = any(${ids}::text[]) and ${formGoodLeadSql}
            and fs.received_at >= (${localToday} - ${daysBack})::timestamp at time zone w.reporting_timezone and fs.received_at < (${localToday} + 1)::timestamp at time zone w.reporting_timezone
          group by fs.workspace_id`,
        values,
      ),
    ]);
    const callsByWorkspace = new Map(calls.rows.map((row) => [row.workspace_id, row]));
    const formsByWorkspace = new Map(formLeads.rows.map((row) => [row.workspace_id, row.good_leads]));
    return Object.fromEntries(health.rows.map((row) => {
      const stats = callsByWorkspace.get(row.id);
      const integrationHealth = webhookHealth(row.state, row.last_accepted_voice_at);
      const siteHealth = siteHealthByWorkspace[row.id] ?? null;
      return [row.id, {
        callsLast30Days: stats?.calls ?? 0,
        goodLeadsLast30Days: (stats?.good_leads ?? 0) + (formsByWorkspace.get(row.id) ?? 0),
        lastCallAt: stats?.last_call_at?.toISOString() ?? null,
        lastSuccessfulInboundCallAt: stats?.last_successful_at?.toISOString() ?? null,
        integrationHealth,
        siteHealth,
        attention: describeWorkspaceAttention(integrationHealth, siteHealth),
      }];
    }));
  }

  return {
    async summary(query) {
      const workspace = query.workspaceId === undefined ? null : await workspaces.find(query.workspaceId);
      if (query.workspaceId !== undefined && !workspace) return null;
      const workspaceId = workspace?.id ?? null;
      const timeZone = workspace?.reportingTimezone ?? actor.timezone;
      const today = calendarDateInTimeZone(now(), timeZone);
      const window = analyticsWindow(query.range, today);
      const previousWindow = previousAnalyticsWindow(window);
      const interval = analyticsTrendInterval(query.range);
      const [current, previous, trendResult, performance] = await Promise.all([
        aggregate(database, readableScope, workspaceId, window, timeZone),
        previousWindow ? aggregate(database, readableScope, workspaceId, previousWindow, timeZone) : null,
        trend(database, readableScope, workspaceId, window, timeZone, interval, today),
        workspace ? null : workspacePerformance(database, readableScope, window, timeZone),
      ]);
      return {
        timeZone,
        workspace: workspace ? { id: workspace.id, name: workspace.name } : null,
        window: trendResult.window,
        previousWindow,
        kpis: summaryKpis(current, previous),
        goodLeadForms: current.good_lead_forms,
        trend: { interval, points: trendResult.points },
        workspacePerformance: performance,
      };
    },
    async activity(query) {
      const workspace = query.workspaceId === undefined ? null : await workspaces.find(query.workspaceId);
      if (query.workspaceId !== undefined && !workspace) return null;
      const workspaceId = workspace?.id ?? null;
      const timeZone = workspace?.reportingTimezone ?? actor.timezone;
      const window = { from: query.from, to: query.to };
      const callValues: unknown[] = [];
      const callWhere = scopeConditions(readableScope, callValues, workspaceId, window, timeZone);
      const formValues: unknown[] = [];
      const formWhere = formConditions(readableScope, formValues, workspaceId, window, timeZone, false);
      const [calls, forms] = await Promise.all([
        database.query<{ id: string; workspace_id: string; workspace_name: string; started_at: Date; caller_number: string | null; outcome: OutcomeKind | null; classification: LeadClassification | null }>(
          `select c.id, c.workspace_id, w.name as workspace_name, c.started_at, c.caller_number, c.outcome, ${effectiveClassificationSql} as classification
             from ${callSource}
            where ${callWhere}
            order by c.started_at desc, c.id desc
            limit ${activityLimit}`,
          callValues,
        ),
        database.query<{ id: string; workspace_id: string; workspace_name: string; received_at: Date; name: string; hostname: string; page: string | null; classification: LeadClassification | null }>(
          `select fs.id, fs.workspace_id, w.name as workspace_name, fs.received_at, fs.name, s.primary_hostname as hostname, fs.page, ${formClassificationSql} as classification
             from ${formSubmissionSource} join site s on s.id = fs.site_id and s.organization_id = fs.organization_id
            where ${formWhere}
            order by fs.received_at desc, fs.id desc
            limit ${activityLimit}`,
          formValues,
        ),
      ]);
      const entries: AnalyticsActivityEntry[] = [
        ...calls.rows.map((row): AnalyticsActivityEntry => ({
          kind: "Call",
          id: row.id,
          workspace: { id: row.workspace_id, name: row.workspace_name },
          at: row.started_at.toISOString(),
          callerNumber: row.caller_number,
          outcome: row.outcome,
          classification: row.classification,
        })),
        ...forms.rows.map((row): AnalyticsActivityEntry => ({
          kind: "Form",
          id: row.id,
          workspace: { id: row.workspace_id, name: row.workspace_name },
          at: row.received_at.toISOString(),
          name: row.name,
          hostname: row.hostname,
          page: row.page,
          classification: row.classification,
        })),
      ];
      entries.sort((a, b) => (a.at === b.at ? 0 : a.at < b.at ? 1 : -1));
      return { timeZone, entries: entries.slice(0, activityLimit) };
    },
    workspaceListStats,
    async routingHealth(workspaceId) {
      const stats = (await workspaceListStats([workspaceId]))[workspaceId];
      return stats ? { lastSuccessfulInboundCallAt: stats.lastSuccessfulInboundCallAt, webhook: stats.integrationHealth } : null;
    },
  };
}

export interface ReportAnalyticsScope {
  organizationId: string;
  workspaceIds: string[];
  timeZone: string;
  window: AnalyticsWindow | null;
}

export interface ReportAnalyticsSummary {
  timeZone: string;
  window: AnalyticsWindow;
  previousWindow: AnalyticsWindow | null;
  kpis: AnalyticsKpis & { leadRate: AnalyticsKpi };
  trend: { interval: AnalyticsTrendInterval; points: AnalyticsTrendPoint[] };
  outcomes: { outcome: OutcomeKind | "In Progress"; calls: number }[];
  classifications: { classification: LeadClassification; reviewed: number; assessed: number }[];
  unclassifiedCalls: number;
  notableGoodLeads: NotableGoodLead[];
  workspacePerformance: WorkspacePerformanceRow[] | null;
}

export interface NotableGoodLead {
  callId: string;
  workspace: { id: string; name: string };
  startedAt: string;
  callerNumber: string | null;
  outcome: OutcomeKind | null;
  connectedSeconds: number | null;
  leadScore: number | null;
  source: "review" | "assessment";
  summary: string | null;
}

function reportScopeSql(scope: ReportAnalyticsScope): ScopeSql {
  return (values) => {
    values.push(scope.organizationId, scope.workspaceIds);
    return `w.organization_id = $${values.length - 1} and w.id = any($${values.length}::text[])`;
  };
}

async function distributions(database: Database, scope: ScopeSql, window: AnalyticsWindow | null, timeZone: string) {
  const values: unknown[] = [];
  const where = scopeConditions(scope, values, null, window, timeZone);
  const rows = (await database.query<{ outcome: OutcomeKind | null; classification: LeadClassification | null; reviewed: boolean; calls: number }>(
    `select c.outcome, ${effectiveClassificationSql} as classification, lr.classification is not null as reviewed, count(*)::int as calls
       from ${callSource}
      where ${where}
      group by 1, 2, 3`,
    values,
  )).rows;
  const sum = (match: (row: (typeof rows)[number]) => boolean) => rows.filter(match).reduce((total, row) => total + row.calls, 0);
  return {
    outcomes: [...outcomeKinds, "In Progress" as const].map((outcome) => ({ outcome, calls: sum((row) => (row.outcome ?? "In Progress") === outcome) })),
    classifications: leadClassifications.map((classification) => ({
      classification,
      reviewed: sum((row) => row.classification === classification && row.reviewed),
      assessed: sum((row) => row.classification === classification && !row.reviewed),
    })),
    unclassifiedCalls: sum((row) => row.classification === null),
  };
}

async function notableGoodLeads(database: Database, scope: ScopeSql, window: AnalyticsWindow | null, timeZone: string, limit: number): Promise<NotableGoodLead[]> {
  const values: unknown[] = [];
  const where = scopeConditions(scope, values, null, window, timeZone);
  values.push(limit);
  const rows = (await database.query<{ id: string; workspace_id: string; workspace_name: string; started_at: Date; caller_number: string | null; outcome: OutcomeKind | null; connected_seconds: number | null; lead_score: number | null; reviewed: boolean; summary: string | null }>(
    `select c.id, c.workspace_id, w.name as workspace_name, c.started_at, c.caller_number, c.outcome, ${connectedSecondsSql} as connected_seconds,
            la.score as lead_score, lr.classification is not null as reviewed, la.summary
       from ${callSource}
      where ${where} and ${goodLeadSql}
      order by la.score desc nulls last, c.started_at desc, c.id
      limit $${values.length}`,
    values,
  )).rows;
  return rows.map((row) => ({
    callId: row.id,
    workspace: { id: row.workspace_id, name: row.workspace_name },
    startedAt: row.started_at.toISOString(),
    callerNumber: row.caller_number,
    outcome: row.outcome,
    connectedSeconds: row.connected_seconds,
    leadScore: row.lead_score,
    source: row.reviewed ? "review" : "assessment",
    summary: row.summary,
  }));
}

export async function reportAnalyticsSummary(database: Database, scope: ReportAnalyticsScope, options: { now: Date; notableGoodLeadLimit: number }): Promise<ReportAnalyticsSummary> {
  const sql = reportScopeSql(scope);
  const { window, timeZone } = scope;
  const previousWindow = previousAnalyticsWindow(window);
  const interval = analyticsTrendInterval(window ? { kind: "custom", ...window } : { kind: "all" });
  const [current, previous, trendResult, distribution, notable, performance] = await Promise.all([
    aggregate(database, sql, null, window, timeZone),
    previousWindow ? aggregate(database, sql, null, previousWindow, timeZone) : null,
    trend(database, sql, null, window, timeZone, interval, calendarDateInTimeZone(options.now, timeZone)),
    distributions(database, sql, window, timeZone),
    notableGoodLeads(database, sql, window, timeZone, options.notableGoodLeadLimit),
    workspacePerformance(database, sql, window, timeZone),
  ]);
  const values = kpiValues(current);
  const prior = previous ? kpiValues(previous) : undefined;
  return {
    timeZone,
    window: trendResult.window,
    previousWindow,
    kpis: { ...summaryKpis(current, previous), leadRate: rateKpi(ratio(values.goodLeads, values.totalCalls), prior && ratio(prior.goodLeads, prior.totalCalls)) },
    trend: { interval, points: trendResult.points },
    ...distribution,
    notableGoodLeads: notable,
    workspacePerformance: performance,
  };
}
