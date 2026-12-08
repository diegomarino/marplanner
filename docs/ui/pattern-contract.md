# UI Contract: Interaction patterns

This contract sits between the two existing UI contracts. It says which component does which
job, how pages are shaped, and how the interface is worded and formatted.

| Layer      | Document                                       | Answers                                                   |
| ---------- | ---------------------------------------------- | --------------------------------------------------------- |
| Foundation | [component-contract.md](component-contract.md) | Tokens, density, primitives, the lint ratchet             |
| Patterns   | this contract                                  | Which component does which job, page shape, copy, formats |
| Screens    | [household-contract.md](household-contract.md) | What each screen shows and does                           |

A screen rule may narrow a pattern rule. It may not contradict one unless the exception is
recorded here with its reason.

Every rule has a stable ID. Issues, pull requests and reviews cite the ID instead of restating
the rule. A rule marked **[enforced]** names the check that guards it.

## 1. Principles

- **P1 Kiosk first.** The family screens are read at arm's length, by children, often with one
  hand busy. Size, contrast and wording are judged there first; admin inherits the same floor.
- **P2 One component per job.** A job (choose one of a few options, turn an item on or off, move
  between sections) has one component and one look across the product.
- **P3 One name per thing.** A concept has one word in each language, used in navigation, page
  titles, buttons and messages alike.
- **P4 State is visible and textual.** Every state a person acts on is shown with text; colour,
  position and icons support it and never carry it alone.
- **P5 Household words, not system words.** Internal names (routes, jobs, timestamps, file
  formats) stay out of household and admin copy unless the page is explicitly technical.

## 2. Colour roles

Each colour token has one role. Amber appears in two roles with separate tokens so a selected
option never reads as an alert.

| ID  | Role                | Token                | Used for                                                                | Never for                           |
| --- | ------------------- | -------------------- | ----------------------------------------------------------------------- | ----------------------------------- |
| C-1 | Primary action      | `--primary`          | The one main action of a view; the today marker in date grids           | The chosen option of a choice group |
| C-2 | Selected / today    | `--selected`         | The chosen option of a choice group; the today column; the streak flame | Actions                             |
| C-3 | Destructive / error | `--destructive`      | Destructive actions and error states                                    | Selection, decoration               |
| C-4 | Identity            | `--color-member-*`   | Who something belongs to                                                | State, emphasis, decoration         |
| C-5 | Secondary text      | `--muted-foreground` | Meta lines and hints; at least 4.5:1 on page, card and muted            | Text the person must read to act    |
| C-6 | Attention           | `--warning`          | Warning badges and notices that ask for an action                       | Selection, decoration               |

`--accent` keeps its shadcn meaning: the subtle surface of a hovered ghost or outline button and
of a highlighted menu or select item. It is never a resting or selected state. **[enforced:
`ui-policy/accent` rejects accent utilities in `src/client` unless they sit behind a hover or
focus variant]**

Member badges keep white text on every member colour, a deliberate exception to the 4.5:1 floor:
the household recognises each child by the familiar badge, and the six lighter colours sit
between 3.3:1 and 4.4:1 at 18px semibold, close to the large-text threshold.

## 3. Navigation

### Family shell

- **N-2** One printer slot in the top bar, empty while printing works or is not needed: nothing
  for a paired idle printer, or for no printer while nothing prints by itself; a neutral
  "Printing…" (or "Pairing…") while it happens; amber "Printer not connected" when the briefing
  prints by itself after the morning chores, or the last job failed, and no printer is ready; red
  "Connect the printer" when something is already waiting to print with no printer connected.
- **N-3** Below 720px CSS width the context item (the weather, or the admin breadcrumb) moves to
  its own row under the navigation and the actions; the bar never overflows its width.
  **[enforced: e2e at 390px, 640×400 and 1280px]**

### Admin shell

- **N-4** An admin page has one name, from one message key: its sidebar entry, its breadcrumb step
  and its page title. The sidebar takes the label from the route table, so it cannot differ, and
  no name carries a "Management" suffix. **[enforced: `tests/client/admin-page-names.test.ts`
  checks every route's sidebar entry, breadcrumb step and title key]**
- **N-5** "Lock admin" is pinned at the foot of the sidebar, outside the scrolling list of pages,
  so it is visible on every page whatever the screen height.
- **N-6** Below the `lg` breakpoint the sidebar is a "Sections" button that opens it as a sheet
  (the vendored shadcn `Sheet`); the page content starts at the top. Choosing a page or Lock admin
  closes the sheet.
- **N-7** The sidebar has four groups under the overview: Household (Members, Routines and
  chores, Meals, Calendars), Daily briefing (Daily briefing, Messages, Reminders), Screen and
  devices (This screen, Printer, Time announcements, Network devices) and System (Settings,
  Backups, Access keys, Plugins, Logs). Technical pages stay in System.

### Inside a page

- **N-8 Tabs** switch between sections of one page through the shared `Tabs`, `TabsList`,
  `TabsTrigger` and `TabsContent` primitives (Radix, vendored from shadcn). One look everywhere: a
  neutral muted track with the selected segment raised on the card surface. Tabs are never amber
  (that means a selected option) or olive (that means the primary action). Arrow keys move between
  tabs. A page that keeps each section's state while it is hidden mounts its panels with
  `forceMount` and hides the inactive ones. **[enforced: `ui-policy/tabs` rejects
  `role="tablist"`, `role="tab"` and `role="tabpanel"` outside `components/ui/tabs.tsx`]**

## 4. Family views

### Events

- **M-1** An event keeps a member-colour fill: one member, that member's tint; several, diagonal
  stripes of every member's tint, shown in full, with a soft halo in the ground colour behind the
  text so it reads over the stripes; nobody, the neutral muted surface. A bar on the right edge
  has one segment per member, top to bottom, in each member's colour (the border colour when
  nobody owns the event). The agenda and the week view show start and end times; the month view
  shows the start. The week view's today marker and "now" line use the house colours.
- **M-5** In the week view, a timed event of six hours or more inside one household day (a work
  shift) does not take a column: it is drawn behind the day as thin diagonal stripes in its
  owners' colours (grey with no owner), with a top edge and its name at the top, so the other
  events of that day keep their full width. It opens from the month view and the Home agenda,
  which show it as an ordinary event.

### Chore columns

- **M-2** A chore column lists only the day periods in which that child has chores that day. Its
  period rows never have a fill, open or closed; only chores (the things you tap to complete)
  have one. The open period shows a down chevron and its title and count in the member's 600
  shade, bold (at least 4.5:1 on the card for every member colour).
- **M-3** A chore keeps its card: a large emoji tile on top (48px) and, below, a band in the
  member's tint with the name and the completion circle; a completed chore shows the emoji struck
  through. Children who cannot read find their chores by the emoji, so its size is not reduced.
- **M-4** The column header is filled with the member's colour (500) and white text. When the open
  period's chores do not fit, pills above and below the list (never over a chore) say how many are
  out of view and scroll towards them.

### Meals

- **M-6** Meals sit on neutral chips. An origin's colour appears on the meals only while its pill
  is selected; the pills carry a square of their colour so the mapping is visible before any is
  selected.

## 5. Page template

- **T-1** Every admin page starts with `PageHeader`, through the `AdminPage` frame: the title as
  the page's only `<h1>`, in one size, an optional one-line fact, and at most one primary action
  aligned right (a view control such as Active/Archived may sit beside it). Sections inside a page
  use `AdminPanel` with an `<h2>` one step smaller. **[enforced: `ui-policy/page-heading` rejects
  `<h1>` and `AdminPanel headingLevel="h1"` under `admin/`, `plugins/` and `calendar/admin/`;
  `tests/client/admin-page-names.test.ts` checks that every admin route renders `AdminPage`]**
- **T-3** Page content uses one horizontal inset: the admin shell sets it, and `AdminPage` adds
  none of its own.

## 6. Controls

- **K-1 Size.** Every control is at least 44px tall in the comfortable density and 48px in kiosk,
  through `--control-height`, so a finger hits it on a wall tablet.
  **[enforced: token tests pin 44px; kiosk density tests check 48px on every surface]**
- **K-2 On/off.** Turning one item on or off (a calendar feed, a highlight rule, a reminder, a meal
  plan, a time announcement, a plugin, a member's daily briefing) uses `OnOffSwitch`: the shadcn
  `Switch` with the item's own name as its accessible name and the word "On"/"Off" (or a richer
  canonical state, such as a plugin's "Needs attention") beside it. The change saves at once, with
  no Save button. A field inside a form that is saved with the form keeps its checkbox.
- **K-6 Long lists.** Choosing from a list (a log level, a time zone) uses the shadcn `Select`, never
  an unstyled native `<select>` in admin pages that have been reworked.
- **K-7 Files and widths.** A file is chosen through a drop zone with a styled, localized "Choose
  file" button that opens the browser's picker; the browser's own file control, whose words follow
  the browser's language, stays hidden. A value with a few named options (a thermal paper width:
  58 mm or 80 mm) is a `ChoicePills` group, not a number field.

## 7. Actions

- **A-1 Create.** The action that creates an item is named "Add …" ("Añadir …") with a plus icon:
  Add member, Add routine, Add chore, Add event, Add recipe, Add rule, Add source, Add device,
  Add announcement. A dialog that creates an item keeps its own title ("New event") and a submit
  button naming the result.
- **A-3 Delete.** The control that starts a deletion is neutral: a muted trash icon (red only on
  hover) or an outline/link button in the row or dialog footer. The confirmation is a
  `ConfirmDialog`, built on the shadcn `AlertDialog` (`role="alertdialog"`, focus on Cancel, a tap
  outside does not dismiss it), and its confirm button is the only red element. Revoking an
  access key and deleting a network device follow the same rule.

## 8. Saving

- **S-1** One save per page or dialog. A page edited in place (Settings, Printer settings, the
  Daily briefing schedule) writes every change through one `SaveBar`; a setting that saves the
  moment it changes (a switch) has no Save button at all.
- **S-2** The save bar appears only while something changed, and says how many changes it will
  write ("Save 1 change", "Save 3 changes") beside Discard. While a change cannot be written its
  Save stays outlined and disabled, with the reason on the page: a disabled primary button is
  outlined, never a faded primary.
- **S-3** Leaving a page with unsaved changes asks once: in-app navigation and Lock admin through
  one leave guard (`lib/leaveGuard.ts`), and closing or reloading the tab through the browser's
  prompt. When the page goes away without asking (the inactivity lock, the browser's back button,
  the tab closing anyway) its changes are kept as a draft in this browser for a day and offered
  when the page opens again.

## 9. Dates and times

- **F-1** Dates and times become text only through `src/client/lib/dates.ts`, and calculations on
  household time (today's business date, the time of day, a usable time zone) live in
  `src/client/lib/household-date.ts`. A calendar date (`YYYY-MM-DD`: a business date, an all-day
  event, a meal day) is written as the day it names and is never converted. An instant is shown in
  the household time zone, never the browser's; the device clock beside the weather is the one
  deliberate exception. Spanish is written as `es-ES` and every other language as `en-GB`: long
  ("sábado, 5 de diciembre"), short ("sáb, 5 dic"), range ("30 nov – 6 dic"), time ("14:35"),
  date and time ("5 dic 2026, 14:35") and relative ("hace 3 minutos"). A date that opens a heading
  takes a capital only on its first letter. **[enforced: `ui-policy/dates` rejects
  `Intl.DateTimeFormat`, `Intl.RelativeTimeFormat`, `toLocaleDateString`, `toLocaleTimeString`,
  `new Date(…).toLocaleString` and `toISOString().slice` outside those two files]**
- **F-2** Times use the sans family with tabular figures. Monospace is not used for dates.

## 10. Type

- **Y-1** Every screen uses one sans family, Inter, self-hosted from `@fontsource/inter` so each
  device renders the same face without a network request. Serif and display faces are not used.
  Monospace is reserved for code, identifiers, hashes and fixed-width grids; times use the sans
  family with tabular figures. The printed daily briefing keeps its own JetBrains Mono, which the
  server renderer bundles. **[enforced: `ui-policy/typeface` rejects `font-serif` and
  `font-display` in `src/client`]**

## 11. Copy

- **W-1** Sentence case in both languages, including dates; CSS never recases copy.
  **[enforced: `ui-policy/copy` rejects the `capitalize` class; `messages-copy.test.ts` rejects
  Title Case values, acronyms and proper names aside]**
- **W-2** One term per concept:

  | Concept                 | English           | Español                                 |
  | ----------------------- | ----------------- | --------------------------------------- |
  | Recurring kid task      | Chore             | Tarea                                   |
  | Group of chores         | Routine           | Rutina                                  |
  | Part of the day         | Day period        | Franja (mañana, mediodía, tarde, noche) |
  | Person in the household | Member            | Miembro                                 |
  | Printed morning slip    | Daily briefing    | Resumen diario                          |
  | Spoken time             | Time announcement | Aviso de hora                           |

- **W-3** No subtitle that restates the title or lists the page's tabs; no helper text that says
  something works. A note says what is not obvious, or why something cannot be done.
- **W-4** No internal terms in household or admin copy (job, queue, snapshot, controller presence,
  dry-run, ids). Technical detail goes behind a "Technical details" disclosure on technical pages
  only. Where something is not set up, the message says where it is set up.
- **W-5** No em dashes in UI strings, and at most two facts joined by "·".
  **[enforced: `messages-copy.test.ts`]**
- **W-6** One way to start an action on a page: a tab that opens a view is not repeated as a
  header button or an empty-state link.

## 12. Changing this contract

- A new interaction pattern, or an exception to a rule, is added here first, with its reason, in
  the same pull request that introduces it.
- A UI pull request names the rule IDs it applies or changes in its description.
- A rule marked **[enforced]** lands together with its check and with every call site already
  compliant; there is no exception list.
