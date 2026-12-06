import { useState } from "react";
import {
  buildTaskChips,
  formatTaskDue,
  type PlanningData,
  type PlanningTask,
} from "@/lib/planning";
import { Clock, Plus, User } from "@/components/ui/icons";

export type TaskFocusField = "title" | "assignee";

export type TaskEditOptions = {
  focusField?: TaskFocusField;
};

type TaskRowProps = {
  task: PlanningTask;
  plan: PlanningData;
  today: string;
  busy: boolean;
  onToggle: (taskId: string, checked: boolean) => void;
  onEdit: (task: PlanningTask, options?: TaskEditOptions) => void;
  showMilestones?: boolean;
  inOriginalWeek?: boolean;
};

/**
 * Shared task row used across Ringkasan, Susun, Mingguan, and milestone detail.
 * Displays checkbox, title, due chip, fixed-order field chips (with interactive ghost
 * "+ Penanggung jawab" when empty), and truncated Hasil/Catatan reachable by hover,
 * inline tap/keyboard expansion, and the task form.
 */
export function TaskRow({
  task,
  plan,
  today,
  busy,
  onToggle,
  onEdit,
  showMilestones = false,
  inOriginalWeek = false,
}: TaskRowProps) {
  const [outputExpanded, setOutputExpanded] = useState(false);
  const [notesExpanded, setNotesExpanded] = useState(false);
  const isDone = task.status === "done";
  const due = formatTaskDue(task, today);
  const chips = buildTaskChips(plan, task, { showMilestones });
  const expectedOutput = task.expectedOutput?.trim() ?? "";
  const notes = task.notes?.trim() ?? "";

  return (
    <li
      className={`planning-task-row${due.isLate ? " is-late" : ""}${isDone ? " is-done" : ""}`}
      data-task-row
      data-task-id={task.id}
      data-attention={due.isLate ? "late" : undefined}
    >
      <label className="planning-task-check">
        <input
          type="checkbox"
          className="planning-cb"
          aria-label={`Selesaikan ${task.title}`}
          checked={isDone}
          disabled={busy}
          onChange={(e) => onToggle(task.id, e.target.checked)}
        />
      </label>
      <div className="planning-task-main">
        <div className="planning-task-l1">
          <button
            type="button"
            className="planning-task-title-btn"
            aria-label={`Ubah tugas: ${task.title}`}
            disabled={busy}
            onClick={() => onEdit(task, { focusField: "title" })}
          >
            <span className="planning-task-title-text">{task.title}</span>
          </button>
          <time
            dateTime={task.dueDate}
            className={`planning-due-chip${due.isLate ? " is-late" : ""}${due.isToday ? " is-today" : ""}`}
            data-task-due
          >
            {due.text}
          </time>
        </div>
        <div className="planning-chips" data-task-chips>
          {chips.map((chip, index) => {
            if (chip.kind === "assignee") {
              return (
                <button
                  key="assignee"
                  type="button"
                  className="planning-chip-hit"
                  disabled={busy}
                  data-chip="assignee"
                  data-chip-empty={chip.isEmpty ? "true" : "false"}
                  aria-label={
                    chip.isEmpty
                      ? `Tambah penanggung jawab untuk ${task.title}`
                      : `Penanggung jawab: ${chip.label}. Ubah`
                  }
                  onClick={() => onEdit(task, { focusField: "assignee" })}
                >
                  <span
                    className={`planning-chip ${chip.isEmpty ? "planning-chip-ghost" : "planning-chip-owner"}`}
                  >
                    {chip.isEmpty ? (
                      <Plus
                        width={13}
                        height={13}
                        className="planning-chip-icon"
                      />
                    ) : (
                      <User
                        width={13}
                        height={13}
                        className="planning-chip-icon"
                      />
                    )}
                    <span>{chip.label}</span>
                  </span>
                </button>
              );
            }
            if (chip.kind === "priority") {
              return (
                <span
                  key="priority"
                  data-chip="priority"
                  className={`planning-chip ${chip.value === "P0" ? "planning-chip-utama" : "planning-chip-normal"}`}
                >
                  <span>{chip.label}</span>
                </span>
              );
            }
            if (chip.kind === "status") {
              return (
                <span
                  key="status"
                  data-chip="status"
                  className={`planning-chip ${
                    chip.value === "in_progress"
                      ? "planning-chip-doing"
                      : chip.value === "done"
                        ? "planning-chip-done"
                        : ""
                  }`}
                >
                  <span>{chip.label}</span>
                </span>
              );
            }
            if (chip.kind === "waiting") {
              return (
                <span
                  key="waiting"
                  data-chip="waiting"
                  className="planning-chip planning-chip-wait"
                  title={`Menunggu: ${chip.allTitles.join(", ")}`}
                >
                  <Clock
                    width={13}
                    height={13}
                    className="planning-chip-icon"
                  />
                  <span>Menunggu: {chip.firstTitle}</span>
                  {chip.extraCount > 0 && <strong>+{chip.extraCount}</strong>}
                </span>
              );
            }
            return (
              <span
                key={`ms-${chip.milestoneId}-${index}`}
                data-chip="milestone"
                className="planning-chip planning-chip-ms"
              >
                <span className="planning-chip-ms-num">{chip.number}</span>
                <span>{chip.label}</span>
              </span>
            );
          })}
          {inOriginalWeek && due.isLate && (
            <span className="planning-also-late">juga di Terlambat</span>
          )}
        </div>
        {expectedOutput && (
          <button
            type="button"
            className={`planning-task-out-btn${outputExpanded ? " is-expanded" : ""}`}
            data-task-output
            aria-expanded={outputExpanded}
            aria-label={
              outputExpanded
                ? `Ringkas hasil untuk ${task.title}`
                : `Lihat hasil lengkap untuk ${task.title}`
            }
            title={expectedOutput}
            onClick={() => setOutputExpanded((v) => !v)}
          >
            Hasil: {expectedOutput}
          </button>
        )}
        {notes && (
          <button
            type="button"
            className={`planning-task-out-btn${notesExpanded ? " is-expanded" : ""}`}
            data-task-notes
            aria-expanded={notesExpanded}
            aria-label={
              notesExpanded
                ? `Ringkas catatan untuk ${task.title}`
                : `Lihat catatan lengkap untuk ${task.title}`
            }
            title={notes}
            onClick={() => setNotesExpanded((v) => !v)}
          >
            Catatan: {notes}
          </button>
        )}
      </div>
    </li>
  );
}

type TaskListProps = {
  tasks: PlanningTask[];
  plan: PlanningData;
  today: string;
  busy: boolean;
  onToggle: (taskId: string, checked: boolean) => void;
  onEdit: (task: PlanningTask, options?: TaskEditOptions) => void;
  showMilestones?: boolean;
  inOriginalWeek?: boolean;
  emptyMessage?: string;
};

export function TaskList({
  tasks,
  plan,
  today,
  busy,
  onToggle,
  onEdit,
  showMilestones = false,
  inOriginalWeek = false,
  emptyMessage = "Tidak ada tugas.",
}: TaskListProps) {
  if (!tasks.length) {
    return <p className="planning-empty-inline">{emptyMessage}</p>;
  }
  return (
    <ul className="planning-task-list">
      {tasks.map((task) => (
        <TaskRow
          key={task.id}
          task={task}
          plan={plan}
          today={today}
          busy={busy}
          onToggle={onToggle}
          onEdit={onEdit}
          showMilestones={showMilestones}
          inOriginalWeek={inOriginalWeek}
        />
      ))}
    </ul>
  );
}
