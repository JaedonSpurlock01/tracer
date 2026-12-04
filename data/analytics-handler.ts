/**
 * -------------------------------------------------------------------------
 * @file   analytics-handler.ts
 * @brief  Exposes the authenticated route behind the Leads generated chart's period dialog.
 *
 * @description
 *  Resolves an Active actor and answers every Call and Form Submission in
 *  one chart period, `from` through `to` as calendar dates, for every
 *  readable Workspace or for one Workspace when `workspaceId` is given.
 *
 * @remarks
 *  Dates go through the same check as a Custom dashboard range, so a
 *  malformed or reversed period answers Bad Request. An ungranted, missing,
 *  or other-Organization Workspace answers the same Not Found as the Calls
 *  list. Responses are private and never cached, since they depend on the
 *  actor's current Access Grants.
 *
 * @see
 *  data/analytics.ts
 *  data/calls-handler.ts
 *
 * @author Jaedon Spurlock
 * -------------------------------------------------------------------------
 */
import type { Database } from "@/data/database";

import { createAnalytics } from "@/data/analytics";
import { customAnalyticsWindow } from "@/data/analytics-range";
import { AuthorizationError, requireActiveActor } from "@/data/authorization";
import type { TracerAuth } from "@/data/tracer-auth";

export interface AnalyticsHandlerOptions {
  auth: TracerAuth;
  database: Database;
}

const privateHeaders = { "cache-control": "private, no-store" };

export function createAnalyticsHandler(options: AnalyticsHandlerOptions): (request: Request) => Promise<Response> {
  return async (request) => {
    try {
      const actor = await requireActiveActor(options.auth, options.database, request.headers);
      const params = new URL(request.url).searchParams;
      const window = customAnalyticsWindow(params.get("from") ?? "", params.get("to") ?? "");
      if (!window) return Response.json({ error: "invalid_input" }, { status: 400, headers: privateHeaders });
      const result = await createAnalytics(options.database, actor).activity({ ...window, workspaceId: params.get("workspaceId") ?? undefined });
      if (!result) return Response.json({ error: "not_found" }, { status: 404, headers: privateHeaders });
      return Response.json(result, { headers: privateHeaders });
    } catch (error) {
      if (error instanceof AuthorizationError) {
        return Response.json({ error: error.status === 401 ? "unauthenticated" : "forbidden" }, { status: error.status, headers: privateHeaders });
      }
      throw error;
    }
  };
}
