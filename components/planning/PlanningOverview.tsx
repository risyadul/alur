import {
  dayNumber,
  milestoneProgress,
  setTaskStatus,
  type PlanningData,
  type PlanningTask,
} from "@/lib/planning";
import { Button } from "@/components/ui/Button";
import { ArrowRight } from "@/components/ui/icons";
import { MilestoneHeader } from "./MilestoneHeader";
import { TaskList, type TaskEditOptions } from "./TaskRow";
import type { SavePlanning } from "./PlanningEditor";

type Props = {
  plan: PlanningData;
  today: string;
  busy: boolean;
  onSave: SavePlanning;
  onToggleTask?: (taskId: string, checked: boolean) => void;
  onEditTask: (task: PlanningTask, options?: TaskEditOptions) => void;
  onSelectMilestone: (id: string) => void;
  onTimeline: () => void;
  onWeekly: () => void;
  onEdit: () => void;
};

export function PlanningOverview({
  plan,
  today,
  busy,
  onSave,
  onToggleTask,
  onEditTask,
  onSelectMilestone,
  onTimeline,
  onWeekly,
  onEdit,
}: Props) {
  const nextTasks = plan.tasks
    .filter((t) => t.status !== "done")
    .sort(
      (a, b) =>
        a.dueDate.localeCompare(b.dueDate) ||
        a.title.localeCompare(b.title, "id"),
    )
    .slice(0, 4);
  const dates = plan.milestones.flatMap((m) => [m.startDate, m.endDate]).sort();
  const first = dates[0] || plan.targetDate;
  const last = dates.at(-1) || plan.targetDate;
  const span = Math.max(1, dayNumber(last) - dayNumber(first) + 1);
  const months: { date: string; label: string }[] = [];
  for (let date = first; date <= last; ) {
    months.push({
      date,
      label: new Intl.DateTimeFormat("id-ID", {
        month: "short",
        timeZone: "UTC",
      }).format(new Date(`${date}T00:00:00Z`)),
    });
    const next = new Date(`${date}T00:00:00Z`);
    next.setUTCMonth(next.getUTCMonth() + 1, 1);
    date = next.toISOString().slice(0, 10);
  }

  const handleToggle = (taskId: string, checked: boolean) => {
    if (onToggleTask) {
      onToggleTask(taskId, checked);
    } else {
      void onSave(setTaskStatus(plan, taskId, checked ? "done" : "todo"));
    }
  };

  return (
    <div className="planning-overview">
      <section
        className="planning-next-tasks"
        aria-labelledby="next-tasks-title"
      >
        <div className="planning-section-heading">
          <div>
            <h2 id="next-tasks-title">Tugas terdekat</h2>
            <p>Diurutkan berdasarkan tenggat.</p>
          </div>
        </div>
        <div className="planning-surface-card">
          <TaskList
            tasks={nextTasks}
            plan={plan}
            today={today}
            busy={busy}
            onToggle={handleToggle}
            onEdit={onEditTask}
            showMilestones
            emptyMessage={
              plan.tasks.length
                ? "Semua tugas selesai. Periksa kriteria selesai di Susun."
                : "Tambahkan tugas di Susun untuk mulai."
            }
          />
        </div>
        <Button variant="sekunder" className="w-full" onClick={onWeekly}>
          Buka checklist mingguan
        </Button>
      </section>
      <section className="planning-roadmap" aria-labelledby="roadmap-title">
        <div className="planning-section-heading">
          <div>
            <h2 id="roadmap-title">Roadmap milestone</h2>
            <p>Jalur kerja dapat berlangsung bersamaan.</p>
          </div>
          <Button variant="sekunder" onClick={onTimeline}>
            Lihat timeline
          </Button>
        </div>
        {!plan.milestones.length ? (
          <div className="planning-empty">
            <h3>Rencana ini belum memiliki milestone</h3>
            <p>Tambahkan milestone, lalu susun tugas dan jadwalnya.</p>
            <Button onClick={onEdit}>Tambah milestone</Button>
          </div>
        ) : (
          <div className="planning-surface-card planning-roadmap-card">
            <div className="planning-months" aria-hidden="true">
              {months.map((m) => (
                <span
                  key={m.date}
                  style={{
                    left: `${((dayNumber(m.date) - dayNumber(first)) / span) * 100}%`,
                  }}
                >
                  {m.label}
                </span>
              ))}
            </div>
            <ol className="planning-milestone-list">
              {plan.milestones.map((m, index) => {
                const p = milestoneProgress(plan, m.id);
                return (
                  <li key={m.id}>
                    <button
                      type="button"
                      className="planning-milestone-row"
                      onClick={() => onSelectMilestone(m.id)}
                    >
                      <MilestoneHeader
                        milestone={m}
                        index={index}
                        plan={plan}
                        variant="roadmap"
                        trailing={
                          <ArrowRight
                            width={16}
                            height={16}
                            className="planning-ms-arrow"
                          />
                        }
                      />
                      <span className="planning-roadmap-track">
                        <span
                          className="planning-roadmap-range"
                          style={{
                            left: `${((dayNumber(m.startDate) - dayNumber(first)) / span) * 100}%`,
                            width: `${((dayNumber(m.endDate) - dayNumber(m.startDate) + 1) / span) * 100}%`,
                          }}
                        >
                          <span style={{ width: `${p.percent}%` }} />
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        )}
        {plan.templateId === "wedding" && (
          <details className="planning-template-note">
            <summary>Tentang jadwal template</summary>
            <p>
              Tanggal adalah usulan. Konfirmasikan khitbah, administrasi KUA,
              tindak lanjut medis, dan vendor. Setelah empat minggu awal, tugas
              lanjutan diusulkan dari cakupan milestone.
            </p>
          </details>
        )}
      </section>
    </div>
  );
}
