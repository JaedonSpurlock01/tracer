/**
 * -------------------------------------------------------------------------
 * @file   site-sync.ts
 * @brief  Schedules the weekly Site sync with Trigger.dev.
 *
 * @description
 *  Every Monday at 08:29 UTC, and for one Organization when an Operator
 *  presses Sync on Integrations, discovers the Sites of every connected
 *  Cloudflare account, records their deployments and per-day traffic,
 *  captures a preview when the live deployment changed or the newest
 *  preview is older than a day, writes the list of Sites the hourly
 *  uptime checks read, and returns how many Sites were seen, synced, and
 *  failed.
 *
 * @remarks
 *  Registration stays thin so the sync is tested as an ordinary function.
 *  Weekly at the minute every scheduled task shares keeps the database
 *  asleep; the traffic window fills every day since the last run. Previews
 *  and the uptime list go to R2 through the same bucket-scoped token as
 *  the Recording workflows, and the Cloudflare token is decrypted with the
 *  same credential master key as Twilio, so no new secret is needed.
 *
 * @see
 *  data/site-sync.ts
 *  trigger/media-retention.ts
 *  https://trigger.dev/docs/tasks/scheduled
 *
 * @author Jaedon Spurlock
 * -------------------------------------------------------------------------
 */
import { schedules, task } from "@trigger.dev/sdk";

import { createCloudflareClient } from "@/data/cloudflare-client";
import { createR2RecordingObjects } from "@/data/r2-objects";
import { sitePreviewObjectsFromArtifacts } from "@/data/site-preview";
import { siteSyncRequestTaskId } from "@/data/on-demand-runs";
import { syncSites } from "@/data/site-sync";
import { uptimeObjectsFromArtifacts } from "@/data/site-uptime";
import { requiredEnvironment, taskDatabase } from "@/trigger/environment";

async function runSiteSync(now: Date, organizationId?: string) {
  const database = taskDatabase();
  const objects = createR2RecordingObjects({
    accountId: requiredEnvironment("R2_ACCOUNT_ID"),
    accessKeyId: requiredEnvironment("R2_ACCESS_KEY_ID"),
    secretAccessKey: requiredEnvironment("R2_SECRET_ACCESS_KEY"),
    bucket: requiredEnvironment("R2_BUCKET"),
  });
  try {
    return await syncSites({
      database,
      cloudflare: createCloudflareClient(),
      objects: sitePreviewObjectsFromArtifacts(objects),
      uptime: uptimeObjectsFromArtifacts(objects),
      masterKey: requiredEnvironment("TWILIO_CREDENTIAL_MASTER_KEY"),
      now,
      organizationId,
    });
  } finally {
    await database.close();
  }
}

export const siteSync = schedules.task({
  id: "site-sync",
  cron: "29 8 * * 1",
  run: async (payload) => runSiteSync(payload.timestamp),
});

export const siteSyncRequest = task({
  id: siteSyncRequestTaskId,
  run: async (payload: { organizationId: string }) => runSiteSync(new Date(), payload.organizationId),
});
