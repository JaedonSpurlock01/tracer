/**
 * -------------------------------------------------------------------------
 * @file   recording-recovery.ts
 * @brief  Schedules the Recording recovery sweep with Trigger.dev.
 *
 * @description
 *  Once a day, re-requests processing for Recordings whose transfer or
 *  Twilio cleanup stalled, and waveform generation, transcription, or the
 *  Lead Assessment for transferred Recordings whose stage stalled, and
 *  backfills MP3 derivation for Stored Recordings without an MP3.
 *
 * @remarks
 *  Registration stays thin so the sweep is tested as an ordinary function.
 *  It triggers through the same REST port as the Worker so the
 *  Recording-derived idempotency key matches the original request; the SDK
 *  would scope a raw key to this run instead.
 *  Runs at 08:29 UTC, the one minute every scheduled task shares, so they
 *  start the database once between them.
 *
 * @see
 *  data/recording-recovery.ts
 *  https://trigger.dev/docs/tasks/scheduled
 *
 * @author Jaedon Spurlock
 * -------------------------------------------------------------------------
 */
import { schedules } from "@trigger.dev/sdk";

import { createTriggerRecordingProcessing, recordingLeadAssessmentTaskId, recordingMp3TaskId, recordingTranscriptionTaskId, recordingWaveformTaskId } from "@/data/recording-processing";
import { sweepStuckRecordings } from "@/data/recording-recovery";
import { requiredEnvironment, taskDatabase } from "@/trigger/environment";

export const recordingRecovery = schedules.task({
  id: "recording-recovery-sweep",
  cron: "29 8 * * *",
  run: async (payload) => {
    const database = taskDatabase();
    try {
      return await sweepStuckRecordings(
        {
          database,
          recordingProcessing: createTriggerRecordingProcessing({
            secretKey: requiredEnvironment("TRIGGER_SECRET_KEY"),
            baseUrl: process.env.TRIGGER_API_URL,
          }),
          recordingWaveform: createTriggerRecordingProcessing({
            secretKey: requiredEnvironment("TRIGGER_SECRET_KEY"),
            baseUrl: process.env.TRIGGER_API_URL,
            taskId: recordingWaveformTaskId,
          }),
          recordingTranscription: createTriggerRecordingProcessing({
            secretKey: requiredEnvironment("TRIGGER_SECRET_KEY"),
            baseUrl: process.env.TRIGGER_API_URL,
            taskId: recordingTranscriptionTaskId,
          }),
          recordingLeadAssessment: createTriggerRecordingProcessing({
            secretKey: requiredEnvironment("TRIGGER_SECRET_KEY"),
            baseUrl: process.env.TRIGGER_API_URL,
            taskId: recordingLeadAssessmentTaskId,
          }),
          recordingMp3: createTriggerRecordingProcessing({
            secretKey: requiredEnvironment("TRIGGER_SECRET_KEY"),
            baseUrl: process.env.TRIGGER_API_URL,
            taskId: recordingMp3TaskId,
          }),
        },
        payload.timestamp,
      );
    } finally {
      await database.close();
    }
  },
});
