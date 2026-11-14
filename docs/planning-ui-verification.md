# Planning UI verification

Scope: Planning screens, planning cards, shared dialog/button affordances, and text contrast.
Mode: during, selected by the user in this session. Direction and reasons: `DESIGN.md`.

## Automated checks

- PASS: 21 Vitest tests, including canonical progress, scenario preservation, date/graph validation, local persistence and Convex mutations.
- PASS: `npx tsc --noEmit`.
- PASS: `npm run lint`.
- PASS: `npm run build -- --webpack`; Webpack is used because this machine has WASM SWC bindings.
- PASS: `git diff --check`.

## Browser observations

The temporary flow `Uji UI Planning` was created for these checks and removed afterwards.
Existing flows were opened read-only and their contents were not edited.

- PASS: Create Planning from the wedding template opened the overview with 31 saved tasks.
- PASS: Complete the first task in the overview updated overall progress to 3% and M2 to 9%.
- PASS: Maret opened the schedule comparison; Apply changed the target to 27 March 2027 and the calendar to 20 weeks while keeping that completed task checked.
- PASS: Mobile view selector opened Ringkasan, Susun, Timeline, and Mingguan; desktop tabs also opened Timeline and Peta.
- PASS: Roadmap milestone opened its date, progress and DoD dialog; Escape closed it.
- PASS: Weekly checklist showed the previously completed task in its original week.
- PASS: Filter disclosure opened its three fields. Priority P0 plus status Done showed the specific no-results message. Clear filters restored tasks.
- PASS: Timeline task toggle revealed task rows; the week scale changed calendar intervals. Horizontal overflow was contained inside the labeled timeline viewport.
- PASS: Susun opened an existing task editor. Editing its PIC saved and displayed the updated PIC on the task row.
- PASS: A whitespace-only task title was rejected with `Judul tugas wajib diisi.` beside the fixed Save actions.
- PASS: Dialog close control and Escape closed the editor. Tab remained inside the dialog and computed focus outline was solid.
- PASS: Map milestone selection opened details. Zoom in, zoom out and Fit controls were activated; existing camera implementation was retained.
- PASS: Lainnya opened real export/delete actions. Export JSON was activated. Delete opened confirmation and removed only the temporary test flow.
- PASS: New Planning creation remains disabled until a title is entered.
- PASS: A separate blank Planning showed the explicit empty milestone/task instructions; its empty-state action opened Susun.
- PASS: Milestone opened the creation dialog and Save added `Milestone pengujian`, enabling task creation. This temporary plan was also removed.
- PASS: Browser page-error collection was empty after the exercised screens.

## Responsive and accessibility measurements

- PASS: Document width matched viewport at 320, 390, 768, and 1024 CSS pixels.
- PASS: 1440px desktop screenshot was inspected for hierarchy and roadmap/task alignment.
- PASS: The 320px back button retains its accessible name when its visible text is hidden.
- PASS: Visible buttons, summaries, and selects measured at least 44px in both dimensions in the checked narrow/tablet layouts; native checkbox labels provide 44px targets.
- PASS: Body labels and task content wrap; date fields stack on mobile; dialog header and actions remain outside its scrolling body.
- PASS: Secondary text `#69645c` on paper `#f4f2ec`: 5.24:1.
- PASS: Secondary text `#69645c` on green-soft `#d7e6dd`: 4.54:1.
- PASS: Green `#2a6a55` on surface `#fcfbf7`: 6.16:1.
- PASS: Priority text `#78511b` on surface: 6.78:1.
- PASS: Error text `#b4552f` on surface: 4.74:1.
- PASS: Input/secondary-button border `#8b857b` on surface: 3.53:1, above the 3:1 non-text threshold.
- PASS: In-progress chart bar `#987026` on surface: 4.33:1, above the 3:1 non-text threshold; the bar is paired with text status.
- PASS: Motion reduction is present in global CSS and the Planning scope; no continuous animation is added.
- Real-device keyboard behavior and field Web Vitals are not measured. No conformance certification or performance score is claimed.

## Antislop Delivery Gate

Each line corresponds to a rule or required positive check. Absent patterns are explicitly scoped to the edited UI.

- R-01 PASS: Paper/ink/green derive from existing Alur tokens; no gradient or glow was added.
- R-02 PASS: Edited Planning UI strings contain no em dash; date ranges use compact calendar punctuation or `sampai`.
- R-03 PASS: Measured narrow/tablet document widths match the viewport; controls have 44px targets and the mobile view selector replaces crowded tabs.
- R-04 PASS: Existing back, edit, add, close, check and disclosure icons have functional meanings recorded in DESIGN.md.
- R-05 PASS: The page follows task execution and dated milestone planning rather than a four-stat dashboard scaffold.
- R-06 PASS: Existing Fraunces headings and Instrument Sans task text preserve the brand and separate headings from dense data.
- R-07 PASS: Dot texture stays on the movable map; timeline grid lines represent calendar intervals; document views have no decorative grid.
- R-08 PASS: Decorative button arrows were removed; the back arrow denotes an actual return action.
- R-09 PASS: Priority and status labels encode saved state; no promotional badge sits above the title.
- R-10 PASS: No glass or backdrop blur was introduced.
- R-11 PASS: Controls, dialogs and records use distinct, consistent radii instead of universal pills.
- R-12 PASS: Shadows are reserved for dialogs, the action popover and the pre-existing map; document rows sit on the page.
- R-13 PASS: No glow was introduced.
- R-14 PASS: Repeated statistic cards were replaced with a unified target/progress header and task/milestone lists.
- R-15 PASS: Buttons name their actions: Apply scenario, Save target, Edit milestone, Export JSON, and checklist navigation.
- R-16 PASS: The generic planning slogan was removed; text describes dates, tasks and the action required.
- R-17 PASS: All counts and percentages derive from canonical saved tasks and dates.
- R-18 PASS: No testimonials or invented people were added.
- R-19 PASS: Motion is limited to interaction feedback; no reveal choreography or perpetual pulse was introduced.
- R-20 PASS: Paper surfaces, serif chapter headings, workstream numbers and calendar bars form the repeated Alur notebook motif.
- R-21 PASS: The existing light paper theme is retained; no incomplete theme toggle was added.
- R-22 PASS: No generic illustration was added.
- R-23 PASS: Existing wordmark, navigation destinations and icons are reused; no new identity asset was created.
- R-24 PASS: All five view choices map to implemented views; secondary menu actions exist.
- R-25 PASS: Text and essential control/bar pairs were measured, with ratios recorded above.
- R-26 PASS: The exercised control families changed view/state, saved data, displayed validation, exported, or opened confirmation.
- R-27 PASS: Loading announces what is loading; empty planning and filter states explain the next step; save errors and validation use visible alert text.
- R-28 PASS: No FAQ was added.
- R-29 PASS: Neutral surfaces, ink and green carry the UI; amber/danger colors are reserved for actual task or validation state.
- R-30 PASS: Composition follows Alur's workstreams and weekly execution; no external product shell was copied.
- R-31 PASS: Major typography, layout, spacing, color, icon, shadow and motion decisions are recorded in DESIGN.md.
- R-32 PASS: Native controls, visible focus, a skip link, dialog focus trap/restore, and Escape are implemented; keyboard focus was observed inside the dialog.
- R-33 PASS: Changes were written directly to component/CSS source, without a source-rewriting script.
- R-34 PASS: The sole shipped light theme was checked; no unverified second theme is advertised.
- R-35 PASS: Build, browser observations, individual control checks and responsive measurements are recorded above.
- R-36 PASS: No security, customer, compliance, or unmeasured performance claim was added.
- R-37 PASS: Supplied requirements and existing Alur design tokens informed the declared Design Read before editing.
- R-38 PASS: Existing user data and clearly identified template proposals supply content; disposable QA content is named as testing data.
- R-39 PASS: Edited controls are native, named, labeled and pointer-enabled; back/close icons keep names; current view and task states have text/shape cues.
- R-40 PASS: No media or third-party script was added; existing font loading is retained; no unmeasured performance score is reported.

- ENERGY PASS: 1, quiet paper UI with one plan title focal point.
- RHYTHM PASS: 2, compact target/progress header followed by distinct task and calendar-row compositions.
- MOTION PASS: 1, interaction feedback only; reduced-motion is respected.
- Focal point PASS: The title anchors document views; the working canvas anchors Peta after its header is reduced.
- Structural whitespace PASS: Major sections have spacing, while repeated tasks use dense divided rows.
- Deliberate accent PASS: Green is reserved for action, completion and the selected scenario.
- Identity motif PASS: Serif headings, workstream numbers and calendar ranges repeat across overview, editor and weekly views.
- Design Read PASS: Declared before editing and recorded in DESIGN.md.
- C-1 PASS: Major choices have written reasons.
- C-2 PASS: Real controls retain implemented behavior and validation.
- C-3 PASS: Sections serve target selection, timing, task execution or milestone approval.
- C-4 PASS: Empty/loading/error states and responsive/keyboard mechanisms are present, with checks above.
- C-5 PASS: Displayed values come from actual stored plans; no invented claim is presented as evidence.

## Follow-up: dropdown spacing and user-defined planning

The earlier visual pass missed the browser-owned select arrow shown in the user's
screenshot. The following measurements replace the earlier assumption that native
select padding alone controlled its chevron.

- R-03/R-39 PASS: The actual create dialog initially reproduced `appearance: auto`, 12px right padding, and no independently positioned chevron. The DOM geometry check failed before the fix.
- R-03/R-39 PASS: All selects now use `PlanningSelect`, retaining native selection behavior while giving the existing chevron its own non-interactive overlay. The same geometry check passes with appearance none, 44px trailing padding, 12px icon inset and zero vertical-center offset.
- R-03 PASS: At 320px, the mobile view selector and both task-editor selects have 44px height, 12px chevron inset and no document overflow. Long option labels reserve icon space and truncate.
- R-11/R-31 PASS: Text fields and selects now share 8px label gaps, 12px horizontal padding, 44px minimum height and 8px radius. Empty error paragraphs no longer add hidden footer margin.
- R-26/R-38 PASS: Planning creation defaults to Susun sendiri, with an empty required target date and no prefilled milestones. The create action stays disabled until the title and date are valid.
- R-26 PASS: Created a temporary custom plan with target 17 August 2030, then used Ubah target to set 1 October 2030. The new date persisted through reload and was shown consistently in Ringkasan and Susun.
- R-26 PASS: Created the user-named milestone Riset kebutuhan with dates 1–30 September 2030; its name and range persisted after reload, without wedding milestones or a fixed March/May scenario.
- R-23/R-38 PASS: Wedding content requires explicit template selection. Existing template-based plans expose the general Ubah target action; March/May proposals are secondary under Opsi template.
- R-35 PASS: 21 tests, typecheck, lint and Webpack production build passed during this follow-up. The temporary custom flow is removed after verification; existing user flows are left untouched.

## Calendar compatibility follow-up

- R-26/R-35 PASS: `npm run test:dates` clicks the shared calendar on the running local app and checks Convex persistence for modal and inline targets, both milestone dates, task start and due dates, reload, and clearing an optional start date. Each run removes its own temporary flow. The command requires the `agent-browser` CLI and the development app on port 3100 (`ALUR_TEST_URL` can select another localhost port); it refuses a production backend selector.
- R-32 PASS: The browser regression checks arrow navigation from 31 December to 1 January, Enter to apply the date, and Escape to close only the calendar. The Escape assertion initially failed; `Sheet` now honors prevented keyboard events, and the same assertion passes.
- R-03/R-39 PASS: At 375 × 812 the calendar has no horizontal document overflow. Date buttons measure 45.28 × 44px; the dialog retains its action footer while its calendar scrolls inside the body. Desktop and mobile screenshots were inspected.
- R-25 PASS: Computed text contrast is 16.07:1 (ink/surface), 6.38:1 (white/green selection), and 5.67:1 (muted/surface). The field border is 3.53:1 against surface, above the non-text 3:1 threshold.
- Hard Gate PASS: The existing gate above still applies. The changed fields have visible labels, real calendar selection, validation and save feedback, keyboard access and pointer states; no visual assets, statistics, navigation destinations or claims were added.
- Purpose-Gate PASS: Calendar arrows navigate actual months. Existing paper surfaces and green selected dates communicate input state. The in-flow calendar keeps selection within the form instead of relying on Yab's native popup commit.
- Liveliness PASS: The existing ENERGY 1 / RHYTHM 2 / MOTION 1 direction, serif headings, structural spacing and green action accent remain. No decorative motion or new visual language was added.
- Craftsmanship PASS: All Planning date entry points use the same component. Native date typing remains available; calendar choices call the form's change handler directly and persist through the existing save path. Temporary test data is isolated from user plans.

## Compact Planning workflow

- Hard Gate PASS: `npm run test:dates` now verifies Rencana as the initial view, two primary tabs, checklist persistence, calendar selection, task creation within its milestone, optional start-date removal and reload. The test also checks that descriptions, completion criteria, approval, owner, notes, expected output and dependencies survive editing with their fields collapsed.
- R-26/R-39 PASS: Rencana exposes task checkboxes and per-milestone Add task actions. A new task inherits the selected milestone and its end date; its compact form saves with only a title entered. The target date has one editor opened from the header.
- R-03 PASS: No horizontal document overflow at 320px, 375px, 768px and desktop width. The checklist hit area remains 44 × 44px. Desktop, mobile list and mobile task-dialog screenshots were inspected; the task dialog keeps Save visible in its footer.
- R-24/R-32 PASS: Jadwal opens the existing scrollable schedule. Lainnya opens Mingguan and Peta with a visible active tab and a Rencana return button; both were exercised on mobile. Enter activates Rencana, and the Lainnya menu opens with Enter and closes with Escape.
- R-35 PASS: 21 existing tests, the expanded browser regression, TypeScript, ESLint and the Webpack production build pass. The browser reports no runtime errors while opening Rencana, Jadwal, Mingguan and Peta. Temporary records are removed after verification.
- Purpose-Gate PASS: The initial screen serves checklist work. Secondary views move into the existing Lainnya menu, optional form fields use native disclosures, and empty owner/default status labels are omitted. These choices reduce decisions and repeated information without altering saved plans.
- Liveliness PASS: ENERGY 1 / RHYTHM 2 / MOTION 1 remains. The title, serif milestone names, paper palette and green action/progress accent retain the existing identity; whitespace is reduced between work rows while touch targets keep their size.
- Craftsmanship PASS: One milestone list handles reading, adding, editing and completing tasks. Advanced data stays in the same validated plan object; no schema migration, fabricated content, visual assets or new dependencies were introduced.
