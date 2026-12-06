import {
  blockedBy,
  formatDate,
  progress,
  setTaskStatus,
  todayDate,
  weeklyPlan,
  type PlanningData,
  type PlanningTask,
} from "@/lib/planning";
import { ChevronDown, Check } from "@/components/ui/icons";
import type { SavePlanning } from "./PlanningEditor";
import { formatDateRange } from "./PlanningFields";

type ChecklistProps = {
  tasks: PlanningTask[];
  plan: PlanningData;
  busy: boolean;
  onSave: SavePlanning;
  onToggleTask?: (taskId: string, checked: boolean) => void;
  emptyMessage?: string;
  hasFilters?: boolean;
};
export function TaskChecklist({
  tasks,
  plan,
  busy,
  onSave,
  onToggleTask,
  emptyMessage = "Tidak ada tugas untuk minggu ini.",
}: ChecklistProps) {
  if (!tasks.length)
    return <p className="planning-empty-inline">{emptyMessage}</p>;
  return (
    <ul className="planning-task-list">
      {tasks.map((task) => {
        const blocked = blockedBy(plan, task);
        const overdue = task.status !== "done" && task.dueDate < todayDate();
        return (
          <li key={task.id} className="planning-task-row">
            <label className="planning-task-check">
              <input
                type="checkbox"
                aria-label={`Selesaikan ${task.title}`}
                checked={task.status === "done"}
                disabled={busy}
                onChange={(e) => {
                  if (onToggleTask) {
                    onToggleTask(task.id, e.target.checked);
                  } else {
                    void onSave(
                      setTaskStatus(
                        plan,
                        task.id,
                        e.target.checked ? "done" : "todo",
                      ),
                    );
                  }
                }}
              />
            </label>
            <div>
              <span
                className={`planning-task-title ${task.status === "done" ? "planning-task-title-done" : ""}`}
              >
                {task.title}
              </span>
              <div className="planning-task-meta">
                <time dateTime={task.dueDate}>
                  {formatDate(task.dueDate)}
                  {overdue && " · Terlambat"}
                </time>
                <span>{task.assignee || "PIC belum ditentukan"}</span>
                {task.priority === "P0" && (
                  <span className="planning-priority">P0 · Utama</span>
                )}
                {task.status === "in_progress" && <span>Berjalan</span>}
              </div>
              <p className="planning-task-meta">
                {task.milestoneIds
                  .map((id) => plan.milestones.find((m) => m.id === id)?.name)
                  .join(" + ")}
              </p>
              {task.expectedOutput && (
                <p className="planning-task-output">
                  Hasil: {task.expectedOutput}
                </p>
              )}
              {blocked.length > 0 && task.status !== "done" && (
                <p className="planning-task-blocked">
                  Menunggu {blocked.map((t) => t.title).join(", ")}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
export function PlanningWeekly({
  plan,
  tasks,
  busy,
  onSave,
  onToggleTask,
  hasFilters = false,
}: ChecklistProps) {
  const today = todayDate();
  const overdue = tasks.filter((t) => t.status !== "done" && t.dueDate < today);
  const visibleIds = new Set(tasks.map((t) => t.id));
  const weeks = weeklyPlan(plan);
  return (
    <section>
      <div className="planning-section-heading">
        <div>
          <h2>Rencana mingguan</h2>
          <p>
            Centang tugas sesuai minggu tenggatnya. Progres diperbarui di semua
            tampilan.
          </p>
        </div>
      </div>
      {overdue.length > 0 && (
        <div className="planning-overdue">
          <h3>{overdue.length} tugas terlambat</h3>
          <p>Tugas ini juga tetap tercatat di minggu asal.</p>
          <TaskChecklist
            tasks={overdue}
            plan={plan}
            busy={busy}
            onSave={onSave}
            onToggleTask={onToggleTask}
          />
        </div>
      )}
      {weeks.length === 0 ? (
        <div className="planning-empty">
          <h3>Belum ada tugas untuk dijadwalkan</h3>
          <p>
            Tambahkan milestone dan tugas di Rencana agar jadwal mingguan muncul
            di sini.
          </p>
        </div>
      ) : (
        <div className="planning-week-list">
          {weeks
            .filter(
              (week) =>
                !hasFilters ||
                week.tasks.some((task) => visibleIds.has(task.id)),
            )
            .map((week) => {
              const filtered = week.tasks.filter((t) => visibleIds.has(t.id));
              const p = progress(filtered);
              const current = week.startDate <= today && week.endDate >= today;
              return (
                <details
                  key={week.startDate}
                  className="planning-week"
                  open={current || undefined}
                >
                  <summary>
                    <span className="planning-week-number" aria-hidden="true">
                      {String(week.number).padStart(2, "0")}
                    </span>
                    <div className="planning-week-date">
                      <span>
                        Minggu {week.number}
                        {current && " · Minggu ini"}
                      </span>
                      <h3>{formatDateRange(week.startDate, week.endDate)}</h3>
                    </div>
                    <span className="planning-week-count">
                      {p.done}/{p.total}
                      <span className="hidden sm:inline"> selesai</span>
                    </span>
                    {p.total > 0 && p.done === p.total ? (
                      <Check width={18} height={18} className="text-green" />
                    ) : (
                      <ChevronDown
                        width={18}
                        height={18}
                        className="shrink-0 text-muted"
                      />
                    )}
                  </summary>
                  <div className="planning-week-body">
                    <TaskChecklist
                      tasks={filtered}
                      plan={plan}
                      busy={busy}
                      onSave={onSave}
                      onToggleTask={onToggleTask}
                    />
                  </div>
                </details>
              );
            })}
        </div>
      )}
    </section>
  );
}
