import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { createId } from "@/lib/id";
import {
  extractAssigneeNames,
  mergeEditedTask,
  rebaseTaskDraft,
  removeTask,
  resolveDeleteFailureMessage,
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  taskLateDays,
  todayDate,
  validatePlanning,
  type PlanningData,
  type PlanningTask,
  type Priority,
  type TaskStatus,
} from "@/lib/planning";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { Check } from "@/components/ui/icons";
import { DependencyPicker } from "./DependencyPicker";
import { PlanningDateField } from "./PlanningDateField";
import { CONTROL, PlanningField } from "./PlanningFields";
import type { SavePlanning } from "./PlanningEditor";
import type { TaskFocusField } from "./TaskRow";

export type EditingTaskSession = {
  task: PlanningTask;
  focusField: TaskFocusField;
  seq: number;
};

const STATUS_OPTIONS: TaskStatus[] = ["todo", "in_progress", "done"];
const PRIORITY_OPTIONS: Priority[] = ["P0", "P1"];

type Props = {
  plan: PlanningData;
  today?: string;
  session: EditingTaskSession | null;
  busy: boolean;
  onSave: SavePlanning;
  onClose: () => void;
};

/**
 * Shared task create/edit sheet owned by PlanningView so every view
 * (Ringkasan, Susun, Mingguan, milestone detail) can open the task form
 * and focus a specific field (such as Penanggung jawab from the ghost chip).
 */
export function PlanningTaskSheet({
  plan,
  today = todayDate(),
  session,
  busy,
  onSave,
  onClose,
}: Props) {
  if (!session) return null;
  return (
    <PlanningTaskSheetInner
      key={session.seq}
      plan={plan}
      today={today}
      initialTask={session.task}
      focusField={session.focusField}
      busy={busy}
      onSave={onSave}
      onClose={onClose}
    />
  );
}

function PlanningTaskSheetInner({
  plan,
  today,
  initialTask,
  focusField,
  busy,
  onSave,
  onClose,
}: {
  plan: PlanningData;
  today: string;
  initialTask: PlanningTask;
  focusField: TaskFocusField;
  busy: boolean;
  onSave: SavePlanning;
  onClose: () => void;
}) {
  const baseId = useId();
  const [baseTask, setBaseTask] = useState<PlanningTask>(() => initialTask);
  const [existedAtOpen] = useState(() =>
    plan.tasks.some((t) => t.id === initialTask.id),
  );
  const [draft, setDraft] = useState<PlanningTask>(() => initialTask);
  const [error, setError] = useState("");
  const [hasConflict, setHasConflict] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const assigneeRef = useRef<HTMLInputElement>(null);

  const existing = plan.tasks.some((t) => t.id === draft.id);
  const isDeletedRemotely = existedAtOpen && !existing;

  const existingAssignees = useMemo(() => extractAssigneeNames(plan), [plan]);

  const lateDays = useMemo(
    () => (existedAtOpen ? taskLateDays(draft, today) : 0),
    [draft, existedAtOpen, today],
  );

  const subtitle = useMemo(() => {
    const linked = plan.milestones
      .map((m, i) => ({
        id: m.id,
        label: `${String(i + 1).padStart(2, "0")} ${m.name}`,
      }))
      .filter((m) => draft.milestoneIds.includes(m.id))
      .map((m) => m.label);
    if (!linked.length) return "Belum terhubung ke milestone";
    return existedAtOpen ? linked.join(", ") : `Di ${linked.join(", ")}`;
  }, [draft.milestoneIds, existedAtOpen, plan.milestones]);

  useEffect(() => {
    if (focusField !== "assignee") return;
    const input = assigneeRef.current;
    if (!input) return;
    input.focus();
    input.scrollIntoView({ block: "nearest" });
  }, [focusField]);

  function taskField(patch: Partial<PlanningTask>) {
    setDraft((prev) => ({ ...prev, ...patch }));
  }

  const handleChangeDependencies = useCallback((dependencies: string[]) => {
    setDraft((prev) => ({ ...prev, dependencies }));
  }, []);

  function toggleMilestone(milestoneId: string) {
    setDraft((prev) => {
      const selected = prev.milestoneIds.includes(milestoneId);
      const nextIds = selected
        ? prev.milestoneIds.filter((id) => id !== milestoneId)
        : [...prev.milestoneIds, milestoneId];
      return { ...prev, milestoneIds: nextIds };
    });
  }

  function changeTaskDates(field: "startDate" | "dueDate", value: string) {
    setDraft((prev) => {
      const next = { ...prev, [field]: value };
      if (field === "startDate" && !value) delete next.startDate;
      // Remember edits within the active scenario when the user switches away and back.
      if (plan.scenarioId && next.scenarioDates) {
        next.scenarioDates = {
          ...next.scenarioDates,
          [plan.scenarioId]: { startDate: next.startDate, dueDate: next.dueDate },
        };
      }
      return next;
    });
  }

  function reloadLatestTask() {
    const latest = plan.tasks.find((t) => t.id === draft.id);
    if (!latest) {
      setHasConflict(false);
      setError(
        "Tugas ini sudah dihapus di tempat lain. Kamu bisa menyimpannya sebagai tugas baru atau menutup dialog.",
      );
      return;
    }
    const rebased = rebaseTaskDraft(latest, baseTask, draft);
    setBaseTask(latest);
    setDraft(rebased);
    setError("");
    setHasConflict(false);
  }

  async function saveAsNewTask() {
    const freshTask: PlanningTask = {
      ...draft,
      id: createId(),
    };
    delete freshTask.completedAt;
    const merged = mergeEditedTask(plan, freshTask, freshTask, false);
    if (!merged.ok) {
      setError(merged.message);
      return;
    }
    const validation = validatePlanning(merged.plan);
    if (validation) {
      setError(validation);
      return;
    }
    const result = await onSave(merged.plan);
    if (result.ok) {
      onClose();
    } else {
      setError(result.message);
    }
  }

  async function save() {
    const merged = mergeEditedTask(plan, baseTask, draft, existedAtOpen);
    if (!merged.ok) {
      setError(merged.message);
      setHasConflict(merged.kind === "conflict");
      return;
    }
    setHasConflict(false);
    const validation = validatePlanning(merged.plan);
    if (validation) {
      setError(validation);
      return;
    }
    const result = await onSave(merged.plan);
    if (result.ok) {
      onClose();
    } else {
      setError(result.message);
    }
  }

  async function deleteEdited() {
    const next = removeTask(plan, draft.id);
    const result = await onSave(next);
    if (result.ok) {
      onClose();
    } else {
      setError(resolveDeleteFailureMessage(result));
    }
  }

  const milestoneLabelId = `${baseId}-ms-label`;
  const statusLabelId = `${baseId}-status-label`;
  const priorityLabelId = `${baseId}-priority-label`;
  const notesLegendId = `${baseId}-notes-legend`;

  return (
    <Sheet
      isOpen
      onClose={() => {
        if (!busy) onClose();
      }}
      title={existedAtOpen ? "Ubah tugas" : "Tambah tugas"}
      subtitle={subtitle}
      size="xl"
      footer={
        <>
          {isDeletedRemotely ? (
            <>
              <p role="alert" className="t-body mb-3 text-danger-ink">
                {error ||
                  "Tugas ini sudah dihapus di tempat lain. Kamu bisa menyimpannya sebagai tugas baru atau menutup dialog."}
              </p>
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  variant="sekunder"
                  disabled={busy}
                  onClick={() => {
                    if (!busy) onClose();
                  }}
                >
                  Tutup
                </Button>
                <Button disabled={busy} onClick={() => void saveAsNewTask()}>
                  {busy ? "Menyimpan…" : "Simpan sebagai tugas baru"}
                </Button>
              </div>
            </>
          ) : (
            <>
              {error && (
                <div
                  role="alert"
                  className="mb-3 flex flex-wrap items-center gap-2"
                >
                  <p className="t-body flex-1 text-danger-ink">{error}</p>
                  {hasConflict && existing && (
                    <Button
                      variant="sekunder"
                      disabled={busy}
                      onClick={reloadLatestTask}
                    >
                      Muat data terbaru
                    </Button>
                  )}
                </div>
              )}
              {deleting ? (
                <div>
                  <p className="t-body mb-3">
                    Hapus tugas ini dan lepaskan referensi dependensinya?
                  </p>
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="sekunder"
                      disabled={busy}
                      onClick={() => setDeleting(false)}
                    >
                      Kembali
                    </Button>
                    <Button
                      variant="bahaya"
                      disabled={busy}
                      onClick={() => void deleteEdited()}
                    >
                      Konfirmasi hapus
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-end gap-2">
                  {existing && (
                    <Button
                      variant="teks-bahaya"
                      className="mr-auto"
                      disabled={busy}
                      onClick={() => setDeleting(true)}
                    >
                      Hapus
                    </Button>
                  )}
                  <Button
                    variant="sekunder"
                    onClick={() => {
                      if (!busy) onClose();
                    }}
                    disabled={busy}
                  >
                    Batal
                  </Button>
                  <Button disabled={busy} onClick={() => void save()}>
                    {busy ? "Menyimpan…" : "Simpan"}
                  </Button>
                </div>
              )}
            </>
          )}
        </>
      }
    >
      <div className="planning-form-cols" data-task-form>
        <div className="planning-form-col">
          <fieldset className="planning-form-group" data-form-group="tugas">
            <legend>Tugas</legend>
            <PlanningField label="Judul tugas">
              <input
                className={CONTROL}
                value={draft.title}
                disabled={busy}
                onChange={(e) => taskField({ title: e.target.value })}
              />
            </PlanningField>

            <div className="planning-field-stack">
              <span id={milestoneLabelId} className="t-label text-ink">
                Milestone
              </span>
              <div
                className="planning-pick-chips"
                role="group"
                aria-labelledby={milestoneLabelId}
                data-milestone-chips
              >
                {plan.milestones.map((m, index) => {
                  const active = draft.milestoneIds.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      className="planning-pick-chip"
                      aria-pressed={active}
                      disabled={busy}
                      data-milestone-chip={m.id}
                      onClick={() => toggleMilestone(m.id)}
                    >
                      {active && (
                        <Check
                          width={14}
                          height={14}
                          className="planning-pick-tick"
                        />
                      )}
                      <span className="planning-pick-num">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <span>{m.name}</span>
                    </button>
                  );
                })}
              </div>
              <span className="t-desk text-muted">
                Satu tugas bisa masuk beberapa milestone; progres keseluruhan
                tetap menghitungnya sekali.
                {draft.milestoneIds.length === 0 && (
                  <span className="ml-1 font-semibold text-amber-ink">
                    Pilih minimal satu milestone.
                  </span>
                )}
              </span>
            </div>

            <div className="planning-field-stack">
              <span id={statusLabelId} className="t-label text-ink">
                Status
              </span>
              <div
                className="planning-seg"
                role="group"
                aria-labelledby={statusLabelId}
                data-status-group
              >
                {STATUS_OPTIONS.map((value) => {
                  const active = draft.status === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={active}
                      disabled={busy}
                      data-status-option={value}
                      onClick={() => taskField({ status: value })}
                    >
                      {active && (
                        <Check
                          width={14}
                          height={14}
                          className="planning-seg-tick"
                        />
                      )}
                      {TASK_STATUS_LABELS[value]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="planning-field-stack">
              <span id={priorityLabelId} className="t-label text-ink">
                Prioritas
              </span>
              <div
                className="planning-seg"
                role="group"
                aria-labelledby={priorityLabelId}
                data-priority-group
              >
                {PRIORITY_OPTIONS.map((value) => {
                  const active = draft.priority === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={active}
                      disabled={busy}
                      data-priority-option={value}
                      onClick={() => taskField({ priority: value })}
                    >
                      {active && (
                        <Check
                          width={14}
                          height={14}
                          className="planning-seg-tick"
                        />
                      )}
                      {TASK_PRIORITY_LABELS[value]}
                    </button>
                  );
                })}
              </div>
            </div>
          </fieldset>

          <fieldset className="planning-form-group" data-form-group="jadwal">
            <legend>Jadwal</legend>
            <div className="planning-form-two">
              <PlanningDateField
                label="Mulai"
                value={draft.startDate || ""}
                allowEmpty
                compact
                hint="Opsional"
                onChange={(date) => changeTaskDates("startDate", date)}
              />
              <PlanningDateField
                label="Tenggat"
                value={draft.dueDate}
                required
                compact
                hint={
                  lateDays > 0 ? (
                    <span className="font-semibold text-amber-ink">
                      Terlambat {lateDays} hari
                    </span>
                  ) : !existedAtOpen ? (
                    "Awalnya akhir milestone"
                  ) : undefined
                }
                onChange={(date) => changeTaskDates("dueDate", date)}
              />
            </div>
          </fieldset>

          <fieldset
            className="planning-form-group"
            data-form-group="tanggung-jawab"
          >
            <legend>Tanggung jawab</legend>
            <div className="planning-field-stack">
              <PlanningField label="Penanggung jawab">
                <input
                  ref={assigneeRef}
                  className={CONTROL}
                  value={draft.assignee || ""}
                  disabled={busy}
                  placeholder="Nama orang, atau “Berdua”"
                  onChange={(e) => taskField({ assignee: e.target.value })}
                />
              </PlanningField>
              {existingAssignees.length > 0 && (
                <div
                  className="planning-pick-chips"
                  role="group"
                  aria-label="Saran nama yang sudah ada"
                  data-assignee-quick-picks
                >
                  {existingAssignees.map((name) => {
                    const active = (draft.assignee?.trim() ?? "") === name;
                    return (
                      <button
                        key={name}
                        type="button"
                        className="planning-pick-chip"
                        aria-pressed={active}
                        disabled={busy}
                        onClick={() =>
                          taskField({ assignee: active ? "" : name })
                        }
                      >
                        {active && (
                          <Check
                            width={14}
                            height={14}
                            className="planning-pick-tick"
                          />
                        )}
                        <span>{name}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            <PlanningField label="Hasil yang diharapkan">
              <textarea
                className={CONTROL}
                rows={2}
                value={draft.expectedOutput || ""}
                disabled={busy}
                onChange={(e) => taskField({ expectedOutput: e.target.value })}
              />
            </PlanningField>
          </fieldset>
        </div>

        <div className="planning-form-col">
          <fieldset
            className="planning-form-group"
            data-form-group="menunggu-tugas-lain"
          >
            <legend>Menunggu tugas lain</legend>
            <DependencyPicker
              plan={plan}
              draft={draft}
              today={today}
              disabled={busy}
              onChangeDependencies={handleChangeDependencies}
            />
          </fieldset>

          <fieldset className="planning-form-group" data-form-group="catatan">
            <legend id={notesLegendId}>Catatan</legend>
            <textarea
              className={CONTROL}
              rows={3}
              aria-labelledby={notesLegendId}
              value={draft.notes || ""}
              disabled={busy}
              placeholder="Hal yang perlu diingat, nomor kontak, atau keputusan"
              onChange={(e) => taskField({ notes: e.target.value })}
            />
          </fieldset>
        </div>
      </div>
    </Sheet>
  );
}
