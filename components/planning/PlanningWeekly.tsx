import { useState } from "react";
import {
  addDays,
  compareTasksByDue,
  describeEmptyWeekRow,
  findJumpTargetWeek,
  groupWeeksByMonth,
  isTaskLate,
  progress,
  weeklyPlan,
  type PlanningData,
  type PlanningTask,
} from "@/lib/planning";
import { Button } from "@/components/ui/Button";
import { Calendar, ChevronDown } from "@/components/ui/icons";
import { formatDateRange } from "./PlanningFields";
import { TaskList, type TaskEditOptions } from "./TaskRow";

type WeeklyProps = {
  tasks: PlanningTask[];
  plan: PlanningData;
  today: string;
  busy: boolean;
  onToggleTask: (taskId: string, checked: boolean) => void;
  onEditTask: (task: PlanningTask, options?: TaskEditOptions) => void;
  onGoToSusun: () => void;
  onClearFilters?: () => void;
  hasFilters?: boolean;
};

export function PlanningWeekly({
  plan,
  tasks,
  today,
  busy,
  onToggleTask,
  onEditTask,
  onGoToSusun,
  onClearFilters,
  hasFilters = false,
}: WeeklyProps) {
  const [jumpNotice, setJumpNotice] = useState("");

  if (plan.tasks.length === 0) {
    return (
      <section className="planning-empty planning-empty--actionable">
        <h2>Belum ada tugas untuk dijadwalkan</h2>
        <p>
          Checklist mingguan mengelompokkan tugas menurut minggu tenggatnya,
          Senin sampai Minggu. Tambahkan tugas di Susun agar jadwal mingguannya
          muncul di sini.
        </p>
        <div className="planning-empty-actions">
          <Button onClick={onGoToSusun}>Buka Susun</Button>
        </div>
      </section>
    );
  }

  const overdue = tasks
    .filter((t) => isTaskLate(t, today))
    .sort(compareTasksByDue);
  const visibleIds = new Set(tasks.map((t) => t.id));
  const weeks = weeklyPlan(plan);
  const monthGroups = groupWeeksByMonth(weeks);

  function handleJumpToCurrentWeek() {
    const target = findJumpTargetWeek(weeks, today);
    if (!target) return;
    const el = document.getElementById(`planning-week-${target.week.number}`);
    if (!el) return;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({
      behavior: prefersReduced ? "auto" : "smooth",
      block: "start",
    });
    const heading = el.querySelector<HTMLElement>("h4");
    heading?.focus({ preventScroll: true });
    const nextMessage = !target.exact
      ? target.reason === "before"
        ? `Hari ini sebelum jadwal rencana. Menampilkan Minggu ${target.week.number}.`
        : `Hari ini melewati jadwal rencana. Menampilkan Minggu ${target.week.number}.`
      : `Berpindah ke Minggu ${target.week.number} (Minggu ini).`;
    setJumpNotice("");
    window.requestAnimationFrame(() => setJumpNotice(nextMessage));
  }

  return (
    <section aria-labelledby="weekly-heading">
      <div className="planning-section-heading flex-wrap">
        <div>
          <h2 id="weekly-heading">Checklist mingguan</h2>
          <p>
            Tugas dikelompokkan menurut minggu tenggat, Senin sampai Minggu.
          </p>
        </div>
        {weeks.length > 0 && tasks.length > 0 && (
          <Button variant="sekunder" onClick={handleJumpToCurrentWeek}>
            <Calendar width={16} height={16} /> Lompat ke minggu ini
          </Button>
        )}
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {jumpNotice}
      </p>

      {overdue.length > 0 && (
        <details
          className="planning-overdue"
          data-attention="late"
          data-weekly-overdue
          open
        >
          <summary className="planning-overdue-head">
            <div className="planning-overdue-title-wrap">
              <h3 id="planning-overdue-heading">
                Terlambat ({overdue.length})
              </h3>
              <p>Tugas ini juga tetap tercatat di minggu asal.</p>
            </div>
            <ChevronDown
              width={18}
              height={18}
              className="planning-overdue-chevron"
            />
          </summary>
          <TaskList
            tasks={overdue}
            plan={plan}
            today={today}
            busy={busy}
            onToggle={onToggleTask}
            onEdit={onEditTask}
            showMilestones
          />
        </details>
      )}

      {hasFilters && tasks.length === 0 ? (
        <div className="planning-empty planning-empty--actionable" role="status">
          <h3>Tidak ada tugas yang cocok</h3>
          <p>
            Ubah atau kosongkan filter di atas untuk melihat jadwal mingguan
            lainnya.
          </p>
          {onClearFilters && (
            <div className="planning-empty-actions">
              <Button variant="sekunder" onClick={onClearFilters}>
                Kosongkan filter
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="planning-month-groups">
          {monthGroups.map((group) => (
            <section
              key={group.monthKey}
              className="planning-month-group"
              data-month-group={group.monthKey}
              aria-labelledby={`planning-month-h-${group.monthKey}`}
            >
              <h3
                id={`planning-month-h-${group.monthKey}`}
                className="planning-month-label"
              >
                {group.label}
              </h3>
              {group.weeks.map((week) => {
                const filtered = week.tasks
                  .filter((t) => visibleIds.has(t.id))
                  .sort(compareTasksByDue);
                const p = progress(filtered);
                const isCurrent =
                  week.startDate <= today &&
                  addDays(week.startDate, 6) >= today;

                if (filtered.length === 0) {
                  const emptyInfo = describeEmptyWeekRow(
                    week.tasks.length,
                    hasFilters,
                  );
                  const isFilteredOut = emptyInfo.kind === "filtered-out";
                  return (
                    <section
                      key={week.startDate}
                      id={`planning-week-${week.number}`}
                      className={`planning-week-row is-empty${isFilteredOut ? " is-filtered-out" : ""}${isCurrent ? " is-now" : ""}`}
                      data-week-number={week.number}
                      data-week-empty={isFilteredOut ? undefined : "true"}
                      data-week-filtered-out={
                        isFilteredOut ? "true" : undefined
                      }
                      data-week-hidden-count={
                        isFilteredOut ? emptyInfo.hiddenCount : undefined
                      }
                      data-week-current={isCurrent ? "true" : undefined}
                    >
                      <div className="planning-week-head">
                        <h4 tabIndex={-1}>
                          Minggu {week.number} ·{" "}
                          {formatDateRange(week.startDate, week.endDate)} ·{" "}
                          {emptyInfo.suffix}
                          {isCurrent && (
                            <span className="planning-now-tag">Minggu ini</span>
                          )}
                        </h4>
                      </div>
                    </section>
                  );
                }

                const hiddenInWeek = hasFilters
                  ? Math.max(0, week.tasks.length - filtered.length)
                  : 0;
                return (
                  <section
                    key={week.startDate}
                    id={`planning-week-${week.number}`}
                    className={`planning-week-row${isCurrent ? " is-now" : ""}`}
                    data-week-number={week.number}
                    data-week-current={isCurrent ? "true" : undefined}
                    aria-labelledby={`planning-week-h-${week.number}`}
                  >
                    <div className="planning-week-head">
                      <h4 id={`planning-week-h-${week.number}`} tabIndex={-1}>
                        Minggu {week.number}
                        <small>
                          {formatDateRange(week.startDate, week.endDate)}
                        </small>
                        {isCurrent && (
                          <span className="planning-now-tag">Minggu ini</span>
                        )}
                      </h4>
                      <span className="planning-week-cnt">
                        {p.done}/{p.total} selesai
                        {hiddenInWeek > 0 && ` · ${hiddenInWeek} tersembunyi`}
                      </span>
                    </div>
                    <div className="planning-surface-card planning-week-tasks-card">
                      <TaskList
                        tasks={filtered}
                        plan={plan}
                        today={today}
                        busy={busy}
                        onToggle={onToggleTask}
                        onEdit={onEditTask}
                        showMilestones
                        inOriginalWeek
                      />
                    </div>
                  </section>
                );
              })}
            </section>
          ))}
        </div>
      )}
    </section>
  );
}
