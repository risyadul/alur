# Planning UI

Direction: preserve Alur's paper surfaces, Fraunces headings, Instrument Sans text,
green actions and progress, and amber for work requiring attention, as specified
in the supplied Planning requirements and existing design tokens.

Design read: a working planning notebook for people organizing milestones and
weekly tasks. ENERGY 1 / RHYTHM 2 / MOTION 1.

## Decisions

- The plan opens directly on milestone checklists so reading, adding and completing tasks happen in one place.
- The title is the focal point; one target button and one progress line keep the header short. Target editing has one entry point.
- Rencana and Jadwal are the two primary views on every screen size. Ringkasan, Peta and Mingguan remain available under Lainnya; choosing one reveals its active tab while keeping Rencana one tap away.
- Milestones use stable numbered rows and real date bars, not decorative feature cards; numbers identify workstreams without implying sequential scheduling.
- Paper and serif headings retain Alur's identity; sans-serif task text remains readable in dense lists.
- Green marks actions and completion; amber appears only on urgent or blocked work, with text explaining the state.
- A task is added from its milestone and inherits that milestone's end date to avoid an extra setup step.
- Compact task rows show a completion checkbox, task title and due date. Owner, urgent priority and dependency hints appear only when they carry information; empty owner and default status labels are omitted.
- Task forms begin with title, milestone and due date. Extra fields and milestone completion criteria are collapsed so optional detail does not interrupt routine work; their saved values are retained.
- A 1000px reading column, shorter header and 12px milestone spacing keep the list compact. Controls retain 44px touch targets and labels instead of shrinking text or hit areas.
- Dialogs have a visible close control and a fixed action footer so long forms do not hide Save.
- Existing line icons are reused only for back, add, edit, close, expansion, and document actions; no new visual assets are introduced.
- The map keeps Alur's existing dotted board and camera: dots indicate the movable canvas rather than decorating document views.
- Timeline grid lines encode actual calendar intervals; the scroll stays inside its labeled viewport.
- Motion is limited to interaction feedback and short dialog transitions; reduced-motion disables transitions.
- Progress, counts, dates, and status labels derive from saved tasks; template schedules remain identified as proposals.
- Planning starts with an empty plan and a user-selected target; wedding milestones and dates appear only after an explicit template choice.
- Native select behavior is retained with one controlled chevron, 12px icon inset, and 44px trailing padding so the icon cannot collide with its text.
- Shared field spacing uses 8px label gaps, 12px horizontal padding, and a 44px minimum height; empty alert blocks do not reserve footer margins.
- Calendar selection stays inside the form so Yab does not need to commit a native calendar popup. The shared date field retains typed date entry, labels, paper surfaces and green selection; its calendar expands in the document flow rather than covering dialog actions.

Validation evidence is recorded in `docs/planning-ui-verification.md`.
