# Planning UI

Direction: preserve Alur's paper surfaces, Fraunces headings, Instrument Sans text,
green actions and progress, and amber for work requiring attention, as specified
in the supplied Planning requirements and existing design tokens.

Design read: a working planning notebook for people organizing milestones and
weekly tasks. ENERGY 1 / RHYTHM 2 / MOTION 1.

## Decisions

- The plan title is the focal point; a compact target panel groups its date and progress instead of four equally weighted statistic cards.
- The overview pairs a dated milestone roadmap with the next tasks because the user needs to understand timing and decide what to do next.
- Milestones use stable numbered rows and real date bars, not decorative feature cards; numbers identify workstreams without implying sequential scheduling.
- Paper and serif headings retain Alur's identity; sans-serif task text remains readable in dense lists.
- Green marks actions and completion; amber appears only on urgent or blocked work, with text explaining the state.
- Existing destinations stay unchanged; mobile uses a labeled view selector because five desktop tabs crowd a narrow screen.
- More spacious section boundaries separate planning decisions, while compact task rows keep execution lists easy to scan.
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
