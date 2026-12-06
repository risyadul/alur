import {
  addDays,
  dayNumber,
  isCalendarDate,
  todayDate,
  type PlanningData,
  type PlanningMilestone,
  type PlanningTask,
  type ScenarioId,
  type TaskDates,
} from "./planning";

export const SCENARIOS = {
  march: {
    label: "27 Maret 2027",
    targetDate: "2027-03-27",
    ranges: [
      ["2026-11-09", "2026-12-13"],
      ["2026-11-09", "2027-01-31"],
      ["2026-12-14", "2027-02-28"],
      ["2027-02-01", "2027-03-27"],
    ],
  },
  may: {
    label: "22 Mei 2027",
    targetDate: "2027-05-22",
    ranges: [
      ["2026-11-09", "2026-12-27"],
      ["2026-11-09", "2027-02-28"],
      ["2027-01-04", "2027-03-28"],
      ["2027-03-01", "2027-05-22"],
    ],
  },
} as const;

export const TEMPLATE_BASE_START = "2026-11-09";
export const TEMPLATE_BASE_TARGET = SCENARIOS.may.targetDate;
export const TEMPLATE_SPAN_DAYS =
  dayNumber(TEMPLATE_BASE_TARGET) - dayNumber(TEMPLATE_BASE_START);
export const TEMPLATE_MIN_WEEKS = 20;
export const TEMPLATE_MIN_DAYS = 14;

export const WEDDING_QUICK_DATES = [
  {
    date: SCENARIOS.march.targetDate,
    label: "27 Mar 2027",
    scenarioId: "march" as const,
  },
  {
    date: SCENARIOS.may.targetDate,
    label: "22 Mei 2027",
    scenarioId: "may" as const,
  },
] as const;

export type ScheduleFeasibilityLevel = "err" | "warn" | "tight" | "ok";

export interface ScheduleFeasibility {
  level: ScheduleFeasibilityLevel;
  days: number;
  weeks: number;
  compressed: boolean;
}

export function weddingScheduleFeasibility(
  targetDate: string,
  anchorDate: string = todayDate(),
): ScheduleFeasibility {
  if (!isCalendarDate(targetDate) || !isCalendarDate(anchorDate)) {
    return { level: "err", days: 0, weeks: 0, compressed: false };
  }
  const days = dayNumber(targetDate) - dayNumber(anchorDate);
  const weeks = Math.floor(days / 7);
  if (days < TEMPLATE_MIN_DAYS) {
    return { level: "err", days, weeks, compressed: false };
  }
  if (weeks < TEMPLATE_MIN_WEEKS) {
    return { level: "warn", days, weeks, compressed: true };
  }
  if (days < TEMPLATE_SPAN_DAYS) {
    return { level: "tight", days, weeks, compressed: true };
  }
  return { level: "ok", days, weeks, compressed: false };
}

export function createScheduleMapper(
  targetDate: string,
  anchorDate: string = todayDate(),
) {
  const availableDays = dayNumber(targetDate) - dayNumber(anchorDate);
  const scale = Math.min(1, Math.max(0, availableDays) / TEMPLATE_SPAN_DAYS);
  const baseTargetDay = dayNumber(TEMPLATE_BASE_TARGET);
  const mapDate = (baseDate: string): string =>
    addDays(
      targetDate,
      -Math.round((baseTargetDay - dayNumber(baseDate)) * scale),
    );
  return { scale, mapDate };
}

const MILESTONES = [
  [
    "Persiapan awal",
    "Pertemuan dan pemahaman lingkungan keluarga, konsultasi kesehatan, serta diskusi Buku Mahkota Pengantin.",
    "Pertemuan keluarga, tinjauan kesehatan, dan diskusi bacaan selesai atau memiliki tindak lanjut yang disepakati.",
  ],
  [
    "Persiapan acara pernikahan",
    "Rencana khitbah, walimah, anggaran, vendor, dan persiapan administrasi akad.",
    "Pasangan dan keluarga menyepakati tanggal sebelum komitmen vendor yang tidak dapat dibatalkan; rencana acara dan administrasi ditinjau.",
  ],
  [
    "Kesiapan & keselarasan",
    "Simulasi keuangan rumah tangga, topik yang belum jelas, rencana anak, dan konseling pranikah.",
    "Topik hubungan, keuangan, dan konseling yang kritis memiliki keputusan atau tindak lanjut.",
  ],
  [
    "Finalisasi & pelaksanaan",
    "Verifikasi dokumen, vendor, pembagian tanggung jawab, logistik, akad, dan walimah.",
    "Dokumen akad, vendor, penanggung jawab, serta rencana cadangan telah diverifikasi.",
  ],
] as const;

const SHARED_TASKS = [
  ["Sepakati target sementara", "M2", "Tracker persiapan dan target sementara"],
  ["Koordinasikan pertemuan keluarga", "M1", "Jadwal pertemuan keluarga"],
  ["Mulai Buku Mahkota Pengantin", "M1", "Catatan bacaan dan bahan diskusi"],
  ["Riset tempat dan anggaran", "M2", "Daftar tempat dan estimasi awal"],
  ["Siapkan agenda pertemuan", "M1", "Agenda dan pertanyaan keluarga"],
  [
    "Petakan peserta dan lingkungan keluarga",
    "M1",
    "Daftar peserta dan konteks keluarga",
  ],
  ["Atur konsultasi kesehatan", "M1", "Usulan jadwal konsultasi"],
  ["Perkirakan jumlah tamu", "M2", "Estimasi tamu dan anggaran"],
  [
    "Adakan pertemuan keluarga bila memungkinkan",
    "M1",
    "Notulen dan tindak lanjut",
  ],
  [
    "Catat harapan masing-masing keluarga",
    "M1",
    "Daftar harapan dan kesepakatan",
  ],
  ["Diskusikan rencana khitbah", "M2", "Opsi khitbah untuk dikonfirmasi"],
  ["Bandingkan pilihan tempat", "M2", "Daftar pendek vendor"],
  [
    "Pemeriksaan kesehatan sesuai saran klinis",
    "M1",
    "Catatan tindak lanjut kesehatan",
  ],
  ["Diskusikan bacaan bersama", "M1", "Kesimpulan diskusi buku"],
  ["Susun konsep walimah", "M2", "Konsep acara"],
  [
    "Konfirmasi persyaratan KUA",
    "M2",
    "Daftar persyaratan yang dikonfirmasi langsung",
  ],
] as const;

// Later weeks are proposed follow-ups derived from milestone scopes; never appointments.
const FOLLOWUP_TASKS = [
  ["M1", "Tinjau kesiapan keluarga", "Keputusan gate kesiapan keluarga", 1],
  [
    "M2",
    "Sepakati tanggal bersama keluarga",
    "Tanggal disepakati sebelum komitmen vendor",
    0.65,
  ],
  [
    "M2",
    "Tetapkan anggaran dan pembagian biaya",
    "Anggaran dan penanggung jawab",
    0.7,
  ],
  [
    "M2",
    "Konfirmasi khitbah bila sudah siap",
    "Keputusan keluarga dan tindak lanjut khitbah",
    0.75,
  ],
  [
    "M2",
    "Tinjau persiapan acara dan administrasi",
    "Hasil review persiapan acara",
    1,
  ],
  [
    "M3",
    "Simulasikan keuangan rumah tangga",
    "Simulasi pemasukan, pengeluaran, dan dana darurat",
    0.25,
  ],
  [
    "M3",
    "Bahas topik yang belum jelas",
    "Keputusan dan daftar tindak lanjut",
    0.45,
  ],
  [
    "M3",
    "Diskusikan rencana anak dan pengasuhan",
    "Kesepakatan untuk ditinjau bersama",
    0.6,
  ],
  [
    "M3",
    "Ikuti konseling pranikah",
    "Catatan dan tindak lanjut konseling",
    0.8,
  ],
  [
    "M3",
    "Tinjau kesiapan pernikahan",
    "Keputusan gate kesiapan pernikahan",
    1,
  ],
  [
    "M4",
    "Verifikasi dokumen akad",
    "Dokumen diverifikasi dengan pihak terkait",
    0.35,
  ],
  [
    "M4",
    "Konfirmasi vendor dan logistik",
    "Konfirmasi vendor dan jadwal acara",
    0.55,
  ],
  [
    "M4",
    "Bagikan tanggung jawab dan rencana cadangan",
    "Daftar penanggung jawab, kontak, dan kontingensi",
    0.75,
  ],
  ["M4", "Tinjau kesiapan operasional", "Keputusan gate operasional", 0.9],
  ["M4", "Pelaksanaan akad dan walimah", "Pelaksanaan sesuai kesepakatan", 1],
] as const;

const FOLLOWUP_DEPS: Record<number, string[]> = {
  0: ["shared-9", "shared-13", "shared-14"],
  3: ["followup-2"],
  9: ["followup-6", "followup-7", "followup-8", "followup-9"],
  13: ["followup-11", "followup-12", "followup-13"],
  14: ["followup-14"],
};

function followupDatesForRange(from: string, to: string, ratio: number): TaskDates {
  const dueDate = addDays(
    from,
    Math.round((dayNumber(to) - dayNumber(from)) * ratio),
  );
  return {
    startDate: addDays(
      dueDate,
      -Math.min(6, dayNumber(dueDate) - dayNumber(from)),
    ),
    dueDate,
  };
}

export function getWeddingTemplateBase(): {
  milestones: Array<{
    key: NonNullable<PlanningMilestone["templateKey"]>;
    name: string;
    description: string;
    definitionOfDone: string[];
    startDate: string;
    endDate: string;
  }>;
  tasks: Array<{
    id: string;
    title: string;
    milestoneIds: string[];
    priority: "P0" | "P1";
    expectedOutput: string;
    dependencies: string[];
    startDate: string;
    dueDate: string;
  }>;
} {
  const milestones = MILESTONES.map(([name, description, dod], i) => ({
    key: `M${i + 1}` as NonNullable<PlanningMilestone["templateKey"]>,
    name,
    description,
    definitionOfDone: [dod],
    startDate: SCENARIOS.may.ranges[i][0],
    endDate: SCENARIOS.may.ranges[i][1],
  }));

  const tasks: Array<{
    id: string;
    title: string;
    milestoneIds: string[];
    priority: "P0" | "P1";
    expectedOutput: string;
    dependencies: string[];
    startDate: string;
    dueDate: string;
  }> = [];

  SHARED_TASKS.forEach(([title, milestone, output], i) => {
    const startDate = addDays(TEMPLATE_BASE_START, Math.floor(i / 4) * 7);
    tasks.push({
      id: `shared-${i + 1}`,
      title,
      milestoneIds: [milestone],
      priority: "P1",
      expectedOutput: output,
      dependencies: [],
      startDate,
      dueDate: addDays(startDate, 6),
    });
  });

  FOLLOWUP_TASKS.forEach(([mid, title, output, ratio], i) => {
    const index = Number(mid.slice(1)) - 1;
    const [from, to] = SCENARIOS.may.ranges[index];
    const dates = followupDatesForRange(from, to, ratio);
    const dependencies = FOLLOWUP_DEPS[i] ?? [];
    tasks.push({
      id: `followup-${i + 1}`,
      title,
      milestoneIds: [mid],
      priority: dependencies.length || mid === "M4" ? "P0" : "P1",
      expectedOutput: output,
      dependencies,
      startDate: dates.startDate ?? dates.dueDate,
      dueDate: dates.dueDate,
    });
  });

  return { milestones, tasks };
}

export function createBlankPlanning(targetDate: string): PlanningData {
  return { schemaVersion: 1, targetDate, milestones: [], tasks: [] };
}

export function scenarioIdForTargetDate(
  targetDate: string,
): ScenarioId | undefined {
  if (targetDate === SCENARIOS.march.targetDate) return "march";
  if (targetDate === SCENARIOS.may.targetDate) return "may";
  return undefined;
}

export type ScenarioSelection = ScenarioId | "custom";

export function activeScenarioSelection(
  plan: PlanningData,
): ScenarioSelection | null {
  if (plan.templateId !== "wedding") return null;
  return scenarioIdForTargetDate(plan.targetDate) ?? "custom";
}

/**
 * Create a wedding planning schedule computed backwards from `targetDate`.
 * When `targetDate` leaves fewer than 28 weeks from `anchorDate`, ranges are
 * proportionally compressed so the plan starts on `anchorDate` instead of in the past.
 * Dates less than 2 weeks away are refused.
 */
export function createWeddingPlanningForDate(
  targetDate: string,
  anchorDate: string = todayDate(),
): PlanningData {
  if (!isCalendarDate(targetDate)) {
    throw new Error("Tanggal pernikahan tidak valid.");
  }
  const check = weddingScheduleFeasibility(targetDate, anchorDate);
  if (check.level === "err") {
    throw new Error("Tanggal pernikahan minimal 2 minggu dari hari ini.");
  }

  const base = getWeddingTemplateBase();
  const { mapDate } = createScheduleMapper(targetDate, anchorDate);

  const milestones: PlanningMilestone[] = base.milestones.map((m) => ({
    id: m.key,
    templateKey: m.key,
    name: m.name,
    description: m.description,
    definitionOfDone: [...m.definitionOfDone],
    startDate: mapDate(m.startDate),
    endDate: mapDate(m.endDate),
  }));

  const tasks: PlanningTask[] = base.tasks.map((t) => ({
    id: t.id,
    title: t.title,
    milestoneIds: [...t.milestoneIds],
    priority: t.priority,
    status: "todo",
    dependencies: [...t.dependencies],
    expectedOutput: t.expectedOutput,
    startDate: mapDate(t.startDate),
    dueDate: mapDate(t.dueDate),
  }));

  const scenarioId = scenarioIdForTargetDate(targetDate);
  return {
    schemaVersion: 1,
    templateId: "wedding",
    ...(scenarioId ? { scenarioId } : {}),
    targetDate,
    milestones,
    tasks,
  };
}

/**
 * Legacy fixed-scenario builder kept for compatibility with existing schemaVersion 1
 * plans that store `scenarioDates`. New plans created in the UI use `createWeddingPlanningForDate`.
 */
export function createWeddingPlanning(
  scenarioId: ScenarioId = "may",
): PlanningData {
  const milestones: PlanningMilestone[] = MILESTONES.map(
    ([name, description, dod], i) => ({
      id: `M${i + 1}`,
      templateKey: `M${i + 1}` as PlanningMilestone["templateKey"],
      name,
      description,
      definitionOfDone: [dod],
      startDate: SCENARIOS[scenarioId].ranges[i][0],
      endDate: SCENARIOS[scenarioId].ranges[i][1],
    }),
  );
  const tasks: PlanningTask[] = [];
  function task(
    id: string,
    title: string,
    milestoneIds: string[],
    dates: { march: TaskDates; may: TaskDates },
    expectedOutput: string,
    dependencies: string[] = [],
  ) {
    tasks.push({
      id,
      title,
      milestoneIds,
      priority:
        dependencies.length || milestoneIds.includes("M4") ? "P0" : "P1",
      status: "todo",
      dependencies,
      expectedOutput,
      ...dates[scenarioId],
      scenarioDates: dates,
    });
  }
  SHARED_TASKS.forEach(([title, milestone, output], i) => {
    const startDate = addDays(TEMPLATE_BASE_START, Math.floor(i / 4) * 7);
    const dates = { startDate, dueDate: addDays(startDate, 6) };
    task(
      `shared-${i + 1}`,
      title,
      [milestone],
      { march: dates, may: dates },
      output,
    );
  });
  FOLLOWUP_TASKS.forEach(([mid, title, output, ratio], i) => {
    const index = Number(mid.slice(1)) - 1;
    function dates(s: ScenarioId): TaskDates {
      const [from, to] = SCENARIOS[s].ranges[index];
      return followupDatesForRange(from, to, ratio);
    }
    task(
      `followup-${i + 1}`,
      title,
      [mid],
      { march: dates("march"), may: dates("may") },
      output,
      FOLLOWUP_DEPS[i] ?? [],
    );
  });
  return {
    schemaVersion: 1,
    templateId: "wedding",
    scenarioId,
    targetDate: SCENARIOS[scenarioId].targetDate,
    milestones,
    tasks,
  };
}

/** Date overrides preserve task identities, completion, owners, notes and dependencies. */
export function proposeScenario(
  plan: PlanningData,
  scenarioId: ScenarioId,
  anchorDate: string = todayDate(),
): PlanningData {
  if (plan.templateId !== "wedding") return plan;
  const hasLegacyScenarioDates = plan.tasks.some((t) => Boolean(t.scenarioDates));
  if (!hasLegacyScenarioDates) {
    const targetDate = SCENARIOS[scenarioId].targetDate;
    const base = getWeddingTemplateBase();
    const { mapDate } = createScheduleMapper(targetDate, anchorDate);
    const baseMilestones = new Map(base.milestones.map((m) => [m.key, m]));
    const baseTasks = new Map(base.tasks.map((t) => [t.id, t]));
    return {
      ...plan,
      scenarioId,
      targetDate,
      milestones: plan.milestones.map((m) => {
        const bm = m.templateKey ? baseMilestones.get(m.templateKey) : undefined;
        if (!bm) return m;
        return {
          ...m,
          startDate: mapDate(bm.startDate),
          endDate: mapDate(bm.endDate),
        };
      }),
      tasks: plan.tasks.map((task) => {
        if (task.status === "done") return task;
        const bt = baseTasks.get(task.id);
        if (!bt) return task;
        return {
          ...task,
          startDate: mapDate(bt.startDate),
          dueDate: mapDate(bt.dueDate),
        };
      }),
    };
  }
  const milestones = plan.milestones.map((m) => {
    if (!m.templateKey) return m;
    const [startDate, endDate] =
      SCENARIOS[scenarioId].ranges[Number(m.templateKey.slice(1)) - 1];
    return { ...m, startDate, endDate };
  });
  return {
    ...plan,
    scenarioId,
    targetDate: SCENARIOS[scenarioId].targetDate,
    milestones,
    tasks: plan.tasks.map((task) => {
      const dates = task.scenarioDates?.[scenarioId];
      if (!dates) return task;
      const next = { ...task, ...dates };
      if (!dates.startDate) delete next.startDate;
      return next;
    }),
  };
}

export function usesLegacyScenarioDates(
  plan: PlanningData,
  targetDate: string,
): boolean {
  if (plan.templateId !== "wedding") return false;
  return (
    scenarioIdForTargetDate(targetDate) !== undefined &&
    plan.tasks.some((t) => Boolean(t.scenarioDates))
  );
}

/**
 * Propose a recalculated wedding schedule for any chosen target date.
 * Preserves legacy `scenarioDates` behavior for existing plans when previewing
 * March/May, and computes backwards from `targetDate` for relative plans or
 * custom dates. Completed tasks keep their dates on relative recalculations.
 */
export function proposeWeddingSchedule(
  plan: PlanningData,
  targetDate: string,
  anchorDate: string = todayDate(),
): PlanningData {
  if (plan.templateId !== "wedding" || !isCalendarDate(targetDate)) return plan;
  const matchedScenario = scenarioIdForTargetDate(targetDate);
  if (usesLegacyScenarioDates(plan, targetDate) && matchedScenario) {
    return proposeScenario(plan, matchedScenario, anchorDate);
  }

  const base = getWeddingTemplateBase();
  const { mapDate } = createScheduleMapper(targetDate, anchorDate);
  const baseMilestones = new Map(base.milestones.map((m) => [m.key, m]));
  const baseTasks = new Map(base.tasks.map((t) => [t.id, t]));

  const next: PlanningData = {
    ...plan,
    targetDate,
    milestones: plan.milestones.map((m) => {
      const bm = m.templateKey ? baseMilestones.get(m.templateKey) : undefined;
      if (!bm) return m;
      return {
        ...m,
        startDate: mapDate(bm.startDate),
        endDate: mapDate(bm.endDate),
      };
    }),
    tasks: plan.tasks.map((task) => {
      if (task.status === "done") return task;
      const bt = baseTasks.get(task.id);
      if (!bt) return task;
      return {
        ...task,
        startDate: mapDate(bt.startDate),
        dueDate: mapDate(bt.dueDate),
      };
    }),
  };
  if (matchedScenario) {
    next.scenarioId = matchedScenario;
  } else {
    delete next.scenarioId;
  }
  return next;
}

/**
 * Detect template milestones whose current start/end dates differ from the
 * underlying template schedule (works across reloads, after reschedules that
 * kept completed tasks' dates, and after "Simpan target" without rescheduling,
 * with no extra persisted schema field).
 */
export function detectHandEditedMilestones(
  plan: PlanningData,
): PlanningMilestone[] {
  if (plan.templateId !== "wedding") return [];
  const templateMilestones = plan.milestones.filter((m) =>
    Boolean(m.templateKey),
  );
  if (!templateMilestones.length) return [];

  const base = getWeddingTemplateBase();
  const baseMilestones = new Map(base.milestones.map((m) => [m.key, m]));
  const baseTasks = new Map(base.tasks.map((t) => [t.id, t]));
  const nonDoneTemplateTasks = plan.tasks.filter(
    (t) => t.status !== "done" && baseTasks.has(t.id),
  );

  // Build finite candidate template baselines (legacy fixed scenarios + relative
  // target/anchor pairs from milestones and non-done tasks) and pick the one
  // with maximum consensus across milestones (tie-broken by non-done tasks and
  // matching plan.targetDate).
  type Candidate = {
    rangeFor: (
      key: NonNullable<PlanningMilestone["templateKey"]>,
    ) => readonly [string, string];
    taskMatchCount: () => number;
    matchesCurrentTarget: boolean;
  };

  const candidates: Candidate[] = [];

  for (const sc of ["march", "may"] as const) {
    candidates.push({
      rangeFor: (key) => SCENARIOS[sc].ranges[Number(key.slice(1)) - 1],
      taskMatchCount: () =>
        nonDoneTemplateTasks.filter((t) => {
          const sd = t.scenarioDates?.[sc];
          return (
            sd &&
            t.dueDate === sd.dueDate &&
            (t.startDate ?? undefined) === (sd.startDate ?? undefined)
          );
        }).length,
      matchesCurrentTarget: plan.targetDate === SCENARIOS[sc].targetDate,
    });
  }

  const targetCandidates = new Set<string>();
  const addTarget = (d?: string) => {
    if (d && isCalendarDate(d)) targetCandidates.add(d);
  };
  addTarget(plan.targetDate);
  addTarget(plan.milestones.find((m) => m.templateKey === "M4")?.endDate);
  const f15 = plan.tasks.find(
    (t) => t.id === "followup-15" && t.status !== "done",
  );
  addTarget(f15?.dueDate);

  const anchorCandidates = new Set<string>();
  const addAnchor = (d?: string) => {
    if (d && isCalendarDate(d)) anchorCandidates.add(d);
  };
  addAnchor(plan.milestones.find((m) => m.templateKey === "M1")?.startDate);
  addAnchor(plan.milestones.find((m) => m.templateKey === "M2")?.startDate);
  for (const id of ["shared-1", "shared-2", "shared-3", "shared-4"]) {
    const t = plan.tasks.find((v) => v.id === id && v.status !== "done");
    addAnchor(t?.startDate);
  }
  for (const target of targetCandidates) {
    addAnchor(addDays(target, -TEMPLATE_SPAN_DAYS));
  }

  for (const target of targetCandidates) {
    for (const anchor of anchorCandidates) {
      if (dayNumber(target) <= dayNumber(anchor)) continue;
      const { mapDate } = createScheduleMapper(target, anchor);
      candidates.push({
        rangeFor: (key) => {
          const bm = baseMilestones.get(key)!;
          return [mapDate(bm.startDate), mapDate(bm.endDate)] as const;
        },
        taskMatchCount: () =>
          nonDoneTemplateTasks.filter((t) => {
            const bt = baseTasks.get(t.id)!;
            return (
              t.dueDate === mapDate(bt.dueDate) &&
              t.startDate === mapDate(bt.startDate)
            );
          }).length,
        matchesCurrentTarget: target === plan.targetDate,
      });
    }
  }

  let bestCandidate: Candidate | null = null;
  let bestMsMatches = -1;
  let bestTaskMatches = -1;
  let bestTargetMatch = false;

  for (const candidate of candidates) {
    let msMatches = 0;
    for (const m of templateMilestones) {
      const [expStart, expEnd] = candidate.rangeFor(m.templateKey!);
      if (m.startDate === expStart && m.endDate === expEnd) msMatches += 1;
    }
    if (msMatches < bestMsMatches) continue;
    const taskMatches = candidate.taskMatchCount();
    const isBetter =
      msMatches > bestMsMatches ||
      (msMatches === bestMsMatches && taskMatches > bestTaskMatches) ||
      (msMatches === bestMsMatches &&
        taskMatches === bestTaskMatches &&
        candidate.matchesCurrentTarget &&
        !bestTargetMatch);
    if (isBetter) {
      bestCandidate = candidate;
      bestMsMatches = msMatches;
      bestTaskMatches = taskMatches;
      bestTargetMatch = candidate.matchesCurrentTarget;
    }
  }

  if (!bestCandidate || bestMsMatches === 0) {
    return templateMilestones;
  }

  return templateMilestones.filter((m) => {
    const [expStart, expEnd] = bestCandidate.rangeFor(m.templateKey!);
    return m.startDate !== expStart || m.endDate !== expEnd;
  });
}

export function formatDayDelta(days: number): string {
  if (days === 0) return "tetap";
  return days > 0 ? `+${days} hari` : `−${Math.abs(days)} hari`;
}

export interface MilestoneScheduleChange {
  before: PlanningMilestone;
  after: PlanningMilestone;
  startDeltaDays: number;
  endDeltaDays: number;
  changed: boolean;
  handEdited: boolean;
}

export interface TaskScheduleChange {
  before: PlanningTask;
  after: PlanningTask;
  startDeltaDays: number | null;
  dueDeltaDays: number;
}

export interface ScheduleDiff {
  targetDeltaDays: number;
  milestoneChanges: MilestoneScheduleChange[];
  handEditedMilestones: PlanningMilestone[];
  taskChanges: TaskScheduleChange[];
}

export function computeScheduleDiff(
  plan: PlanningData,
  proposal: PlanningData,
  extraEditedMilestoneIds?: ReadonlySet<string>,
): ScheduleDiff {
  const detectedIds = new Set(detectHandEditedMilestones(plan).map((m) => m.id));
  if (extraEditedMilestoneIds) {
    for (const id of extraEditedMilestoneIds) detectedIds.add(id);
  }

  const milestoneChanges: MilestoneScheduleChange[] = proposal.milestones.map(
    (after) => {
      const before = plan.milestones.find((m) => m.id === after.id) ?? after;
      const startDeltaDays =
        dayNumber(after.startDate) - dayNumber(before.startDate);
      const endDeltaDays = dayNumber(after.endDate) - dayNumber(before.endDate);
      const changed = startDeltaDays !== 0 || endDeltaDays !== 0;
      return {
        before,
        after,
        startDeltaDays,
        endDeltaDays,
        changed,
        handEdited: detectedIds.has(before.id),
      };
    },
  );

  const handEditedMilestones = milestoneChanges
    .filter((m) => m.handEdited && m.changed)
    .map((m) => m.before);

  const taskChanges: TaskScheduleChange[] = [];
  for (const after of proposal.tasks) {
    const before = plan.tasks.find((t) => t.id === after.id);
    if (!before) continue;
    if (
      before.dueDate === after.dueDate &&
      before.startDate === after.startDate
    ) {
      continue;
    }
    const startDeltaDays =
      before.startDate && after.startDate
        ? dayNumber(after.startDate) - dayNumber(before.startDate)
        : null;
    const dueDeltaDays = dayNumber(after.dueDate) - dayNumber(before.dueDate);
    taskChanges.push({ before, after, startDeltaDays, dueDeltaDays });
  }

  return {
    targetDeltaDays:
      dayNumber(proposal.targetDate) - dayNumber(plan.targetDate),
    milestoneChanges,
    handEditedMilestones,
    taskChanges,
  };
}
