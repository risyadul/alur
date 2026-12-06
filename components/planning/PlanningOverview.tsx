import {
  computeRoadmapAxis,
  formatDate,
  formatDateRange,
  formatShortDate,
  milestoneProgress,
  milestoneStatus,
  planningAttention,
  selectThisWeekAndOverdue,
  type PlanningData,
  type PlanningTask,
} from "@/lib/planning";
import { Button } from "@/components/ui/Button";
import { ArrowRight, Plus } from "@/components/ui/icons";
import { MilestoneHeader } from "./MilestoneHeader";
import { TaskList, type TaskEditOptions } from "./TaskRow";

type Props = {
  plan: PlanningData;
  today: string;
  busy: boolean;
  onToggleTask: (taskId: string, checked: boolean) => void;
  onEditTask: (task: PlanningTask, options?: TaskEditOptions) => void;
  onSelectMilestone: (id: string) => void;
  onGoToMilestone: (id: string) => void;
  onAddMilestone: () => void;
  onTimeline: () => void;
  onWeekly: () => void;
  onEdit: () => void;
};

export function PlanningOverview({
  plan,
  today,
  busy,
  onToggleTask,
  onEditTask,
  onSelectMilestone,
  onGoToMilestone,
  onAddMilestone,
  onTimeline,
  onWeekly,
  onEdit,
}: Props) {
  if (!plan.milestones.length) {
    return (
      <section className="planning-empty planning-empty--actionable">
        <h2>Ringkasan muncul setelah ada milestone</h2>
        <p>
          Di sini nanti terlihat tugas minggu ini, yang terlambat, dan roadmap
          milestone. Mulai dengan menambahkan milestone pertama.
        </p>
        <div className="planning-empty-actions">
          <Button onClick={onAddMilestone}>
            <Plus width={16} height={16} /> Tambah milestone pertama
          </Button>
          <Button variant="sekunder" onClick={onEdit}>
            Buka Susun
          </Button>
        </div>
      </section>
    );
  }

  const weekSummary = selectThisWeekAndOverdue(plan, today);
  const attention = planningAttention(plan);
  const axis = computeRoadmapAxis(plan, today);
  const allTasksDone =
    plan.tasks.length > 0 && plan.tasks.every((t) => t.status === "done");

  const todayAlign =
    axis.todayPercent < 14
      ? "start"
      : axis.todayPercent > 86
        ? "end"
        : "center";
  const targetAlign = axis.targetPercent < 18 ? "start" : "end";
  const refClose =
    axis.todayInRange && Math.abs(axis.targetPercent - axis.todayPercent) < 20;

  return (
    <div className="planning-overview">
      <section
        className="planning-surface-card planning-minggu-card planning-next-tasks"
        aria-labelledby="ringkasan-minggu-title"
      >
        <div className="planning-card-head">
          <h2 id="ringkasan-minggu-title" className="t-kartu">
            Minggu ini
          </h2>
          <span className="t-meta text-muted">
            {formatDateRange(weekSummary.weekStart, weekSummary.weekEnd)}
            {weekSummary.weekNumber !== null &&
              ` · minggu ${weekSummary.weekNumber} dari ${weekSummary.totalWeeks}`}
          </span>
        </div>

        {weekSummary.overdue.length > 0 && (
          <div
            className="planning-late-strip"
            data-attention="late"
            data-ringkasan-overdue
          >
            <div className="planning-subhead planning-subhead--late">
              <span>Terlambat · {weekSummary.overdue.length} tugas</span>
              <button
                type="button"
                className="planning-inline-link"
                onClick={onWeekly}
              >
                Lihat di Mingguan
              </button>
            </div>
            <TaskList
              tasks={weekSummary.overdue}
              plan={plan}
              today={today}
              busy={busy}
              onToggle={onToggleTask}
              onEdit={onEditTask}
              showMilestones
            />
          </div>
        )}

        <div className="planning-subhead planning-subhead--bordered">
          <span>
            Tenggat minggu ini · {weekSummary.doneCount}/
            {weekSummary.tasks.length} selesai
          </span>
        </div>
        <TaskList
          tasks={weekSummary.tasks}
          plan={plan}
          today={today}
          busy={busy}
          onToggle={onToggleTask}
          onEdit={onEditTask}
          showMilestones
          inOriginalWeek
          emptyMessage={
            allTasksDone
              ? "Semua tugas selesai. Periksa kriteria selesai di Susun."
              : plan.tasks.length === 0
                ? "Belum ada tugas. Tambahkan tugas di Susun untuk mulai."
                : "Tidak ada tugas dengan tenggat minggu ini."
          }
        />
        {weekSummary.tasks.length === 0 && weekSummary.upcoming.length > 0 && (
          <>
            <div className="planning-subhead planning-subhead--bordered">
              <span>Tugas berikutnya</span>
            </div>
            <TaskList
              tasks={weekSummary.upcoming}
              plan={plan}
              today={today}
              busy={busy}
              onToggle={onToggleTask}
              onEdit={onEditTask}
              showMilestones
            />
          </>
        )}
        <div className="planning-card-foot">
          <Button variant="sekunder" onClick={onWeekly}>
            Buka checklist mingguan
          </Button>
        </div>
      </section>

      <section
        className="planning-surface-card planning-attention-card"
        aria-labelledby="ringkasan-perhatian-title"
        data-ringkasan-attention
      >
        <div className="planning-card-head">
          <h2 id="ringkasan-perhatian-title" className="t-kartu">
            Perlu perhatian
          </h2>
        </div>

        <div className="planning-attn-group" data-attention-group="waiting">
          <h3>
            <span>Menunggu tugas lain</span>
            <span className="planning-attn-count">
              {attention.waiting.length}
            </span>
          </h3>
          {attention.waiting.length > 0 ? (
            <ul className="planning-attn-list">
              {attention.waiting.map(({ task, blockers }) => (
                <li key={task.id}>
                  <button
                    type="button"
                    className="planning-attn-item"
                    disabled={busy}
                    onClick={() => onEditTask(task, { focusField: "title" })}
                  >
                    <span className="planning-attn-text">
                      <span className="planning-attn-title">{task.title}</span>
                      <span className="planning-attn-sub is-amber">
                        Menunggu: {blockers.map((b) => b.title).join(", ")}
                      </span>
                    </span>
                    <ArrowRight
                      width={16}
                      height={16}
                      className="planning-attn-arrow"
                    />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="planning-attn-none">Tidak ada tugas yang tertahan.</p>
          )}
        </div>

        <div className="planning-attn-group" data-attention-group="unassigned">
          <h3>
            <span>Tanpa penanggung jawab</span>
            <span className="planning-attn-count">
              {attention.unassigned.length}
            </span>
          </h3>
          {attention.unassigned.length > 0 ? (
            <ul className="planning-attn-list">
              {attention.unassigned.map((task) => {
                const dueShort =
                  task.dueDate.slice(0, 4) === today.slice(0, 4)
                    ? formatShortDate(task.dueDate)
                    : formatDate(task.dueDate);
                return (
                  <li key={task.id}>
                    <button
                      type="button"
                      className="planning-attn-item"
                      disabled={busy}
                      onClick={() =>
                        onEditTask(task, { focusField: "assignee" })
                      }
                    >
                      <span className="planning-attn-text">
                        <span className="planning-attn-title">{task.title}</span>
                        <span className="planning-attn-sub">
                          Tenggat {dueShort} · ketuk untuk menambahkan
                        </span>
                      </span>
                      <ArrowRight
                        width={16}
                        height={16}
                        className="planning-attn-arrow"
                      />
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="planning-attn-none">
              Semua tugas sudah punya penanggung jawab.
            </p>
          )}
        </div>

        <div className="planning-attn-group" data-attention-group="review">
          <h3>
            <span>Menunggu pemeriksaan kriteria</span>
            <span className="planning-attn-count">
              {attention.reviewMilestones.length}
            </span>
          </h3>
          {attention.reviewMilestones.length > 0 ? (
            <ul className="planning-attn-list">
              {attention.reviewMilestones.map(({ milestone, index }) => (
                <li key={milestone.id}>
                  <button
                    type="button"
                    className="planning-attn-item"
                    onClick={() => onGoToMilestone(milestone.id)}
                  >
                    <span className="planning-attn-text">
                      <span className="planning-attn-title">
                        {String(index + 1).padStart(2, "0")} {milestone.name}
                      </span>
                      <span className="planning-attn-sub">
                        Semua tugas selesai. Periksa kriteria selesai di Susun.
                      </span>
                    </span>
                    <ArrowRight
                      width={16}
                      height={16}
                      className="planning-attn-arrow"
                    />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="planning-attn-none">
              Belum ada milestone yang semua tugasnya selesai.
            </p>
          )}
        </div>
      </section>

      <div className="planning-roadmap-col">
        <section
          className="planning-surface-card planning-roadmap"
          aria-labelledby="ringkasan-roadmap-title"
        >
          <div className="planning-card-head planning-card-head--roadmap">
            <div>
              <h2 id="ringkasan-roadmap-title" className="t-kartu">
                Roadmap milestone
              </h2>
              <p className="t-meta mt-0.5 text-muted">
                Milestone berjalan bersamaan. Ketuk baris untuk detail.
              </p>
            </div>
            <Button variant="teks" onClick={onTimeline}>
              Lihat timeline
            </Button>
          </div>
          <div className="planning-roadmap-card">
            <div className="planning-roadmap-refs" aria-hidden="true">
              {axis.todayInRange && (
                <span
                  className={`planning-roadmap-ref-pill is-today align-${todayAlign}${refClose ? " is-raised" : ""}`}
                  style={{ left: `${axis.todayPercent}%` }}
                  data-roadmap-ref="today"
                >
                  Hari ini
                </span>
              )}
              <span
                className={`planning-roadmap-ref-pill is-target align-${targetAlign}`}
                style={{ left: `${axis.targetPercent}%` }}
                data-roadmap-ref="target"
              >
                Target
              </span>
            </div>
            <div className="planning-months" aria-hidden="true">
              {axis.months.map((m) => (
                <span key={m.key} style={{ left: `${m.leftPercent}%` }}>
                  {m.label}
                </span>
              ))}
              {axis.todayInRange && (
                <span
                  className="planning-roadmap-tick is-today"
                  style={{ left: `${axis.todayPercent}%` }}
                />
              )}
              <span
                className="planning-roadmap-tick is-target"
                style={{ left: `${axis.targetPercent}%` }}
              />
            </div>
            <p className="sr-only">
              Sumbu bulan roadmap dari {axis.months[0]?.label} sampai{" "}
              {axis.months.at(-1)?.label}.{" "}
              {axis.todayInRange ? `Hari ini ${formatDate(today)}. ` : ""}
              Target {formatDate(plan.targetDate)}.
            </p>
            <ol className="planning-milestone-list">
              {plan.milestones.map((m, index) => {
                const p = milestoneProgress(plan, m.id);
                const statusLabel = milestoneStatus(plan, m);
                const bar = axis.barFor(m.startDate, m.endDate);
                return (
                  <li key={m.id}>
                    <button
                      type="button"
                      className="planning-milestone-row"
                      onClick={() => onSelectMilestone(m.id)}
                      aria-label={`${m.name}, ${formatDateRange(m.startDate, m.endDate)}, ${statusLabel}, ${p.done} dari ${p.total} tugas. Buka detail`}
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
                      <span className="planning-roadmap-track" aria-hidden="true">
                        {axis.months.map((mo) => (
                          <span
                            key={mo.key}
                            className="planning-roadmap-grid"
                            style={{ left: `${mo.leftPercent}%` }}
                          />
                        ))}
                        <span
                          className="planning-roadmap-range"
                          style={{
                            left: `${bar.leftPercent}%`,
                            width: `${bar.widthPercent}%`,
                          }}
                        >
                          <span style={{ width: `${p.percent}%` }} />
                        </span>
                        {axis.todayInRange && (
                          <span
                            className="planning-roadmap-line is-today"
                            style={{ left: `${axis.todayPercent}%` }}
                          />
                        )}
                        <span
                          className="planning-roadmap-line is-target"
                          style={{ left: `${axis.targetPercent}%` }}
                        />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        {plan.templateId === "wedding" && (
          <aside
            className="planning-info-note"
            aria-label="Tentang jadwal template"
            data-template-schedule-note
          >
            <p>
              <strong>Tentang jadwal template.</strong> Semua tanggal adalah
              usulan yang dihitung mundur dari {formatDate(plan.targetDate)},
              bukan janji temu. Konfirmasikan khitbah, administrasi KUA, tindak
              lanjut medis, dan vendor secara langsung.
            </p>
          </aside>
        )}
      </div>
    </div>
  );
}
