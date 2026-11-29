/**
 * -------------------------------------------------------------------------
 * @file   schema.ts
 * @brief  Defines Tracer's PostgreSQL schema.
 *
 * @description
 *  Declares application and Better Auth tables shared by migrations and
 *  repository queries.
 *
 * @remarks
 *  The existing singular Organization table is shared with Better Auth.
 *
 * @see
 *  CONTEXT.md
 *
 * @author Jaedon Spurlock
 * -------------------------------------------------------------------------
 */
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  doublePrecision,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const organizations = pgTable(
  "organization",
  {
    id: text().primaryKey(),
    name: text().notNull(),
    slug: text().notNull().unique(),
    logo: text(),
    metadata: text(),
    formsKeyHash: text("forms_key_hash"),
    formsKeyCreatedAt: timestamp("forms_key_created_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [uniqueIndex("organization_slug_idx").on(table.slug), uniqueIndex("organization_forms_key_hash_idx").on(table.formsKeyHash)],
);

export const users = pgTable(
  "user",
  {
    id: text().primaryKey(),
    name: text().notNull(),
    email: text().notNull().unique(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text(),
    state: text().notNull().default("Provisioned"),
    timezone: text().notNull().default("UTC"),
    lastSignInAt: timestamp("last_sign_in_at", { withTimezone: true }),
    provisionedByUserId: text("provisioned_by_user_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    check("user_state_check", sql`${table.state} in ('Provisioned', 'Active', 'Disabled')`),
    index("user_email_idx").on(table.email),
    foreignKey({
      columns: [table.provisionedByUserId],
      foreignColumns: [table.id],
      name: "user_provisioned_by_user_id_fk",
    }).onDelete("set null"),
  ],
);

export const sessions = pgTable(
  "session",
  {
    id: text().primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text().notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    activeOrganizationId: text("active_organization_id").references(() => organizations.id, { onDelete: "set null" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_user_id_idx").on(table.userId)],
);

export const accounts = pgTable(
  "account",
  {
    id: text().primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text(),
    password: text(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("account_user_id_idx").on(table.userId),
    uniqueIndex("account_provider_account_idx").on(table.providerId, table.accountId),
  ],
);

export const verifications = pgTable(
  "verification",
  {
    id: text().primaryKey(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

export const members = pgTable(
  "member",
  {
    id: text().primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text().notNull().default("member"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("member_organization_id_idx").on(table.organizationId),
    index("member_user_id_idx").on(table.userId),
    uniqueIndex("member_organization_user_idx").on(table.organizationId, table.userId),
  ],
);

export const invitations = pgTable(
  "invitation",
  {
    id: text().primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    email: text().notNull(),
    inviterId: text("inviter_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text().notNull().default("member"),
    status: text().notNull().default("pending"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("invitation_organization_id_idx").on(table.organizationId),
    index("invitation_email_idx").on(table.email),
  ],
);

export const twilioConnections = pgTable(
  "twilio_connection",
  {
    id: text().primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" })
      .unique(),
    accountSid: text("account_sid").notNull(),
    apiKeySid: text("api_key_sid").notNull(),
    apiKeySecretCiphertext: text("api_key_secret_ciphertext").notNull(),
    authTokenCiphertext: text("auth_token_ciphertext"),
    masterKeyFingerprint: text("master_key_fingerprint"),
    accountFriendlyName: text("account_friendly_name"),
    connectedByUserId: text("connected_by_user_id").references(() => users.id, { onDelete: "set null" }),
    connectedAt: timestamp("connected_at", { withTimezone: true }).notNull(),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
    lastFailureAt: timestamp("last_failure_at", { withTimezone: true }),
    lastFailureDetail: text("last_failure_detail"),
    numbersSyncedAt: timestamp("numbers_synced_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("twilio_connection_organization_id_idx").on(table.organizationId)],
);

export const twilioNumbers = pgTable(
  "twilio_number",
  {
    id: text().primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    twilioSid: text("twilio_sid").notNull(),
    phoneNumber: text("phone_number").notNull(),
    friendlyName: text("friendly_name").notNull(),
    voiceCapable: boolean("voice_capable").notNull(),
    voiceUrl: text("voice_url"),
    voiceMethod: text("voice_method"),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull(),
    releasedAt: timestamp("released_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("twilio_number_organization_sid_idx").on(table.organizationId, table.twilioSid),
    uniqueIndex("twilio_number_active_phone_idx").on(table.organizationId, table.phoneNumber).where(sql`${table.releasedAt} is null`),
    index("twilio_number_organization_id_idx").on(table.organizationId),
  ],
);

export const workspaces = pgTable(
  "workspace",
  {
    id: text().primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text().notNull(),
    reportingTimezone: text("reporting_timezone").notNull(),
    state: text().notNull().default("Setup Required"),
    destinationNumber: text("destination_number"),
    recordingEnabled: boolean("recording_enabled").notNull().default(false),
    analysisEnabled: boolean("analysis_enabled").notNull().default(false),
    spamGateEnabled: boolean("spam_gate_enabled").notNull().default(false),
    whisperEnabled: boolean("whisper_enabled").notNull().default(false),
    whisperMessage: text("whisper_message"),
    formForwardTo: text("form_forward_to").array().notNull().default(sql`'{}'::text[]`),
    createdByUserId: text("created_by_user_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
  },
  (table) => [
    check("workspace_state_check", sql`${table.state} in ('Setup Required', 'Active', 'Archived')`),
    check("workspace_analysis_requires_recording_check", sql`not ${table.analysisEnabled} or ${table.recordingEnabled}`),
    foreignKey({
      columns: [table.createdByUserId],
      foreignColumns: [users.id],
      name: "workspace_created_by_user_id_fk",
    }).onDelete("set null"),
    uniqueIndex("workspace_organization_name_idx").on(table.organizationId, sql`lower(${table.name})`),
    index("workspace_organization_id_idx").on(table.organizationId),
  ],
);

export const numberAssignments = pgTable(
  "number_assignment",
  {
    id: text().primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    twilioNumberId: text("twilio_number_id")
      .notNull()
      .references(() => twilioNumbers.id, { onDelete: "restrict" }),
    phoneNumber: text("phone_number").notNull(),
    priorVoiceUrl: text("prior_voice_url"),
    priorVoiceMethod: text("prior_voice_method"),
    priorVoiceFallbackUrl: text("prior_voice_fallback_url"),
    priorVoiceFallbackMethod: text("prior_voice_fallback_method"),
    priorStatusCallbackUrl: text("prior_status_callback_url"),
    priorStatusCallbackMethod: text("prior_status_callback_method"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    endedReason: text("ended_reason"),
    voiceRestoreSkippedAt: timestamp("voice_restore_skipped_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    check("number_assignment_ended_reason_check", sql`${table.endedReason} is null or ${table.endedReason} in ('archived', 'replaced', 'detached', 'disconnected', 'activation_failed')`),
    uniqueIndex("number_assignment_active_number_idx").on(table.twilioNumberId).where(sql`${table.endedAt} is null`),
    uniqueIndex("number_assignment_active_workspace_idx").on(table.workspaceId).where(sql`${table.endedAt} is null`),
    index("number_assignment_organization_id_idx").on(table.organizationId),
    index("number_assignment_workspace_id_idx").on(table.workspaceId),
  ],
);

export const callFlowDrafts = pgTable(
  "call_flow_draft",
  {
    id: text().primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    workspaceId: text("workspace_id")
      .notNull()
      .unique()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    graph: jsonb().notNull(),
    basedOnVersion: integer("based_on_version"),
    updatedByUserId: text("updated_by_user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("call_flow_draft_organization_id_idx").on(table.organizationId)],
);

export const flowVersions = pgTable(
  "flow_version",
  {
    id: text().primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    version: integer().notNull(),
    graph: jsonb().notNull(),
    publishedByUserId: text("published_by_user_id").references(() => users.id, { onDelete: "set null" }),
    publishedAt: timestamp("published_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("flow_version_workspace_version_idx").on(table.workspaceId, table.version),
    index("flow_version_organization_id_idx").on(table.organizationId),
    index("flow_version_workspace_id_idx").on(table.workspaceId),
  ],
);

export const accessGrants = pgTable(
  "access_grant",
  {
    id: text().primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    grantedByUserId: text("granted_by_user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("access_grant_user_workspace_idx").on(table.userId, table.workspaceId),
    index("access_grant_organization_id_idx").on(table.organizationId),
    index("access_grant_workspace_id_idx").on(table.workspaceId),
  ],
);

export const calls = pgTable(
  "call",
  {
    id: text().primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    numberAssignmentId: text("number_assignment_id")
      .notNull()
      .references(() => numberAssignments.id, { onDelete: "restrict" }),
    flowVersionId: text("flow_version_id")
      .notNull()
      .references(() => flowVersions.id, { onDelete: "restrict" }),
    twilioCallSid: text("twilio_call_sid").notNull(),
    trackingNumber: text("tracking_number").notNull(),
    callerNumber: text("caller_number"),
    state: text().notNull().default("In Progress"),
    outcome: text(),
    outcomeReason: text("outcome_reason"),
    pendingOutcome: text("pending_outcome"),
    pendingOutcomeReason: text("pending_outcome_reason"),
    forwardNodeId: text("forward_node_id"),
    forwardStartedAt: timestamp("forward_started_at", { withTimezone: true }),
    forwardStatus: text("forward_status"),
    voicemailRecordingSid: text("voicemail_recording_sid"),
    voicemailDurationSeconds: integer("voicemail_duration_seconds"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    answeredAt: timestamp("answered_at", { withTimezone: true }),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    durationSeconds: integer("duration_seconds"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    check("call_state_check", sql`${table.state} in ('In Progress', 'Completed')`),
    check("call_outcome_check", sql`${table.outcome} is null or ${table.outcome} in ('Answered', 'Voicemail', 'Missed', 'Abandoned', 'Blocked', 'Failed')`),
    check("call_pending_outcome_check", sql`${table.pendingOutcome} is null or ${table.pendingOutcome} in ('Answered', 'Voicemail', 'Missed', 'Abandoned', 'Blocked', 'Failed')`),
    check("call_completed_outcome_check", sql`${table.state} <> 'Completed' or ${table.outcome} is not null`),
    uniqueIndex("call_organization_call_sid_idx").on(table.organizationId, table.twilioCallSid),
    index("call_organization_id_idx").on(table.organizationId),
    index("call_workspace_id_idx").on(table.workspaceId),
    index("call_organization_started_at_idx").on(table.organizationId, table.startedAt),
  ],
);

export const providerEvents = pgTable(
  "provider_event",
  {
    id: text().primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    numberAssignmentId: text("number_assignment_id").references(() => numberAssignments.id, { onDelete: "set null" }),
    callId: text("call_id").references(() => calls.id, { onDelete: "set null" }),
    idempotencyKey: text("idempotency_key").notNull(),
    kind: text().notNull(),
    disposition: text().notNull(),
    detail: text(),
    payload: jsonb().notNull(),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    check("provider_event_kind_check", sql`${table.kind} in ('voice', 'forward', 'forward_status', 'status', 'gather', 'whisper', 'voicemail', 'voicemail_status', 'recording_status')`),
    check("provider_event_disposition_check", sql`${table.disposition} in ('accepted', 'rejected')`),
    uniqueIndex("provider_event_organization_key_idx").on(table.organizationId, table.idempotencyKey),
    index("provider_event_organization_id_idx").on(table.organizationId),
    index("provider_event_call_id_idx").on(table.callId),
  ],
);

export const recordings = pgTable(
  "recording",
  {
    id: text().primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    callId: text("call_id")
      .notNull()
      .references(() => calls.id, { onDelete: "cascade" }),
    twilioRecordingSid: text("twilio_recording_sid").notNull(),
    source: text().notNull(),
    channels: integer().notNull(),
    durationSeconds: integer("duration_seconds"),
    transferState: text("transfer_state").notNull().default("Pending"),
    twilioCleanupState: text("twilio_cleanup_state").notNull().default("Pending"),
    r2ObjectKey: text("r2_object_key"),
    sizeBytes: bigint("size_bytes", { mode: "number" }),
    sha256: text(),
    failureStage: text("failure_stage"),
    failureReason: text("failure_reason"),
    storedAt: timestamp("stored_at", { withTimezone: true }),
    twilioDeletedAt: timestamp("twilio_deleted_at", { withTimezone: true }),
    waveformState: text("waveform_state").notNull().default("Pending"),
    waveformObjectKey: text("waveform_object_key"),
    waveformFailureReason: text("waveform_failure_reason"),
    waveformGeneratedAt: timestamp("waveform_generated_at", { withTimezone: true }),
    mp3State: text("mp3_state").notNull().default("Pending"),
    mp3ObjectKey: text("mp3_object_key"),
    mp3SizeBytes: bigint("mp3_size_bytes", { mode: "number" }),
    mp3FailureReason: text("mp3_failure_reason"),
    mp3GeneratedAt: timestamp("mp3_generated_at", { withTimezone: true }),
    transcriptState: text("transcript_state"),
    transcriptSkipReason: text("transcript_skip_reason"),
    transcriptFailureReason: text("transcript_failure_reason"),
    transcriptAudioMs: integer("transcript_audio_ms"),
    transcriptCostUsd: numeric("transcript_cost_usd", { precision: 12, scale: 6 }),
    transcriptCompletedAt: timestamp("transcript_completed_at", { withTimezone: true }),
    leadAssessmentState: text("lead_assessment_state"),
    leadAssessmentFailureReason: text("lead_assessment_failure_reason"),
    mediaPurgedAt: timestamp("media_purged_at", { withTimezone: true }),
    mediaPurgedByUserId: text("media_purged_by_user_id"),
    mediaDeletedAt: timestamp("media_deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    check("recording_source_check", sql`${table.source} in ('connected', 'voicemail')`),
    check("recording_channels_check", sql`${table.channels} in (1, 2)`),
    check("recording_transfer_state_check", sql`${table.transferState} in ('Pending', 'Stored', 'Failed')`),
    check("recording_twilio_cleanup_state_check", sql`${table.twilioCleanupState} in ('Pending', 'Deleted', 'Failed')`),
    check("recording_stored_metadata_check", sql`${table.transferState} <> 'Stored' or (${table.r2ObjectKey} is not null and ${table.sizeBytes} is not null and ${table.sha256} is not null and ${table.storedAt} is not null)`),
    check("recording_twilio_deleted_check", sql`${table.twilioCleanupState} <> 'Deleted' or ${table.transferState} = 'Stored' or ${table.twilioDeletedAt} is not null`),
    check("recording_waveform_state_check", sql`${table.waveformState} in ('Pending', 'Stored', 'Failed')`),
    check("recording_waveform_stored_metadata_check", sql`${table.waveformState} <> 'Stored' or (${table.waveformObjectKey} is not null and ${table.waveformGeneratedAt} is not null)`),
    check("recording_waveform_requires_stored_check", sql`${table.waveformState} = 'Pending' or ${table.transferState} = 'Stored'`),
    check("recording_mp3_state_check", sql`${table.mp3State} in ('Pending', 'Stored', 'Failed')`),
    check("recording_mp3_stored_metadata_check", sql`${table.mp3State} <> 'Stored' or (${table.mp3ObjectKey} is not null and ${table.mp3SizeBytes} is not null and ${table.mp3GeneratedAt} is not null)`),
    check("recording_mp3_requires_stored_check", sql`${table.mp3State} = 'Pending' or ${table.transferState} = 'Stored'`),
    check("recording_transcript_state_check", sql`${table.transcriptState} is null or ${table.transcriptState} in ('Pending', 'Completed', 'Failed', 'Skipped')`),
    check(
      "recording_transcript_skip_reason_check",
      sql`(${table.transcriptState} is distinct from 'Skipped' and ${table.transcriptSkipReason} is null) or (${table.transcriptState} = 'Skipped' and ${table.transcriptSkipReason} is not null and ${table.transcriptSkipReason} in ('analysis_disabled', 'spam_gate_not_passed', 'too_short'))`,
    ),
    check(
      "recording_transcript_usage_check",
      sql`${table.transcriptState} is distinct from 'Completed' or (${table.transcriptAudioMs} >= 0 and ${table.transcriptCostUsd} >= 0 and ${table.transcriptCompletedAt} is not null)`,
    ),
    check("recording_transcript_requires_stored_check", sql`${table.transcriptState} is null or ${table.transferState} = 'Stored'`),
    check("recording_lead_assessment_state_check", sql`${table.leadAssessmentState} is null or ${table.leadAssessmentState} in ('Pending', 'Completed', 'Failed')`),
    check("recording_lead_assessment_requires_transcript_check", sql`${table.leadAssessmentState} is null or ${table.transcriptState} = 'Completed'`),
    uniqueIndex("recording_organization_recording_sid_idx").on(table.organizationId, table.twilioRecordingSid),
    index("recording_organization_id_idx").on(table.organizationId),
    index("recording_workspace_id_idx").on(table.workspaceId),
    index("recording_call_id_idx").on(table.callId),
    index("recording_unfinished_created_at_idx").on(table.createdAt).where(sql`${table.twilioCleanupState} <> 'Deleted'`),
    index("recording_waveform_unfinished_created_at_idx").on(table.createdAt).where(sql`${table.waveformState} <> 'Stored'`),
    index("recording_mp3_unfinished_created_at_idx").on(table.createdAt).where(sql`${table.mp3State} <> 'Stored'`),
    index("recording_transcript_unfinished_created_at_idx").on(table.createdAt).where(sql`${table.transcriptState} in ('Pending', 'Failed')`),
    index("recording_lead_assessment_unfinished_created_at_idx").on(table.createdAt).where(sql`${table.leadAssessmentState} in ('Pending', 'Failed')`),
    index("recording_media_undeleted_created_at_idx").on(table.createdAt).where(sql`${table.mediaDeletedAt} is null`),
    foreignKey({
      columns: [table.mediaPurgedByUserId],
      foreignColumns: [users.id],
      name: "recording_media_purged_by_user_id_fk",
    }).onDelete("set null"),
  ],
);

export const transcripts = pgTable(
  "transcript",
  {
    recordingId: text("recording_id")
      .primaryKey()
      .references(() => recordings.id, { onDelete: "cascade" }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    callId: text("call_id")
      .notNull()
      .references(() => calls.id, { onDelete: "cascade" }),
    turns: jsonb().notNull(),
    model: text().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    check("transcript_turns_check", sql`jsonb_typeof(${table.turns}) = 'array'`),
    index("transcript_organization_id_idx").on(table.organizationId),
    index("transcript_call_id_idx").on(table.callId),
  ],
);

export const leadAssessments = pgTable(
  "lead_assessment",
  {
    id: text().primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    callId: text("call_id")
      .notNull()
      .references(() => calls.id, { onDelete: "cascade" }),
    recordingId: text("recording_id")
      .notNull()
      .references(() => recordings.id, { onDelete: "cascade" }),
    classification: text().notNull(),
    score: integer().notNull(),
    summary: text().notNull(),
    rationale: text(),
    model: text().notNull(),
    inputTokens: integer("input_tokens").notNull(),
    outputTokens: integer("output_tokens").notNull(),
    costUsd: numeric("cost_usd", { precision: 12, scale: 6 }).notNull(),
    processedAt: timestamp("processed_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    check("lead_assessment_classification_check", sql`${table.classification} in ('Good Lead', 'Not Good Lead', 'Uncertain')`),
    check("lead_assessment_score_check", sql`${table.score} between 0 and 100`),
    check("lead_assessment_usage_check", sql`${table.inputTokens} >= 0 and ${table.outputTokens} >= 0 and ${table.costUsd} >= 0`),
    uniqueIndex("lead_assessment_recording_id_idx").on(table.recordingId),
    index("lead_assessment_organization_id_idx").on(table.organizationId),
    index("lead_assessment_call_id_idx").on(table.callId),
  ],
);

export const leadAssessmentEvidence = pgTable(
  "lead_assessment_evidence",
  {
    leadAssessmentId: text("lead_assessment_id")
      .notNull()
      .references(() => leadAssessments.id, { onDelete: "cascade" }),
    position: integer().notNull(),
    turnIndex: integer("turn_index").notNull(),
    startMs: integer("start_ms").notNull(),
    quote: text().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.leadAssessmentId, table.position] }),
    check("lead_assessment_evidence_turn_check", sql`${table.position} >= 0 and ${table.turnIndex} >= 0 and ${table.startMs} >= 0`),
  ],
);

export const leadReviews = pgTable(
  "lead_review",
  {
    callId: text("call_id")
      .primaryKey()
      .references(() => calls.id, { onDelete: "cascade" }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    classification: text().notNull(),
    note: text(),
    reviewerUserId: text("reviewer_user_id"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    check("lead_review_classification_check", sql`${table.classification} in ('Good Lead', 'Not Good Lead', 'Uncertain')`),
    foreignKey({
      columns: [table.reviewerUserId],
      foreignColumns: [users.id],
      name: "lead_review_reviewer_user_id_fk",
    }).onDelete("set null"),
    index("lead_review_organization_id_idx").on(table.organizationId),
  ],
);

export const callEventKinds = [
  "call_received",
  "spam_gate_passed",
  "spam_gate_failed",
  "forwarding_attempted",
  "call_completed",
  "recording_transferred",
  "recording_transfer_failed",
  "transcript_completed",
  "transcript_skipped",
  "transcript_failed",
  "lead_assessment_completed",
  "lead_assessment_failed",
  "lead_review_added",
  "media_purged",
] as const;

export const callEvents = pgTable(
  "call_event",
  {
    id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    callId: text("call_id")
      .notNull()
      .references(() => calls.id, { onDelete: "cascade" }),
    kind: text().notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    detail: jsonb().notNull().default({}),
    actorUserId: text("actor_user_id"),
    idempotencyKey: text("idempotency_key").notNull(),
  },
  (table) => [
    check("call_event_kind_check", sql.raw(`"call_event"."kind" in (${callEventKinds.map((kind) => `'${kind}'`).join(", ")})`)),
    check("call_event_detail_check", sql`jsonb_typeof(${table.detail}) = 'object'`),
    foreignKey({
      columns: [table.actorUserId],
      foreignColumns: [users.id],
      name: "call_event_actor_user_id_fk",
    }).onDelete("set null"),
    uniqueIndex("call_event_organization_key_idx").on(table.organizationId, table.idempotencyKey),
    index("call_event_call_occurred_at_idx").on(table.organizationId, table.callId, table.occurredAt),
    index("call_event_organization_occurred_at_idx").on(table.organizationId, table.occurredAt),
    index("call_event_workspace_occurred_at_idx").on(table.workspaceId, table.occurredAt),
  ],
);

export const reportJobKinds = ["report", "call_export"] as const;

export const reportJobStatuses = ["Queued", "Generating", "Completed", "Failed"] as const;

export const reportFileKinds = ["pdf", "csv", "zip"] as const;

export const reportJobs = pgTable(
  "report_job",
  {
    id: text().primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    requesterUserId: text("requester_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text().notNull(),
    workspaceIds: text("workspace_ids").array().notNull(),
    timeZone: text("time_zone").notNull(),
    parameters: jsonb().notNull(),
    fingerprint: text().notNull(),
    status: text().notNull().default("Queued"),
    failureReason: text("failure_reason"),
    requestedAt: timestamp("requested_at", { withTimezone: true }).notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    artifactsExpireAt: timestamp("artifacts_expire_at", { withTimezone: true }),
    metadataExpireAt: timestamp("metadata_expire_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    check("report_job_kind_check", sql.raw(`"report_job"."kind" in (${reportJobKinds.map((kind) => `'${kind}'`).join(", ")})`)),
    check("report_job_status_check", sql.raw(`"report_job"."status" in (${reportJobStatuses.map((status) => `'${status}'`).join(", ")})`)),
    check("report_job_scope_check", sql`cardinality(${table.workspaceIds}) > 0`),
    check("report_job_parameters_check", sql`jsonb_typeof(${table.parameters}) = 'object'`),
    check("report_job_failure_check", sql`(${table.status} = 'Failed') = (${table.failureReason} is not null)`),
    check("report_job_completed_check", sql`(${table.status} = 'Completed') = (${table.completedAt} is not null and ${table.artifactsExpireAt} is not null)`),
    index("report_job_requester_requested_at_idx").on(table.organizationId, table.requesterUserId, table.requestedAt),
    index("report_job_requester_fingerprint_idx").on(table.requesterUserId, table.fingerprint),
  ],
);

export const reportArtifacts = pgTable(
  "report_artifact",
  {
    jobId: text("job_id")
      .notNull()
      .references(() => reportJobs.id, { onDelete: "cascade" }),
    fileKind: text("file_kind").notNull(),
    r2Key: text("r2_key").notNull(),
    byteSize: bigint("byte_size", { mode: "number" }).notNull(),
    contentType: text("content_type").notNull(),
    includedRecordingIds: text("included_recording_ids").array(),
  },
  (table) => [
    primaryKey({ columns: [table.jobId, table.fileKind] }),
    check("report_artifact_file_kind_check", sql.raw(`"report_artifact"."file_kind" in (${reportFileKinds.map((kind) => `'${kind}'`).join(", ")})`)),
    check("report_artifact_byte_size_check", sql`${table.byteSize} >= 0`),
  ],
);

export const cloudflareConnections = pgTable(
  "cloudflare_connection",
  {
    id: text().primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" })
      .unique(),
    accountId: text("account_id").notNull(),
    apiTokenCiphertext: text("api_token_ciphertext").notNull(),
    masterKeyFingerprint: text("master_key_fingerprint"),
    connectedByUserId: text("connected_by_user_id").references(() => users.id, { onDelete: "set null" }),
    connectedAt: timestamp("connected_at", { withTimezone: true }).notNull(),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
    lastFailureAt: timestamp("last_failure_at", { withTimezone: true }),
    lastFailureDetail: text("last_failure_detail"),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("cloudflare_connection_organization_id_idx").on(table.organizationId)],
);

export const sites = pgTable(
  "site",
  {
    id: text().primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    scriptName: text("script_name").notNull(),
    primaryHostname: text("primary_hostname").notNull(),
    zoneId: text("zone_id").notNull(),
    rumSiteTag: text("rum_site_tag"),
    liveVersionId: text("live_version_id"),
    lastDeployedAt: timestamp("last_deployed_at", { withTimezone: true }),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull(),
    removedAt: timestamp("removed_at", { withTimezone: true }),
    serviceAreaCity: text("service_area_city"),
    serviceAreaRegion: text("service_area_region"),
    serviceAreaCountry: text("service_area_country").default("United States"),
    serviceAreaLocationCode: integer("service_area_location_code"),
    serviceAreaLocationName: text("service_area_location_name"),
    lastSyncAt: timestamp("last_sync_at", { withTimezone: true }),
    lastSyncStage: text("last_sync_stage"),
    lastSyncError: text("last_sync_error"),
    keywordSuggestions: jsonb("keyword_suggestions"),
    domainRegistrar: text("domain_registrar"),
    domainRenewalCents: integer("domain_renewal_cents"),
    domainRenewsOn: date("domain_renews_on"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("site_organization_script_name_idx").on(table.organizationId, table.scriptName),
    index("site_organization_id_idx").on(table.organizationId),
  ],
);

export const siteHostnames = pgTable(
  "site_hostname",
  {
    id: text().primaryKey(),
    siteId: text("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    hostname: text().notNull(),
    zoneId: text("zone_id").notNull(),
    certificateId: text("certificate_id"),
    enabled: boolean().notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [uniqueIndex("site_hostname_site_hostname_idx").on(table.siteId, table.hostname)],
);

export const siteLinks = pgTable(
  "site_link",
  {
    id: text().primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    siteId: text("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "restrict" }),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "restrict" }),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    startedByUserId: text("started_by_user_id").references(() => users.id, { onDelete: "set null" }),
  },
  (table) => [
    uniqueIndex("site_link_open_site_idx").on(table.siteId).where(sql`${table.endedAt} is null`),
    uniqueIndex("site_link_open_workspace_idx").on(table.workspaceId).where(sql`${table.endedAt} is null`),
    index("site_link_organization_id_idx").on(table.organizationId),
    index("site_link_workspace_id_idx").on(table.workspaceId),
  ],
);

export const siteMetricDays = pgTable(
  "site_metric_day",
  {
    id: text().primaryKey(),
    siteId: text("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    day: date().notNull(),
    visits: integer().notNull().default(0),
    pageViews: integer("page_views").notNull().default(0),
    requests: integer().notNull().default(0),
    errors: integer().notNull().default(0),
    topPaths: jsonb("top_paths").notNull().default(sql`'[]'::jsonb`),
    referrers: jsonb().notNull().default(sql`'[]'::jsonb`),
    devices: jsonb().notNull().default(sql`'[]'::jsonb`),
    lcpMs: integer("lcp_ms"),
    inpMs: integer("inp_ms"),
    cls: numeric({ precision: 6, scale: 3 }),
    syncedAt: timestamp("synced_at", { withTimezone: true }).notNull(),
  },
  (table) => [uniqueIndex("site_metric_day_site_day_idx").on(table.siteId, table.day)],
);

export const siteDeployments = pgTable(
  "site_deployment",
  {
    id: text().primaryKey(),
    siteId: text("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    versionId: text("version_id").notNull(),
    source: text().notNull(),
    authorEmail: text("author_email"),
    deployedAt: timestamp("deployed_at", { withTimezone: true }).notNull(),
  },
  (table) => [uniqueIndex("site_deployment_site_version_idx").on(table.siteId, table.versionId)],
);

export const siteChecks = pgTable(
  "site_check",
  {
    id: text().primaryKey(),
    siteId: text("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    checkedAt: timestamp("checked_at", { withTimezone: true }).notNull(),
    statusCode: integer("status_code"),
    responseMs: integer("response_ms"),
    ok: boolean().notNull(),
    error: text(),
    checkCount: integer("check_count").notNull().default(1),
  },
  (table) => [index("site_check_site_checked_at_idx").on(table.siteId, table.checkedAt.desc())],
);

export const sitePreviews = pgTable(
  "site_preview",
  {
    id: text().primaryKey(),
    siteId: text("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    versionId: text("version_id"),
    objectKey: text("object_key").notNull(),
    capturedAt: timestamp("captured_at", { withTimezone: true }).notNull(),
    byteSize: integer("byte_size").notNull(),
  },
  (table) => [index("site_preview_site_captured_at_idx").on(table.siteId, table.capturedAt.desc())],
);

export const dataforseoConnections = pgTable(
  "dataforseo_connection",
  {
    id: text().primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" })
      .unique(),
    login: text().notNull(),
    passwordCiphertext: text("password_ciphertext").notNull(),
    masterKeyFingerprint: text("master_key_fingerprint"),
    connectedByUserId: text("connected_by_user_id").references(() => users.id, { onDelete: "set null" }),
    connectedAt: timestamp("connected_at", { withTimezone: true }).notNull(),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
    lastFailureAt: timestamp("last_failure_at", { withTimezone: true }),
    lastFailureDetail: text("last_failure_detail"),
    lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
    lookupsThisMonth: integer("lookups_this_month").notNull().default(0),
    lookupsMonth: date("lookups_month"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("dataforseo_connection_organization_id_idx").on(table.organizationId)],
);

export const siteKeywords = pgTable(
  "site_keyword",
  {
    id: text().primaryKey(),
    siteId: text("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "cascade" }),
    phrase: text().notNull(),
    weight: integer().notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
    removedAt: timestamp("removed_at", { withTimezone: true }),
  },
  (table) => [
    check("site_keyword_weight_check", sql`${table.weight} between 1 and 5`),
    uniqueIndex("site_keyword_site_phrase_idx").on(table.siteId, sql`lower(${table.phrase})`).where(sql`${table.removedAt} is null`),
    index("site_keyword_site_id_idx").on(table.siteId),
  ],
);

export const keywordRankDays = pgTable(
  "keyword_rank_day",
  {
    id: text().primaryKey(),
    siteKeywordId: text("site_keyword_id")
      .notNull()
      .references(() => siteKeywords.id, { onDelete: "cascade" }),
    day: date().notNull(),
    position: integer(),
    rankingUrl: text("ranking_url"),
    topResults: jsonb("top_results").notNull().default(sql`'[]'::jsonb`),
    checkedAt: timestamp("checked_at", { withTimezone: true }).notNull(),
    checkStatus: text("check_status").notNull().default("checked"),
    failureReason: text("failure_reason"),
    matchedType: text("matched_type"),
  },
  (table) => [
    uniqueIndex("keyword_rank_day_keyword_day_idx").on(table.siteKeywordId, table.day),
    check("keyword_rank_day_position_check", sql`${table.position} is null or ${table.position} >= 1`),
  ],
);

export const searchLocations = pgTable(
  "search_location",
  {
    code: integer().primaryKey(),
    countryIso: text("country_iso").notNull(),
    name: text().notNull(),
    kind: text().notNull(),
    importedAt: timestamp("imported_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("search_location_country_name_idx").on(table.countryIso, table.name)],
);

export const deals = pgTable(
  "deal",
  {
    id: text().primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    kind: text().notNull(),
    amountCents: integer("amount_cents").notNull(),
    startedOn: date("started_on").notNull(),
    endedOn: date("ended_on"),
    createdByUserId: text("created_by_user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    check("deal_kind_check", sql`${table.kind} in ('Monthly', 'Weekly', 'Per Lead')`),
    check("deal_amount_check", sql`${table.amountCents} > 0`),
    check("deal_period_check", sql`${table.endedOn} is null or ${table.endedOn} >= ${table.startedOn}`),
    uniqueIndex("deal_open_workspace_idx").on(table.workspaceId).where(sql`${table.endedOn} is null`),
    index("deal_organization_id_idx").on(table.organizationId),
    index("deal_workspace_id_idx").on(table.workspaceId),
  ],
);

export const formSubmissionForwardStatuses = ["Sent", "Failed", "Not configured", "Held", "Rejected"] as const;

export const businesses = pgTable(
  "business",
  {
    id: text().primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text(),
    firstName: text("first_name"),
    lastName: text("last_name"),
    email: text(),
    niche: text(),
    website: text(),
    city: text(),
    cityLatitude: doublePrecision("city_latitude"),
    cityLongitude: doublePrecision("city_longitude"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("business_workspace_idx").on(table.workspaceId),
    index("business_organization_id_idx").on(table.organizationId),
    check("business_city_point_check", sql`(${table.cityLatitude} is null) = (${table.cityLongitude} is null)`),
  ],
);

export const formSubmissions = pgTable(
  "form_submission",
  {
    id: text().primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    siteId: text("site_id")
      .notNull()
      .references(() => sites.id, { onDelete: "restrict" }),
    siteLinkId: text("site_link_id")
      .notNull()
      .references(() => siteLinks.id, { onDelete: "restrict" }),
    submissionId: text("submission_id").notNull(),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull(),
    page: text(),
    name: text().notNull(),
    phone: text(),
    email: text(),
    fields: jsonb().$type<Record<string, string>>().notNull(),
    repeatOfId: text("repeat_of_id"),
    held: boolean().notNull().default(false),
    forwardStatus: text("forward_status").notNull(),
    forwardTo: text("forward_to").array().notNull().default(sql`'{}'::text[]`),
    forwardError: text("forward_error"),
    forwardedAt: timestamp("forwarded_at", { withTimezone: true }),
    forwardMessageId: text("forward_message_id"),
    reviewClassification: text("review_classification"),
    reviewNote: text("review_note"),
    reviewerUserId: text("reviewer_user_id"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    check("form_submission_forward_status_check", sql`${table.forwardStatus} in ('Sent', 'Failed', 'Not configured', 'Held', 'Rejected')`),
    check("form_submission_review_classification_check", sql`${table.reviewClassification} is null or ${table.reviewClassification} in ('Good Lead', 'Not Good Lead', 'Uncertain')`),
    check("form_submission_held_review_check", sql`not ${table.held} or ${table.reviewClassification} is null`),
    foreignKey({
      columns: [table.repeatOfId],
      foreignColumns: [table.id],
      name: "form_submission_repeat_of_id_fk",
    }).onDelete("set null"),
    foreignKey({
      columns: [table.reviewerUserId],
      foreignColumns: [users.id],
      name: "form_submission_reviewer_user_id_fk",
    }).onDelete("set null"),
    uniqueIndex("form_submission_site_submission_idx").on(table.siteId, table.submissionId),
    index("form_submission_organization_id_idx").on(table.organizationId),
    index("form_submission_workspace_received_idx").on(table.workspaceId, table.receivedAt),
  ],
);

export const schema = {
  organization: organizations,
  user: users,
  session: sessions,
  account: accounts,
  verification: verifications,
  member: members,
  invitation: invitations,
  twilioConnection: twilioConnections,
  twilioNumber: twilioNumbers,
  workspace: workspaces,
  numberAssignment: numberAssignments,
  callFlowDraft: callFlowDrafts,
  flowVersion: flowVersions,
  accessGrant: accessGrants,
  call: calls,
  providerEvent: providerEvents,
  recording: recordings,
  transcript: transcripts,
  leadAssessment: leadAssessments,
  leadAssessmentEvidence,
  leadReview: leadReviews,
  callEvent: callEvents,
  reportJob: reportJobs,
  reportArtifact: reportArtifacts,
  cloudflareConnection: cloudflareConnections,
  site: sites,
  siteHostname: siteHostnames,
  siteLink: siteLinks,
  siteMetricDay: siteMetricDays,
  siteDeployment: siteDeployments,
  siteCheck: siteChecks,
  sitePreview: sitePreviews,
  dataforseoConnection: dataforseoConnections,
  siteKeyword: siteKeywords,
  keywordRankDay: keywordRankDays,
  deal: deals,
  business: businesses,
  formSubmission: formSubmissions,
};
