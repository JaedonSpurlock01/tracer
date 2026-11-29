/**
 * -------------------------------------------------------------------------
 * @file   rank-check.ts
 * @brief  Schedules the weekly Keyword rank check with Trigger.dev.
 *
 * @description
 *  Every Monday at 08:29 UTC, looks up each live Keyword of every linked
 *  Site with a Service Area on DataForSEO, stores the position and top
 *  results, and returns how many Sites and Keywords were seen and how
 *  many lookups succeeded or failed. The `rank-check-request` task does
 *  the same for one Site when an Operator presses Check Rankings.
 *
 * @remarks
 *  Registration stays thin so the check is tested as an ordinary
 *  function. Weekly at the minute every scheduled task shares keeps the
 *  database asleep and cuts DataForSEO lookups to a seventh. The DataForSEO
 *  password is decrypted with the same credential master key as Twilio
 *  and Cloudflare, so no new secret is needed.
 *
 * @see
 *  data/rank-check.ts
 *  trigger/site-sync.ts
 *  https://trigger.dev/docs/tasks/scheduled
 *
 * @author Jaedon Spurlock
 * -------------------------------------------------------------------------
 */
import { schedules, task } from "@trigger.dev/sdk";

import { createDataForSeoClient } from "@/data/dataforseo-client";
import { rankCheckRequestTaskId } from "@/data/on-demand-runs";
import { checkRankings } from "@/data/rank-check";
import { requiredEnvironment, taskDatabase } from "@/trigger/environment";

async function runRankCheck(now: Date, siteId?: string) {
  const database = taskDatabase();
  try {
    return await checkRankings({
      database,
      dataforseo: createDataForSeoClient(),
      masterKey: requiredEnvironment("TWILIO_CREDENTIAL_MASTER_KEY"),
      now,
      siteId,
    });
  } finally {
    await database.close();
  }
}

export const rankCheck = schedules.task({
  id: "rank-check",
  cron: "29 8 * * 1",
  run: async (payload) => runRankCheck(payload.timestamp),
});

export const rankCheckRequest = task({
  id: rankCheckRequestTaskId,
  run: async (payload: { siteId: string }) => runRankCheck(new Date(), payload.siteId),
});
