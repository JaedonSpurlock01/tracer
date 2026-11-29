/**
 * -------------------------------------------------------------------------
 * @file   site-uptime.ts
 * @brief  Schedules the hourly Site uptime checks with Trigger.dev.
 *
 * @description
 *  Every hour at minute 29, checks every Site the last Site sync listed
 *  and writes to PostgreSQL only a Site's first check, a failure, or a
 *  recovery, plus, in the 08:29 UTC run, each finished day's totals.
 *
 * @remarks
 *  Registration stays thin so the checks are tested as an ordinary
 *  function. The database connection is opened only when there is a row
 *  to write, so an hour where every Site answers leaves the Neon compute
 *  asleep. Minute 29 lines the 08:29 run up with the minute every other
 *  scheduled task shares, and the 1-minute window overrides Trigger.dev's
 *  default 60-minute window for hourly schedules so that run still starts
 *  while the compute is awake. The list and the last results live in the
 *  Recordings bucket through the same bucket-scoped R2 token as the Site
 *  sync.
 *
 * @see
 *  data/site-uptime.ts
 *  trigger/site-sync.ts
 *  https://trigger.dev/docs/tasks/scheduled
 *
 * @author Jaedon Spurlock
 * -------------------------------------------------------------------------
 */
import { schedules } from "@trigger.dev/sdk";

import type { Database } from "@/data/database";
import { createR2RecordingObjects } from "@/data/r2-objects";
import { checkSiteUptime, uptimeObjectsFromArtifacts } from "@/data/site-uptime";
import { requiredEnvironment, taskDatabase } from "@/trigger/environment";

export const siteUptime = schedules.task({
  id: "site-uptime",
  cron: { pattern: "29 * * * *", window: "1m" },
  run: async (payload) => {
    let database: Database | undefined;
    try {
      return await checkSiteUptime({
        objects: uptimeObjectsFromArtifacts(createR2RecordingObjects({
          accountId: requiredEnvironment("R2_ACCOUNT_ID"),
          accessKeyId: requiredEnvironment("R2_ACCESS_KEY_ID"),
          secretAccessKey: requiredEnvironment("R2_SECRET_ACCESS_KEY"),
          bucket: requiredEnvironment("R2_BUCKET"),
        })),
        now: payload.timestamp,
        openDatabase: () => (database ??= taskDatabase()),
      });
    } finally {
      await database?.close();
    }
  },
});
