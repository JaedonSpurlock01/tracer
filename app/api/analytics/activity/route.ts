/**
 * -------------------------------------------------------------------------
 * @file   route.ts
 * @brief  Mounts the authenticated chart period activity read.
 *
 * @description
 *  Creates the request-scoped analytics handler that lists every Call and
 *  Form Submission in one period of the Leads generated chart.
 *
 * @remarks
 *  The handler owns authentication, authorization, and validation so the
 *  route stays a thin mount like the Calls route.
 *
 * @see
 *  data/analytics-handler.ts
 *
 * @author Jaedon Spurlock
 * -------------------------------------------------------------------------
 */
import { createAnalyticsHandler } from "@/data/analytics-handler";
import { withTracerRuntime } from "@/data/tracer-runtime";

export async function GET(request: Request): Promise<Response> {
  return withTracerRuntime((runtime) => createAnalyticsHandler(runtime)(request));
}
