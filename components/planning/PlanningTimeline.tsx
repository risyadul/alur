import { useState } from "react";
import {
  addDays,
  dayNumber,
  formatDate,
  formatDateRange,
  formatTaskDue,
  milestoneProgress,
  mondayOf,
  partitionTaskDependencies,
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  type PlanningData,
  type PlanningTask,
} from "@/lib/planning";
import { Check } from "@/components/ui/icons";
import { MilestoneHeader } from "./MilestoneHeader";
import { PlanningField, PlanningSelect } from "./PlanningFields";

type Props = {
  plan: PlanningData;
  tasks: PlanningTask[];
  today: string;
  milestoneId: string;
  onSelectMilestone: (id: string) => void;
};

export function PlanningTimeline({
  plan,
  tasks,
  today,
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
  const endPad = 72;
  const width = Math.max(520, span * (scale === "week" ? 18 : 5));
  const position = (date: string) =>
    ((dayNumber(date) - dayNumber(from)) / span) * 100;
  const ticks: { date: string; label: string }[] = [];
  if (scale === "week") {
    for (let date = from; date <= to; date = addDays(date, 7))
      ticks.push({ date, label: formatDate(date).replace(/ 20\d\d$/, "") });
  } else {
    for (let date = from; date <= to; ) {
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
          <p>Tanggal milestone dan tugas dalam satu tampilan.</p>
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
          <p>Tambahkan milestone dan tanggalnya di Susun.</p>
        </div>
      ) : (
        <div
          className="planning-timeline-scroll"
          tabIndex={0}
          aria-label="Jadwal milestone, gulir horizontal"
        >
          <div
            className="planning-timeline-table"
            style={{
              width: `calc(${width + endPad}px + var(--timeline-label-width))`,
            }}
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
            {milestones.map((m) => {
              const planIndex = plan.milestones.findIndex((x) => x.id === m.id);
              const progress = milestoneProgress(plan, m.id);
              return (
                <div
                  key={m.id}
                  className="planning-timeline-row planning-timeline-row--milestone"
                >
                  <button
                    type="button"
                    onClick={() => onSelectMilestone(m.id)}
                    className="planning-timeline-label planning-timeline-label--milestone text-left"
                  >
                    <MilestoneHeader
                      milestone={m}
                      index={planIndex}
                      plan={plan}
                      variant="timeline"
                    />
                  </button>
                  <div className="planning-timeline-axis">
                    {grid}
                    <button
                      type="button"
                      onClick={() => onSelectMilestone(m.id)}
                      aria-label={`${m.name}, ${formatDateRange(m.startDate, m.endDate)}, ${progress.percent}% selesai`}
                      className="planning-timeline-bar"
                      style={bar(m.startDate, m.endDate)}
                    >
                      <span
                        className="planning-timeline-bar-fill"
                        style={{ width: `${progress.percent}%` }}
                        aria-hidden="true"
                      />
                      <span className="planning-timeline-bar-label">
                        {m.name}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
            {showTasks &&
              tasks.map((task) => {
                const due = formatTaskDue(task, today);
                const deps = partitionTaskDependencies(plan, task);
                return (
                  <div
                    key={task.id}
                    className={`planning-timeline-row${due.isLate ? " is-late" : ""}`}
                    data-attention={due.isLate ? "late" : undefined}
                    data-timeline-task-id={task.id}
                  >
                    <div
                      className="planning-timeline-label"
                      data-attention={due.isLate ? "late" : undefined}
                    >
                      <span
                        className={`planning-timeline-title${task.status === "done" ? " text-muted line-through" : ""}`}
                      >
                        {task.title}
                      </span>
                      <time
                        dateTime={task.dueDate}
                        className={`planning-timeline-meta${due.isLate ? " is-late" : ""}`}
                      >
                        {due.isLate || due.isToday
                          ? due.text
                          : `Tenggat ${due.text}`}
                      </time>
                      <span className="planning-timeline-meta">
                        {TASK_PRIORITY_LABELS[task.priority]} ·{" "}
                        {TASK_STATUS_LABELS[task.status]}
                      </span>
                      {deps.waiting.length > 0 && (
                        <span
                          className={`planning-timeline-meta${task.status !== "done" ? " planning-timeline-wait" : ""}`}
                          data-timeline-dep-waiting
                        >
                          {task.status !== "done"
                            ? "Menunggu: "
                            : "Prasyarat belum selesai: "}
                          {deps.waiting.map((t) => t.title).join(", ")}
                        </span>
                      )}
                      {deps.completed.length > 0 && (
                        <span
                          className="planning-timeline-meta planning-timeline-dep-done"
                          data-timeline-dep-done
                        >
                          <Check
                            width={12}
                            height={12}
                            className="planning-timeline-dep-check"
                          />
                          <span>
                            Prasyarat selesai:{" "}
                            <span className="line-through">
                              {deps.completed.map((t) => t.title).join(", ")}
                            </span>
                          </span>
                        </span>
                      )}
                    </div>
                    <div className="planning-timeline-axis">
                      {grid}
                      <div
                        className="planning-timeline-taskbar"
                        data-status={task.status}
                        data-attention={due.isLate ? "late" : undefined}
                        role="img"
                        aria-label={`${task.title}, ${due.isLate ? due.text : `tenggat ${formatDate(task.dueDate)}`}`}
                        style={bar(
                          task.startDate || task.dueDate,
                          task.dueDate,
                        )}
                      >
                        <span className="planning-timeline-due" />
                      </div>
                    </div>
                  </div>
                );
              })}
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
        <span>
          <i data-attention="late" />
          Terlambat
        </span>
        <span>Garis ujung menandai tenggat tugas.</span>
      </div>
    </section>
  );
}
