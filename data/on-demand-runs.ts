/**
 * -------------------------------------------------------------------------
 * @file   on-demand-runs.ts
 * @brief  Starts the Site sync and rank check when an Operator asks.
 *
 * @description
 *  Triggers the `site-sync-request` task for one Organization when an
 *  Operator presses Sync on Integrations, and the `rank-check-request`
 *  task for one Site when an Operator presses Check Rankings, through the
 *  Trigger.dev REST API.
 *
 * @remarks
 *  The scheduled Site sync and rank check run weekly to keep the database
 *  asleep, so these runs fill the gap on demand. The idempotency key is
 *  scoped to the minute so a double press starts one run.
 *
 * @see
 *  data/recording-processing.ts
 *  trigger/site-sync.ts
 *  trigger/rank-check.ts
 *
 * @author Jaedon Spurlock
 * -------------------------------------------------------------------------
 */
import { triggerTaskRun, type TriggerTaskRequestOptions } from "@/data/recording-processing";

export const siteSyncRequestTaskId = "site-sync-request";

export const rankCheckRequestTaskId = "rank-check-request";

export interface OnDemandRuns {
  requestSiteSync(organizationId: string, now: Date): Promise<void>;
  requestRankCheck(siteId: string, now: Date): Promise<void>;
}

function minute(now: Date): string {
  return now.toISOString().slice(0, 16);
}

export function createTriggerOnDemandRuns(options: TriggerTaskRequestOptions): OnDemandRuns {
  return {
    async requestSiteSync(organizationId, now) {
      await triggerTaskRun(options, siteSyncRequestTaskId, { organizationId }, `site-sync:${organizationId}:${minute(now)}`);
    },
    async requestRankCheck(siteId, now) {
      await triggerTaskRun(options, rankCheckRequestTaskId, { siteId }, `rank-check:${siteId}:${minute(now)}`);
    },
  };
}
