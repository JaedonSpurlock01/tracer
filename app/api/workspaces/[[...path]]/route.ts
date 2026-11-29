/**
 * -------------------------------------------------------------------------
 * @file   route.ts
 * @brief  Mounts authenticated Workspace endpoints.
 *
 * @description
 *  Creates a request-scoped Workspace handler with Tracer runtime resources.
 *
 * @remarks
 *  The request-scoped runtime supplies the provider and encrypted credential
 *  boundaries used by Workspace routing operations.
 *
 * @see
 *  data/workspaces-handler.ts
 *
 * @author Jaedon Spurlock
 * -------------------------------------------------------------------------
 */
import { createRuntimeCloudflareClient } from "@/data/cloudflare-runtime";
import { createRuntimeDataForSeoClient, isE2eDataForSeoFake } from "@/data/dataforseo-runtime";
import { createPlacesClient } from "@/data/places-client";
import { checkRankings } from "@/data/rank-check";
import { sitePreviewObjectsFromBinding } from "@/data/site-preview";
import { createTwilioRecordingMedia } from "@/data/twilio-client";
import { createRuntimeTwilioClient } from "@/data/twilio-runtime";
import { createWorkspaceRoutingRuntimeParts } from "@/data/workspace-routing-runtime";
import { createWorkspacesHandler } from "@/data/workspaces-handler";
import { withTracerRuntime } from "@/data/tracer-runtime";

async function handle(request: Request): Promise<Response> {
  return withTracerRuntime((runtime) => {
    const dataforseo = createRuntimeDataForSeoClient();
    const masterKey = runtime.masterKey;
    const requestRankCheck = isE2eDataForSeoFake() && masterKey
      ? async (siteId: string) => { await checkRankings({ database: runtime.database, dataforseo, masterKey, now: new Date(), siteId }); }
      : runtime.onDemandRuns ? (siteId: string) => runtime.onDemandRuns!.requestRankCheck(siteId, new Date()) : undefined;
    return createWorkspacesHandler({
      ...runtime,
      email: runtime.email,
      places: createPlacesClient(),
      twilio: createRuntimeTwilioClient(),
      twilioMedia: createTwilioRecordingMedia(),
      cloudflare: createRuntimeCloudflareClient(),
      dataforseo,
      sitePreviews: runtime.recordingBucket ? sitePreviewObjectsFromBinding(runtime.recordingBucket) : undefined,
      integrations: (organizationId) => createWorkspaceRoutingRuntimeParts(runtime, organizationId).integrations,
      baseURL: runtime.baseURL,
      requestRankCheck,
    })(request);
  });
}

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
export const PUT = handle;
export const DELETE = handle;
