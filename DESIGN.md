# Tracer Design Specification

This document defines Tracer's product experience, page architecture, visual system, and reusable interface patterns. It is a living specification and is updated as product decisions are resolved.

## Experience principles

- **Operational clarity:** Prioritize call outcomes, lead quality, and next actions over decoration.
- **Progressive detail:** Start with fleet-level signals, then let users move into a Workspace and an individual Call.
- **Trustworthy status:** Distinguish completed, pending, failed, and unavailable processing states explicitly.
- **Role-aware simplicity:** Show Client Viewers only the Workspaces and read-only actions they can use.
- **Cost visibility:** Make failed processing and expired media understandable without exposing infrastructure details.

## Brand suite

### Brand idea

Tracer follows a call from first contact through routing, recording, transcription, and lead judgment. The visual identity is a terminal-styled, minimalist interface: flat matte surfaces, hairline borders, monospace identifiers, and the Waveform mark, a T drawn in call audio bars. It should feel technical without stopping being customer-facing.

### Mark

- The mark is the Waveform: five bars that share a top edge and form a T, echoing the Recording waveform on Call Detail. `BrandMark` in `components/tracer/brand.tsx` draws it inline in the current foreground color, so it reads on every theme without an image asset. The logo kit, construction, and usage rules are in `docs/brand`.
- The lockup pairs the mark with the `Tracer` wordmark in Instrument Sans Semibold on authentication screens and report covers.
- The mark alone appears in the Sidebar account menu trigger and as the favicon (`app/icon.png`, the three-bar cut in white on the zinc-950 ground).
- Use at most one mark per view, never behind tables, charts, transcripts, forms, or other data-heavy regions.
- Treat the orb as decorative, hidden from assistive technology, with no perpetual animation.
- Do not place a tagline in application chrome.

### Line art

Empty states use single-weight vector line art drawn in `components/tracer/line-art.tsx`: dashed isometric orbits with one small subject, stroked in the muted foreground at reduced opacity. Scenes are decorative, hidden from assistive technology, and sit only in Empty states, never behind data. The scenes are No Calls (an empty call log card), No Transcript (a recording strip at 0:00, used when a Transcript was skipped or never existed), No Reports (a report page with empty bars), No Workspaces (an open slot), and No Results (a lens over the field). Other Empty states use the shared `EmptyState` without art until a scene is approved for them.

Two scenes carry slow ambient motion, defined in `globals.css` under `.line-art-motion`: the Reports page drifts up and down, and the Calls row markers spin now and then. Motion only moves elements the static drawing already has, is skipped for viewers who prefer reduced motion, and switches off everywhere through the `lineArtMotion` constant in `line-art.tsx`, which restores the static scenes exactly.

### Color

Colors are implemented through shadcn-compatible semantic tokens rather than raw values in components. Tracer ships five themes, Dark (the default), Light, and three experiments: Midnight (deep navy), Blossom (rose light), and Blossom Dark (plum); the two Blossom themes use their rose primary as the key chart series. They are chosen in Account Settings under Preferences. A theme is one token block in `app/globals.css` selected by `data-theme`, plus an entry in `data/theme.ts`; adding a theme needs nothing else. The choice is kept in a cookie per browser, so the server renders the chosen theme on the first response. The palette is shadcn zinc with the three darkest steps redefined; the table below is the Dark theme. Light inverts the layering on near-white: zinc-100 root and Sidebar, white panels, zinc-900 primary.

| Role | Color | Intended use |
| --- | --- | --- |
| zinc-950 | `#09090a` | App root, Sidebar, and page background |
| zinc-900 | `#121213` | Cards, panels, popovers, and dialogs |
| zinc-800 | `#1a1a1b` | Hover and active rows, secondary controls, Skeletons |
| zinc-400 | Tailwind default | Muted text and focus ring |
| zinc-50 | Tailwind default | Foreground text and primary controls |
| Brand orange | `#f79d71` | The warm accent for the key chart series and nothing else |

Surfaces layer from dark to light: the root is darkest, panels sit one step lighter, and raised controls one step lighter again. Every layer boundary is a 1px `border-border` hairline at 10% white. There are no drop shadows on in-flow surfaces; floating menus and popovers may use `shadow-sm` at most.

Content regions (the Sidebar inset and authentication pages) carry the `bg-grain` utility, a faint monochrome noise that gives surfaces a matte-paper finish. The Sidebar and panels stay flat.

Status meaning uses ReUI semantic success, warning, info, and destructive tokens through Badge and Alert variants. The Tracer palette expresses brand and chart-series identity, not success or failure.

Chart identities are Brand orange for Good Leads, zinc-50 for Answered Calls, and zinc-400 for Total Calls. Series must also differ by labels, markers, or line styles so color is not the only distinction.

### Geometry

- `--radius` is `0.25rem`. Panels, Cards, and Dialogs use `rounded-lg` (4px); controls and menus use `rounded-md` (2px) or `rounded-lg`. Nothing in application chrome is rounder than 8px.
- Panels are flat: one background, one hairline, inner padding, no inner ring and no shadow. A Frame is a chrome-free column that spaces its panels; a FramePanel is the surface.
- The Sidebar sits flush on the root color with a single hairline on its content edge; it is never inset or floating.

### Typography

- Use Instrument Sans for the interface: body copy, labels, headings, navigation, numbers, and the wordmark (Semibold).
- Use Geist in generated PDF reports.
- Use Geist Mono (`font-mono`) only for phone numbers and identifiers such as Organization slugs and provider SIDs. Timestamps, durations, scores, money, and stat values are Instrument Sans with tabular numerals. Pages built before M25 still set those in Geist Mono until the milestone that rebuilds them.
- Use `text-sm` for body content and `text-xs` for metadata, never smaller.
- Use tabular numerals for phone numbers, durations, dates, scores, and KPIs.
- Keep page and panel titles to one to three words where possible.

### Voice

- Calm, concise, and factual.
- Prefer `Recording unavailable` over infrastructure-specific errors.
- Prefer `Analysis pending` over anthropomorphic AI language.
- State destructive consequences precisely.
- Never present an AI Lead Assessment as certain or final when no Lead Review exists.

## Foundations

These rules apply to every page. They were written in M25 after a review of the whole running application, and each page adopts them in the Phase 9 milestone that rebuilds it. Where a per-page section below disagrees with a rule here, the rule here wins and the page section is out of date.

### What a page is for

Every page answers one question first. Its regions are ordered by how often that question needs them, not by the order features were built, and at most one region per page is visually dominant. A region that has nothing to show shrinks to a line with its action; it never holds a large empty panel above populated ones.

### Shared parts

Pages are composed from the parts in `components/tracer/page-parts.tsx` rather than hand-written markup:

| Part | Use | Rules |
| --- | --- | --- |
| `PageHeader` | The top of every page | The page's only `h1` at `text-xl`, one line of context beneath it, and the page's controls and primary action on the same row to the right. No badge row under the title. |
| `StatStrip` | A page's headline numbers | One bordered strip, never separate tiles. Label at `text-xs`, value at `text-2xl`. A change against the previous period appears only when a previous period exists and the change is not zero. The definition is available on hover and to assistive technology, never printed. At most six stats. |
| `Panel` | Every bordered region | An optional 44px header bar with an `h2` at `text-sm` and at most one quiet action on the right. The panel is a region named by that heading. |
| `FactList` | Read-only details | Label over value. An absent value is named, never a dash. |
| `ListRow` | Feeds of records | One link per row: the primary value, one muted detail line, and badges on the right. |

Forms are composed from the parts in `components/tracer/form-parts.tsx`:

| Part | Use | Rules |
| --- | --- | --- |
| `SettingsSection` | Every settings or form section | A `Panel` whose header bar names the section, one muted line saying what it controls, the fields, and a footer bar holding the section's actions. One save per section. |
| `SwitchField` | Every on or off setting | The label with a one-line description beneath it, both announced with the switch. |
| `ActionButton` with `useAction` | Every button that starts a request | See Forms and actions. |

### Type scale

- `text-xl` semibold: the page heading, once per page.
- `text-2xl` semibold: stat values only.
- `text-sm` medium: panel headings and row primary values.
- `text-sm`: body copy, form labels, and table cells.
- `text-xs` muted: metadata, stat labels, table headers, and detail lines.

Nothing is smaller than `text-xs`, and form labels are never larger than `text-sm`.

### Timestamps

Lists, feeds, and tables show the short form from `formatShortTime` in `components/tracer/call-format.ts`: the time of day for a moment today in the reporting timezone (`7:28 PM`), a short date for an earlier day this year (`Nov 17`), and a date with its year otherwise (`Dec 31, 2025`). The full timestamp from `formatCallTime` is the element's hover title. Seconds appear only where the moment itself is the subject: Call Detail facts and the Processing timeline. A timestamp never wraps onto a second line.

### Absent values

An absent value is named in muted text: `None` by default, or wording that says what is missing, such as `No Deal`, `No Tracking Number`, or `Not forwarded`. A dash is never a value. A comparison that cannot be made shows nothing.

### Labels

Interface labels are the shortest plain words a client would use: `Lead` rather than `Effective Lead Classification`, `Duration` rather than `Connected Duration`, `Recording` rather than `Recording Availability`. The canonical terms in `CONTEXT.md` remain the language of code, tests, and documentation.

### Width and density

- Reading pages (Home, Workspace Overview, settings, detail pages) cap their content at `max-w-6xl`, centered. Tables may use the full width.
- A table row is one line at 1440px. A column that cannot fit moves behind the row instead of wrapping or forcing a horizontal scroll.
- Panels on one page share a 20px gap.

### Loading states

Each page has its own loading state in `components/tracer/page-loading.tsx`, re-exported by the `loading.tsx` beside the page. It keeps the page's width, shows Skeletons of the page header, stat strip, and ledger, and renders the panels the page always shows with their real headings, so nothing moves when the page arrives. Panels shown only for some roles or states stay out of it. A route group never holds a loading state: Next prefetches only to the first boundary, so a group's state would stand in for every page in the group.

### Actions

- Each page has at most one filled primary Button, and it is the action the page exists for.
- An action that navigates is a link styled with `buttonVariants`, never a Button wrapping a link.

### Forms and actions

- Labels are `text-sm` and sit above their field. Read-only values are a `FactList`, never a read-only input or a `Label: value` sentence.
- Every action that sends a request has its own pending state: its button shows a spinner, is marked busy, and is disabled. Nothing else on the page is disabled while it runs; a page never shares one busy flag across actions.
- A failure is named in the destructive style beside the button that caused it and is that button's accessible description. The entered values stay. A failure from a confirmation dialog appears inside the dialog, which stays open. On success the dialog closes and the confirmation appears once, beside the button that opened it.
- A confirmation appears beside the action that caused it, never in the page header. When the action's button leaves the page with its result (Detach Site, Archive Workspace), the confirmation stays in the same section.
- A disabled action says why in muted text beside it, linked as its accessible description, such as `Restore this Workspace to edit its settings.`
- Field validation that the browser can decide before sending (an empty phrase, an invalid timezone) stays under its field as a `FieldError`.

## ReUI composition rules

- Treat every application page as an operational surface.
- Use the shadcn Sidebar as the application shell, with the account menu at the top and no Workspace switcher. The content header holds the Sidebar trigger, route breadcrumbs (every segment linked but the current page, with Workspace and Call segments named by their records), and the notification popover.
- Prefer dense controls. Every page uses `Panel` from the shared parts for its bordered regions; each Panel is one flat surface and its heading lives in its header bar. Frame and FramePanel remain only on the error pages: the application error page and Call Detail's error and not-found pages.
- Use ReUI Data Grid and Filters for record management. The server-backed starting pattern is [c-data-grid-34](https://reui.io/preview/base/components/c-data-grid-34?ref=mcp).
- Use shadcn Chart with Recharts inside a Panel when no strong ReUI example matches the required multi-series line chart.
- Use semantic Badge variants for state and neutral outline badges for identifiers.
- Render a page's first data on the server and prefetch its primary navigation links in full, so frequently used pages open without Skeletons; each view then revalidates quietly in the background. Use Skeletons in the final region layout only for data that loads after the page renders, such as a new filter, page, or deferred region, together with an action-oriented Empty state and an inline Retry state for every data region.
- Clear the browser's client cache after every successful write, so a prefetched or previously visited page never shows data from before the change; a reload is never required to see it.
- Keep server-paginated list state (search, filters, and page) in the URL so a refresh, a shared link, or a prefetch renders the same page.
- Use no page-load motion on operational screens. Keep installed ReUI motion unchanged and use `transition-colors` for custom hover feedback.
- Installed overlays (Dialog, AlertDialog, Popover, DropdownMenu, Select, Tooltip, Cascader) open and close with their installed enter and exit animations. For viewers who prefer reduced motion, their slide and zoom are pinned to neutral so they only fade.
- Show action confirmations with `StatusMessage`, which `ActionButton` renders beside its button. Each confirmation fades in over 200ms with a 2px rise (opacity only for reduced motion) and replays when the same message repeats, so every save is visibly acknowledged.
- `CollapsibleContent` grows and shrinks between zero and its measured height over 200ms with a fade, instead of snapping open (a fade alone for reduced motion). The panel clips its overflow while it moves, so keep padding and borders on an inner element and leave focus rings at least 3px of room from the panel edge.
- A pressed Button shrinks to 97% over 150ms on the same curve and springs back on release, so every click is felt. Popup triggers (`aria-haspopup`) do not shrink, so their popup stays anchored. The Button transitions colors and `scale` only; focus rings and disabled opacity change instantly.
- Never nest a Card inside a Frame or a Frame inside a Card.

## Application shell

### Global navigation

1. Home
2. Calls
3. Workspaces
4. Reports
5. Users, Operator only
6. Integrations, Operator only

Activity was folded into Calls in M27; `/activity` redirects to Calls.

### Account menu

The top of the Sidebar holds the account menu, replacing a separate brand row and footer card. Its trigger shows the Tracer mark, the user's name, and the current Organization slug in Geist Mono. The menu contains:

1. **Organizations:** the current Organization with its name, slug, and a check, then a disabled New organization action until multiple Organizations are supported
2. **User:** a DiceBear Gaze avatar seeded by the user id, the name, the email, and an outline role Badge
3. **Account Settings**
4. **Sign out**, styled as destructive

The Sidebar has no Workspace switcher; the Workspaces page owns Workspace selection. Account Settings is reached from the account menu rather than occupying primary navigation.

### Workspace navigation

Inside a Workspace (any route under `/workspaces/[id]` except Call Detail's breadcrumb context, which also counts) the Sidebar keeps the account menu and swaps its navigation for that Workspace's pages, so the shell scales as Business HQ domains arrive:

1. **All Workspaces**, a muted back link with a left arrow
2. The Workspace name as a group heading, then **Overview**
3. **Website** group: Site and Forms, with Business Profile shown disabled with a `Soon` Badge once that milestone is scheduled, never before
4. **Phone** group: Calls, Flow (Operator only), with Messages disabled the same way
5. **Reports**
6. **Settings**, Operator only

The Workspace Sidebar replaced the Workspace tabs in M20. Every Workspace page marks its own item as current; Workspace Settings sections all mark Settings. Call Detail keeps the Workspace Sidebar with Calls current. The content header breadcrumbs are unchanged. Outside a Workspace the global navigation above applies.

Client Viewers do not see Flow or Workspace Settings. A one-Workspace Client Viewer lands on that Workspace Overview. A multi-Workspace Client Viewer lands on a Home dashboard scoped to granted Workspaces. Operators land on the global Home dashboard.

### Responsive behavior

- At widths below `md`, the Sidebar becomes a Sheet.
- A `StatStrip` shows two columns, three from `sm`, and every stat in one row from `xl`.
- Record-detail side columns stack below the main content.
- Data grids scroll within their Panel and never create horizontal page scrolling.
- Every action remains reachable at 390px; actions removed from a toolbar move into an overflow menu.

## Page inventory

### Authentication

- Sign In
- Verify Email Code

### Global

- Home
- Calls
- Workspaces
- Reports
- Users, Operator only
- Account Settings
- Integrations, Operator only

### Workspace

- Overview
- Site
- Forms
- Calls
- Flow
- Reports
- Settings

### Record detail

- Call Detail

### Reference

- Pricing guide, Operator only

Workspace creation, user provisioning, report generation, and export requests use dialogs or focused wizards. Export progress and completed downloads appear in a notification popover rather than a separate page.

## Home

Home answers one question: how is every Workspace doing in this range. It was rebuilt in M26 as the Briefing layout the Product Owner chose from a three-way prototype, from the parts in Foundations, capped at `max-w-6xl`.

### Composition plan

1. **Surface:** Operational
2. **Archetype:** Briefing
3. **Container family:** `Panel` from the shared parts
4. **Density:** Dense
5. **Regions, by priority:** `PageHeader`, one `StatStrip`, Leads generated beside Recent Calls, then Workspaces
6. **States:** Region-level Skeleton, Empty, and Retry states
7. **Motion:** None

### Header

- Title: `Home`
- Description: one sentence naming the scope and the range, such as `All Workspaces, the last 7 days.` or `3 Workspaces, all time.`
- Controls on the same row: the date range (7 Days, 30 Days, 90 Days, All Time, and Custom) and Generate Report

### Stat strip

1. **Total Calls:** count in the selected period
2. **Answer Rate:** Answered Calls divided by eligible forwarding attempts
3. **Good Leads:** Calls and Form Submissions classified as Good Lead, using Lead Review before Lead Assessment; the hover definition says how many came from Forms
4. **Average Duration:** average connected talk time, excluding prompts and ringing
5. **Monthly Revenue** (Operator only): the projected revenue of open Deals in scope this calendar month
6. **Profit** (Operator only): revenue minus cost, in the success color when positive and the destructive color when negative

Each Call stat shows its change against the immediately preceding period of equal length when one exists. For Operators, one muted line beneath the strip names the Monthly Cost with its yearly projection and links the Pricing guide. Client Viewers never see cost, revenue, or profit.

### Leads generated

Two thirds of the row at `lg` and wider, full width below.

- Four line series: Total Calls, Answered Calls, Good Leads (Calls and Form Submissions together), and Forms (every Form Submission received, M23)
- Daily points for 7-day and 30-day ranges
- Weekly points for the 90-day range
- Monthly points for All Time
- Custom ranges select the coarsest interval that remains readable
- Tooltip values always include the period label and explicit series name
- Legend remains visible and does not rely on color alone
- Clicking a point opens a Dialog titled with the period that lists every Call and Form Submission in it, newest first, as `ListRow`s. A Call row shows the caller number (or `Unknown caller`), `Call`, the Workspace, and the time, with the effective Lead classification badge or the Call Outcome, and opens Call Detail. A Form row shows the submitter's name, `Form`, the Site hostname and page it was posted from, the Workspace, and the time, with the effective Lead classification badge or a `Held` warning badge, and opens the Workspace's Forms. A weekly or monthly point lists only the days inside the dashboard range. The list loads when the Dialog opens, shows Skeleton rows while loading, `No Calls or Forms in this period.` when empty, and `Calls and Forms are unavailable.` with Retry on failure

### Recent Calls

The remaining third beside the chart. The five newest Calls in scope, each a `ListRow`: the caller number (or `Unknown caller`), then the Workspace, the short start time with the full timestamp on hover, and the connected duration on the detail line. The badge on the right is the effective Lead classification, or the Call Outcome when there is none. A row opens Call Detail with the global Calls list as its source. The panel action `View Calls` opens Calls with the current range as the Started filter.

### Workspaces

Shown only when the user can access more than one Workspace. One `ListRow` per Workspace: the name, the Tracking Number (or `No Tracking Number`) beneath it, and on the right the Calls, then the Good Leads and the answer rate when there were Calls (both hidden below `sm` so the name stays readable), and, for Operators, this month's profit. A row opens that Workspace Overview. The panel action `View all` opens Workspaces.

### States

- **No Workspaces, Operator:** Explain that Tracer needs an imported Twilio number and offer `Create Workspace`.
- **No Calls:** Keep the stats at zero (`None` where a rate or average cannot be computed) and explain that activity appears after the first inbound Call.
- **Loading:** A range change shows the strip and chart as Skeletons in their final layout.
- **Partial error:** Fail only the affected region and show Retry without blanking the page. Without analytics, Recent Calls spans the full width.

## Calls

Calls answers one question: which Calls came in, and what happened on each.

### Composition plan

1. **Surface:** Operational
2. **Archetype:** Table-backed management
3. **Container family:** `PageHeader`, then one `Panel` holding the search and filter row, the ledger, and pagination
4. **Density:** Dense, one line per row
5. **Regions, by priority:** `PageHeader` with the export actions, the search and filter row, then the server-backed Calls grid
6. **States:** Data Grid Skeleton rows, filter-aware Empty state, and inline Retry
7. **Motion:** None; a background refresh updates rows in place

Calls serves both browsing history and watching what just happened. It absorbed Activity in M27: the list refreshes every 30 seconds while the browser tab is visible, pauses while it is hidden, and refreshes at once on return when the last load is 30 seconds old. A refresh rereads the same page, sort, search, and filters without Skeletons and keeps the scroll position; a failed refresh keeps the rows and the next one tries again. The per-Call steps Activity expanded are on Call Detail's Processing timeline.

### Header and actions

- Title: `Calls`
- Description: matched Call count in the active scope
- Primary action: Export Recordings
- Secondary action: Export CSV
- Global page includes a Workspace filter; Workspace Calls fixes the scope and omits that filter

Both exports operate on the current scope, date range, search, and filters. Tracer does not use row-selection checkboxes in the first release. Before creating an export, a confirmation shows matched Calls, retained Recordings, expired media, purged media, and calls without recordings. A Recording ZIP omits expired and purged media, and its `manifest.csv` names each omitted Recording's reason, with Purged kept distinct from Expired. A Recording export is limited to 500 retained Recordings; above that, the confirmation blocks the export and asks the user to narrow the filters.

### Search and filters

Use ReUI Filters with the server-backed Data Grid.

- Search: caller phone number or Workspace name
- Date range
- Workspace
- Call Outcome
- Effective lead classification
- Lead-score range
- Recording availability
- Analysis status
- Minimum and maximum connected duration

Basic filters remain visible in the toolbar. Less common combinations open in the advanced filter popover. Both edit the same filter query.

### Data grid

Columns:

1. Started, the short time with the full timestamp on hover
2. Caller
3. Workspace
4. Outcome
5. Duration, `None` before the Call connects
6. Lead, `None` until a Lead classification exists

Every row is one line. The Lead Score, Recording availability, Play Recording, and Download MP3 sit behind the row on Call Detail. Below `md` only Started, Caller, and Outcome show, sized to their content, so the grid fits a 390px screen without scrolling. Rows use server-side pagination and sorting. Started sorts descending by default. Selecting a row or its Started link opens Call Detail.

### Call Outcomes

Use one canonical outcome everywhere:

- **Answered:** The destination connected
- **Voicemail:** Tracer successfully captured a voicemail instead of connecting the destination
- **Missed:** The destination was reached but did not answer, including busy or declined, and no voicemail was captured
- **Abandoned:** The caller ended before destination connection or voicemail capture
- **Blocked:** The caller failed or did not complete the spam gate
- **Failed:** Tracer or Twilio could not execute the Call Flow

Provider-specific status remains diagnostic metadata and does not appear as a competing top-level outcome.

### States

- **No Calls:** Explain that Calls appear after inbound traffic reaches an assigned Tracking Number.
- **No matches:** Preserve filters and offer `Clear Filters`.
- **Loading:** Use Data Grid Skeleton rows with stable column widths.
- **Fetch error:** Render the error and Retry inside the grid without removing the toolbar.
- **Expired or Purged Recording:** Keep the Call row. Call Detail shows the Recording as Expired or Purged, Purged ahead of Expired, without Play Recording or Download MP3. The Recording availability filter offers Purged beside Expired.

## Call Detail

Call Detail answers one question: what happened on this Call, and was it a lead.

### Composition plan

1. **Surface:** Operational
2. **Archetype:** Reader with a now-playing bar
3. **Container family:** `Panel` from the shared parts
4. **Density:** Default for reading, dense for metadata and controls
5. **Regions, by priority:** Header, verdict strip, Transcript, now-playing bar, then a rail of Call facts and the Processing timeline
6. **States:** Independent media, Transcript, analysis, and timeline states
7. **Motion:** No entrance; only playhead, seek, installed control feedback, and the shared Collapsible height transition on the rail sections and lead details

### Header

Two rows. The first names the Call and holds its controls; the second gives its context:

- A back icon link to the list the Call was opened from
- Primary identity: caller phone number, or `Unknown caller`
- Badges: Call Outcome and effective lead classification
- Context, on the second row: Workspace, linked to its Overview, Tracking Number, and start time
- Previous and next Call steps that name the Call they go to, as its caller number and time of day, with the date in the accessible name; a step with no Call reads `None` and is disabled; on phones the steps are icon only; the steps preserve the source list's filters
- A Call actions menu holding Download MP3, Export Call, and the Operator-only Purge Media

### Verdict strip

A Panel directly under the header that answers "what was this Call" before the reader scrolls:

- The effective lead classification, labeled automated until a Lead Review exists
- The Lead Assessment score and its one-sentence summary
- Who reviewed the Call and when, or that the estimate is not yet reviewed
- A `Details` toggle that expands the strip into the Lead Review and the full Lead Assessment, side by side on wide screens, Lead Review first

### Transcript and rail

The Transcript is the page. It takes the main column, stays pinned while the rail scrolls, and keeps its own bounded, scrolling list. A rail beside it holds Call facts, open by default, and the processing timeline, closed by default, each in a Panel whose header bar is one line level with the Transcript's and holds its expand and collapse toggle.

### Now-playing bar

The Recording player is a bar pinned to the bottom of the content, the way music players keep their transport in reach while reading:

- A compact mirrored waveform, one lane: Caller bars rise above the center line in the first chart color and Business bars fall below it in the second, played bars at full strength, a playhead, and click or drag to seek; a single-channel Recording mirrors its one `Mixed audio` lane
- Lane labels in the left gutter with each party's share of the spoken time when a Transcript exists
- A seek control with elapsed and total time at its ends
- A centered transport: back ten seconds, play or pause, forward ten seconds
- Who is speaking, from the Transcript, and whether the audio is dual-channel, on the left
- Playback speed, mute, and volume on the right

Generate waveform peaks in Trigger.dev after a verified R2 Recording upload. Store derived peak data in R2. Peaks are not authoritative audio and expire or are purged with the Recording. The player must expose equivalent keyboard controls and text labels; the waveform is not the only way to seek.

### Transcript

- Group text into timestamped speaker turns labeled Caller or Business
- Selecting a timestamp or turn seeks playback to its start
- Highlight the active turn during playback
- Auto-scroll while following playback within a bounded Transcript region, so following never scrolls the page, but stop forced scrolling after the user manually moves away
- Offer a `Resume Follow` action when follow mode is paused
- Search within Transcript text
- Evidence snippets referenced by the Lead Assessment link to and emphasize the matching turn
- Do not expose full Transcript content after its 12-month retention period

### Lead Assessment

Show the immutable AI result in the verdict strip's details:

- Good Lead, Not Good Lead, or Uncertain
- Lead score from 0 to 100
- Concise summary
- Rationale
- Timestamp-linked evidence snippets
- Model-processing timestamp

The rationale and evidence reproduce Transcript content, so they are removed with the Transcript when media expires or is purged; the Rationale heading then does not render, while the classification, score, summary, and processing timestamp remain.

State clearly that the assessment is automated. Pending, failed, skipped, and unavailable are processing states, not lead classifications.

### Lead Review

When present, place Lead Review beside the AI assessment in the verdict strip's details, before it, and label it as the reporting result:

- Classification: Good Lead, Not Good Lead, or Uncertain
- Optional Operator note
- Reviewer and review time
- No replacement human numeric score
- Operator action to update the current review
- Client Viewers can read but cannot edit

### Call facts

A `FactList` in the rail, naming an absent value (`None`, or `Not forwarded` for the Destination Number) instead of printing a dash:

- Call start and end
- Total and connected duration
- Tracking Number dialed
- Destination Number used
- Workspace
- Call Outcome
- Spam-gate result
- Recording and retention status
- Twilio call identifier, Operator only

### Processing timeline

Use a compact ReUI Timeline in the rail, closed by default, for webhook receipt, routing, Recording transfer, waveform generation, transcription, Lead Assessment, and Lead Review. Failures show a concise error and an Operator-only Retry when the operation is recoverable.

### States

- **Recording processing:** Player-shaped Skeleton with processing status.
- **Recording unavailable:** Explain whether recording was disabled, failed, or expired.
- **Transcript processing:** Preserve the player and show Transcript Skeleton rows.
- **Transcript failed:** Show Retry to Operators and a neutral unavailable message to Client Viewers.
- **Analysis pending or failed:** Keep the Transcript usable and isolate the analysis state.
- **Single-channel fallback:** Label the waveform `Mixed audio` and retain Transcript speaker labels when provided by transcription.
- **Recording expired:** Keep Call facts and the assessment summary, explain that media is removed 12 months after the Call, and show the expiry date in the Recording fact.
- **Purged media:** Keep Call facts, the assessment summary, classification, and score, and the Lead Review; remove audio, waveform, Download MP3, Transcript text, Transcript-derived evidence, and rationale; label the purge time in the Recording fact and end the processing timeline with Media purged. Stages that can no longer run after a purge do not show as pending. A purge takes precedence over expiry.

### Purge Media

Purge Media is Operator only and uses an AlertDialog with explicit irreversible confirmation: the destructive Purge Media button stays disabled until the Operator ticks the acknowledgement checkbox "I understand this permanently deletes this Call's media", which is cleared each time the dialog opens. It deletes Recording audio, waveform peaks, the MP3, Transcript content, the evidence snippets and rationale that reproduce Transcript text, any copy of the audio still at Twilio, and any unexpired export ZIPs that include the Recording. It preserves Call metadata, Call Outcome, the Lead Assessment summary, classification, and score, Lead Review, and aggregate analytics. Client Viewers cannot purge content and never see the action.

- Placement: a destructive item in the Call actions menu, shown only while a Recording exists whose media has neither expired nor been purged
- Confirmation: the AlertDialog states that the purge cannot be undone, lists what is deleted and what is kept, and purges nothing until the destructive action is confirmed
- Pending: the confirm action shows a Spinner and `Purging...` and both actions are disabled
- Success: the dialog closes and Call Detail shows the purged media state
- Conflict: when the media was already purged, expired, or has no Recording, the dialog explains which and Call Detail refreshes
- Other failures: the dialog stays open with a concise error so the Operator can try again

## Workspaces

Workspaces answers one question: which Workspaces need an Operator, and how is each of the rest doing.

### Composition plan

1. **Surface:** Operational
2. **Archetype:** Table-backed management
3. **Container family:** `PageHeader`, then one `Panel` holding the State chips and search, the ledger, and pagination
4. **Density:** Dense, one line per row
5. **Regions, by priority:** `PageHeader` with Create Workspace, the Workspace State chips and search, then the server-backed triage ledger
6. **States:** Server-rendered first page, in-place refresh after each action, Skeleton rows for later filter or page changes, first-Workspace Empty state, and inline Retry
7. **Motion:** None

### Header and filters

- Title: `Workspaces`
- Description: Setup Required, Active, and Archived Workspace counts
- Primary action: Create Workspace
- Search: Workspace name, Tracking Number, or Destination Number
- Filter: Workspace State as chips with counts (All, Setup Required, Active, Archived); Client Viewers see no Setup Required chip

### Triage ledger

One table grouped in triage order, each group with a collapsible heading and count:

1. **Needs attention:** Setup Required Workspaces and Active Workspaces whose attention roll-up asks for an Operator
2. **Running:** the remaining Active Workspaces
3. **Archived:** collapsed unless the Archived chip is selected

Columns:

1. Workspace: name and Workspace State Badge, with the reporting timezone on hover
2. Tracking Number, in Geist Mono, with the Destination Number on hover; `No Tracking Number` until one is assigned
3. Calls (30d)
4. Good Leads (30d)
5. Lead Rate: Good Leads over Calls as a bar and percentage, `None` without Calls
6. Last Call: the short time in the reporting timezone with the full timestamp on hover, `No Calls` before the first
7. Attention: `Next: <requirement>` from the setup checklist while Setup Required, otherwise the analytics roll-up (Healthy, Needs attention, or Not applicable) as a status dot with its reason beside it, such as `Site Down` or `No accepted Twilio webhook yet`, truncated with the full text on hover
8. Row action: Resume Setup while Setup Required for Operators, otherwise Open

Every row is one line. Counts and rates use tabular figures, not monospace.

Workspace State and attention are separate. State describes lifecycle; attention reports whether Twilio, routing, or the linked Site needs an Operator, and the analytics module owns that rule so every view agrees. Selecting a row opens Workspace Overview.

### Workspace States

- **Setup Required:** Creation or Twilio configuration is incomplete
- **Active:** One active Number Assignment and one publishable Call Flow are in service
- **Archived:** Routing configuration is read-only and historical data remains available

Tracer has no Paused state in the first release.

### Create Workspace wizard

Use a focused wizard Dialog with ReUI Stepper and five labeled steps: Basics, Site, Number, Routing, Review. Each creation or resume opens a fresh wizard.

Each step after the one the wizard opens on slides 8px in from the side it travels from over 200ms with a fade: forward steps from the right, and Choose another number back from the left (a fade alone for reduced motion). The opening step does not move, so the wizard has one entrance.

#### Step 1: Basics

- Workspace name
- Reporting timezone

#### Step 2: Site

- List the connected account's Sites with a preview thumbnail, primary hostname, last deployment, and 30-day visits, five per page with Previous and Next and a hostname search
- Each Site is Available or shows `Linked to <Workspace>` and cannot be chosen
- Skip is always available; a Workspace needs no Site to activate
- When Cloudflare is not connected, the step explains that and links Operators to Integrations
- Resume Setup shows the current Site Link read-only with a Change action

#### Step 3: Number

- Refresh United States and Canadian numbers from the connected Twilio account
- Select one number not actively assigned to another Workspace
- Store and display numbers from canonical E.164 values
- Show locality and capabilities when available
- Explain that Tracer will manage the selected number's voice webhook
- Snapshot the number's existing voice configuration for later restoration

#### Step 4: Routing

- Destination Number
- Recording enabled or disabled
- Mandatory disclosure preview when recording is enabled
- Spam gate enabled or disabled
- Whisper enabled or disabled, with message when enabled

These options generate the initial constrained Call Flow. The visual Flow canvas is not embedded in the wizard.

When Resume Setup reopens a Workspace that already has a published Flow Version, such as after Detach Number, the wizard keeps that Flow. A new Destination Number is written into its Forward Call step in a draft, so activation dials the new number and keeps the rest of the Flow. Spam gate and whisper show the Flow's state read-only with an Edit Flow link, as in Workspace Settings.

#### Step 5: Review

- Summarize all settings and the generated Call Flow
- Validate number assignment, Destination Number, and publishability
- Primary action: Create and Activate
- Show progress while Tracer saves the Workspace and updates the Twilio webhook

If the Workspace record is created but external configuration does not complete, preserve it in Setup Required with a clear Retry path. Do not hide partial setup or claim activation succeeded.

### Archive and number replacement

- Both actions require explicit confirmation and are Operator only.
- Tracer never releases a Twilio number.
- Tracer restores the voice configuration captured when the number was attached.
- Number replacement ends the current Number Assignment and starts a new one without deleting Workspace history.
- New attachment failure leaves the Workspace Setup Required with no Number Assignment and provides a Retry path.
- Any Twilio failure during number replacement aborts the replacement and keeps the current Number Assignment Active, for the same reason.
- Restoration failure during archive aborts the archive: the Workspace stays Active with its Number Assignment intact, and the Operator sees the provider error with Retry. Tracer never ends an assignment while Twilio still points at it.

### States

- **No Workspaces:** Explain the Twilio prerequisite and offer Create Workspace.
- **No matches:** Preserve filters and offer Clear Filters.
- **Twilio unavailable:** Keep known Workspaces visible and disable new attachment with an integration error.
- **Setup Required:** Emphasize Resume Setup as the row's primary action.

## Workspace Overview

Workspace Overview answers how one Workspace is doing and whether it is routing. It was rebuilt in M28 as the Briefing layout scoped to one Workspace, with a right rail the Product Owner chose from a three-way prototype (Briefing, Health first, Side rail), from the parts in Foundations, capped at `max-w-6xl`.

### Composition plan

1. **Surface:** Operational
2. **Archetype:** Briefing with a right rail
3. **Container family:** `Panel` from the shared parts
4. **Density:** Dense
5. **Regions, by priority:** `PageHeader`, one `StatStrip`, then a main column (Leads generated, Recent Calls) two thirds wide beside a rail (Routing health, Site, Call Flow, Business)
6. **States:** Region-level Skeleton, Empty, and Retry states
7. **Motion:** None

### Header

- Title: the Workspace name
- Description: the Workspace State Badge and one phrase naming the range and reporting timezone, such as `the last 30 days in America/Chicago`; while setup is incomplete, the timezone alone
- Controls on the same row: the date range (7 Days, 30 Days, 90 Days, All Time, and Custom), hidden while setup is incomplete
- Operators: Workspace Settings, then Edit Flow (Active), Resume Setup (Setup Required), or Restore (Archived)
- Client Viewers: Reports and Generate Report scoped to this Workspace and its reporting timezone

### Stat strip

1. **Total Calls**
2. **Answer Rate**
3. **Good Leads**, with the Forms share in the hover definition
4. **Average Duration**
5. **Visit-to-Call** when a Site is linked: Calls divided by the Site's Visits, with both counts in the hover definition
6. **Profit** (Operator only), in the success color when positive and the destructive color when negative

The Call stats use Home's definitions and show their change against the preceding period. For Operators, one muted line beneath the strip names the Monthly Cost with its yearly projection and the Deal. Client Viewers never see cost, profit, or the Deal.

### Main column

- **Leads generated:** the same four-series chart as Home in the Workspace reporting timezone, with the same period Dialog limited to this Workspace. Workspace Overview does not include the fleet-level Workspace performance grid.
- **Recent Calls:** the five newest Calls, each a `ListRow` with the caller number (or `Unknown caller`), the short start time with the full timestamp on hover, the connected duration, and the Call Outcome badge. A row opens Call Detail; the panel action `View Calls` opens Workspace Calls over the current range.

### Rail

- **Routing health:** the Twilio webhook health Badge in the panel header; the Tracking Number, Destination Number, last successful inbound Call, and Number Assignment start as a two-column fact list; and the Recording, Spam gate, and Whisper settings on one muted line. A webhook Warning appears inside the panel with an Operator-only Review Number Settings action. Lifecycle state and health remain separate.
- **Site:** the preview thumbnail, primary hostname, and Site Health Badge, then Visits, Search Visibility (`42 of 100`, or `No score yet`), the last check, and the last deploy. The panel action `View Site` opens the Site page. Without a Site Link the panel is one line, `No Site is linked to this Workspace.`, with Link Site for Operators.
- **Call Flow:** the published graph read-only as a spine: the main path (next, Open, Pass, Answered) runs top to bottom, each step with its icon, title, and detail line, and every other branch hangs beneath its step as an exit chip naming the branch in its tone and where it leads. The panel header carries the version Badge and, for Operators of an Active Workspace, Open Flow.
- **Business** (Operator only): the Business name, contact, niche, and city above the city's location map, with Edit Business opening Site settings. Without a Business it shows a one-line explanation.

### States

- **Setup Required:** No stat strip or chart. A Setup Required panel lists each requirement with a check icon when complete and an empty circle when not, each with its state as screen-reader text, above the rail panels.
- **No Calls:** Keep configuration visible and explain that Calls appear after the first inbound Call.
- **Routing warning:** Keep analytics usable and isolate the warning in routing health with an Operator-only recovery action.
- **Archived:** Keep historical analytics and Calls readable, label the archived date beneath the header, offer Restore only to Operators, and remove live-routing actions.

## Site

Site answers one question: is this Workspace's Site up, and is it bringing in Calls.

### Composition plan

1. **Surface:** Operational
2. **Archetype:** Reading page with a hero, capped at `max-w-6xl`
3. **Container family:** `Panel` from the shared parts
4. **Density:** Dense
5. **Regions, by priority:** `PageHeader`, the Site preview, one `StatStrip`, Traffic and Calls, Top pages beside Referrers, Performance beside Search, then Deal and cost and Hosting for Operators
6. **States:** Region-level Skeleton, Empty, and Retry states; No Site; Preview pending; Syncing; Cloudflare disconnected
7. **Motion:** None

The Site page is `/workspaces/[id]/site`, reachable from the Website group of the Workspace Sidebar and from the Overview Site summary. It shows the linked Site; Workspaces without a Site Link show an Empty state with Link Site for Operators. Every region is a Panel with a header bar, except the Site preview, which is an untitled Panel region.

### Header

- Title: the Workspace name
- Description: the Workspace State Badge, `Tracking <number>` or `No Tracking Number`, the primary hostname, and the reporting timezone
- Controls on the same row: the date range, Replace Site (Operators), and Open Site, the primary action, which opens the apex URL in a new tab

### Hero preview

An untitled Panel region named `Site preview`. Left, the preview image at 16:10, cropped from the top, linking to the Site in a new tab with an `Open` affordance on hover. Right, a `FactList`: the Site Health Badge with its Warning or Down reason as one sentence beside it, Uptime over 30 days with the median response time (`No checks yet` before the first), Last check (`No check yet`), Last deploy, Hostnames (apex, then www), for Operators the Worker name, and Site Link since. Beneath the image, the capture time: `Preview captured 2 hours ago`, `Preview pending` while the first capture runs, or `Preview failed at <stage>: <reason>` when the last sync failed. Health rules are in the roadmap M20 note.

### Stat strip

One `StatStrip`, each stat with its definition on hover:

1. **Visits:** sessions on the Site
2. **Page Views:** pages loaded on the Site
3. **Calls:** Calls to the Tracking Number over the same range
4. **Visit-to-Call:** Calls divided by Visits, `None` without Visits

No stat takes an accent color.

### Traffic and Calls

One two-series line chart in the Workspace timezone: Visits in the muted series and Calls in the brand accent, dashed, with the same legend, sr-only table, and daily or weekly interval rules as Leads generated.

### Pages and referrers

Two Panels side by side. Top pages lists up to eight paths with page views as a muted proportional bar behind the mono path; Referrers lists up to eight hosts the same way, with `(direct)` for empty referrers and the device split in one line beneath (`No device data` without any). Without page views each reads `No page views in this range.`

### Performance

Largest Contentful Paint, Interaction to Next Paint, and Cumulative Layout Shift at the 75th percentile over the range, each with a Good or Needs work Badge at the Core Web Vitals thresholds (2.5 s, 200 ms, 0.1), or `No samples` when there are none.

### Search (M21)

Beside Performance: the Search Visibility score as `42` with a muted `/100` (`No score yet` without one), a 30-day sparkline, and a table of Keywords with weight, position, and 7-day change (a success Badge up, a destructive Badge down, a muted `0`, and nothing when there is no comparison). A Keyword without a position reads `Not ranking`, `Not checked`, or `Check failed`. The 7-day change compares the latest check with the newest check at least seven days older, since checks run weekly. Operators get a `Check Rankings` outline button at the right of the caption row, the Hosting panel's pattern, which starts a check for this Site and confirms `Rankings check started. New positions appear within a few minutes.` beside it. Before the first rank check the panel reads `No rankings yet`, with a Keywords link for Operators. Before M21 ships the panel is omitted, never shown empty.

### Deal and cost (M22, Operator only)

Deal, Cost, and Profit per month in a three-column `FactList`, with Add, Edit, and End Deal in the panel header and profit in the success or destructive color. One line beneath names what cost includes for the month, the cost per Good Lead when there are Good Leads, and links the Pricing guide. Hidden from Client Viewers.

### Hosting (Operator only)

Refresh Preview, then Worker requests and errors over 7 days as facts (`None` before they are synced), hostname certificates as a count Badge, and the last ten deployments with short version, source, time, and a `Live` Badge on the current one (`No deployments recorded.` without any). Hidden from Client Viewers.

### States

- **No Site:** Empty state with the No Workspaces line art, Link Site for Operators, and `No Site is linked to this Workspace` for Client Viewers.
- **Syncing:** before the first sync, `First sync in progress` above the stat strip and chart as Skeletons.
- **Preview pending:** the hero shows a Skeleton at 16:10 with the capture status.
- **Cloudflare disconnected:** keep the last synced data and show a warning line in the hero with a link to Integrations for Operators.
- **Down:** the hero Badge reads Down with the last check time; analytics stay readable.

## Forms

Forms answers one question: which Form Submissions came in from this Workspace's Site, and where did each one go.

### Composition plan

1. **Surface:** Operational
2. **Archetype:** Table-backed management
3. **Container family:** `PageHeader`, then one `Panel` holding the ledger
4. **Density:** Dense, one line per row
5. **Regions, by priority:** `PageHeader`, then the Form Submissions ledger with expandable rows
6. **States:** No Form Submissions, No Site, inline action error
7. **Motion:** None

The Forms page is `/workspaces/[id]/forms`, the Website group's second item in the Workspace Sidebar. It lists the Workspace's Form Submissions newest first. Client Viewers read the same ledger without actions or the Forwarding Recipients.

### Header

- Title: `Forms`
- Description: the Form Submission count, with a warning Badge `N held for approval` while any submission is Held

### Ledger

Columns:

1. Received: the short time in UTC with the full UTC timestamp on hover, because the list carries no Workspace timezone
2. Name
3. Contact: the phone in Geist Mono, then the email muted on the same line
4. Fields: every field except Name, Phone, and Email as `Key: value` on one muted, truncated line
5. Forwarding: `Forwarded`, `Forward failed` with the provider's reason beside it, `Not forwarded` when the Workspace had no Forwarding Recipients, `Held`, or `Rejected`
6. Lead: the effective classification Badge, `Awaiting approval` while Held, with the reviewer's note beside it
7. Row actions

Every row is one line; long values truncate with the full text on hover, and an absent Contact or Fields value reads `None`. `Details` on any row expands it to a definition list of the page, the recipients (`No recipients` when there were none), the forwarding time, and every field in full.

### Row actions (Operator only)

- `Approve` and `Reject` on a Held row; approving forwards and counts it, rejecting reviews it as Not Good Lead and never forwards it
- `Review` opens a small popover with the Lead classification and an optional note, mirroring the Call Lead Review; `Clear review` returns the row to the default Good Lead
- `Resend` on a `Forward failed` or `Not forwarded` row

Every action replaces the row with the submission the route returns. While it runs, the pressed button is busy and the row's other actions wait. A failed action names the failure in the destructive style on a line directly beneath its row and leaves the row unchanged.

### States

- **No Form Submissions:** Empty state with the No Workspaces line art explaining that submissions appear when the linked Site's contact form posts with the Forms key.
- **No Site:** the same Empty state saying the Workspace has no linked Site and pointing to Workspace Settings.

## Workspace Flow

Workspace Flow answers one question: what happens when someone calls this Workspace's Tracking Number.

### Composition plan

1. **Surface:** Operational tool
2. **Archetype:** Three-pane builder
3. **Container family:** A toolbar row above one bordered React Flow canvas
4. **Density:** Dense
5. **Regions, by priority:** the Publish toolbar, then the canvas with the inspector, validation issues, and node palette docked inside it
6. **States:** Canvas Skeleton, empty draft guidance, validation errors, and save or publish Retry
7. **Motion:** React Flow pan and zoom only; no entrance animation

### Permissions and versions

- Operator only
- One immutable published Flow Version per Active Workspace
- At most one editable draft based on the published version
- Saving a draft does not affect live calls
- Publishing is atomic and disabled until validation passes
- A Call pins the Flow Version active when the Call begins
- Prior published versions remain read-only for historical diagnosis

### Layout

#### Publish toolbar

- Draft (with the version it is based on) or Published status
- Saving state
- Publishable, or the live issue count
- Discard Draft
- Version history
- Primary action: Publish

#### Node palette

A compact chip row docked at the top-left of the canvas lists only supported nodes, each with an icon and a hint on hover. Nodes unavailable because of graph constraints remain visible but disabled with a reason.

#### Canvas

The React Flow canvas lays the flow out as a tree: each step sits one layer below its parent and sibling branches fan out side by side, so positions are derived from the graph and nodes are never dragged. A node shows its icon, title, detail line, Outcome Badge, and issue count; a branch edge is labeled and colored by its tone (Open, Pass, and Answered success; Closed and Missed warning; Blocked and Failed destructive; `next` neutral and unlabeled). The canvas supports pan, zoom, fit view, keyboard selection, and connection creation. It does not permit loops or arbitrary handles. React Flow chrome follows the active theme tokens.

#### Inspector

Selecting a node docks its configuration over the right edge of the canvas, headed by the node's icon and title. Changes save to the draft. The inspector shows field-level validation and the node's expected branches, with targets named by their title and detail.

### Node catalog

1. **Incoming Call:** Fixed start node; exactly one
2. **Recording Disclosure:** Required when Workspace recording is enabled; its spoken text starts as the default sentence and is editable like other prompts
3. **Business Hours:** Optional Open and Closed branches
4. **Keypad Gate:** Optional Pass and Blocked branches; a wrong digit or timeout replays the prompt once, then follows Blocked, and a caller hang-up during the gate is Blocked
5. **Forward Call:** Required destination routing with Answered, Missed, and Failed paths
6. **Whisper:** Optional text-to-speech message for the business before caller connection; it must lead directly to a Forward Call and is heard only by the business after it answers
7. **Voicemail:** Optional terminal capture reached from Closed or Missed paths
8. **Outcome:** Fixed terminal nodes for Answered, Voicemail, Missed, Abandoned, Blocked, and Failed

### Business Hours

- Use the Workspace reporting timezone
- Support recurring weekly open windows
- Use English text-to-speech prompts in the first release
- Support explicit date overrides for one-off open or closed periods
- Enter overnight windows as segments on their respective calendar days; a window may end at 24:00 so an overnight segment reaches midnight
- Choose window and override times in 15-minute steps; a window includes its start and excludes its end
- A date override replaces that date's weekly windows: a Closed override closes the whole day, and several Open overrides on one date combine
- Evaluate open or closed once, when the Call starts
- Do not integrate external calendars or recurring holiday libraries in the first release

### Text-to-speech prompts

Disclosure, keypad instructions, whisper, and voicemail greeting use text-to-speech.

- Editable text with concise character guidance
- Sixteen English Amazon Polly voices, 8 female and 8 male, labeled by name, accent, and gender
- Preview action using the browser's speech synthesis, labeled as an approximation of the selected Twilio voice
- No uploaded prompt audio in the first release
- Recording disclosure includes required compliance wording whenever recording is enabled

### Voicemail

- Configurable English text-to-speech greeting
- Caller-only Recording with a single waveform lane
- Maximum capture length of 120 seconds
- Stop after 5 seconds of detectable silence or when the caller presses `#`
- Successful capture, a completed recording with at least 1 second of audio, produces the Voicemail Call Outcome
- Without a usable capture the Call is Missed after a Forward Call Missed branch and Abandoned after Business Hours Closed; a Twilio recording error is Failed
- At least 15 seconds of captured speech makes it eligible for Transcript and Lead Assessment
- Recording, Transcript, and derived waveform peaks follow the same 12-month retention policy

### Publish validation

A draft is publishable only when:

- It has exactly one Incoming Call start
- Every possible path reaches exactly one valid Outcome
- It contains no cycles
- Recording Disclosure is present when recording is enabled
- Every Whisper leads directly to a Forward Call
- Business Hours has both Open and Closed paths
- Keypad Gate has both Pass and Blocked paths
- Forward Call has Answered, Missed, and Failed handling
- Required prompt text and node settings are valid
- The active Number Assignment and Destination Number are valid
- Voicemail is reachable only from supported paths

Validation runs on every change. The toolbar shows Publishable or the issue count, and the issues dock at the bottom-left of the canvas, each naming the affected step and selecting it when chosen. The first release does not include branch simulation or real test calls.

### States

- **No draft:** Show the published graph read-only with Edit Flow.
- **Unsaved changes:** Show saving status without blocking canvas work.
- **Invalid draft:** Preserve the draft and disable Publish; never discard invalid work automatically.
- **Publish failure:** Keep the published version active and the draft intact, and name the failure beside Publish, which stays available to try again.
- **Publish unavailable:** Say beside Publish why it is disabled: the Workspace is not yet Active, no Draft is open, or the Draft has issues to fix.
- **Edit Flow, Discard Draft, or Version history failure:** Name the failure beside the action, inside its dialog when it has one, and change nothing.
- **Archived Workspace:** Show historical Flow Versions read-only.

## Reports

Reports answers one question: where are the reports and exports I asked for, and are they ready.

### Composition plan

1. **Surface:** Operational
2. **Archetype:** Table-backed history
3. **Container family:** `PageHeader` with Generate Report, then one `Panel` holding the history grid and pagination
4. **Density:** Dense, one line per row
5. **Regions, by priority:** `PageHeader` with Generate Report, which opens the report generator, then the report history Data Grid
6. **States:** Generator validation, history Skeleton rows, Empty state, and inline Retry
7. **Motion:** None

### Scope

- Global Reports allows one or more Workspaces selected from the user's accessible set.
- Workspace Reports fixes scope to the current Workspace.
- A multi-Workspace PDF contains a combined summary followed by clearly separated Workspace sections.
- CSV detail includes a Workspace column.
- Revoking an Access Grant immediately prevents future report access even when a download link has not expired.

### Report periods

- Previous Week, Monday through Sunday in the selected reporting timezone
- Previous Month, using a completed calendar month
- All Time
- Custom Range

Single-Workspace reports use the Workspace reporting timezone. Multi-Workspace reports require one document timezone and default to the requesting user's account timezone. The selected timezone appears in the report.

### Generate Report

Use a focused Dialog with:

- Workspace multi-select when global
- Period preset or custom date range
- Document timezone when multiple Workspaces are selected
- PDF enabled by default
- Optional CSV detail
- Matched Call count preview
- Primary action: Generate Report

Generation is asynchronous. Closing the Dialog does not cancel the job. Completion or failure appears in the notification popover and report history.

### PDF content

1. Tracer orb and wordmark cover
2. Generated time, report period, timezone, and Workspace scope
3. Total Calls
4. Answer Rate
5. Good Leads
6. Lead Rate
7. Average Connected Duration
8. Three-series call trend
9. Call Outcome distribution
10. Effective lead classification distribution
11. Per-Workspace comparison when applicable
12. Concise notable Good Lead list

The PDF does not append every Call row. It labels automated Lead Assessments as estimates and applies Lead Review precedence in reported classifications.

### CSV content

The CSV contains every matching Call with:

- Call identifier
- Workspace
- Tracking Number dialed
- Caller number
- Start time in report timezone
- Call Outcome
- Total duration
- Connected duration
- Effective lead classification
- AI lead score when available
- Lead Review presence
- Recording availability
- Transcript availability

### Report history

Columns:

1. Requested: the short time with the full timestamp on hover
2. Scope
3. Period, truncated with the full text on hover
4. Files
5. Status, with a Failed reason truncated beside the Badge
6. Expires: a short date, or `None`
7. Row actions

The history lists only the requester's own jobs, so the requester appears in View Parameters rather than as a column. Download actions show an icon and the file label (`PDF`, `CSV`, `ZIP`) with the accessible name `Download PDF` and so on, so every row is one line at 1440px. Below `md` the grid shows only Period, Status, and Actions, and each row's actions (Download for each file, Regenerate or Retry, and View Parameters) move into one `Report actions` menu, so nothing scrolls sideways at 390px. Rows support Download, Regenerate, and View Parameters while authorization remains valid. Generated PDF, CSV, and ZIP artifacts remain in R2 for 7 days. A Recording ZIP or Export Call that includes a Recording whose media an Operator purges expires at the purge, so its row shows Expired with Regenerate, and the regenerated export omits that Recording as Purged. Job metadata and parameters remain for 90 days.

### States

- **No reports:** Explain on-demand generation and offer Generate Report.
- **Generating:** Show job status in history without blocking the page.
- **Failed:** Show a concise reason and Retry when recoverable.
- **Expired:** Keep the history row during metadata retention and offer Regenerate.
- **No matching Calls:** Prevent generation and explain how to change scope or period.

## Users

Users answers one question: who can sign in to Tracer, and which Workspaces can each one see.

### Composition plan

1. **Surface:** Operational
2. **Archetype:** Table-backed management
3. **Container family:** `PageHeader`, then one `Panel` holding the toolbar, grid, and pagination
4. **Density:** Dense, one line per row
5. **Regions, by priority:** `PageHeader` with Provision User, the search and filters, then the server-backed user grid
6. **States:** Server-rendered user list, in-place refresh after each action, Data Grid Skeleton rows only while reloading after a Retry, first-user protection, and inline Retry
7. **Motion:** None

### Access

Users is visible to Operators only. Client Viewers cannot discover other users or Access Grants.

### Header and filters

- Title: `Users`
- Description: Active Operator and Client Viewer counts
- Primary action: Provision User
- Search: name or email
- Filters: Role, User State, and Workspace access

### Data grid

Columns:

1. User: name with the muted email beside it, truncated
2. Role
3. State
4. Workspaces: `All Workspaces` for Operators, otherwise the granted names truncated, or `None`
5. Last Sign-In: the short time in the Operator's account timezone with the full timestamp on hover, or `Never`
6. Added By: the provisioning Operator, or `Initial setup` for the bootstrap Operator
7. Row actions

Every row is one line. Use state Badges for Provisioned, Active, and Disabled. Selecting a row opens the management Dialog rather than a permanent detail page.

### Provision User

Fields:

- Email, required and unique after normalization
- Display name, optional until first sign-in
- Role: Operator or Client Viewer
- Workspace Access, required with at least one Workspace for Client Viewer
- Send access-created email, enabled by default

The email contains the Tracer sign-in URL and granted Workspace summary but no password, verification code, or activation token. Provisioning remains successful if delivery fails; show a warning and Resend action.

### Manage User

Operators can:

- Change role
- Add or remove Access Grants
- Resend access instructions while Provisioned
- Disable or re-enable the user
- Review last sign-in and provisioning metadata

Safeguards:

- Never disable or demote the last Active Operator
- Converting an Operator to Client Viewer requires at least one Access Grant
- Removing a Client Viewer's last remaining Access Grant is refused; disable the user to end all access
- New Access Grants target only Active Workspaces
- Converting a Client Viewer to Operator preserves grants for possible later demotion but global Operator access takes precedence
- Disabling a user immediately invalidates active sessions
- Access Grant removal immediately blocks new page loads and generated-file downloads for that Workspace

### User States

- **Provisioned:** Identity and permissions exist, but no successful sign-in has occurred
- **Active:** At least one successful sign-in has occurred and access is enabled
- **Disabled:** Authentication and all access are blocked while history remains

### States

- **No matching users:** Preserve filters and offer Clear Filters.
- **Delivery failure:** Keep the user Provisioned and show Resend Instructions.
- **Last Operator:** Disable destructive role and state actions with a concise explanation.
- **Update error:** Keep the management Dialog open with current edits and Retry.

## Authentication

Authentication answers one question: how does a provisioned user get into Tracer with an email code.

### Composition plan

1. **Surface:** Flow
2. **Archetype:** Auth card
3. **Container family:** One centered Card
4. **Density:** Default
5. **Regions, by priority:** the email-code step in the Card, the Tracer lockup above it, then support copy
6. **States:** Inline field errors, busy actions, and recoverable provider errors
7. **Motion:** One subtle Card reveal with reduced-motion fade; no animated orb

### Sign In

Use one centered Card at `max-w-sm` with the Tracer lockup (orb and wordmark) above it on the grained page background.

Order:

1. `Sign in to Tracer`
2. One-clause description
3. Email field
4. Send Code
5. Access support copy

Only provisioned, non-disabled identities may continue. Email-code authentication never creates a Tracer user. The email-code send response remains generic so it does not disclose whether an address is provisioned.

### Verify Email Code

- Six-digit code
- Five-minute expiration
- Three verification attempts before requiring a new code
- Full paste support
- Resend cooldown
- Change Email action returns to Sign In
- Display the normalized destination email in masked form
- Successful verification marks a Provisioned user Active and creates a session
- Outside production builds, a `Use local code` outline action below Verify reads the code from the local sign-in fake and verifies with it in one click; it reports `No local code is available` when the fake is off and never appears in Production

### Authentication rules

- Better Auth Email OTP plugin
- Email OTP sign-up disabled
- Email OTP never creates a user
- Disabled users cannot authenticate
- No passwords, password reset, or password settings
- Authentication verifies identity; application role and Access Grants authorize resources
- Generic user-facing errors do not expose provisioning status

## Account Settings

Account Settings answers one question: how is my own account set up.

### Composition plan

1. **Surface:** Operational
2. **Archetype:** Vertical rail settings
3. **Container family:** `PageHeader` and one `SettingsSection` per section
4. **Density:** Default
5. **Regions, by priority:** `PageHeader`, the one active settings section, and the section rail beside it (Profile, Preferences, Security)
6. **States:** Field Skeletons, inline validation, per-action pending, failure, and confirmation, and Retry
7. **Motion:** Installed section control behavior only

The rail becomes horizontally scrollable below `md`.

### Profile

- Sign-in email, role, and User State as read-only facts
- Display name
- Avatar
- Save action

Users cannot change their own sign-in email. Operators replace it through Users with verification and uniqueness checks.

### Preferences

- User timezone
- Date and time preview
- Save action

Global dashboards, global Calls, and multi-Workspace report defaults use this timezone. Workspace views and single-Workspace reports use the Workspace reporting timezone.

### Security

- Available email-code sign-in
- Current session details
- Other active sessions with last activity and approximate device information
- Revoke individual session
- Sign Out All Other Sessions

There is no password section. Revoking the current session redirects to Sign In. Disabled users have all sessions invalidated by the Operator action.

### States

- **No other sessions:** Show the current session only, and say beside Revoke other sessions that there are none to revoke.
- **Save success:** Confirm beside the section's save button.
- **Session revoke failure:** Keep the session visible and name the failure beside its Revoke button, which stays available to try again.

## Integrations

Integrations answers one question: is every provider Tracer depends on ready, and if not, what fixes it.

### Composition plan

1. **Surface:** Operational
2. **Archetype:** Master-detail
3. **Container family:** `Panel` from the shared parts
4. **Density:** Dense
5. **Regions, by priority:** `PageHeader` with the readiness line, Needs attention when anything does, the selected provider's detail beside the provider navigation, then that provider's table Panels
6. **States:** Server-rendered provider health, configured or missing state, test progress, and an inline Retry when a background refresh fails
7. **Motion:** None

### Layout

The `PageHeader` states how many providers are ready beside a status dot that turns to warning while anything needs attention. A failed background refresh is named beneath it with Retry and keeps the current data. Below it, a **Needs attention** `Panel` appears only when there is something an Operator can resolve from this page: an Organization credential that can be connected (with its Connect action inline), a connected Twilio account without a webhook Auth Token (Set Auth Token), and any degraded provider with its failure detail and a View link. The lane is omitted when nothing needs attention.

The page then splits into a provider navigation and a detail. The navigation, a 15rem column at `md` and a horizontal chip row below it, groups providers as **Organization connections** (Twilio, Cloudflare, DataForSEO) and **Platform services** (Hyperdrive, Cloudflare Email Service, Cloudflare R2, OpenAI, Trigger.dev). Each item shows the provider's monochrome mark, its name, a one-line summary (account and number count, Sites and linked count, Keywords and lookups, models, bucket, or sending address), and a status dot. The selected provider is kept in the `provider` search parameter, defaulting to Twilio, so other pages link straight to a provider, for example `/integrations?provider=cloudflare` from the Workspace wizard's Site step.

The detail is one `Panel` carrying the mark, the provider name, the state Badge, the summary line, the action toolbar on the right, the shared `FactList` in up to three columns, and the provider's note. Each provider table is its own titled `Panel` beneath the detail, at full width: Numbers for Twilio, Sites and Forms key for Cloudflare, Recording transfer failures for R2 and Trigger.dev, and Media cleanup for Trigger.dev. Placeholders for data that does not exist yet are not rendered.

### Access and secrets

Integrations is visible to Operators only. R2, Hyperdrive, OpenAI, Trigger.dev, and Cloudflare Email Service credentials are deployment secrets or bindings. Twilio, Cloudflare, and DataForSEO are the exceptions: their credentials are encrypted Organization credentials entered, tested, rotated, and disconnected in this page through a Connect dialog. Tracer never reveals a stored secret value.

### Cloudflare

The Cloudflare detail holds Connect (Account ID and API token, with a link to Cloudflare's token page and the four permissions the token needs listed), then once connected the account identifier, Connected by and time, Last verified, Test, Rotate Token, Disconnect (blocked while any Site Link is open, with the count), Last sync time with an Operator Sync now action (it discovers Sites at once and starts the full sync; the confirmation reads `Found N Sites. Traffic, deployments, and previews are syncing now.`), and a Sites table: preview thumbnail, primary hostname, Site Health Badge, last deployment, 30-day visits, and `Linked to <Workspace>` or `Not linked`. Workers without a custom domain never appear.

Below the Sites Panel, the Forms key Panel (M23) holds the Organization's one Forms key: `Generated <date>` or `No key yet`, Generate or Rotate revealing the new key once in Geist Mono beside Copy with one line to set it once as `TRACER_FORM_KEY` in the site repository's deploy environment, and Revoke behind a confirmation. Every Site posts the same key with its hostname.

### DataForSEO (M21)

Connect (API login and password), the login shown once connected, Test, Rotate, Disconnect, last check time, lookups this month, and Keywords tracked.

Each provider detail shows:

- Connection state
- Non-secret account or resource identifier
- Last successful operation
- Last failed operation with concise detail
- Test Connection action
- Link or instruction for external configuration

### Twilio

- Account SID
- API key SID
- API key secret entry shown only when connecting or rotating
- Encrypted Organization credential status
- Webhook Auth Token status, Configured or Not configured, with a Set Auth Token dialog; Workspace activation requires it because Tracer validates every Twilio webhook signature with it
- Number inventory sync state and last sync time
- Active Number Assignment count
- Recent webhook health
- Connect, Test Connection, Rotate Key, Set Auth Token, and Disconnect actions
- Never purchase or release numbers from Tracer

The API key secret is encrypted with a deployment-held master key and never displayed again. Disconnect is blocked while Active Workspaces depend on the connection.

### Cloudflare R2

- Bucket name
- Binding status
- Last successful Recording upload
- Recent transfer failures
- Test a temporary write, read, and cleanup cycle

### OpenAI

- Configured transcription model
- Configured lead-analysis model
- Last successful Transcript and Lead Assessment
- Recent processing failures
- Test authentication with a minimal request that does not send customer audio

### Trigger.dev

- Managed Trigger.dev Cloud project status
- Task deployment version
- Recording-processing queue health
- Report and export queue health
- Unfinished media cleanup: the count of purged or expired Recordings whose cleanup is still unfinished 26 hours after purge or expiry, or blocked by a missing Twilio connection, and a table of the 5 oldest with a View Call link, Workspace, Purged or Expired, since when, and whether Twilio is not connected or the daily sweep retries it; the card is Degraded while any remain, and shows "No unfinished media cleanup." otherwise
- Recent failed runs with links to Trigger.dev observability
- Test a minimal no-customer-data task

Trigger.dev owns durable background work: verified Recording transfer, Twilio media cleanup, waveform generation, OpenAI transcription and Lead Assessment, report generation, bulk audio export, retries, and concurrency limits. Every run uses an idempotency key derived from the Tracer job or provider event.

### Cloudflare Email Service

Cloudflare Email Service is the transactional provider for verification codes and access notices.

- Sending domain and verification state
- Workers binding status
- Monthly usage and included-quota visibility when available
- Recent delivered, queued, and permanent-bounce outcomes
- Send Test Email action to the current Operator
- Public-beta dependency label with a link to operational documentation

Cloudflare Email Service requires Cloudflare DNS and Workers Paid for arbitrary recipients. The current pricing model includes 3,000 outbound emails per month and charges for usage above that allowance.

### States

- **Not configured:** Explain the missing deployment binding or secret without exposing values.
- **Degraded:** Keep unaffected providers usable and show the failing capability.
- **Test running:** Show progress only inside the tested provider's detail.
- **Test failed:** Preserve the last successful check and show Retry.

## Pricing guide

The Pricing guide answers one question: what does Tracer pay for a Call and a month, and how is revenue projected. It is Operator only, linked from Home's Monthly Cost line and the Site Deal and cost panel, and listed nowhere in the Sidebar.

### Composition plan

1. **Surface:** Reference
2. **Archetype:** Reading page, capped at `max-w-6xl`
3. **Container family:** `PageHeader` and `Panel` from the shared parts
4. **Density:** Default
5. **Regions, by priority:** `PageHeader`, Rates, then A two-hour Call beside Monthly cost and revenue
6. **States:** None beyond the page's loading state; the guide shows the same rate table Tracer uses to project cost
7. **Motion:** None

### Header

- Title: `Pricing`
- Description: one sentence saying the rates are maintained by hand and naming the date they were last checked

### Rates

Every rate with its price, unit, and what it pays for. Below `md` each rate's explanation sits under its name instead of in its own column, so the table never scrolls sideways.

### A two-hour Call

A connected, recorded, transcribed, and assessed two-hour Call worked line by line to its total, with one line noting that storing the Recording adds well under a cent per month and the number rental is shared by every Call in the month.

### Monthly cost and revenue

How each cost category (Telephony, Processing, Hosting, Search, and Domain) is computed for a Workspace's month, then how each Deal type projects revenue, with profit as revenue minus cost, the yearly projection as twelve months, and Cost per Good Lead as cost divided by Good Leads.

## Workspace Settings

Workspace Settings answers one question: how is this Workspace configured, one section at a time.

### Composition plan

1. **Surface:** Operational
2. **Archetype:** Vertical rail settings
3. **Container family:** `PageHeader` and one `SettingsSection` per section
4. **Density:** Default forms with dense metadata
5. **Regions, by priority:** `PageHeader`, the one active section, and the section rail beside it: General, Site, Forms, Number, Recording and AI, Access, Danger
6. **States:** Server-rendered section data, inline validation, per-action pending, failure, and confirmation, and Retry
7. **Motion:** Installed section control behavior only

Workspace Settings is Operator only. Client Viewers do not see the tab. Each section is its own page at `/workspaces/[id]/settings/[section]` (`general`, `site`, `forms`, `number`, `recording`, `access`, `danger`), selected from the vertical rail; `/workspaces/[id]/settings` opens General.

### Site

- Linked Site with preview thumbnail, and its primary hostname, Site Link start time, and Site Health as facts, or an Empty state with Link Site
- Service Area, Keywords, Suggested Keywords, Domain renewal, and Business and Deal each follow as their own section with their own save
- Replace Site opens the same Site picker as the wizard and ends the current Site Link before starting the new one
- Detach Site ends the Site Link after confirmation and never changes Cloudflare
- Service Area (M21): city, region, and country
- Keywords (M21): phrase and weight from 1 to 5, add and remove, at most 25
- Domain renewal (M22): registrar, annual price, and renewal date
- Deal (M22): Monthly, Weekly, or Per Lead with an amount, start date, and optional end date; ending a Deal keeps it in history

### Forms

- Forwarding Recipients: up to ten email addresses with add, remove, and one Save, and one line explaining that every Form Submission is emailed from `info@<primary hostname>` with Reply-To the customer
- One line pointing to Integrations for the Organization's Forms key, which every Site posts with

### General

- Workspace name
- Reporting timezone
- Read-only Workspace State
- Save action

Changing timezone affects future date grouping and report interpretation. Stored timestamps remain UTC.

### Number

- Active Tracking Number
- Number Assignment start time
- Masked prior Twilio voice configuration status
- Read-only Destination Number with `Edit Flow` link
- Replace Number action
- Detach Number action

Replace Number is available for any Active Workspace. Its confirmation dialog selects an unassigned Twilio number, ends the current Number Assignment, starts a new one, attaches Tracer to the new number, and then restores the old number's saved voice configuration, so at least one number always routes to Tracer. Historical Calls retain the number dialed. Any Twilio failure aborts the replacement: the new number's captured configuration is restored, the Workspace stays Active on its current Tracking Number, and the Operator sees the provider error.

Detach Number is available for any Active Workspace when no replacement number is wanted. After confirmation it restores the number's saved voice configuration, ends the Number Assignment as detached, and returns the Workspace to Setup Required with its Calls and Flow Versions intact. The number stays in the Twilio account; Tracer never releases a number from Twilio. Client Viewers lose access until the Workspace is activated on a number again. A Twilio failure aborts the detach and keeps the Workspace Active on its current Tracking Number.

### Recording and AI

- Recording enabled or disabled
- Default disclosure preview: `This call may be recorded for quality purposes.`, changeable afterwards on the Call Flow's Recording Disclosure step
- Supported text-to-speech voice selection
- Automatic transcription and Lead Assessment enabled or disabled
- Read-only 15-second eligibility threshold
- Read-only 12-month Recording and Transcript retention policy

Recording may be enabled while automatic analysis is disabled. Analysis cannot be enabled while recording is disabled. The disclosure sentence cannot be edited or removed while recording is enabled. The recording setting governs connected conversations only; a Voicemail step captures the caller's message whether or not recording is enabled.

### Access

- Client Viewer list with User State
- Add Access action
- Remove Access action
- Link to provision a new Client Viewer

Access Grants are explicit per Workspace. Removing a grant immediately blocks page access and generated-file downloads for that Workspace. Operators have global access and do not appear as Access Grants. Existing grants keep read-only access after archive and authorize nothing while a restored Workspace is Setup Required.

### Danger

#### Archive Workspace

- Explain that Tracer routing will stop
- Restore the current Tracking Number's prior Twilio voice configuration
- Preserve Calls, analytics, reports, Number Assignment history, and Flow Versions
- Require explicit confirmation

#### Restore Workspace

Restore changes Archived to Setup Required. It never silently reattaches the former number. An Operator must confirm or select a Tracking Number, validate routing, and activate the Workspace again.

Tracer does not permanently delete a Workspace in the first release.

### States

- **Setup Required:** Emphasize incomplete number or routing configuration and Resume Setup.
- **Number replacement failure:** Keep the current Tracking Number and Number Assignment, and explain that the replacement did not complete.
- **Access removal conflict:** Keep the current list and explain why the grant was not removed.
- **Archived:** General information remains readable; Number, Recording and AI, and Access controls are disabled until Restore, and each disabled save says `Restore this Workspace to edit its settings.`
- **Active Workspace in Danger:** Archive Workspace is disabled and says `Detach the Tracking Number before archiving an Active Workspace.`
- **Recording and AI switches:** each switch has a one-line description beneath its label saying what it does.

## Workspace Calls and Reports

Workspace Calls and Workspace Reports answer the Calls and Reports questions for one Workspace, with the same regions in the same priority.

Workspace Calls reuses the global Calls page with Workspace scope fixed and the Workspace filter removed. Workspace Reports reuses Reports with Workspace selection fixed. Both keep the Workspace Sidebar and use its reporting timezone.
