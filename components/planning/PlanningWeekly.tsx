import {
  isTaskLate,
  progress,
  setTaskStatus,
  weeklyPlan,
  type PlanningData,
  type PlanningTask,
} from "@/lib/planning";
import { ChevronDown, Check } from "@/components/ui/icons";
import type { SavePlanning } from "./PlanningEditor";
import { formatDateRange } from "./PlanningFields";
import { TaskList, type TaskEditOptions } from "./TaskRow";

type WeeklyProps = {
  tasks: PlanningTask[];
  plan: PlanningData;
  today: string;
  busy: boolean;
  onSave: SavePlanning;
  onToggleTask?: (taskId: string, checked: boolean) => void;
  onEditTask: (task: PlanningTask, options?: TaskEditOptions) => void;
  hasFilters?: boolean;
};

export function PlanningWeekly({
  plan,
  tasks,
  today,
  busy,
  onSave,
  onToggleTask,
  onEditTask,
  hasFilters = false,
}: WeeklyProps) {
  const overdue = tasks
    .filter((t) => isTaskLate(t, today))
    .sort(
      (a, b) =>
        a.dueDate.localeCompare(b.dueDate) ||
        a.title.localeCompare(b.title, "id"),
    );
  const visibleIds = new Set(tasks.map((t) => t.id));
  const weeks = weeklyPlan(plan);

  const handleToggle = (taskId: string, checked: boolean) => {
    if (onToggleTask) {
      onToggleTask(taskId, checked);
    } else {
      void onSave(setTaskStatus(plan, taskId, checked ? "done" : "todo"));
    }
  };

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
        <section
          className="planning-overdue"
          data-attention="late"
          aria-labelledby="planning-overdue-heading"
        >
          <div className="planning-overdue-head">
            <h3 id="planning-overdue-heading">
              Terlambat · {overdue.length} tugas
            </h3>
            <p>Tugas ini juga tetap tercatat di minggu asal.</p>
          </div>
          <TaskList
            tasks={overdue}
            plan={plan}
            today={today}
            busy={busy}
            onToggle={handleToggle}
            onEdit={onEditTask}
            showMilestones
          />
        </section>
      )}
      {weeks.length === 0 ? (
        <div className="planning-empty">
          <h3>Belum ada tugas untuk dijadwalkan</h3>
          <p>
            Tambahkan milestone dan tugas di Susun agar jadwal mingguan muncul di
            sini.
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
              const filtered = week.tasks
                .filter((t) => visibleIds.has(t.id))
                .sort(
                  (a, b) =>
                    a.dueDate.localeCompare(b.dueDate) ||
                    a.title.localeCompare(b.title, "id"),
                );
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
                    <TaskList
                      tasks={filtered}
                      plan={plan}
                      today={today}
                      busy={busy}
                      onToggle={handleToggle}
                      onEdit={onEditTask}
                      showMilestones
                      inOriginalWeek
                      emptyMessage="Tidak ada tugas untuk minggu ini."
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
