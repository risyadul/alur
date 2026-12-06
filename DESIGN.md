# Planning UI

Direction: preserve Alur's light paper surfaces, Fraunces headings, Instrument Sans
text, green actions and progress, and one unified amber attention style for work
requiring attention, without hiding or simplifying any part of the Planning concept.

Design read: a working planning notebook for people organizing parallel milestones
and weekly tasks. Light theme only (dark theme is a separate track). ENERGY 1 /
RHYTHM 2 / MOTION 1.

## Decisions

- **Default landing:** plans with milestones open on **Ringkasan**; empty plans open
  on **Susun** (deep links `#milestone=<id>` also open **Susun** directly on that
  milestone).
- **Five permanent tabs:** **Ringkasan**, **Susun**, **Mingguan**, **Timeline**, and
  **Peta** are always visible as first-class tabs on every screen size (horizontally
  scrollable tab strip with edge fade on narrow viewports, full keyboard navigation
  with ArrowLeft/ArrowRight/Home/End).
- **Compact header & save status:** title and purpose, one target button with
  countdown (single entry point for editing target), inline template scenario
  control with active checkmark (wedding template only), counts (`milestone · minggu ·
  tugas`), overall progress bar with percentage, and a persistent save-status pill in
  the top bar alongside the footer status.
- **Shared MilestoneHeader and TaskRow:** milestones show number, name, date range,
  status chip (`Belum dimulai`, `Berjalan`, `Menunggu pemeriksaan kriteria`,
  `Selesai`), `done/total tugas`, and a progress bar across Ringkasan, Susun,
  Timeline, and the milestone detail sheet. Task rows share one component across
  Ringkasan, Susun, Mingguan, and milestone detail with checkbox, title, due chip,
  fixed-order field chips (`Penanggung jawab` with interactive ghost `+ Penanggung
  jawab` when empty, `Utama`/`Normal`, status, `Menunggu: <tugas>`, milestone), and
  inline expandable `Hasil` and `Catatan`.
- **Complete visible forms:** task and milestone forms display every field in titled
  groups (two columns on desktop, single column with sticky footer on mobile) with no
  collapsed disclosures. The **Menunggu tugas lain** picker is searchable, grouped by
  milestone, shows removable chips for selected items, and disables cycle-forming
  candidates with an Indonesian explanation.
- **Gated Kriteria selesai:** the **Kriteria selesai** panel is always visible on
  each milestone card. Approval requires all tasks done and at least one criterion,
  and auto-resets with an inline explanation when an unfinished task is added, a done
  task is reopened, or criteria change.
- **Unified attention token & destructive color:** overdue work uses `--color-amber-soft`
  (`#f4e7cb`) background, `--color-amber-ink` (`#6f4a0f`, AA contrast ≥ 6:1) text,
  and a 2px `--color-amber-rule` (`#b47b22`) leading rule across all five views. Red
  (`--color-danger` / `--color-danger-ink`) is reserved for destructive actions only.
- **Ringkasan:** pairs **Minggu ini** (this week's tasks plus an overdue strip
  linking to Mingguan) with **Roadmap milestone** (shared month axis with timezone-safe
  `Hari ini` and `Target` reference lines) and **Perlu perhatian** (`Menunggu tugas
  lain`, `Tanpa penanggung jawab`, `Menunggu pemeriksaan kriteria`). The wedding
  template schedule note stays visible as an info card.
- **Mingguan:** groups weeks by month with sticky month labels, keeps empty weeks as
  one thin row (never hidden), opens the **Terlambat (n)** panel by default, provides
  **Lompat ke minggu ini**, and displays Milestone, Penanggung jawab (including
  `Tanpa penanggung jawab`), Status (`Belum selesai`, `Belum dimulai`, `Berjalan`,
  `Selesai`), and Prioritas filters with visible counts, removable active chips, and
  a clear reset button so filters never hide data silently.
- **Timeline:** shows timezone-safe `Hari ini` and `Target` lines with labels,
  milestone bars with progress fill, tasks grouped under their milestone, `Bulanan`
  and `Mingguan` scales, a sticky label column on mobile with auto-scroll to today
  (respecting `prefers-reduced-motion`) and a visible swipe cue, full-month end
  columns so no month label clips, keyboard/screen-reader alternatives for every bar,
  and a legend showing only encodings currently on screen.
- **Peta:** keeps Alur's dotted canvas and camera with non-sequential parallel
  milestones; tapping a milestone opens its detail sheet while collapse lives on the
  node icon and `Lipat semua`.
- **Purposeful empty states:** every view explains what appears once data exists and
  provides a direct primary action (`Tambah milestone pertama` or `Buka Susun`).
- **Accessibility & touch targets:** all interactive controls meet ≥ 44px touch
  targets, visible 2px green focus rings, AA contrast, and `prefers-reduced-motion`.
- **In-page calendar:** `PlanningDateField` keeps calendar selection in the form flow
  while retaining typed `YYYY-MM-DD` date entry and Escape handling.

## Indonesian Glossary

One consistent vocabulary across Planning UI, statuses, filters, validation, template
copy, and documentation:

| Concept | Indonesian term |
|---|---|
| Workstream | Milestone |
| Work item | Tugas |
| Owner (free text) | Penanggung jawab |
| Priority | Prioritas: Utama / Normal |
| Task status | Belum dimulai / Berjalan / Selesai (filter also includes Belum selesai) |
| Milestone status | Belum dimulai / Berjalan / Menunggu pemeriksaan kriteria / Selesai |
| Completion criteria | Kriteria selesai |
| Task dependency | Menunggu tugas lain / Ketergantungan |
| Overdue | Terlambat (Terlambat N hari) |
| Views | Ringkasan · Susun · Mingguan · Timeline · Peta |

Validation evidence is recorded in `docs/planning-ui-verification.md`.
