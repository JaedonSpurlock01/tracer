/**
 * -------------------------------------------------------------------------
 * @file   form-forwarding-message.test.ts
 * @brief  Verifies the opening line of the email that forwards a Form Submission.
 *
 * @description
 *  Checks that the forwarding email introduces the lead in the Operator's
 *  own voice, names the Business niche when the Workspace has one, and
 *  only tells the owner to reply when the submitter left an email.
 *
 * @remarks
 *  The message builder is pure, so these cases need no database or
 *  Email Service. The integration suite covers the niche read from the
 *  Business.
 *
 * @see
 *  data/form-submissions.ts
 *  tests/integration/form-submissions.test.ts
 *
 * @author Jaedon Spurlock
 * -------------------------------------------------------------------------
 */
import { describe, expect, it } from "vitest";

import { forwardingMessage } from "@/data/form-submissions";

const base = { workspaceName: "Test Calling", hostname: "example-site.com", recipients: ["owner@example.com"], niche: null };

describe("Form Submission forwarding message", () => {
  it("leaves out the niche and the reply sentence when the Business has no niche and the submitter left no email", () => {
    const message = forwardingMessage({ ...base, submission: { name: "Sam Park", email: null, fields: { Name: "Sam Park", Phone: "(208) 555-0110" } } });
    expect(message.text.split("\n")[0]).toBe(
      "Hi, a new lead just came in through example-site.com, a website I run in your area. I thought you might want it. Their details are below.",
    );
    expect(message.replyTo).toBeUndefined();
  });
});
