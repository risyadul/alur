import { useState } from "react";
import {
  addDays,
  dayNumber,
  formatDate,
  mondayOf,
  type PlanningData,
  type PlanningTask,
} from "@/lib/planning";
import { PlanningField, PlanningSelect } from "./PlanningFields";

type Props = {
  plan: PlanningData;
  tasks: PlanningTask[];
  milestoneId: string;
  onSelectMilestone: (id: string) => void;
};
export function PlanningTimeline({
  plan,
  tasks,
  onSelectMilestone,
  milestoneId,
}: Props) {
  const [scale, setScale] = useState("month");
  const [showTasks, setShowTasks] = useState(false);
  const allDates = [
    plan.targetDate,
    ...plan.milestones.flatMap((m) => [m.startDate, m.endDate]),
    ...plan.tasks.flatMap((t) => [t.startDate || t.dueDate, t.dueDate]),
  ].sort();
  const from = mondayOf(allDates[0]);
  const to = allDates.at(-1)!;
  const span = dayNumber(to) - dayNumber(from) + 1;
  const width = Math.max(520, span * (scale === "week" ? 18 : 5));
  const position = (date: string) =>
    ((dayNumber(date) - dayNumber(from)) / span) * 100;
  const ticks: { date: string; label: string }[] = [];
  if (scale === "week") {
    for (let date = from; date <= to; date = addDays(date, 7))
      ticks.push({ date, label: formatDate(date).replace(/ 20\d\d$/, "") });
  } else {
    for (let date = from; date <= to;) {
      ticks.push({
        date,
        label: new Intl.DateTimeFormat("id-ID", {
          month: "short",
          year: "numeric",
          timeZone: "UTC",
        }).format(new Date(`${date}T00:00:00Z`)),
      });
      const next = new Date(`${date}T00:00:00Z`);
      next.setUTCMonth(next.getUTCMonth() + 1, 1);
      date = next.toISOString().slice(0, 10);
    }
  }
  const bar = (start: string, end: string) => ({
    left: `${position(start)}%`,
    width: `${Math.max((1 / span) * 100, ((dayNumber(end) - dayNumber(start) + 1) / span) * 100)}%`,
  });
  const milestones = plan.milestones.filter(
    (m) =>
      (!milestoneId || m.id === milestoneId) &&
      (tasks.some((t) => t.milestoneIds.includes(m.id)) ||
        !plan.tasks.some((t) => t.milestoneIds.includes(m.id))),
  );
  const grid = ticks.map((tick) => (
    <span
      key={tick.date}
      className="planning-timeline-gridline"
      style={{ left: `${position(tick.date)}%` }}
    />
  ));
  return (
    <section>
      <div className="planning-section-heading flex-wrap">
        <div>
          <h2>Timeline</h2>
          <p>
            Lihat milestone yang berjalan paralel. Geser jadwal ke samping untuk
            menjelajah.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-4">
          <label className="t-body flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              className="size-5 accent-green"
              checked={showTasks}
              onChange={(e) => setShowTasks(e.target.checked)}
            />
            Tampilkan tugas
          </label>
          <PlanningField label="Skala waktu">
            <PlanningSelect
              value={scale}
              onChange={(e) => setScale(e.target.value)}
            >
              <option value="month">Bulanan</option>
              <option value="week">Mingguan</option>
            </PlanningSelect>
          </PlanningField>
        </div>
      </div>
      {!plan.milestones.length ? (
        <div className="planning-empty">
          <h3>Belum ada jadwal milestone</h3>
          <p>
            Tambahkan milestone beserta tanggalnya di Susun untuk menampilkan
            timeline.
          </p>
        </div>
      ) : (
        <div
          className="planning-timeline-scroll"
          tabIndex={0}
          aria-label="Jadwal milestone, gulir horizontal"
        >
          <div
            className="planning-timeline-table"
            style={{ width: `calc(${width}px + var(--timeline-label-width))` }}
          >
            <div className="planning-timeline-head">
              <div className="planning-timeline-label">
                Milestone{showTasks && " / tugas"}
              </div>
              <div className="planning-timeline-axis">
                {ticks.map((tick) => (
                  <span
                    key={tick.date}
                    className="planning-timeline-axis-label"
                    style={{ left: `${position(tick.date)}%` }}
                  >
                    {tick.label}
                  </span>
                ))}
              </div>
            </div>
            {milestones.map((m) => (
              <div key={m.id} className="planning-timeline-row">
                <button
                  onClick={() => onSelectMilestone(m.id)}
                  className="planning-timeline-label text-left"
                >
                  <span className="planning-timeline-title">{m.name}</span>
                  <span className="planning-timeline-meta">
                    {formatDate(m.startDate)} sampai {formatDate(m.endDate)}
                  </span>
                </button>
                <div className="planning-timeline-axis">
                  {grid}
                  <button
                    onClick={() => onSelectMilestone(m.id)}
                    aria-label={`${m.name}, ${formatDate(m.startDate)} sampai ${formatDate(m.endDate)}`}
                    className="planning-timeline-bar"
                    style={bar(m.startDate, m.endDate)}
                  >
                    {m.name}
                  </button>
                </div>
              </div>
            ))}
            {showTasks &&
              tasks.map((task) => (
                <div key={task.id} className="planning-timeline-row">
                  <div className="planning-timeline-label">
                    <span className="planning-timeline-title">
                      {task.title}
                    </span>
                    <time
                      dateTime={task.dueDate}
                      className="planning-timeline-meta"
                    >
                      Tenggat {formatDate(task.dueDate)}
                    </time>
                    <span className="planning-timeline-meta">
                      {task.priority} ·{" "}
                      {task.status === "done"
                        ? "Selesai"
                        : task.status === "in_progress"
                          ? "Berjalan"
                          : "Belum dimulai"}
                    </span>
                    {task.dependencies.length > 0 && (
                      <span className="planning-timeline-meta">
                        Bergantung pada{" "}
                        {task.dependencies
                          .map(
                            (id) => plan.tasks.find((t) => t.id === id)?.title,
                          )
                          .join(", ")}
                      </span>
                    )}
                  </div>
                  <div className="planning-timeline-axis">
                    {grid}
                    <div
                      className="planning-timeline-taskbar"
                      data-status={task.status}
                      role="img"
                      aria-label={`${task.title}, tenggat ${formatDate(task.dueDate)}`}
                      style={bar(task.startDate || task.dueDate, task.dueDate)}
                    >
                      <span className="planning-timeline-due" />
                    </div>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}
      <div className="planning-timeline-legend">
        <span>
          <i data-status="todo" />
          Belum dimulai
        </span>
        <span>
          <i data-status="in_progress" />
          Berjalan
        </span>
        <span>
          <i data-status="done" />
          Selesai
        </span>
        <span>Garis ujung menandai tenggat tugas.</span>
      </div>
    </section>
  );
}
