# UI Contract: Household UI Assembly

## Family shell

Every provisioned family route renders persistent chrome with visible Home, Calendar, Tasks, and
Meals controls. The active destination is semantic. Options holds Admin only; printer pairing is
not a menu item. While Admin is its only entry, the Options button is the Admin affordance itself
(same `admin-affordance` testid) rather than a one-item menu; a second entry turns it back into a
disclosure menu with Admin first. A plain tap, click, Enter/Space or assistive-technology activation
opens the PIN gate at once; there is no hold, progress bar or hint (ADR-034). `/daily-briefing` and unknown family paths
render a localized not-found outcome, never Home by substitution.

Activating Admin from Options uses the same-document navigation seam and closes the Options menu (when
there is one) as the route changes, preserving page-lifetime services without leaving an overlay
above admin content.

Weather retains its absence policy and forecast dialog. The adjacent device clock exists only when
weather exists and the browser reports fullscreen-like presentation. Its accessible name identifies
device time.

Calendar remains one family-facing surface at `/calendar`. On a provisioned device its inline
create, assign, edit, and delete actions on local events, and the participants-only edit on events
from an external calendar (whose feed fields stay read only), are available without the
administration PIN. The PIN only
guards `/admin/**` against accidental settings or destructive administration changes; it is not a
security boundary.

The top bar has one printer slot (pattern contract N-2). It is empty while a paired printer is idle,
or while no printer is paired and nothing prints by itself. It shows a neutral "Printing…" or
"Pairing…" while that happens, an amber "Printer not connected" when the daily briefing prints by
itself after the morning chores (read again whenever the screen comes back into view) or the last
job failed and no printer is ready, and a red "Connect the printer" as soon as queued work finds no
connected printer. Pairing is also offered on the admin overview. The slot opens one focus-managed
dialog, whether tapped or opened by queued print work
that finds no connected printer (then only after any completion celebration on screen has ended,
with "ready to print" copy). The dialog says whether this screen had a printer before (by name when
known) or never paired one, offers a full-width pair or reconnect button somewhat larger than a
normal control, and a link to `/admin/printing`. It closes with the corner X, Escape or a tap
outside; closing returns focus to the trigger. Below 720px the weather (or, in admin, the
breadcrumb) takes its own row under the navigation, so the bar never overflows.

## Dashboard

At a representative 800px-high tablet viewport the first screen makes agenda, per-child chores, and
meal strip simultaneously identifiable. Each region has its own loading, empty, retry, and failure
boundary.

Chore columns, on the dashboard and on `/chores`, open with a header in the child's colour (name,
streak and today's progress) and list, as named rows with their counts, the periods in which that
child has chores that day; a child with none that day reads "No chores for this day". Only one
period per child is open: at first the current one, or, when it has no chores, the next period
that has some (else the last that had some); tapping another row opens it, tapping the open row
closes it, and neither changes another column. The open row's title is in the child's 600
shade; no period row has a fill. The chore cards inside are unchanged: a large emoji on top, the
name and completion circle in the child's tint below. When the open period's list does not fit,
"↓ N more below" and "↑ N more above" say how many chores are out of view and scroll one screen
towards them; scrolling with a finger works too. `/chores` is titled "Tasks · <day>" with the day
stepper on the right. Complete is one action. Uncomplete opens the established confirmation
dialog. The meals widget has no title: the whole widget is one link to `/meals` (accessible name "Today's meals — open Meals", visible focus ring, no nested interactive elements).

The agenda header is the household date (display font, bold) with a right-aligned "View all ›" link to `/calendar`; the section is a region named "Today's agenda". Agenda all-day items precede timed items. Text/icon/weight identify temporal states without colour.
Every event on the agenda, the week view and the month view is painted by one rule (pattern
contract M-1): the owner's tint, diagonal stripes for several owners (wider on the agenda) with a
soft halo behind the text, or the neutral surface when nobody owns it, all-day events included;
and a bar on the right edge with one segment per owner. Multi-member items render every active
assigned identity plus text. In the week view, an event of six hours or more inside one day, such as
a work shift, is drawn behind the day as a soft striped band with its name instead of taking a
column (pattern contract M-5).

## Meals

`/meals` and the admin Preview share one week grid, its days headed "Mon 7" with today's number in a
dark circle. Meals sit on neutral chips, so the week reads as a menu (pattern contract M-6). Each
origin has a colour: a warm grey for a one-off, and one automatic colour per meal plan by plan
creation order (never stored, never user-chosen). The colour shows as a square on the origin pills
("One-off" and every active plan, under the label "Origin") and on the meals only while a pill is
selected: the selected origins' meals take its tint, a solid border and semibold text, the rest dim
their text in place and stay editable. Pills highlight and never filter. Free-text meals are italic.
An empty cell shows a dashed "+"; in a cell with meals, its free space adds another, with a "+" in
the corner. Recipes are a plain list: the name and, in quiet text, the meals the recipe suits
("Lunch · Dinner"). Below 1280px the recipes sit under the week. The family add dialog creates
one-offs only. Today's meals on Home are unchanged.

## Administration

Once unlocked, the top bar becomes the admin bar: a home icon back to the household screens and a
breadcrumb of the registered admin pages on the way to the current one. The household navigation
and the Options menu are not shown there. A sidebar lists every admin page in four groups, with
"Lock admin" pinned at its foot; below the `lg` breakpoint it is a "Sections" button that opens the
same list as a sheet. Each page has one name, used in the sidebar, the breadcrumb and its title.
Every page opens with the same header: that title, an optional one-line fact and its primary
action on the right.

`/admin` is the overview. It opens with what needs the adult, each item with the action that
fixes it, and shows nothing there when all is well:

- this screen runs another version than the server (Reload);
- no printer is paired on this screen while printing is active (Pair printer, or the Printer
  page where the browser cannot pair);
- the public demo credentials are in use (how to change them);
- the network controller is not configured (Network devices);
- the last backup failed (Backups);
- an external calendar cannot sync, by name (Calendars).

Below come Status (the server running and for how long, the last backup, how many external
calendars are up to date, how many errors the log holds), Version (the server's commit, subject
and build time; the commit this screen runs and whether it is the server's, with Check now) and the
most recent warnings and errors from the client log, with a link to Logs. A fact that cannot be
read is shown as unknown and never blocks the page.

Members are created, edited, archived and restored from `/admin/members` in one form. A card
opens it. Archiving and restoring ask for confirmation, an archived member opens read-only, and a
colour held by another active member cannot be picked while a free one remains. The API enforces
the same rule, and a restored member whose colour was taken meanwhile comes back with the first
free one.

Reminders are listed at `/admin/reminders`, one row per rule naming who it applies to (a pill in
each member's colour, or a neutral "All members" label) and on which days or match text, with an
On/Off switch that saves at once. "Add rule" and the row's edit icon open one dialog; editing can switch
a rule between all members and specific members. The dialog's choices are pills: kind and
applies-to as segmented choices, weekdays in the household's week-start order, and for specific
members a pill in each member's colour with a weekday-pill row beneath it while selected. Deleting
asks for confirmation. A failed load can
be retried; a rule taken from the calendar ("From the calendar") opens its "Test with the calendar" panel. Messages (`/admin/daily-messages`)
chooses the member with member pills, keeps its 14-day editor, alternates the rows' background per
week from the household week start (the first chunk is plain, then shaded, then plain) and offers
Retry when a load fails.

Routines and chores are managed from `/admin/routines`: a list of routines grouped by day period,
in start-time order, beside the selected routine's detail — a weekday grid of the children it is
assigned to, its chores (drag to reorder, also with the keyboard) and actions to edit, assign, add a
chore or delete. Routines, chores and assignments are edited in dialogs. The assignment dialog lists each child with their colour chip and a one-line weekday pill row in the household week-start order; an assignment that was deactivated is marked as such. Deleting a routine or a
chore, changing, reactivating or deactivating an existing assignment, and moving a routine to
another day period ask for confirmation, because each changes the live streak.

The ordered capability table is:

1. `/admin` — overview
2. `/admin/members` — members
3. `/admin/routines` — routines and chores
4. `/admin/reminders` — reminders
5. `/admin/meals` — Meals: three tabs (local state, no sub-paths). Preview (default): the editable family week grid with origin pills; a cell adds a one-off or, via "Every <weekday>", a recurring entry in an active plan (preselected when exactly one plan pill is selected); a meal opens for content edit or delete, and recurring changes apply every week. Meal plans: each plan lists its recurring entries by weekday with an in-card add form and an On/Off switch. Recipes: search, create, edit, delete with dependent counts.
6. `/admin/daily-messages` — daily messages
7. `/admin/daily-briefing` — Briefing: three tabs (local state, no sub-paths).
   - Schedule (default): automatic generation time and auto-print after morning chores (a save bar appears once either changes); Generate briefings for a chosen date (Generate for all members); a Members table naming each member as their member-colour chip, with the per-member opt-in switch (its only home), the briefing days summary, the result for the chosen date and Blocks/Briefings shortcuts.
   - Blocks and Briefings share one member pill bar: opted-out members are "off" pills that cannot be picked (opt-in lives only in the Schedule members table); opting the selected member out selects the first opted-in member, and with nobody opted in one line points to Schedule with a button that opens it.
   - Blocks: per-member blocks × weekdays matrix in household week-start order, with a "Briefing runs" pause row, an "Every day" column whose per-row button turns the block off on every day (or on every day when it is off on all of them) without touching the pause row, inline block parameters and drag/keyboard reorder of the household block order; "settings changed" notice links to Briefings.
   - Briefings: 30-day history, date, Generate/Regenerate, View PNG, Print to the queue, payload and image states; the paused notice links to Blocks.
8. `/admin/telemetry` — Logs: what the screens reported, filtered by level (a list), component and a from/to date and time in the household time zone, with times shown in that zone; "Show event errors" filters to failed event deliveries
9. `/admin/backups` — backups: snapshot with success feedback, a drop zone for a .db file with its own "Choose file" button, colour-coded types, relative dates, typed-filename restore, download with progress
10. `/admin/time-announcements` — time announcements (card list; create/edit dialog; delete confirmation)
11. `/admin/network-devices` — network devices (Registered devices and Add device tabs; adding a
    device starts only from its tab, and the empty list says to use it)
12. `/admin/access-keys` — access keys: every API credential with its kind, state, creation and
    expiry dates and a "This device" badge on the one in use; revoked keys are hidden behind a
    "Show revoked" filter and dimmed when shown. Rename opens a dialog; Revoke asks for
    confirmation, with a log-out warning on this device. The configured `MP_BOOTSTRAP_KEY` row
    cannot be revoked and says how to rotate it. Minting stays on the bootstrap flow
13. `/admin/screen` — This screen: keep this browser's screen on and what it does at night,
    saved in this browser the moment they change
14. `/admin/printing` — Printer: Settings tab (plugin and auto-print state, paper width as 58 mm / 80 mm pills, Bluetooth
    printer with pair/re-pair, name, device id and UUIDs, written to `printer`/`printerTransport`
    by the save bar) and
    Diagnostics tab (test print, reset today's print, recent prints)
15. `/admin/settings` — grouped lists, a label on the left and its control on the right: Household
    (language, week start, completion sound, time zone) and Day periods (each start editable, its
    end following from the next start, the period active now marked) in the left column and,
    while the weather plugin is active, Weather (latitude, longitude, place name, use my location,
    clear) in the right column, stacked on narrow content. One save bar writes every change

Every destination is reached from the admin sidebar, grouped as Household (Members, Routines and
chores, Meals, Calendars), Daily briefing (Daily briefing, Messages, Reminders), Screen and devices
(This screen, Printer, Time announcements, Network devices) and System (Settings, Backups, Access
keys, Plugins, Logs). A group whose pages all belong to switched-off plugins is hidden.

A page edited in place (Settings, Printer settings, the Daily briefing schedule) has one save bar
that appears with the first change, says how many changes it will write ("Save 2 changes") and
offers Discard. Leaving such a page with unsaved changes asks once ("Leave without saving?"), from
the sidebar, the breadcrumb, the home button or Lock admin, and closing or reloading the tab gets
the browser's prompt. When the page goes away without asking (admin locking itself after
inactivity, the browser's back button, the tab closing anyway) its changes are kept in this
browser for a day and offered when the page opens again.

While locked, the Admin tap and PIN flow is the only route to content. The PIN gate is in the
household language: a title, "Type the 4 to 6 digit PIN", one dot per digit typed (red after a
wrong PIN, with the error in one line), a full keypad of 76px keys (1–9, Delete, 0, Enter, the two
icons drawn at a 2.75 stroke), Cancel, and on a device with a mouse a reminder that the keyboard
works too. The keypad submits the PIN
by itself once it has 4, 5 or 6 digits; 4- and 5-digit rejections are silent (no error, digits
kept, nothing announced) so a longer PIN can be finished, while a 6-digit or manual (Unlock
button, Enter) rejection shows the error and clears the digits. Verifications are sequential. The pathname is
retained through unlock and refresh. Explicit lock, established inactivity, refresh, and leaving
`/admin/**` relock. Unknown admin destinations remain protected and, after unlock, offer a route to
`/admin` without rendering another panel.

## Accessibility and localization

All introduced navigation, accordion, menu, dialog, colour-choice, and action controls are keyboard
operable and named. Focus order follows visual order. Colour is never the sole carrier. Structural
copy exists in every supported household locale and translation parity is build-gated.
