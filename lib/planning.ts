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
  if (!isCalendarDate(date)) return "—";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}
export function formatShortDate(date: string): string {
  if (!isCalendarDate(date)) return "—";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}
export function formatDateRange(start: string, end: string): string {
  const validStart = isCalendarDate(start);
  const validEnd = isCalendarDate(end);
  if (!validStart && !validEnd) return "—";
  if (!validStart) return `—–${formatDate(end)}`;
  if (!validEnd) return `${formatDate(start)}–—`;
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
export function monthStart(date: string): string {
  return `${date.slice(0, 7)}-01`;
}
export function nextMonthStart(date: string): string {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  return month === 12
    ? `${year + 1}-01-01`
    : `${year}-${String(month + 1).padStart(2, "0")}-01`;
}
export function formatMonthShort(date: string): string {
  if (!isCalendarDate(date)) return "—";
  return new Intl.DateTimeFormat("id-ID", {
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}
export function formatMonthLongYear(date: string): string {
  if (!isCalendarDate(date)) return "—";
  return new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}
export function compareTasksByDue(a: PlanningTask, b: PlanningTask): number {
  return a.dueDate.localeCompare(b.dueDate);
}

export const CYCLE_DEPENDENCY_ERROR =
  "Ketergantungan melingkar tidak diperbolehkan.";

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
      return "Ketergantungan mengacu ke tugas yang tidak tersedia.";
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
    return CYCLE_DEPENDENCY_ERROR;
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
  if (
    task.status === "done" ||
    !isCalendarDate(task.dueDate) ||
    !isCalendarDate(referenceDate)
  ) {
    return 0;
  }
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

export interface TaskDependencySummary {
  waiting: PlanningTask[];
  completed: PlanningTask[];
}

/**
 * Partition a task's dependencies into incomplete blockers and completed
 * dependencies so views like Timeline can keep completed dependencies visible
 * and marked done instead of hiding them.
 */
export function partitionTaskDependencies(
  plan: PlanningData,
  task: PlanningTask,
): TaskDependencySummary {
  const byId = new Map(plan.tasks.map((t) => [t.id, t]));
  const waiting: PlanningTask[] = [];
  const completed: PlanningTask[] = [];
  for (const depId of task.dependencies) {
    const dep = byId.get(depId);
    if (!dep) continue;
    if (dep.status === "done") completed.push(dep);
    else waiting.push(dep);
  }
  return { waiting, completed };
}

export function normalizeTaskForSave(task: PlanningTask): PlanningTask {
  const next: PlanningTask = {
    ...task,
    title: task.title.trim(),
  };
  const assignee = task.assignee?.trim();
  if (assignee) next.assignee = assignee;
  else delete next.assignee;
  const expectedOutput = task.expectedOutput?.trim();
  if (expectedOutput) next.expectedOutput = expectedOutput;
  else delete next.expectedOutput;
  const notes = task.notes?.trim();
  if (notes) next.notes = notes;
  else delete next.notes;
  if (!next.startDate) delete next.startDate;
  return next;
}

export function normalizeCriteriaList(items: readonly string[]): string[] {
  return items.map((item) => item.trim()).filter((item) => item.length > 0);
}

export function normalizeMilestoneForSave(
  milestone: PlanningMilestone,
): PlanningMilestone {
  const next: PlanningMilestone = {
    ...milestone,
    name: milestone.name.trim(),
    definitionOfDone: normalizeCriteriaList(milestone.definitionOfDone),
  };
  const description = milestone.description?.trim();
  if (description) next.description = description;
  else delete next.description;
  return next;
}

export function defaultMilestoneDateRange(
  targetDate: string,
  referenceDate: string = todayDate(),
): { startDate: string; endDate: string } {
  return {
    startDate: referenceDate <= targetDate ? referenceDate : targetDate,
    endDate: targetDate,
  };
}

export function extractAssigneeNames(plan: PlanningData): string[] {
  const names = new Set<string>();
  for (const task of plan.tasks) {
    const trimmed = task.assignee?.trim();
    if (trimmed) names.add(trimmed);
  }
  return Array.from(names).sort((a, b) => a.localeCompare(b, "id"));
}

export type SavePlanningFailureReason = "busy" | "validation" | "error";

export type SavePlanningResult =
  | { ok: true }
  | { ok: false; reason: SavePlanningFailureReason; message: string };

export const SAVE_BUSY_MESSAGE =
  "Penyimpanan lain sedang berlangsung. Tunggu sebentar lalu coba lagi.";
export const SAVE_CONNECTION_ERROR_MESSAGE =
  "Perubahan belum tersimpan. Periksa koneksi dan coba simpan lagi.";
export const DELETE_CONNECTION_ERROR_MESSAGE =
  "Penghapusan belum tersimpan. Periksa koneksi dan coba lagi.";

export function resolveDeleteFailureMessage(
  result: Extract<SavePlanningResult, { ok: false }>,
): string {
  return result.reason === "error"
    ? DELETE_CONNECTION_ERROR_MESSAGE
    : result.message;
}

export type PreparePlanningSaveResult =
  | { ok: true; plan: PlanningData; resets: ApprovalResetEvent[] }
  | Extract<SavePlanningResult, { ok: false }>;

export function preparePlanningSave(
  currentPlan: PlanningData,
  nextPlan: PlanningData,
  isSaving: boolean,
): PreparePlanningSaveResult {
  if (isSaving) {
    return { ok: false, reason: "busy", message: SAVE_BUSY_MESSAGE };
  }
  const reconciled = reconcileMilestoneApprovals(currentPlan, nextPlan);
  const validation = validatePlanning(reconciled.plan);
  if (validation) {
    return { ok: false, reason: "validation", message: validation };
  }
  return { ok: true, plan: reconciled.plan, resets: reconciled.resets };
}

function buildHypotheticalPlanForDependencies(
  plan: PlanningData,
  draft: PlanningTask,
  dependencies: string[],
): PlanningData | null {
  const validMilestoneIds = new Set(plan.milestones.map((m) => m.id));
  const fallbackMilestone = plan.milestones[0]?.id;
  if (!fallbackMilestone) return null;

  const taskIds = new Set(plan.tasks.map((t) => t.id));
  taskIds.add(draft.id);

  const sanitizedMilestoneIds = draft.milestoneIds.filter((id) =>
    validMilestoneIds.has(id),
  );
  const dueDate = isCalendarDate(draft.dueDate)
    ? draft.dueDate
    : plan.targetDate;
  const startDate =
    draft.startDate &&
    isCalendarDate(draft.startDate) &&
    draft.startDate <= dueDate
      ? draft.startDate
      : undefined;

  const nextDeps = Array.from(
    new Set(dependencies.filter((id) => taskIds.has(id) && id !== draft.id)),
  );

  const sanitizedDraft: PlanningTask = {
    id: draft.id,
    title: draft.title.trim() || "Tugas",
    milestoneIds: sanitizedMilestoneIds.length
      ? sanitizedMilestoneIds
      : [fallbackMilestone],
    priority: draft.priority === "P0" ? "P0" : "P1",
    status:
      draft.status === "todo" ||
      draft.status === "in_progress" ||
      draft.status === "done"
        ? draft.status
        : "todo",
    ...(startDate ? { startDate } : {}),
    dueDate,
    dependencies: nextDeps,
  };

  const hypotheticalTasks = plan.tasks.some((t) => t.id === draft.id)
    ? plan.tasks.map((t) => (t.id === draft.id ? sanitizedDraft : t))
    : [...plan.tasks, sanitizedDraft];

  return {
    ...plan,
    tasks: hypotheticalTasks,
  };
}

/**
 * Returns true when `draft`'s currently selected dependencies already form a
 * cycle against `plan` (for example, when another client saved a reverse edge
 * while the task sheet was open).
 */
export function hasExistingDraftCycle(
  plan: PlanningData,
  draft: PlanningTask,
): boolean {
  const baseline = buildHypotheticalPlanForDependencies(
    plan,
    draft,
    draft.dependencies,
  );
  if (!baseline) return false;
  return validatePlanning(baseline) === CYCLE_DEPENDENCY_ERROR;
}

export const EXISTING_DRAFT_CYCLE_WARNING =
  "Ketergantungan yang dipilih saat ini membentuk siklus dengan pembaruan terbaru. Tugas tidak bisa disimpan sebelum salah satu ketergantungan yang membentuk siklus dilepas.";

export function isSameDependencyDraft(
  a: PlanningTask,
  b: PlanningTask,
): boolean {
  return (
    a.id === b.id &&
    a.title === b.title &&
    a.priority === b.priority &&
    a.status === b.status &&
    a.startDate === b.startDate &&
    a.dueDate === b.dueDate &&
    sameOrderedList(a.milestoneIds, b.milestoneIds) &&
    sameOrderedList(a.dependencies, b.dependencies)
  );
}

/**
 * Check whether adding `candidateId` as a dependency of `draft` would introduce
 * a cycle, reusing `validatePlanning`, and return a plain Indonesian explanation.
 * Returns `null` if `draft`'s own dependencies are already cyclic so unrelated
 * candidates are never falsely blamed.
 */
export function dependencyCycleReason(
  plan: PlanningData,
  draft: PlanningTask,
  candidateId: string,
  options?: { skipExistingCycleCheck?: boolean },
): string | null {
  if (candidateId === draft.id) {
    return "Tugas tidak bisa menunggu dirinya sendiri.";
  }
  const candidate = plan.tasks.find((t) => t.id === candidateId);
  if (!candidate) return null;

  if (!options?.skipExistingCycleCheck && hasExistingDraftCycle(plan, draft)) {
    return null;
  }

  const hypotheticalPlan = buildHypotheticalPlanForDependencies(plan, draft, [
    ...draft.dependencies,
    candidateId,
  ]);
  if (!hypotheticalPlan) return null;

  const validation = validatePlanning(hypotheticalPlan);
  if (validation !== CYCLE_DEPENDENCY_ERROR) {
    return null;
  }

  const taskLabel = draft.title.trim() || "tugas ini";
  if (candidate.dependencies.includes(draft.id)) {
    return `Tidak bisa dipilih: “${candidate.title}” sudah menunggu “${taskLabel}”, jadi akan membuat ketergantungan melingkar.`;
  }

  // Find a linking task along the path candidate -> ... -> draft for a clearer explanation.
  const byId = new Map(hypotheticalPlan.tasks.map((t) => [t.id, t]));
  const queue: Array<{ id: string; via: string | null }> = candidate.dependencies
    .filter((id) => id !== draft.id)
    .map((id) => ({ id, via: id }));
  const visited = new Set<string>([candidate.id]);
  let viaTitle: string | null = null;
  while (queue.length > 0) {
    const step = queue.shift()!;
    if (visited.has(step.id)) continue;
    visited.add(step.id);
    const node = byId.get(step.id);
    if (!node) continue;
    if (node.dependencies.includes(draft.id)) {
      viaTitle = byId.get(step.via ?? step.id)?.title ?? node.title;
      break;
    }
    for (const depId of node.dependencies) {
      if (!visited.has(depId)) {
        queue.push({ id: depId, via: step.via });
      }
    }
  }

  if (viaTitle) {
    return `Tidak bisa dipilih: “${candidate.title}” sudah menunggu “${taskLabel}” lewat “${viaTitle}”, jadi akan membuat ketergantungan melingkar.`;
  }
  return `Tidak bisa dipilih: “${candidate.title}” sudah menunggu “${taskLabel}” secara berantai, jadi akan membuat ketergantungan melingkar.`;
}

export interface DependencyCandidate {
  task: PlanningTask;
  selected: boolean;
  disabled: boolean;
  cycleReason: string | null;
  dueText: string;
  statusLabel: string;
  assignee: string;
}

export interface DependencyGroup {
  milestoneId: string;
  milestoneNumber: string;
  milestoneName: string;
  candidates: DependencyCandidate[];
}

export interface DependencyGroupsResult {
  totalCandidates: number;
  matchedCount: number;
  existingCycleWarning: string | null;
  groups: DependencyGroup[];
}

/**
 * Group candidate dependency tasks by their primary milestone, filter by search
 * query, sort by due date (then title), and evaluate cycle reasons per candidate.
 */
export function buildDependencyGroups(
  plan: PlanningData,
  draft: PlanningTask,
  query: string,
  referenceDate: string = todayDate(),
): DependencyGroupsResult {
  const otherTasks = plan.tasks.filter((t) => t.id !== draft.id);
  const totalCandidates = otherTasks.length;
  const q = query.trim().toLowerCase();
  const refYear = referenceDate.slice(0, 4);
  const draftAlreadyCyclic = hasExistingDraftCycle(plan, draft);
  const existingCycleWarning = draftAlreadyCyclic
    ? EXISTING_DRAFT_CYCLE_WARNING
    : null;

  const milestoneIndexById = new Map(
    plan.milestones.map((m, idx) => [m.id, idx]),
  );
  const milestoneNameById = new Map(
    plan.milestones.map((m) => [m.id, m.name.toLowerCase()]),
  );

  // Assign each task to its primary (first existing) milestone so options are never duplicated.
  const buckets = new Map<string, PlanningTask[]>();
  for (const task of otherTasks) {
    const primaryMilestoneId =
      task.milestoneIds.find((id) => milestoneIndexById.has(id)) ??
      plan.milestones[0]?.id;
    if (!primaryMilestoneId) continue;
    const list = buckets.get(primaryMilestoneId);
    if (list) list.push(task);
    else buckets.set(primaryMilestoneId, [task]);
  }

  const groups: DependencyGroup[] = [];
  let matchedCount = 0;

  plan.milestones.forEach((milestone, idx) => {
    const tasksInMilestone = buckets.get(milestone.id);
    if (!tasksInMilestone?.length) return;

    const matching = tasksInMilestone
      .filter((t) => {
        if (!q) return true;
        return (
          t.title.toLowerCase().includes(q) ||
          t.milestoneIds.some((id) =>
            milestoneNameById.get(id)?.includes(q),
          ) ||
          (t.assignee?.toLowerCase().includes(q) ?? false)
        );
      })
      .sort(
        (a, b) =>
          a.dueDate.localeCompare(b.dueDate) ||
          a.title.localeCompare(b.title, "id"),
      );

    if (!matching.length) return;

    const candidates: DependencyCandidate[] = matching.map((task) => {
      const selected = draft.dependencies.includes(task.id);
      const cycleReason =
        selected || draftAlreadyCyclic
          ? null
          : dependencyCycleReason(plan, draft, task.id, {
              skipExistingCycleCheck: true,
            });
      const dueText =
        task.dueDate.slice(0, 4) === refYear
          ? formatShortDate(task.dueDate)
          : formatDate(task.dueDate);
      return {
        task,
        selected,
        disabled: cycleReason !== null,
        cycleReason,
        dueText,
        statusLabel: TASK_STATUS_LABELS[task.status],
        assignee: task.assignee?.trim() ?? "",
      };
    });

    matchedCount += candidates.length;
    groups.push({
      milestoneId: milestone.id,
      milestoneNumber: String(idx + 1).padStart(2, "0"),
      milestoneName: milestone.name,
      candidates,
    });
  });

  return { totalCandidates, matchedCount, existingCycleWarning, groups };
}

export type TaskMergeField =
  | "title"
  | "milestoneIds"
  | "priority"
  | "status"
  | "startDate"
  | "dueDate"
  | "dependencies"
  | "assignee"
  | "expectedOutput"
  | "notes";

const TASK_MERGE_FIELD_LABELS: Record<TaskMergeField, string> = {
  title: "Judul tugas",
  milestoneIds: "Milestone",
  priority: "Prioritas",
  status: "Status",
  startDate: "Mulai",
  dueDate: "Tenggat",
  dependencies: "Menunggu tugas lain",
  assignee: "Penanggung jawab",
  expectedOutput: "Hasil yang diharapkan",
  notes: "Catatan",
};

export type MergeEditedTaskResult =
  | { ok: true; plan: PlanningData }
  | { ok: false; kind: "deleted"; message: string }
  | {
      ok: false;
      kind: "conflict";
      conflictingFields: TaskMergeField[];
      message: string;
    };

function sameOrderedList(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

function sameStringSet(a: string[], b: string[]): boolean {
  const sa = [...new Set(a)].sort();
  const sb = [...new Set(b)].sort();
  return sameOrderedList(sa, sb);
}

/**
 * Three-way field-level merge for PlanningTaskSheet saves:
 * - Preserves concurrent updates to untouched fields (e.g., task completed
 *   elsewhere while the user edited Penanggung jawab).
 * - Reports a conflict when the same field changed both remotely and in the sheet.
 * - Reports deletion when an existing task was removed while the sheet was open.
 */
export function mergeEditedTask(
  currentPlan: PlanningData,
  baseTask: PlanningTask,
  draftTask: PlanningTask,
  existedAtOpen: boolean,
): MergeEditedTaskResult {
  const base = normalizeTaskForSave(baseTask);
  const draft = normalizeTaskForSave(draftTask);

  if (!existedAtOpen) {
    const withStatus = setTaskStatus(
      { ...currentPlan, tasks: [draft] },
      draft.id,
      draft.status,
    ).tasks[0];
    return {
      ok: true,
      plan: {
        ...currentPlan,
        tasks: [...currentPlan.tasks, withStatus],
      },
    };
  }

  const currentRaw = currentPlan.tasks.find((t) => t.id === base.id);
  if (!currentRaw) {
    return {
      ok: false,
      kind: "deleted",
      message:
        "Tugas ini sudah dihapus di tempat lain. Tutup dialog untuk melihat data terbaru.",
    };
  }

  const current = normalizeTaskForSave(currentRaw);
  const conflictingFields: TaskMergeField[] = [];
  const merged: PlanningTask = { ...current };
  let userChangedStatus = false;
  let userChangedDates = false;

  const mergeField = <K extends TaskMergeField>(
    field: K,
    equal: (a: PlanningTask[K], b: PlanningTask[K]) => boolean,
  ) => {
    const userChanged = !equal(base[field], draft[field]);
    const remoteChanged = !equal(base[field], current[field]);
    if (userChanged && remoteChanged && !equal(draft[field], current[field])) {
      conflictingFields.push(field);
      return;
    }
    if (userChanged) {
      if (draft[field] === undefined) {
        delete merged[field];
      } else {
        merged[field] = draft[field];
      }
      if (field === "status") userChangedStatus = true;
      if (field === "startDate" || field === "dueDate") userChangedDates = true;
    }
  };

  const strictEq = <T,>(a: T, b: T) => a === b;
  mergeField("title", strictEq);
  mergeField("milestoneIds", sameStringSet);
  mergeField("priority", strictEq);
  mergeField("status", strictEq);
  mergeField("startDate", strictEq);
  mergeField("dueDate", strictEq);
  mergeField("dependencies", sameStringSet);
  mergeField("assignee", strictEq);
  mergeField("expectedOutput", strictEq);
  mergeField("notes", strictEq);

  if (conflictingFields.length > 0) {
    const labels = conflictingFields.map((f) => TASK_MERGE_FIELD_LABELS[f]);
    return {
      ok: false,
      kind: "conflict",
      conflictingFields,
      message: `Perubahan pada ${labels.join(", ")} bentrok dengan pembaruan terbaru di tempat lain. Muat data terbaru untuk memeriksa sebelum menyimpan lagi.`,
    };
  }

  if (userChangedDates && currentPlan.scenarioId && currentRaw.scenarioDates) {
    merged.scenarioDates = {
      ...currentRaw.scenarioDates,
      [currentPlan.scenarioId]: {
        startDate: merged.startDate,
        dueDate: merged.dueDate,
      },
    };
  }

  const withMerged: PlanningData = {
    ...currentPlan,
    tasks: currentPlan.tasks.map((t) => (t.id === merged.id ? merged : t)),
  };

  const finalPlan = userChangedStatus
    ? setTaskStatus(
        {
          ...withMerged,
          tasks: withMerged.tasks.map((t) =>
            t.id === merged.id
              ? { ...t, status: currentRaw.status, completedAt: currentRaw.completedAt }
              : t,
          ),
        },
        merged.id,
        merged.status,
      )
    : withMerged;

  return { ok: true, plan: finalPlan };
}

/**
 * Rebase a task form draft onto the latest stored task after a conflict:
 * - Conflicting fields and remotely updated untouched fields take `latestTask`.
 * - Non-conflicting fields edited by the user (where remote did not change that
 *   field relative to `baseTask`) are preserved in the rebased draft.
 */
export function rebaseTaskDraft(
  latestTask: PlanningTask,
  baseTask: PlanningTask,
  draftTask: PlanningTask,
): PlanningTask {
  const base = normalizeTaskForSave(baseTask);
  const draft = normalizeTaskForSave(draftTask);
  const latest = normalizeTaskForSave(latestTask);
  const rebased: PlanningTask = { ...latestTask };

  const applyNonConflicting = <K extends TaskMergeField>(
    field: K,
    equal: (a: PlanningTask[K], b: PlanningTask[K]) => boolean,
  ) => {
    const userChanged = !equal(base[field], draft[field]);
    const remoteChanged = !equal(base[field], latest[field]);
    if (userChanged && !remoteChanged) {
      if (draft[field] === undefined) {
        delete rebased[field];
      } else {
        rebased[field] = draft[field];
      }
    }
  };

  const strictEq = <T,>(a: T, b: T) => a === b;
  applyNonConflicting("title", strictEq);
  applyNonConflicting("milestoneIds", sameStringSet);
  applyNonConflicting("priority", strictEq);
  applyNonConflicting("status", strictEq);
  applyNonConflicting("startDate", strictEq);
  applyNonConflicting("dueDate", strictEq);
  applyNonConflicting("dependencies", sameStringSet);
  applyNonConflicting("assignee", strictEq);
  applyNonConflicting("expectedOutput", strictEq);
  applyNonConflicting("notes", strictEq);

  return rebased;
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

export interface ThisWeekSelection {
  weekStart: string;
  weekEnd: string;
  weekNumber: number | null;
  totalWeeks: number;
  tasks: PlanningTask[];
  doneCount: number;
  overdue: PlanningTask[];
  upcoming: PlanningTask[];
}

export function selectThisWeekAndOverdue(
  plan: PlanningData,
  referenceDate: string = todayDate(),
): ThisWeekSelection {
  const safeToday = isCalendarDate(referenceDate) ? referenceDate : todayDate();
  const weekStart = mondayOf(safeToday);
  const weekEnd = addDays(weekStart, 6);
  const weeks = weeklyPlan(plan);
  const currentWeek = weeks.find(
    (w) => w.startDate <= safeToday && addDays(w.startDate, 6) >= safeToday,
  );
  const tasks = plan.tasks
    .filter((t) => t.dueDate >= weekStart && t.dueDate <= weekEnd)
    .sort(compareTasksByDue);
  const doneCount = tasks.filter((t) => t.status === "done").length;
  const overdue = plan.tasks
    .filter((t) => isTaskLate(t, safeToday))
    .sort(compareTasksByDue);
  const upcoming = plan.tasks
    .filter((t) => t.status !== "done" && t.dueDate > weekEnd)
    .sort(compareTasksByDue)
    .slice(0, 4);
  return {
    weekStart,
    weekEnd,
    weekNumber: currentWeek?.number ?? null,
    totalWeeks: weeks.length,
    tasks,
    doneCount,
    overdue,
    upcoming,
  };
}

export interface AttentionWaitingItem {
  task: PlanningTask;
  blockers: PlanningTask[];
}

export interface AttentionReviewMilestone {
  milestone: PlanningMilestone;
  index: number;
}

export interface PlanningAttentionSummary {
  waiting: AttentionWaitingItem[];
  unassigned: PlanningTask[];
  reviewMilestones: AttentionReviewMilestone[];
}

export function planningAttention(plan: PlanningData): PlanningAttentionSummary {
  const waiting: AttentionWaitingItem[] = plan.tasks
    .filter((t) => t.status !== "done")
    .map((task) => ({ task, blockers: blockedBy(plan, task) }))
    .filter((item) => item.blockers.length > 0)
    .sort((a, b) => compareTasksByDue(a.task, b.task));

  const unassigned = plan.tasks
    .filter((t) => t.status !== "done" && !(t.assignee?.trim() ?? ""))
    .sort(compareTasksByDue);

  const reviewMilestones: AttentionReviewMilestone[] = plan.milestones
    .map((milestone, index) => ({ milestone, index }))
    .filter(({ milestone }) => milestoneStatusKey(plan, milestone) === "review");

  return { waiting, unassigned, reviewMilestones };
}

export interface RoadmapMonthTick {
  key: string;
  date: string;
  label: string;
  leftPercent: number;
}

export interface RoadmapAxis {
  startDate: string;
  endExclusive: string;
  totalDays: number;
  months: RoadmapMonthTick[];
  todayInRange: boolean;
  todayPercent: number;
  targetPercent: number;
  barFor: (start: string, end: string) => {
    leftPercent: number;
    widthPercent: number;
  };
}

export function computeRoadmapAxis(
  plan: PlanningData,
  referenceDate: string = todayDate(),
): RoadmapAxis {
  const safeToday = isCalendarDate(referenceDate) ? referenceDate : todayDate();
  const dates = [
    plan.targetDate,
    ...plan.milestones.flatMap((m) => [m.startDate, m.endDate]),
  ]
    .filter(isCalendarDate)
    .sort();
  const first = dates[0] || safeToday;
  const last = dates.at(-1) || plan.targetDate;
  const startDate = monthStart(first);
  const endExclusive = nextMonthStart(last);
  const totalDays = Math.max(1, dayNumber(endExclusive) - dayNumber(startDate));
  const percentOf = (date: string) =>
    Math.max(
      0,
      Math.min(100, ((dayNumber(date) - dayNumber(startDate)) / totalDays) * 100),
    );

  const months: RoadmapMonthTick[] = [];
  for (let d = startDate; d < endExclusive; d = nextMonthStart(d)) {
    months.push({
      key: d.slice(0, 7),
      date: d,
      label: formatMonthShort(d),
      leftPercent: percentOf(d),
    });
  }

  const todayInRange = safeToday >= startDate && safeToday < endExclusive;
  const todayPercent = todayInRange ? percentOf(safeToday) : 0;
  const targetPercent = isCalendarDate(plan.targetDate)
    ? percentOf(addDays(plan.targetDate, 1))
    : 100;

  return {
    startDate,
    endExclusive,
    totalDays,
    months,
    todayInRange,
    todayPercent,
    targetPercent,
    barFor: (start, end) => {
      const leftPercent = percentOf(start);
      const rightPercent = percentOf(addDays(end, 1));
      return {
        leftPercent,
        widthPercent: Math.max((1 / totalDays) * 100, rightPercent - leftPercent),
      };
    },
  };
}

export type WeeklyBucket = ReturnType<typeof weeklyPlan>[number];

export interface MonthlyWeekGroup {
  monthKey: string;
  label: string;
  weeks: WeeklyBucket[];
}

export function groupWeeksByMonth(weeks: WeeklyBucket[]): MonthlyWeekGroup[] {
  const groups: MonthlyWeekGroup[] = [];
  for (const week of weeks) {
    const monthKey = week.startDate.slice(0, 7);
    const existing = groups.at(-1);
    if (existing && existing.monthKey === monthKey) {
      existing.weeks.push(week);
    } else {
      groups.push({
        monthKey,
        label: formatMonthLongYear(week.startDate),
        weeks: [week],
      });
    }
  }
  return groups;
}

export interface EmptyWeekDescription {
  kind: "empty" | "filtered-out";
  hiddenCount: number;
  suffix: string;
}

export function describeEmptyWeekRow(
  totalInWeek: number,
  hasFilters: boolean,
): EmptyWeekDescription {
  if (hasFilters && totalInWeek > 0) {
    return {
      kind: "filtered-out",
      hiddenCount: totalInWeek,
      suffix: `tidak ada tugas yang cocok (${totalInWeek} tersembunyi oleh filter)`,
    };
  }
  return {
    kind: "empty",
    hiddenCount: 0,
    suffix: "tidak ada tugas",
  };
}

export interface JumpTargetWeekResult {
  week: WeeklyBucket;
  exact: boolean;
  reason?: "before" | "after";
}

export function findJumpTargetWeek(
  weeks: WeeklyBucket[],
  referenceDate: string = todayDate(),
): JumpTargetWeekResult | null {
  if (!weeks.length) return null;
  const safeToday = isCalendarDate(referenceDate) ? referenceDate : todayDate();
  const exact = weeks.find(
    (w) => w.startDate <= safeToday && addDays(w.startDate, 6) >= safeToday,
  );
  if (exact) return { week: exact, exact: true };
  if (safeToday < weeks[0].startDate) {
    return { week: weeks[0], exact: false, reason: "before" };
  }
  return { week: weeks[weeks.length - 1], exact: false, reason: "after" };
}

export const UNASSIGNED_FILTER = "__unassigned__";
export type StatusFilterValue = "" | "open" | TaskStatus;

export interface PlanningTaskFilters {
  milestoneId: string;
  assignee: string;
  priority: "" | Priority;
  status: StatusFilterValue;
}

export const EMPTY_TASK_FILTERS: PlanningTaskFilters = {
  milestoneId: "",
  assignee: "",
  priority: "",
  status: "",
};

export const TASK_FILTER_STATUS_LABELS: Record<
  Exclude<StatusFilterValue, "">,
  string
> = {
  open: "Belum selesai",
  todo: TASK_STATUS_LABELS.todo,
  in_progress: TASK_STATUS_LABELS.in_progress,
  done: TASK_STATUS_LABELS.done,
};

export function hasActiveTaskFilters(filters: PlanningTaskFilters): boolean {
  return Boolean(
    filters.milestoneId ||
      filters.assignee ||
      filters.priority ||
      filters.status,
  );
}

export function filterPlanningTasks(
  plan: PlanningData,
  filters: PlanningTaskFilters,
): PlanningTask[] {
  return plan.tasks.filter((task) => {
    if (filters.milestoneId && !task.milestoneIds.includes(filters.milestoneId)) {
      return false;
    }
    if (filters.assignee === UNASSIGNED_FILTER) {
      if (task.assignee?.trim()) return false;
    } else if (filters.assignee) {
      if ((task.assignee?.trim() ?? "") !== filters.assignee) return false;
    }
    if (filters.priority && task.priority !== filters.priority) {
      return false;
    }
    if (filters.status === "open") {
      if (task.status === "done") return false;
    } else if (filters.status && task.status !== filters.status) {
      return false;
    }
    return true;
  });
}

export interface ActiveFilterChip {
  key: keyof PlanningTaskFilters;
  label: string;
  valueLabel: string;
}

export function sanitizeTaskFilters(
  plan: PlanningData,
  filters: PlanningTaskFilters,
): PlanningTaskFilters {
  if (
    filters.milestoneId &&
    !plan.milestones.some((m) => m.id === filters.milestoneId)
  ) {
    return { ...filters, milestoneId: "" };
  }
  return filters;
}

export function buildActiveFilterChips(
  plan: PlanningData,
  filters: PlanningTaskFilters,
): ActiveFilterChip[] {
  const safeFilters = sanitizeTaskFilters(plan, filters);
  const chips: ActiveFilterChip[] = [];
  if (safeFilters.milestoneId) {
    const idx = plan.milestones.findIndex(
      (m) => m.id === safeFilters.milestoneId,
    );
    const milestone = idx >= 0 ? plan.milestones[idx] : undefined;
    if (milestone) {
      chips.push({
        key: "milestoneId",
        label: "Milestone",
        valueLabel: `${String(idx + 1).padStart(2, "0")} ${milestone.name}`,
      });
    }
  }
  if (safeFilters.assignee) {
    chips.push({
      key: "assignee",
      label: "Penanggung jawab",
      valueLabel:
        safeFilters.assignee === UNASSIGNED_FILTER
          ? "Tanpa penanggung jawab"
          : safeFilters.assignee,
    });
  }
  if (safeFilters.status) {
    chips.push({
      key: "status",
      label: "Status",
      valueLabel: TASK_FILTER_STATUS_LABELS[safeFilters.status],
    });
  }
  if (safeFilters.priority) {
    chips.push({
      key: "priority",
      label: "Prioritas",
      valueLabel: TASK_PRIORITY_LABELS[safeFilters.priority],
    });
  }
  return chips;
}

export interface TimelineMilestoneGroup {
  milestone: PlanningMilestone;
  planIndex: number;
  totalTasks: number;
  visibleTasks: PlanningTask[];
  hiddenTasksCount: number;
  allFilteredOut: boolean;
}

/**
 * Keep milestones visible under filters (never hide empty or filtered-out milestones):
 * - When a specific milestone filter is active, show that milestone even if it has 0 tasks.
 * - When other task filters are active, keep every milestone visible and report how many
 *   of its tasks are hidden by the filter so Timeline never hides workstreams silently.
 */
export function buildTimelineMilestoneGroups(
  plan: PlanningData,
  filteredTasks: PlanningTask[],
  options: { milestoneId: string; showTasks: boolean; hasFilters: boolean },
): TimelineMilestoneGroup[] {
  return plan.milestones
    .map((milestone, planIndex) => ({ milestone, planIndex }))
    .filter(
      ({ milestone }) =>
        !options.milestoneId || milestone.id === options.milestoneId,
    )
    .map(({ milestone, planIndex }) => {
      const allInMilestone = plan.tasks.filter((t) =>
        t.milestoneIds.includes(milestone.id),
      );
      const matched = filteredTasks
        .filter((t) => t.milestoneIds.includes(milestone.id))
        .sort(compareTasksByDue);
      const hiddenTasksCount = Math.max(
        0,
        allInMilestone.length - matched.length,
      );
      const allFilteredOut =
        options.hasFilters && allInMilestone.length > 0 && matched.length === 0;
      return {
        milestone,
        planIndex,
        totalTasks: allInMilestone.length,
        visibleTasks: options.showTasks ? matched : [],
        hiddenTasksCount,
        allFilteredOut,
      };
    });
}

export type TimelineScale = "month" | "week";

export interface TimelineMonthTick {
  key: string;
  date: string;
  label: string;
  fullLabel: string;
  x: number;
}

export interface TimelineWeekTick {
  date: string;
  label: string;
  dayLabel: string;
  x: number;
}

export interface TimelineAxis {
  from: string;
  toExclusive: string;
  totalDays: number;
  laneWidth: number;
  months: TimelineMonthTick[];
  weekTicks: TimelineWeekTick[];
  todayInRange: boolean;
  todayX: number;
  targetInRange: boolean;
  targetX: number;
  xOf: (date: string) => number;
  barPx: (start: string, end: string) => { left: number; width: number };
}

export function computeTimelineAxis(
  plan: PlanningData,
  scale: TimelineScale,
  referenceDate: string = todayDate(),
): TimelineAxis {
  const safeToday = isCalendarDate(referenceDate) ? referenceDate : todayDate();
  const allDates = [
    plan.targetDate,
    ...plan.milestones.flatMap((m) => [m.startDate, m.endDate]),
    ...plan.tasks.flatMap((t) => [t.startDate || t.dueDate, t.dueDate]),
  ]
    .filter(isCalendarDate)
    .sort();
  const rawStart = allDates[0] || safeToday;
  const rawEnd = allDates.at(-1) || plan.targetDate;
  const from = monthStart(rawStart);
  const toExclusive = nextMonthStart(rawEnd);
  const totalDays = Math.max(1, dayNumber(toExclusive) - dayNumber(from));
  const pxPerDay = scale === "week" ? 16 : 3.8;
  const laneWidth = Math.max(
    scale === "week" ? 960 : 680,
    Math.round(totalDays * pxPerDay),
  );
  const xOf = (date: string) =>
    Math.round(((dayNumber(date) - dayNumber(from)) / totalDays) * laneWidth);

  const months: TimelineMonthTick[] = [];
  let monthIndex = 0;
  for (let d = from; d < toExclusive; d = nextMonthStart(d)) {
    const label = formatMonthShort(d);
    const showYear = monthIndex === 0 || d.slice(5, 7) === "01";
    months.push({
      key: d.slice(0, 7),
      date: d,
      label,
      fullLabel: showYear ? `${label} ${d.slice(0, 4)}` : label,
      x: xOf(d),
    });
    monthIndex += 1;
  }

  const weekTicks: TimelineWeekTick[] = [];
  if (scale === "week") {
    for (let d = mondayOf(from); d < toExclusive; d = addDays(d, 7)) {
      if (d < from) continue;
      weekTicks.push({
        date: d,
        label: formatShortDate(d),
        dayLabel: String(Number(d.slice(8, 10))),
        x: xOf(d),
      });
    }
  }

  const todayInRange = safeToday >= from && safeToday < toExclusive;
  const todayX = todayInRange ? xOf(safeToday) : 0;
  const targetInRange =
    isCalendarDate(plan.targetDate) &&
    plan.targetDate >= from &&
    plan.targetDate < toExclusive;
  const targetX = targetInRange
    ? xOf(addDays(plan.targetDate, 1))
    : laneWidth;

  return {
    from,
    toExclusive,
    totalDays,
    laneWidth,
    months,
    weekTicks,
    todayInRange,
    todayX,
    targetInRange,
    targetX,
    xOf,
    barPx: (start, end) => {
      const left = xOf(start);
      const width = Math.max(10, xOf(addDays(end, 1)) - left);
      return { left, width };
    },
  };
}

export function computeTimelineScrollTarget(input: {
  todayX: number;
  viewportWidth: number;
  labelWidth: number;
  totalWidth: number;
}): number {
  const visibleLane = Math.max(0, input.viewportWidth - input.labelWidth);
  const maxScroll = Math.max(0, input.totalWidth - input.viewportWidth);
  if (maxScroll <= 0) return 0;
  const desired = Math.round(input.todayX - visibleLane * 0.25);
  return Math.max(0, Math.min(maxScroll, desired));
}

export type TimelineLegendKey =
  | "milestone"
  | "task-todo"
  | "task-in-progress"
  | "task-done"
  | "task-late"
  | "task-waiting"
  | "today"
  | "target";

export interface TimelineLegendItem {
  key: TimelineLegendKey;
  label: string;
}

export function computeTimelineLegend(input: {
  hasMilestones: boolean;
  showTasks: boolean;
  visibleTasks: PlanningTask[];
  plan: PlanningData;
  today: string;
  todayInRange: boolean;
  targetInRange: boolean;
}): TimelineLegendItem[] {
  const items: TimelineLegendItem[] = [];
  if (input.hasMilestones) {
    items.push({ key: "milestone", label: "Milestone (isi = progres)" });
  }
  if (input.showTasks && input.visibleTasks.length > 0) {
    let hasTodo = false;
    let hasInProgress = false;
    let hasDone = false;
    let hasLate = false;
    let hasWaiting = false;
    for (const task of input.visibleTasks) {
      if (task.status === "done") {
        hasDone = true;
      } else if (isTaskLate(task, input.today)) {
        hasLate = true;
      } else if (blockedBy(input.plan, task).length > 0) {
        hasWaiting = true;
      } else if (task.status === "in_progress") {
        hasInProgress = true;
      } else {
        hasTodo = true;
      }
    }
    if (hasTodo) {
      items.push({ key: "task-todo", label: TASK_STATUS_LABELS.todo });
    }
    if (hasInProgress) {
      items.push({
        key: "task-in-progress",
        label: TASK_STATUS_LABELS.in_progress,
      });
    }
    if (hasDone) {
      items.push({ key: "task-done", label: TASK_STATUS_LABELS.done });
    }
    if (hasLate) {
      items.push({ key: "task-late", label: "Terlambat" });
    }
    if (hasWaiting) {
      items.push({ key: "task-waiting", label: "Menunggu tugas lain" });
    }
  }
  if (input.todayInRange) {
    items.push({ key: "today", label: "Hari ini" });
  }
  if (input.targetInRange) {
    items.push({ key: "target", label: "Target" });
  }
  return items;
}
