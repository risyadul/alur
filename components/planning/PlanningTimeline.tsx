import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import {
  blockedBy,
  buildTimelineMilestoneGroups,
  computeTimelineAxis,
  computeTimelineLegend,
  computeTimelineScrollTarget,
  formatDate,
  formatDateRange,
  formatShortDate,
  formatTaskDue,
  milestoneProgress,
  milestoneStatus,
  partitionTaskDependencies,
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  type PlanningData,
  type PlanningTask,
  type TimelineScale,
} from "@/lib/planning";
import { Button } from "@/components/ui/Button";
import { Check } from "@/components/ui/icons";
import { MilestoneHeader } from "./MilestoneHeader";
import type { TaskEditOptions } from "./TaskRow";

type Props = {
  plan: PlanningData;
  tasks: PlanningTask[];
  today: string;
  busy: boolean;
  milestoneId: string;
  hasFilters?: boolean;
  onSelectMilestone: (id: string) => void;
  onEditTask: (task: PlanningTask, options?: TaskEditOptions) => void;
  onGoToSusun: () => void;
  onClearFilters?: () => void;
};

export function PlanningTimeline({
  plan,
  tasks,
  today,
  busy,
  milestoneId,
  hasFilters = false,
  onSelectMilestone,
  onEditTask,
  onGoToSusun,
  onClearFilters,
}: Props) {
  const [scale, setScale] = useState<TimelineScale>("month");
  const [showTasks, setShowTasks] = useState(true);
  const [canScroll, setCanScroll] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLDivElement>(null);
  const lastAutoScrollScaleRef = useRef<TimelineScale | null>(null);
  const latestAxisRef = useRef({ todayInRange: false, todayX: 0 });

  const axis = useMemo(
    () => computeTimelineAxis(plan, scale, today),
    [plan, scale, today],
  );

  const groupedRows = useMemo(
    () =>
      buildTimelineMilestoneGroups(plan, tasks, {
        milestoneId,
        showTasks,
        hasFilters,
      }),
    [plan, tasks, milestoneId, showTasks, hasFilters],
  );

  const visibleTasks = useMemo(
    () => groupedRows.flatMap((group) => group.visibleTasks),
    [groupedRows],
  );

  const uniqueVisibleTaskCount = useMemo(
    () => new Set(visibleTasks.map((t) => t.id)).size,
    [visibleTasks],
  );

  const legendItems = useMemo(
    () =>
      computeTimelineLegend({
        hasMilestones: groupedRows.length > 0,
        showTasks,
        visibleTasks,
        plan,
        today,
        todayInRange: axis.todayInRange,
        targetInRange: axis.targetInRange,
      }),
    [
      groupedRows.length,
      showTasks,
      visibleTasks,
      plan,
      today,
      axis.todayInRange,
      axis.targetInRange,
    ],
  );

  const hasMilestones = plan.milestones.length > 0;

  // Track whether the timeline overflows horizontally without touching scrollLeft.
  useEffect(() => {
    const scroller = scrollRef.current;
    const table = tableRef.current;
    if (!scroller || !table || !hasMilestones) return;

    const updateScrollability = () => {
      setCanScroll(scroller.scrollWidth > scroller.clientWidth + 2);
    };

    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(updateScrollability)
        : null;
    observer?.observe(scroller);
    observer?.observe(table);
    const raf = window.requestAnimationFrame(updateScrollability);

    return () => {
      window.cancelAnimationFrame(raf);
      observer?.disconnect();
    };
  }, [axis.laneWidth, scale, hasMilestones]);

  // Keep latest axis coordinates readable from the mount/scale auto-scroll rAF
  // without re-triggering auto-scroll when plan edits or midnight rollovers change geometry.
  useEffect(() => {
    latestAxisRef.current = {
      todayInRange: axis.todayInRange,
      todayX: axis.todayX,
    };
  }, [axis.todayInRange, axis.todayX]);

  // Auto-scroll to today ONLY on first mount (when milestones exist) and when the
  // user changes the scale; never on task filter changes, range-widening edits, or
  // midnight rollovers. Setting the ref inside the rAF callback keeps it StrictMode-safe.
  useEffect(() => {
    if (!hasMilestones) {
      lastAutoScrollScaleRef.current = null;
      return;
    }
    const scroller = scrollRef.current;
    const table = tableRef.current;
    if (!scroller || !table) return;
    if (lastAutoScrollScaleRef.current === scale) return;

    const raf = window.requestAnimationFrame(() => {
      lastAutoScrollScaleRef.current = scale;
      const { todayInRange, todayX } = latestAxisRef.current;
      if (!todayInRange) return;
      const labelWidth =
        parseFloat(
          getComputedStyle(table).getPropertyValue("--timeline-label-width"),
        ) || 136;
      const targetLeft = computeTimelineScrollTarget({
        todayX,
        viewportWidth: scroller.clientWidth,
        labelWidth,
        totalWidth: scroller.scrollWidth,
      });
      if (targetLeft <= 0) {
        scroller.scrollTo({ left: 0, behavior: "instant" });
        return;
      }
      const prefersReduced =
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ??
        false;
      if (prefersReduced) {
        scroller.scrollTo({ left: targetLeft, behavior: "instant" });
      } else {
        scroller.scrollTo({ left: targetLeft, behavior: "smooth" });
      }
    });

    return () => {
      window.cancelAnimationFrame(raf);
    };
  }, [scale, hasMilestones]);

  function handleScrollerKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    const scroller = scrollRef.current;
    if (!scroller) return;
    if (event.target !== scroller) return;
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const delta = event.key === "ArrowRight" ? 120 : -120;
    const prefersReduced =
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    if (prefersReduced) {
      scroller.scrollLeft += delta;
    } else {
      scroller.scrollBy({ left: delta, behavior: "smooth" });
    }
  }

  if (!plan.milestones.length) {
    return (
      <section className="planning-empty planning-empty--actionable">
        <h2>Timeline masih kosong</h2>
        <p>
          Timeline menampilkan rentang milestone dan tugas di atas kalender,
          lengkap dengan garis hari ini dan target. Tambahkan milestone pertama
          di Susun.
        </p>
        <div className="planning-empty-actions">
          <Button onClick={onGoToSusun}>Buka Susun</Button>
        </div>
      </section>
    );
  }

  const todayNearRight = axis.laneWidth - axis.todayX < 130;
  const targetNearLeft = axis.targetX < 130;
  const refsOverlap =
    axis.todayInRange &&
    axis.targetInRange &&
    Math.abs(axis.targetX - axis.todayX) < 135;

  const noMatchingTasksUnderFilter = hasFilters && tasks.length === 0;

  return (
    <section aria-labelledby="timeline-heading">
      <div className="planning-section-heading flex-wrap">
        <div>
          <h2 id="timeline-heading">Timeline</h2>
          <p>
            Tugas dikelompokkan di bawah milestone-nya. Ketuk batang atau baris
            untuk detail.
          </p>
        </div>
        <div className="planning-tl-controls">
          <div
            className="planning-seg"
            role="group"
            aria-label="Skala waktu"
            data-timeline-scale
          >
            <button
              type="button"
              aria-pressed={scale === "month"}
              onClick={() => setScale("month")}
            >
              Bulanan
            </button>
            <button
              type="button"
              aria-pressed={scale === "week"}
              onClick={() => setScale("week")}
            >
              Mingguan
            </button>
          </div>
          <label className="planning-switch">
            <input
              type="checkbox"
              checked={showTasks}
              onChange={(e) => setShowTasks(e.target.checked)}
            />
            <span>Tampilkan tugas</span>
          </label>
        </div>
      </div>

      {noMatchingTasksUnderFilter && (
        <div
          className="planning-timeline-filter-notice"
          role="status"
          data-timeline-filter-notice
        >
          <span>
            Tidak ada tugas yang cocok dengan filter aktif. Milestone tetap
            ditampilkan.
          </span>
          {onClearFilters && (
            <button
              type="button"
              className="planning-filter-reset"
              onClick={onClearFilters}
            >
              Kosongkan filter
            </button>
          )}
        </div>
      )}

      <p
        className={`planning-timeline-swipe-cue${canScroll ? " is-scrollable" : " planning-only-narrow"}`}
        data-timeline-swipe-cue
      >
        Geser timeline ke samping untuk bulan lain →
      </p>
      <p className="sr-only">
        Timeline skala {scale === "month" ? "Bulanan" : "Mingguan"} dari{" "}
        {axis.months[0]?.fullLabel} sampai {axis.months.at(-1)?.label}.{" "}
        {axis.todayInRange ? `Garis hari ini: ${formatDate(today)}. ` : ""}
        Garis target: {formatDate(plan.targetDate)}. Menampilkan{" "}
        {groupedRows.length} milestone
        {showTasks ? ` dan ${uniqueVisibleTaskCount} tugas.` : "."}
      </p>
      <div
        ref={scrollRef}
        className="planning-timeline-scroll"
        tabIndex={0}
        role="region"
        aria-label="Timeline rencana, dapat digeser horizontal"
        data-timeline-scroller
        onKeyDown={handleScrollerKeyDown}
      >
        <div
          ref={tableRef}
          className="planning-timeline-table"
          style={{
            width: `calc(${axis.laneWidth}px + var(--timeline-label-width))`,
          }}
        >
          <div className="planning-timeline-body">
            {axis.months.map((m) => (
              <span
                key={`grid-${m.key}`}
                className="planning-timeline-gridline"
                style={{
                  left: `calc(var(--timeline-label-width) + ${m.x}px)`,
                }}
                aria-hidden="true"
              />
            ))}
            {scale === "week" &&
              axis.weekTicks.map((wk) => (
                <span
                  key={`wkgrid-${wk.date}`}
                  className="planning-timeline-gridline is-week"
                  style={{
                    left: `calc(var(--timeline-label-width) + ${wk.x}px)`,
                  }}
                  aria-hidden="true"
                />
              ))}

            <div
              className={`planning-timeline-head${scale === "week" ? " is-week" : ""}`}
            >
              <div className="planning-timeline-label">
                Milestone{showTasks ? " / tugas" : ""}
              </div>
              <div
                className="planning-timeline-axis"
                style={{ width: `${axis.laneWidth}px` }}
              >
                {axis.months.map((m) => (
                  <span
                    key={m.key}
                    className="planning-timeline-axis-label"
                    style={{ left: `${m.x}px` }}
                  >
                    {m.fullLabel}
                  </span>
                ))}
                {scale === "week" &&
                  axis.weekTicks.map((wk) => (
                    <span
                      key={wk.date}
                      className="planning-timeline-week-tick"
                      style={{ left: `${wk.x}px` }}
                      title={wk.label}
                    >
                      {wk.dayLabel}
                    </span>
                  ))}
                {axis.todayInRange && (
                  <span
                    className={`planning-timeline-ref-lab is-today${todayNearRight ? " align-end" : ""}${refsOverlap ? " is-staggered" : ""}`}
                    style={{ left: `${axis.todayX}px` }}
                    data-timeline-ref-label="today"
                  >
                    Hari ini · {formatShortDate(today)}
                  </span>
                )}
                {axis.targetInRange && (
                  <span
                    className={`planning-timeline-ref-lab is-target${targetNearLeft ? " align-start" : ""}`}
                    style={{ left: `${axis.targetX}px` }}
                    data-timeline-ref-label="target"
                  >
                    Target · {formatShortDate(plan.targetDate)}
                  </span>
                )}
              </div>
            </div>

            {groupedRows.map(
              ({
                milestone: m,
                planIndex,
                visibleTasks: mTasks,
                hiddenTasksCount,
                allFilteredOut,
              }) => {
                const progress = milestoneProgress(plan, m.id);
                const statusLabel = milestoneStatus(plan, m);
                const msBar = axis.barPx(m.startDate, m.endDate);
                return (
                  <div
                    key={m.id}
                    className="planning-timeline-group"
                    data-timeline-group={m.id}
                  >
                    <div
                      className={`planning-timeline-row planning-timeline-row--milestone${allFilteredOut ? " is-filtered-out" : ""}`}
                      data-timeline-milestone-id={m.id}
                      data-timeline-milestone-filtered={
                        allFilteredOut ? "true" : undefined
                      }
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
                        {hasFilters && hiddenTasksCount > 0 && (
                          <span
                            className="planning-timeline-filter-note"
                            data-timeline-milestone-hidden-note
                          >
                            {`${hiddenTasksCount} tugas tersembunyi oleh filter`}
                          </span>
                        )}
                      </button>
                      <div
                        className="planning-timeline-axis"
                        style={{ width: `${axis.laneWidth}px` }}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectMilestone(m.id)}
                          aria-label={`${m.name}, ${formatDateRange(m.startDate, m.endDate)}, ${statusLabel}, ${progress.percent}% selesai${allFilteredOut ? `, ${hiddenTasksCount} tugas tersembunyi oleh filter` : ""}`}
                          className="planning-timeline-bar-hit"
                          style={{
                            left: `${msBar.left}px`,
                            width: `${Math.max(44, msBar.width)}px`,
                          }}
                        >
                          <span
                            className="planning-timeline-bar"
                            style={{ width: `${msBar.width}px` }}
                            aria-hidden="true"
                          >
                            <span
                              className="planning-timeline-bar-fill"
                              style={{ width: `${progress.percent}%` }}
                            />
                          </span>
                        </button>
                      </div>
                    </div>

                    {showTasks &&
                      mTasks.map((task) => {
                        const due = formatTaskDue(task, today);
                        const deps = partitionTaskDependencies(plan, task);
                        const isWaiting =
                          task.status !== "done" &&
                          !due.isLate &&
                          blockedBy(plan, task).length > 0;
                        const taskStart = task.startDate || task.dueDate;
                        const taskBar = axis.barPx(taskStart, task.dueDate);
                        const stateDescription =
                          task.status === "done"
                            ? "selesai"
                            : due.isLate
                              ? due.text.toLowerCase()
                              : isWaiting
                                ? "menunggu tugas lain"
                                : TASK_STATUS_LABELS[task.status].toLowerCase();
                        return (
                          <div
                            key={`${m.id}-${task.id}`}
                            className={`planning-timeline-row planning-timeline-row--task${due.isLate ? " is-late" : ""}`}
                            data-attention={due.isLate ? "late" : undefined}
                            data-timeline-task-id={task.id}
                            data-timeline-parent-milestone={m.id}
                          >
                            <div
                              className="planning-timeline-label planning-timeline-label--task"
                              data-attention={due.isLate ? "late" : undefined}
                            >
                              <button
                                type="button"
                                className="planning-timeline-task-btn"
                                disabled={busy}
                                onClick={() =>
                                  onEditTask(task, { focusField: "title" })
                                }
                              >
                                <span
                                  className={`planning-timeline-title${task.status === "done" ? " text-muted line-through" : ""}`}
                                  title={task.title}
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
                                    {deps.waiting
                                      .map((t) => t.title)
                                      .join(", ")}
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
                                        {deps.completed
                                          .map((t) => t.title)
                                          .join(", ")}
                                      </span>
                                    </span>
                                  </span>
                                )}
                              </button>
                            </div>
                            <div
                              className="planning-timeline-axis"
                              style={{ width: `${axis.laneWidth}px` }}
                            >
                              <button
                                type="button"
                                className="planning-timeline-taskbar-hit"
                                disabled={busy}
                                onClick={() =>
                                  onEditTask(task, { focusField: "title" })
                                }
                                aria-label={`${task.title}, ${formatDateRange(taskStart, task.dueDate)}, ${stateDescription}`}
                                style={{
                                  left: `${taskBar.left}px`,
                                  width: `${Math.max(44, taskBar.width)}px`,
                                }}
                              >
                                <span
                                  className="planning-timeline-taskbar"
                                  data-status={task.status}
                                  data-attention={
                                    due.isLate
                                      ? "late"
                                      : isWaiting
                                        ? "waiting"
                                        : undefined
                                  }
                                  style={{ width: `${taskBar.width}px` }}
                                  aria-hidden="true"
                                >
                                  <span className="planning-timeline-due" />
                                </span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                );
              },
            )}

            {axis.todayInRange && (
              <span
                className="planning-timeline-ref is-today"
                style={{
                  left: `calc(var(--timeline-label-width) + ${axis.todayX}px)`,
                }}
                data-timeline-ref="today"
                aria-hidden="true"
              />
            )}
            {axis.targetInRange && (
              <span
                className="planning-timeline-ref is-target"
                style={{
                  left: `calc(var(--timeline-label-width) + ${axis.targetX}px)`,
                }}
                data-timeline-ref="target"
                aria-hidden="true"
              />
            )}
          </div>
        </div>
      </div>

      {legendItems.length > 0 && (
        <div
          className="planning-timeline-legend"
          aria-label="Keterangan timeline"
          data-timeline-legend
        >
          {legendItems.map((item) => (
            <span key={item.key} data-legend-key={item.key}>
              <i data-legend-swatch={item.key} aria-hidden="true" />
              {item.label}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
