export type ScenarioId = "march" | "may";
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

function dayNumber(date: string): number {
  return Date.parse(`${date}T00:00:00Z`) / DAY;
}

function isCalendarDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const time = dayNumber(value);
  return (
    Number.isFinite(time) &&
    new Date(time * DAY).toISOString().slice(0, 10) === value
  );
}

/** Used by the kept Convex backend (`convex/flows.ts`) to reject invalid planning graphs. */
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
