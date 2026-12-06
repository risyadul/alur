import {
  dayNumber,
  formatDateRange,
  milestoneProgress,
  milestoneStatus,
  type PlanningData,
} from "@/lib/planning";
import { Button } from "@/components/ui/Button";
import { ChevronDown } from "@/components/ui/icons";
import { TaskChecklist } from "./PlanningWeekly";
import type { SavePlanning } from "./PlanningEditor";

type Props = {
  plan: PlanningData;
  busy: boolean;
  onSave: SavePlanning;
  onToggleTask?: (taskId: string, checked: boolean) => void;
  onSelectMilestone: (id: string) => void;
  onTimeline: () => void;
  onWeekly: () => void;
  onEdit: () => void;
};

export function PlanningOverview({
  plan,
  busy,
  onSave,
  onToggleTask,
  onSelectMilestone,
  onTimeline,
  onWeekly,
  onEdit,
}: Props) {
  const nextTasks = plan.tasks
    .filter((t) => t.status !== "done")
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 4);
  const dates = plan.milestones.flatMap((m) => [m.startDate, m.endDate]).sort();
  const first = dates[0] || plan.targetDate;
  const last = dates.at(-1) || plan.targetDate;
  const span = Math.max(1, dayNumber(last) - dayNumber(first) + 1);
  const months: { date: string; label: string }[] = [];
  for (let date = first; date <= last;) {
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
        <TaskChecklist
          tasks={nextTasks}
          plan={plan}
          busy={busy}
          onSave={onSave}
          onToggleTask={onToggleTask}
          emptyMessage={
            plan.tasks.length
              ? "Semua tugas selesai. Periksa kriteria selesai di Rencana."
              : "Tambahkan tugas di Rencana untuk mulai."
          }
        />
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
          <>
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
                      className="planning-milestone-row"
                      onClick={() => onSelectMilestone(m.id)}
                    >
                      <span className="planning-index">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <span className="planning-milestone-content">
                        <span className="planning-milestone-title">
                          {m.name}
                        </span>
                        <span className="planning-milestone-dates">
                          {formatDateRange(m.startDate, m.endDate)}
                        </span>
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
                        <span className="planning-milestone-meta">
                          <span>{milestoneStatus(plan, m)}</span>
                          <span>
                            {p.done}/{p.total} tugas
                          </span>
                        </span>
                      </span>
                      <span className="planning-milestone-percent">
                        {p.percent}%<ChevronDown width={16} height={16} />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </>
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
