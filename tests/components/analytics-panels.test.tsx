/**
 * -------------------------------------------------------------------------
 * @file   analytics-panels.test.tsx
 * @brief  Verifies the dashboard KPI row, trend chart, and date controls.
 *
 * @description
 *  Covers the four KPI values with their comparison against the previous
 *  period: relative change for counts and durations, percentage points for
 *  Answer Rate, a dash when no change exists, and no comparison for All
 *  Time. The trend chart shows a visible text legend for Total Calls, Forms,
 *  Answered Calls, and Good Leads, a tooltip naming the period and each
 *  series, and an accessible table of every point. Clicking a point opens
 *  a dialog of that period's Calls and Form Submissions, each named as a
 *  Call or a Form with where it came from, with an empty state and Retry.
 *  The date controls mark the current range and write a new range to the
 *  URL.
 *
 * @remarks
 *  Navigation is faked at the next/navigation boundary. Recharts measures
 *  its container through ResizeObserver, which jsdom lacks, so a stub
 *  reports a fixed container size. The period dialog's read is faked at
 *  fetch with the route's response shape.
 *
 * @see
 *  components/tracer/analytics-panels.tsx
 *
 * @author Jaedon Spurlock
 * -------------------------------------------------------------------------
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AnalyticsKpiRow, AnalyticsRangeControls, CallTrendsChart } from "@/components/tracer/analytics-panels";
import type { AnalyticsActivity, AnalyticsKpis } from "@/data/analytics";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh: vi.fn() }), usePathname: () => "/" }));

const kpis: AnalyticsKpis = {
  totalCalls: { value: 17, comparison: { previous: 6, change: 11 / 6, unit: "relative" } },
  answerRate: { value: 7 / 11, comparison: { previous: 3 / 4, change: 7 / 11 - 3 / 4, unit: "points" } },
  goodLeads: { value: 5, comparison: { previous: 0, change: null, unit: "relative" } },
  averageConnectedSeconds: { value: 782 / 7, comparison: { previous: 136 / 3, change: (782 / 7 - 136 / 3) / (136 / 3), unit: "relative" } },
};

const trend = {
  interval: "day" as const,
  points: [
    { start: "2026-10-16", end: "2026-10-16", label: "Oct 16, 2026", totalCalls: 4, answeredCalls: 3, goodLeads: 1, formSubmissions: 0 },
    { start: "2026-10-17", end: "2026-10-17", label: "Oct 17, 2026", totalCalls: 0, answeredCalls: 0, goodLeads: 0, formSubmissions: 0 },
    { start: "2026-10-18", end: "2026-10-18", label: "Oct 18, 2026", totalCalls: 13, answeredCalls: 7, goodLeads: 4, formSubmissions: 0 },
  ],
};

function tile(name: string): HTMLElement {
  return screen.getByRole("group", { name });
}

beforeEach(() => {
  push.mockReset();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private readonly callback: ResizeObserverCallback) {}
      observe(target: Element) {
        this.callback([{ target, contentRect: { width: 600, height: 256 } } as ResizeObserverEntry], this as unknown as ResizeObserver);
      }
      unobserve() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("AnalyticsKpiRow", () => {
  it("shows each KPI value with relative change for counts and durations and percentage points for Answer Rate", () => {
    render(<AnalyticsKpiRow kpis={kpis} />);
    expect(within(tile("Total Calls")).getByText("17")).toBeVisible();
    expect(within(tile("Total Calls")).getByText("+183.3% vs previous period")).toBeVisible();
    expect(within(tile("Answer Rate")).getByText("63.6%")).toBeVisible();
    expect(within(tile("Answer Rate")).getByText("-11.4 pts vs previous period")).toBeVisible();
    expect(within(tile("Good Leads")).getByText("5")).toBeVisible();
    expect(within(tile("Average Duration")).getByText("1:51")).toBeVisible();
    expect(within(tile("Average Duration")).getByText("+146.4% vs previous period")).toBeVisible();
  });

  it("names how many Good Leads are Form Submissions beneath the value and omits the line when none are", () => {
    const { rerender } = render(<AnalyticsKpiRow kpis={kpis} goodLeadForms={3} />);
    expect(within(tile("Good Leads")).getByText("3 from Forms")).toBeVisible();

    rerender(<AnalyticsKpiRow kpis={kpis} goodLeadForms={0} />);
    expect(within(tile("Good Leads")).queryByText(/from Forms/)).not.toBeInTheDocument();
  });

  it("shows a dash when a comparison has no change and no comparison for All Time", () => {
    const { rerender } = render(<AnalyticsKpiRow kpis={kpis} />);
    expect(within(tile("Good Leads")).getByText("- vs previous period")).toBeVisible();

    rerender(
      <AnalyticsKpiRow
        kpis={{
          totalCalls: { value: 0, comparison: null },
          answerRate: { value: null, comparison: null },
          goodLeads: { value: 0, comparison: null },
          averageConnectedSeconds: { value: null, comparison: null },
        }}
      />,
    );
    expect(within(tile("Total Calls")).getByText("0")).toBeVisible();
    expect(within(tile("Answer Rate")).getByText("-")).toBeVisible();
    expect(screen.queryByText(/vs previous period/)).not.toBeInTheDocument();
  });
});

describe("CallTrendsChart", () => {
  it("names every series in a visible legend and lists each period in an accessible table", () => {
    render(<CallTrendsChart trend={trend} window={{ from: "2026-10-16", to: "2026-10-18" }} />);
    const legend = screen.getByRole("list", { name: "Chart legend" });
    expect(within(legend).getAllByRole("listitem").map((item) => item.textContent)).toEqual(["Total Calls", "Answered Calls", "Good Leads", "Forms"]);
    const table = screen.getByRole("table", { name: "Leads generated by day" });
    expect(within(table).getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual(["Period", "Total Calls", "Answered Calls", "Good Leads", "Forms"]);
    expect(within(table).getAllByRole("row").slice(1).map((row) => row.textContent)).toEqual(["Oct 16, 20264310", "Oct 17, 20260000", "Oct 18, 202613740"]);
  });

  it("shows the period label and each series name in the tooltip", async () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ x: 0, y: 0, top: 0, left: 0, right: 600, bottom: 256, width: 600, height: 256, toJSON: () => ({}) });
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(600);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(256);
    const { container } = render(<CallTrendsChart trend={trend} window={{ from: "2026-10-16", to: "2026-10-18" }} />);
    const surface = await waitFor(() => {
      const element = container.querySelector(".recharts-wrapper");
      expect(element).not.toBeNull();
      return element!;
    });
    fireEvent.mouseMove(surface, { clientX: 590, clientY: 100 });
    const tooltip = await waitFor(() => {
      const element = container.querySelector(".recharts-tooltip-wrapper");
      expect(element).toHaveTextContent("Oct 18, 2026");
      return element as HTMLElement;
    });
    expect(tooltip).toHaveTextContent("Total Calls13");
    expect(tooltip).toHaveTextContent("Answered Calls7");
    expect(tooltip).toHaveTextContent("Good Leads4");
  });
});

describe("CallTrendsChart period dialog", () => {
  const window = { from: "2026-10-16", to: "2026-10-18" };
  const activity: AnalyticsActivity = {
    timeZone: "America/Chicago",
    entries: [
      { kind: "Form", id: "form-1", workspace: { id: "west", name: "West Roofing" }, at: "2026-10-18T20:00:00.000Z", name: "Dana Reyes", hostname: "westroofing.com", page: "/contact", classification: "Good Lead" },
      { kind: "Call", id: "call-1", workspace: { id: "west", name: "West Roofing" }, at: "2026-10-18T18:00:00.000Z", callerNumber: "+13125550142", outcome: "Missed", classification: null },
      { kind: "Form", id: "form-2", workspace: { id: "west", name: "West Roofing" }, at: "2026-10-18T16:00:00.000Z", name: "Sam Ortiz", hostname: "westroofing.com", page: null, classification: null },
    ],
  };
  const respond = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

  async function clickPoint(container: HTMLElement, clientX: number): Promise<void> {
    const surface = await waitFor(() => {
      const element = container.querySelector(".recharts-wrapper");
      expect(element).not.toBeNull();
      return element!;
    });
    fireEvent.mouseMove(surface, { clientX, clientY: 100 });
    await waitFor(() => expect(container.querySelector(".recharts-tooltip-wrapper")).not.toBeEmptyDOMElement());
    fireEvent.click(surface, { clientX, clientY: 100 });
  }

  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ x: 0, y: 0, top: 0, left: 0, right: 600, bottom: 256, width: 600, height: 256, toJSON: () => ({}) });
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(600);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(256);
  });

  it("opens a dialog of the clicked day's Calls and Forms, each named with where it came from", async () => {
    const fetch = vi.fn(async () => respond(activity));
    vi.stubGlobal("fetch", fetch);
    const { container } = render(<CallTrendsChart trend={trend} window={window} workspaceId="west" />);
    await clickPoint(container, 590);
    const dialog = await screen.findByRole("dialog", { name: "Oct 18, 2026" });
    expect(fetch).toHaveBeenCalledWith("/api/analytics/activity?from=2026-10-18&to=2026-10-18&workspaceId=west", { cache: "no-store" });
    const rows = await within(dialog).findAllByRole("link");
    expect(rows.map((row) => row.getAttribute("href"))).toEqual(["/workspaces/west/forms", "/workspaces/west/calls/call-1", "/workspaces/west/forms"]);
    expect(rows[0]).toHaveTextContent("Dana Reyes");
    expect(rows[0]).toHaveTextContent("Form · westroofing.com/contact · West Roofing");
    expect(rows[0]).toHaveTextContent("Good Lead");
    expect(rows[1]).toHaveTextContent("+13125550142");
    expect(rows[1]).toHaveTextContent("Call · West Roofing");
    expect(rows[1]).toHaveTextContent("Missed");
    expect(rows[2]).toHaveTextContent("Form · westroofing.com · West Roofing");
    expect(rows[2]).toHaveTextContent("Held");
  });

  it("asks for a weekly point's days inside the dashboard range across every readable Workspace", async () => {
    const fetch = vi.fn(async () => respond({ timeZone: "UTC", entries: [] }));
    vi.stubGlobal("fetch", fetch);
    const weekly = { interval: "week" as const, points: [{ start: "2026-10-12", end: "2026-10-18", label: "Week of Oct 12, 2026", totalCalls: 0, answeredCalls: 0, goodLeads: 0, formSubmissions: 0 }] };
    const { container } = render(<CallTrendsChart trend={weekly} window={{ from: "2026-10-14", to: "2026-10-27" }} />);
    await clickPoint(container, 300);
    const dialog = await screen.findByRole("dialog", { name: "Week of Oct 12, 2026" });
    expect(fetch).toHaveBeenCalledWith("/api/analytics/activity?from=2026-10-14&to=2026-10-18", { cache: "no-store" });
    expect(await within(dialog).findByText("No Calls or Forms in this period.")).toBeVisible();
  });

  it("names a failed read and loads the period again on Retry", async () => {
    const fetch = vi.fn(async () => respond({ error: "unavailable" }, 500));
    vi.stubGlobal("fetch", fetch);
    const { container } = render(<CallTrendsChart trend={trend} window={window} />);
    await clickPoint(container, 590);
    const dialog = await screen.findByRole("dialog", { name: "Oct 18, 2026" });
    expect(await within(dialog).findByText("Calls and Forms are unavailable.")).toBeVisible();
    fetch.mockImplementation(async () => respond(activity));
    fireEvent.click(within(dialog).getByRole("button", { name: "Retry" }));
    expect(await within(dialog).findByText("Dana Reyes")).toBeVisible();
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});

describe("AnalyticsRangeControls", () => {
  it("marks the current range and writes a new preset to the URL", () => {
    const onRangeChange = vi.fn();
    render(<AnalyticsRangeControls range={{ kind: "days", days: 30 }} onRangeChange={onRangeChange} />);
    const group = screen.getByRole("group", { name: "Date range" });
    expect(within(group).getAllByRole("button").map((button) => button.textContent)).toEqual(["7 Days", "30 Days", "90 Days", "All Time", "Custom"]);
    expect(within(group).getByRole("button", { name: "30 Days" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(group).getByRole("button", { name: "All Time" }));
    expect(onRangeChange).toHaveBeenCalledWith({ kind: "all" });
  });

  it("shows a custom range as its dates", () => {
    render(<AnalyticsRangeControls range={{ kind: "custom", from: "2026-09-01", to: "2026-09-30" }} onRangeChange={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Sep 1, 2026 - Sep 30, 2026" })).toHaveAttribute("aria-pressed", "true");
  });
});
