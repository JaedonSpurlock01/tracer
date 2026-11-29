/**
 * -------------------------------------------------------------------------
 * @file   report-lifecycle.ts
 * @brief  Schedules the report job lifecycle sweep with Trigger.dev.
 *
 * @description
 *  Once a day, records report and Calls export jobs stuck Queued or
 *  Generating for over 6 hours Failed, deletes the R2 objects of
 *  artifacts a Purge Media expired early, and deletes up to 100 jobs whose
 *  90-day metadata retention has ended, with their artifacts and any R2
 *  objects the lifecycle rule left behind.
 *
 * @remarks
 *  Registration stays thin so the sweep is tested as an ordinary function.
 *  Report generation records its own failure through its failure hook, so
 *  this sweep only catches a run that never started; a daily cadence marks
 *  such a job Failed within a day of its request.
 *  Runs at 08:29 UTC, the one minute every scheduled task shares, so they
 *  start the database once between them. It uses the same bucket-scoped
 *  R2 token as report generation, whose Object Write permission covers
 *  deletes.
 *
 * @see
 *  data/report-lifecycle.ts
 *  trigger/recording-recovery.ts
 *  https://trigger.dev/docs/tasks/scheduled
 *
 * @author Jaedon Spurlock
 * -------------------------------------------------------------------------
 */
import { schedules } from "@trigger.dev/sdk";

import { createR2RecordingObjects } from "@/data/r2-objects";
import { sweepReportJobs } from "@/data/report-lifecycle";
import { requiredEnvironment, taskDatabase } from "@/trigger/environment";

export const reportLifecycle = schedules.task({
  id: "report-lifecycle-sweep",
  cron: "29 8 * * *",
  run: async (payload) => {
    const database = taskDatabase();
    try {
      return await sweepReportJobs(
        {
          database,
          objects: createR2RecordingObjects({
            accountId: requiredEnvironment("R2_ACCOUNT_ID"),
            accessKeyId: requiredEnvironment("R2_ACCESS_KEY_ID"),
            secretAccessKey: requiredEnvironment("R2_SECRET_ACCESS_KEY"),
            bucket: requiredEnvironment("R2_BUCKET"),
          }),
        },
        payload.timestamp,
      );
    } finally {
      await database.close();
    }
  },
});
