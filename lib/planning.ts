import type { Stage } from "./types";

export type ScenarioId = "march" | "may";
export type PlanningTab =
  | "dashboard"
  | "susun"
  | "mingguan"
  | "timeline"
  | "peta";
export type SavePillState = "saved" | "saving" | "error" | "memory";
export type TaskStatus = "todo" | "in_progress" | "done";
export type Priority = "P0" | "P1";
export interface TaskDates {
  startDate?: string;
  dueDate: string;
}
export interface PlanningTask extends TaskDates {
  id: string;
  title: string;
  milestoneIds: string[];
  priority: Priority;
  status: TaskStatus;
  dependencies: string[];
  assignee?: string;
  expectedOutput?: string;
  notes?: string;
  completedAt?: string;
  scenarioDates?: { march: TaskDates; may: TaskDates };
}
export interface PlanningMilestone {
  id: string;
  name: string;
  description?: string;
  startDate: string;
  endDate: string;
  definitionOfDone: string[];
  manuallyApproved?: boolean;
  templateKey?: "M1" | "M2" | "M3" | "M4";
}
export interface PlanningData {
  schemaVersion: 1;
  targetDate: string;
  templateId?: "wedding";
  scenarioId?: ScenarioId;
  milestones: PlanningMilestone[];
  tasks: PlanningTask[];
}

const DAY = 86_400_000;
export function dayNumber(date: string): number {
  return Date.parse(`${date}T00:00:00Z`) / DAY;
}
export function addDays(date: string, days: number): string {
  return new Date((dayNumber(date) + days) * DAY).toISOString().slice(0, 10);
}
export function todayDate(): string {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function msUntilNextLocalMidnight(now: Date = new Date()): number {
  const nextMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
    0,
    0,
    0,
    50,
  );
  return Math.max(1_000, nextMidnight.getTime() - now.getTime());
}

/**
 * Subscribe to local calendar day rollovers via a local-midnight timeout plus
 * focus/visibility sync (for slept machines), returning a cleanup function that
 * cancels the timer and removes all listeners.
 */
export function subscribeTodayDate(
  onChange: (today: string) => void,
): () => void {
  let current = todayDate();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;

  const sync = () => {
    const next = todayDate();
    if (next !== current) {
      current = next;
      onChange(next);
    }
  };

  const schedule = () => {
    if (disposed) return;
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      sync();
      schedule();
    }, msUntilNextLocalMidnight());
  };

  const onVisibility = () => {
    if (typeof document !== "undefined" && document.visibilityState === "visible") {
      sync();
    }
  };

  schedule();
  if (typeof window !== "undefined") {
    window.addEventListener("focus", sync);
  }
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", onVisibility);
  }

  return () => {
    disposed = true;
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    if (typeof window !== "undefined") {
      window.removeEventListener("focus", sync);
    }
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", onVisibility);
    }
  };
}
export function isCalendarDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const time = dayNumber(value);
  return (
    Number.isFinite(time) &&
    new Date(time * DAY).toISOString().slice(0, 10) === value
  );
}
export function formatDate(date: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}
export function formatShortDate(date: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}
export function formatDateRange(start: string, end: string): string {
  if (start === end) return formatDate(start);
  if (start.slice(0, 4) !== end.slice(0, 4))
    return `${formatDate(start)}–${formatDate(end)}`;
  const startDay = Number(start.slice(8));
  const endLabel = formatDate(end);
  if (start.slice(0, 7) === end.slice(0, 7)) return `${startDay}–${endLabel}`;
  const startMonth = new Intl.DateTimeFormat("id-ID", {
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${start}T00:00:00Z`));
  return `${startDay} ${startMonth}–${endLabel}`;
}
export function mondayOf(date: string): string {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  return addDays(date, -((weekday + 6) % 7));
}

/** Shared by local persistence, editor, and Convex: reject invalid graphs atomically. */
export function validatePlanning(plan: PlanningData): string | null {
  if (plan.schemaVersion !== 1) return "Versi planning tidak didukung.";
  if (!isCalendarDate(plan.targetDate)) return "Tanggal target tidak valid.";
  const milestoneIds = new Set(plan.milestones.map((m) => m.id));
  const tasks = new Map(plan.tasks.map((t) => [t.id, t]));
  if (
    milestoneIds.size !== plan.milestones.length ||
    tasks.size !== plan.tasks.length
  )
    return "ID milestone dan tugas harus unik.";
  for (const m of plan.milestones) {
    if (
      typeof m.id !== "string" ||
      !m.id ||
      typeof m.name !== "string" ||
      !m.name.trim()
    )
      return "Nama milestone wajib diisi.";
    if (
      !isCalendarDate(m.startDate) ||
      !isCalendarDate(m.endDate) ||
      m.startDate > m.endDate
    )
      return "Tanggal mulai milestone harus sebelum atau sama dengan tanggal selesai.";
  }
  for (const t of plan.tasks) {
    if (
      typeof t.id !== "string" ||
      !t.id ||
      typeof t.title !== "string" ||
      !t.title.trim()
    )
      return "Judul tugas wajib diisi.";
    if (
      !["todo", "in_progress", "done"].includes(t.status) ||
      !["P0", "P1"].includes(t.priority)
    )
      return "Status atau prioritas tugas tidak valid.";
    if (
      !isCalendarDate(t.dueDate) ||
      (t.startDate !== undefined &&
        (!isCalendarDate(t.startDate) || t.startDate > t.dueDate))
    )
      return "Rentang tanggal tugas tidak valid.";
    if (
      !t.milestoneIds.length ||
      t.milestoneIds.some((id) => !milestoneIds.has(id))
    )
      return "Setiap tugas harus terkait milestone yang tersedia.";
    if (t.dependencies.some((id) => !tasks.has(id)))
      return "Dependensi mengacu ke tugas yang tidak tersedia.";
    if (
      t.scenarioDates &&
      Object.values(t.scenarioDates).some(
        (d) =>
          !isCalendarDate(d.dueDate) ||
          (d.startDate !== undefined &&
            (!isCalendarDate(d.startDate) || d.startDate > d.dueDate)),
      )
    )
      return "Jadwal skenario tugas tidak valid.";
  }
  const visited = new Set<string>();
  const visiting = new Set<string>();
  function cyclic(id: string): boolean {
    if (visiting.has(id)) return true;
    if (visited.has(id)) return false;
    visiting.add(id);
    if (tasks.get(id)!.dependencies.some(cyclic)) return true;
    visiting.delete(id);
    visited.add(id);
    return false;
  }
  if (plan.tasks.some((t) => cyclic(t.id)))
    return "Dependensi melingkar tidak diperbolehkan.";
  return null;
}

/** Validate unknown storage without silently discarding planning fields. */
export function isPlanningData(raw: unknown): raw is PlanningData {
  if (!raw || typeof raw !== "object") return false;
  const p = raw as PlanningData;
  if (!Array.isArray(p.milestones) || !Array.isArray(p.tasks)) return false;
  if (p.templateId !== undefined && p.templateId !== "wedding") return false;
  if (p.scenarioId !== undefined && !["march", "may"].includes(p.scenarioId))
    return false;
  const optionalStrings = (o: object, keys: string[]) =>
    keys.every(
      (k) => !(k in o) || typeof (o as Record<string, unknown>)[k] === "string",
    );
  try {
    if (
      p.milestones.some(
        (m) =>
          !m ||
          !Array.isArray(m.definitionOfDone) ||
          m.definitionOfDone.some((d) => typeof d !== "string") ||
          !optionalStrings(m, ["description", "templateKey"]) ||
          (m.templateKey !== undefined &&
            !["M1", "M2", "M3", "M4"].includes(m.templateKey)) ||
          (m.manuallyApproved !== undefined &&
            typeof m.manuallyApproved !== "boolean"),
      )
    )
      return false;
    if (
      p.tasks.some(
        (t) =>
          !t ||
          !Array.isArray(t.milestoneIds) ||
          !Array.isArray(t.dependencies) ||
          !optionalStrings(t, [
            "assignee",
            "expectedOutput",
            "notes",
            "completedAt",
          ]) ||
          (t.scenarioDates && (!t.scenarioDates.march || !t.scenarioDates.may)),
      )
    )
      return false;
    return validatePlanning(p) === null;
  } catch {
    return false;
  }
}

export function progress(tasks: PlanningTask[]): {
  done: number;
  total: number;
  percent: number;
} {
  const done = tasks.filter((t) => t.status === "done").length;
  return {
    done,
    total: tasks.length,
    percent: tasks.length ? Math.round((done / tasks.length) * 100) : 0,
  };
}
export function milestoneProgress(plan: PlanningData, milestoneId: string) {
  return progress(
    plan.tasks.filter((t) => t.milestoneIds.includes(milestoneId)),
  );
}
export interface MilestoneApprovalReadiness {
  canApprove: boolean;
  totalTasks: number;
  remainingTasks: number;
  criteriaCount: number;
  reason: string;
}

export function canApproveMilestone(
  plan: PlanningData,
  milestone: PlanningMilestone,
): MilestoneApprovalReadiness {
  const p = milestoneProgress(plan, milestone.id);
  const remainingTasks = p.total - p.done;
  const criteriaCount = milestone.definitionOfDone.filter(
    (c) => c.trim().length > 0,
  ).length;
  const canApprove = p.total > 0 && remainingTasks === 0 && criteriaCount > 0;

  let reason: string;
  if (p.total === 0) {
    reason = criteriaCount
      ? "Tambahkan tugas ke milestone ini dulu untuk bisa menandai kriteria."
      : "Tambahkan tugas ke milestone ini dulu, lalu minimal satu kriteria lewat Ubah milestone.";
  } else if (remainingTasks > 0 && criteriaCount === 0) {
    reason = `Selesaikan ${remainingTasks} tugas lagi dan tambahkan minimal satu kriteria lewat Ubah milestone.`;
  } else if (remainingTasks > 0) {
    reason = `Selesaikan ${remainingTasks} tugas lagi untuk bisa menandai kriteria.`;
  } else if (criteriaCount === 0) {
    reason =
      "Semua tugas selesai. Tambahkan minimal satu kriteria lewat Ubah milestone untuk bisa menandai.";
  } else {
    reason = "Semua tugas selesai. Periksa kriteria di atas, lalu tandai.";
  }

  return {
    canApprove,
    totalTasks: p.total,
    remainingTasks,
    criteriaCount,
    reason,
  };
}

export interface ApprovalResetEvent {
  milestoneId: string;
  reason: string;
}

/**
 * Enforce Kriteria selesai invariants across plan mutations:
 * - Auto-reset `manuallyApproved` with an explanation when an unfinished task is
 *   added/linked to an approved milestone, a done task is reopened, or criteria change.
 * - Prevent saving `manuallyApproved: true` when criteria or tasks are incomplete.
 */
export function reconcileMilestoneApprovals(
  previous: PlanningData,
  next: PlanningData,
): { plan: PlanningData; resets: ApprovalResetEvent[] } {
  const prevMilestones = new Map(previous.milestones.map((m) => [m.id, m]));
  const prevTasks = new Map(previous.tasks.map((t) => [t.id, t]));
  const resets: ApprovalResetEvent[] = [];

  const milestones = next.milestones.map((m) => {
    const prevM = prevMilestones.get(m.id);
    const readiness = canApproveMilestone(next, m);

    if (prevM?.manuallyApproved === true) {
      const mTasks = next.tasks.filter((t) => t.milestoneIds.includes(m.id));
      const reopened = mTasks.find((t) => {
        const pt = prevTasks.get(t.id);
        return pt?.status === "done" && t.status !== "done";
      });
      if (reopened) {
        resets.push({
          milestoneId: m.id,
          reason: `“${reopened.title}” dibuka ulang, jadi milestone ini belum lengkap. Tandai lagi setelah semua tugasnya selesai.`,
        });
        return { ...m, manuallyApproved: false };
      }

      const addedUnfinished = mTasks.find((t) => {
        if (t.status === "done") return false;
        const pt = prevTasks.get(t.id);
        return !pt || !pt.milestoneIds.includes(m.id);
      });
      if (addedUnfinished) {
        resets.push({
          milestoneId: m.id,
          reason: `Tugas “${addedUnfinished.title}” ditambahkan ke milestone ini dan belum selesai. Tandai lagi setelah semua tugasnya selesai.`,
        });
        return { ...m, manuallyApproved: false };
      }

      if (readiness.criteriaCount === 0) {
        resets.push({
          milestoneId: m.id,
          reason:
            "Semua kriteria dihapus, jadi tanda kriteria tidak berlaku lagi.",
        });
        return { ...m, manuallyApproved: false };
      }

      if (
        prevM.definitionOfDone.join("\n") !== m.definitionOfDone.join("\n")
      ) {
        resets.push({
          milestoneId: m.id,
          reason:
            "Kriteria selesai diubah, jadi perlu diperiksa dan ditandai ulang.",
        });
        return { ...m, manuallyApproved: false };
      }

      if (!readiness.canApprove) {
        resets.push({
          milestoneId: m.id,
          reason:
            "Milestone ini belum memiliki semua tugas yang selesai, jadi tanda kriteria dibuka lagi.",
        });
        return { ...m, manuallyApproved: false };
      }
    }

    if (m.manuallyApproved === true && !readiness.canApprove) {
      return { ...m, manuallyApproved: false };
    }
    return m;
  });

  return {
    plan: { ...next, milestones },
    resets,
  };
}

export type MilestoneStatusKey = "todo" | "doing" | "review" | "done";

export const MILESTONE_STATUS_LABELS: Record<MilestoneStatusKey, string> = {
  todo: "Belum dimulai",
  doing: "Berjalan",
  review: "Menunggu pemeriksaan kriteria",
  done: "Selesai",
};

export const TASK_PRIORITY_LABELS: Record<Priority, string> = {
  P0: "Utama",
  P1: "Normal",
};

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  todo: "Belum dimulai",
  in_progress: "Berjalan",
  done: "Selesai",
};

export function milestoneStatusKey(
  plan: PlanningData,
  m: PlanningMilestone,
): MilestoneStatusKey {
  const p = milestoneProgress(plan, m.id);
  if (p.total > 0 && p.done === p.total)
    return m.manuallyApproved && canApproveMilestone(plan, m).canApprove
      ? "done"
      : "review";
  return p.done ||
    plan.tasks.some(
      (t) => t.milestoneIds.includes(m.id) && t.status === "in_progress",
    )
    ? "doing"
    : "todo";
}

export function milestoneStatus(
  plan: PlanningData,
  m: PlanningMilestone,
): string {
  return MILESTONE_STATUS_LABELS[milestoneStatusKey(plan, m)];
}

export function taskLateDays(
  task: Pick<PlanningTask, "status" | "dueDate">,
  referenceDate: string = todayDate(),
): number {
  if (task.status === "done") return 0;
  const diff = dayNumber(referenceDate) - dayNumber(task.dueDate);
  return diff > 0 ? diff : 0;
}

export function isTaskLate(
  task: Pick<PlanningTask, "status" | "dueDate">,
  referenceDate: string = todayDate(),
): boolean {
  return taskLateDays(task, referenceDate) > 0;
}

export interface TaskDueDisplay {
  text: string;
  isLate: boolean;
  isToday: boolean;
  lateDays: number;
}

export function formatTaskDue(
  task: Pick<PlanningTask, "status" | "dueDate">,
  referenceDate: string = todayDate(),
): TaskDueDisplay {
  const lateDays = taskLateDays(task, referenceDate);
  const shortDue =
    task.dueDate.slice(0, 4) === referenceDate.slice(0, 4)
      ? formatShortDate(task.dueDate)
      : formatDate(task.dueDate);
  if (lateDays > 0) {
    return {
      text: `Terlambat ${lateDays} hari · ${shortDue}`,
      isLate: true,
      isToday: false,
      lateDays,
    };
  }
  const isToday = task.status !== "done" && task.dueDate === referenceDate;
  return {
    text: isToday ? "Hari ini" : shortDue,
    isLate: false,
    isToday,
    lateDays: 0,
  };
}

export type TaskChip =
  | { kind: "assignee"; isEmpty: boolean; label: string }
  | { kind: "priority"; value: Priority; label: string }
  | { kind: "status"; value: TaskStatus; label: string }
  | {
      kind: "waiting";
      firstTitle: string;
      extraCount: number;
      allTitles: string[];
      label: string;
    }
  | { kind: "milestone"; milestoneId: string; number: string; label: string };

/**
 * Build the fixed-order chip sequence for a task row:
 * 1. Penanggung jawab (ghost "+ Penanggung jawab" when empty)
 * 2. Prioritas (Utama / Normal)
 * 3. Status (Belum dimulai / Berjalan / Selesai)
 * 4. Menunggu: <title> (when incomplete and blocked by incomplete tasks)
 * 5. Milestone (in cross-milestone views when showMilestones is true)
 */
export function buildTaskChips(
  plan: PlanningData,
  task: PlanningTask,
  options: { showMilestones?: boolean } = {},
): TaskChip[] {
  const assignee = task.assignee?.trim() ?? "";
  const chips: TaskChip[] = [
    assignee
      ? { kind: "assignee", isEmpty: false, label: assignee }
      : { kind: "assignee", isEmpty: true, label: "Penanggung jawab" },
    {
      kind: "priority",
      value: task.priority,
      label: TASK_PRIORITY_LABELS[task.priority],
    },
    {
      kind: "status",
      value: task.status,
      label: TASK_STATUS_LABELS[task.status],
    },
  ];

  if (task.status !== "done") {
    const blockers = blockedBy(plan, task);
    if (blockers.length > 0) {
      const firstTitle = blockers[0].title;
      const extraCount = blockers.length - 1;
      chips.push({
        kind: "waiting",
        firstTitle,
        extraCount,
        allTitles: blockers.map((b) => b.title),
        label:
          extraCount > 0
            ? `Menunggu: ${firstTitle} +${extraCount}`
            : `Menunggu: ${firstTitle}`,
      });
    }
  }

  if (options.showMilestones) {
    for (const milestoneId of task.milestoneIds) {
      const idx = plan.milestones.findIndex((m) => m.id === milestoneId);
      if (idx === -1) continue;
      chips.push({
        kind: "milestone",
        milestoneId,
        number: String(idx + 1).padStart(2, "0"),
        label: plan.milestones[idx].name,
      });
    }
  }

  return chips;
}
export function blockedBy(
  plan: PlanningData,
  task: PlanningTask,
): PlanningTask[] {
  return plan.tasks.filter(
    (t) => task.dependencies.includes(t.id) && t.status !== "done",
  );
}
export function setTaskStatus(
  plan: PlanningData,
  id: string,
  status: TaskStatus,
): PlanningData {
  const target = plan.tasks.find((t) => t.id === id);
  const reopening = target?.status === "done" && status !== "done";
  const affectedMilestones = reopening
    ? new Set(target.milestoneIds)
    : undefined;
  return {
    ...plan,
    milestones: affectedMilestones
      ? plan.milestones.map((m) =>
          affectedMilestones.has(m.id) && m.manuallyApproved
            ? { ...m, manuallyApproved: false }
            : m,
        )
      : plan.milestones,
    tasks: plan.tasks.map((t) => {
      if (t.id !== id) return t;
      const { completedAt: previous, ...rest } = t;
      return status === "done"
        ? { ...rest, status, completedAt: previous || todayDate() }
        : { ...rest, status };
    }),
  };
}
export function toggleTaskCompletion(
  plan: PlanningData,
  id: string,
  checked: boolean,
  previousStatuses: Map<string, TaskStatus>,
): PlanningData {
  const current = plan.tasks.find((t) => t.id === id);
  if (!current) return plan;
  if (checked) {
    if (current.status !== "done") {
      previousStatuses.set(id, current.status);
    }
    return setTaskStatus(plan, id, "done");
  }
  const previous = previousStatuses.get(id);
  const restored: TaskStatus =
    previous && previous !== "done" ? previous : "todo";
  return setTaskStatus(plan, id, restored);
}
export function removeTask(plan: PlanningData, id: string): PlanningData {
  return {
    ...plan,
    tasks: plan.tasks
      .filter((t) => t.id !== id)
      .map((t) => ({
        ...t,
        dependencies: t.dependencies.filter((d) => d !== id),
      })),
  };
}
export function removeMilestone(plan: PlanningData, id: string): PlanningData {
  const removed = new Set(
    plan.tasks
      .filter((t) => t.milestoneIds.length === 1 && t.milestoneIds.includes(id))
      .map((t) => t.id),
  );
  return {
    ...plan,
    milestones: plan.milestones.filter((m) => m.id !== id),
    tasks: plan.tasks
      .filter((t) => !removed.has(t.id))
      .map((t) => ({
        ...t,
        milestoneIds: t.milestoneIds.filter((m) => m !== id),
        dependencies: t.dependencies.filter((d) => !removed.has(d)),
      })),
  };
}
export function weeklyPlan(plan: PlanningData) {
  if (!plan.milestones.length && !plan.tasks.length) return [];
  const dates = [
    plan.targetDate,
    ...plan.milestones.map((m) => m.startDate),
    ...plan.tasks.map((t) => t.startDate || t.dueDate),
  ].sort();
  const start = mondayOf(dates[0]);
  const end = [
    plan.targetDate,
    ...plan.milestones.map((m) => m.endDate),
    ...plan.tasks.map((t) => t.dueDate),
  ]
    .sort()
    .at(-1)!;
  const count = Math.floor((dayNumber(end) - dayNumber(start)) / 7) + 1;
  // Each task belongs once, to its due week; overdue is an additional explicit section.
  return Array.from({ length: count }, (_, i) => {
    const from = addDays(start, i * 7);
    const to = addDays(from, 6);
    return {
      number: i + 1,
      startDate: from,
      endDate: to > end ? end : to,
      tasks: plan.tasks.filter((t) => t.dueDate >= from && t.dueDate <= to),
    };
  });
}
export function parseMilestoneLink(
  hash: string,
  search: string,
  plan: PlanningData,
): string | null {
  const hashMatch = hash.match(/^#milestone=(.+)$/);
  let candidate: string | null = null;
  if (hashMatch) {
    try {
      candidate = decodeURIComponent(hashMatch[1]);
    } catch {
      return null;
    }
  } else {
    candidate = new URLSearchParams(search).get("milestone");
  }
  if (!candidate) return null;
  return plan.milestones.some((m) => m.id === candidate) ? candidate : null;
}

export function defaultPlanningTab(
  plan: PlanningData,
  linkedMilestoneId?: string | null,
): PlanningTab {
  if (
    linkedMilestoneId &&
    plan.milestones.some((m) => m.id === linkedMilestoneId)
  ) {
    return "susun";
  }
  return plan.milestones.length > 0 ? "dashboard" : "susun";
}

export interface TargetCountdown {
  days: number;
  weeks: number;
  label: string;
  sublabel: string;
  overdue: boolean;
}

export function targetCountdown(
  targetDate: string,
  referenceDate: string = todayDate(),
): TargetCountdown {
  const days = dayNumber(targetDate) - dayNumber(referenceDate);
  if (days > 0) {
    const weeks = Math.floor(days / 7);
    return {
      days,
      weeks,
      label: `${days} hari lagi`,
      sublabel: weeks > 0 ? `${weeks} minggu` : "",
      overdue: false,
    };
  }
  if (days === 0) {
    return {
      days: 0,
      weeks: 0,
      label: "Hari ini",
      sublabel: "",
      overdue: false,
    };
  }
  const past = Math.abs(days);
  return {
    days,
    weeks: Math.floor(past / 7),
    label: `${past} hari lalu`,
    sublabel: "",
    overdue: true,
  };
}

export interface PlanningCounts {
  milestones: number;
  weeks: number;
  tasks: number;
  done: number;
  percent: number;
}

export function planningCounts(plan: PlanningData): PlanningCounts {
  const stats = progress(plan.tasks);
  return {
    milestones: plan.milestones.length,
    weeks: weeklyPlan(plan).length,
    tasks: stats.total,
    done: stats.done,
    percent: stats.percent,
  };
}

export function resolveSavePillState(input: {
  busy: boolean;
  saveFailed: boolean;
  storageStatus: "persisted" | "memory";
}): SavePillState {
  if (input.busy) return "saving";
  if (input.saveFailed) return "error";
  if (input.storageStatus === "memory") return "memory";
  return "saved";
}

export function saveFooterStatus(input: {
  pillState: SavePillState;
  isRealtime: boolean;
}): { text: string; showCheck: boolean } {
  if (input.pillState === "saving") {
    return { text: "Menyimpan perubahan…", showCheck: false };
  }
  if (input.pillState === "error") {
    return {
      text: "Perubahan belum tersimpan. Periksa koneksi lalu coba lagi.",
      showCheck: false,
    };
  }
  if (input.pillState === "memory") {
    return {
      text: "Hanya tersimpan di sesi ini. Ekspor JSON untuk menyimpan salinan.",
      showCheck: false,
    };
  }
  return {
    text: input.isRealtime ? "Disimpan di cloud" : "Disimpan di perangkat ini",
    showCheck: true,
  };
}

export function applyTargetDateChange(
  plan: PlanningData,
  targetDate: string,
  matchedScenarioId: ScenarioId | undefined,
): PlanningData {
  const next: PlanningData = { ...plan, targetDate };
  if (matchedScenarioId) next.scenarioId = matchedScenarioId;
  else delete next.scenarioId;
  return next;
}

export type PendingSaveRetry =
  | {
      kind: "transform";
      source: "inline" | "target-modal" | "scenario-modal";
      apply: (current: PlanningData) => PlanningData;
    }
  | {
      kind: "snapshot";
      source: "inline" | "target-modal" | "scenario-modal";
      basePlan: PlanningData;
      nextPlan: PlanningData;
    };

/**
 * Resolve a pending failed save against the latest `currentPlan`:
 * - Transforms replay the user's edit onto `currentPlan` so newer remote edits are preserved.
 * - Full-plan snapshots retry only if `currentPlan` still matches `basePlan`; otherwise
 *   return `null` instead of overwriting newer remote data.
 */
export function resolveRetryPlan(
  currentPlan: PlanningData,
  pending: PendingSaveRetry,
): PlanningData | null {
  if (pending.kind === "transform") {
    return pending.apply(currentPlan);
  }
  if (JSON.stringify(currentPlan) !== JSON.stringify(pending.basePlan)) {
    return null;
  }
  return pending.nextPlan;
}

export function planningStages(
  plan: PlanningData,
  referenceDate: string = todayDate(),
): Stage[] {
  return plan.milestones.map((m) => ({
    id: m.id,
    name: m.name,
    items: plan.tasks
      .filter((t) => t.milestoneIds.includes(m.id))
      .map((t) => {
        const lateDays = taskLateDays(t, referenceDate);
        const dueLabel =
          lateDays > 0
            ? `Terlambat ${lateDays} hari · ${formatDate(t.dueDate)}`
            : formatDate(t.dueDate);
        return {
          id: `${m.id}-${t.id}`,
          text: t.title,
          done: t.status === "done",
          attention: lateDays > 0 || undefined,
          desc: [
            dueLabel,
            t.assignee?.trim() || "",
            t.expectedOutput?.trim() || "",
            t.status !== "done" && blockedBy(plan, t).length
              ? "Menunggu tugas lain"
              : "",
          ]
            .filter(Boolean)
            .join(" · "),
        };
      }),
  }));
}
