import { useEffect, useRef, useState } from "react";
import { createId } from "@/lib/id";
import {
  mergeEditedTask,
  rebaseTaskDraft,
  removeTask,
  validatePlanning,
  type PlanningData,
  type PlanningTask,
} from "@/lib/planning";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { ChevronDown } from "@/components/ui/icons";
import { PlanningDateField } from "./PlanningDateField";
import { CONTROL, PlanningField, PlanningSelect } from "./PlanningFields";
import type { SavePlanning } from "./PlanningEditor";
import type { TaskFocusField } from "./TaskRow";

export type EditingTaskSession = {
  task: PlanningTask;
  focusField: TaskFocusField;
  seq: number;
};

type Props = {
  plan: PlanningData;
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
  initialTask,
  focusField,
  busy,
  onSave,
  onClose,
}: {
  plan: PlanningData;
  initialTask: PlanningTask;
  focusField: TaskFocusField;
  busy: boolean;
  onSave: SavePlanning;
  onClose: () => void;
}) {
  const [baseTask, setBaseTask] = useState<PlanningTask>(() => initialTask);
  const [existedAtOpen] = useState(() =>
    plan.tasks.some((t) => t.id === initialTask.id),
  );
  const [draft, setDraft] = useState<PlanningTask>(() => initialTask);
  const [error, setError] = useState("");
  const [hasConflict, setHasConflict] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [extraOpen, setExtraOpen] = useState(focusField === "assignee");
  const assigneeRef = useRef<HTMLInputElement>(null);

  const existing = plan.tasks.some((t) => t.id === draft.id);
  const isDeletedRemotely = existedAtOpen && !existing;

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
    if (await onSave(merged.plan)) {
      onClose();
    } else {
      setError("Perubahan belum tersimpan. Periksa koneksi dan coba lagi.");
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
    if (await onSave(merged.plan)) {
      onClose();
    } else {
      setError("Perubahan belum tersimpan. Periksa koneksi dan coba lagi.");
    }
  }

  async function deleteEdited() {
    const next = removeTask(plan, draft.id);
    if (await onSave(next)) onClose();
    else setError("Penghapusan belum tersimpan. Coba lagi.");
  }

  return (
    <Sheet
      isOpen
      onClose={() => {
        if (!busy) onClose();
      }}
      title={existedAtOpen ? "Ubah tugas" : "Tambah tugas"}
      isWide
      footer={
        <>
          {isDeletedRemotely ? (
            <>
              <p role="alert" className="t-body mb-3 text-danger">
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
                  <p className="t-body flex-1 text-danger">{error}</p>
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
                <div className="flex justify-end gap-2">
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
      <PlanningField label="Judul tugas">
        <input
          className={CONTROL}
          value={draft.title}
          onChange={(e) => taskField({ title: e.target.value })}
        />
      </PlanningField>
      <details
        className="planning-disclosure"
        open={!draft.milestoneIds.length || undefined}
      >
        <summary>
          <span>
            Milestone:{" "}
            {plan.milestones
              .filter((m) => draft.milestoneIds.includes(m.id))
              .map((m) => m.name)
              .join(", ") || "Pilih milestone"}
          </span>
          <ChevronDown width={16} height={16} />
        </summary>
        <div className="grid gap-x-4 sm:grid-cols-2">
          {plan.milestones.map((m) => (
            <label
              key={m.id}
              className="t-body flex min-h-11 items-center gap-3"
            >
              <input
                type="checkbox"
                className="size-5 accent-green"
                checked={draft.milestoneIds.includes(m.id)}
                onChange={(e) =>
                  taskField({
                    milestoneIds: e.target.checked
                      ? [...draft.milestoneIds, m.id]
                      : draft.milestoneIds.filter((id) => id !== m.id),
                  })
                }
              />
              {m.name}
            </label>
          ))}
        </div>
      </details>
      <PlanningDateField
        label="Tenggat"
        value={draft.dueDate}
        onChange={(date) => changeTaskDates("dueDate", date)}
      />
      <details
        className="planning-disclosure planning-extra-fields"
        open={extraOpen}
        onToggle={(e) => setExtraOpen(e.currentTarget.open)}
      >
        <summary>
          Detail tambahan <ChevronDown width={16} height={16} />
        </summary>
        <div className="mt-3 grid gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <PlanningField label="Prioritas">
              <PlanningSelect
                value={draft.priority}
                onChange={(e) =>
                  taskField({
                    priority: e.target.value as PlanningTask["priority"],
                  })
                }
              >
                <option value="P0">Utama</option>
                <option value="P1">Normal</option>
              </PlanningSelect>
            </PlanningField>
            <PlanningField label="Status">
              <PlanningSelect
                value={draft.status}
                onChange={(e) =>
                  taskField({
                    status: e.target.value as PlanningTask["status"],
                  })
                }
              >
                <option value="todo">Belum dimulai</option>
                <option value="in_progress">Berjalan</option>
                <option value="done">Selesai</option>
              </PlanningSelect>
            </PlanningField>
          </div>
          <PlanningDateField
            label="Mulai (opsional)"
            value={draft.startDate || ""}
            allowEmpty
            onChange={(date) => changeTaskDates("startDate", date)}
          />
          <PlanningField label="Penanggung jawab">
            <input
              ref={assigneeRef}
              className={CONTROL}
              value={draft.assignee || ""}
              onChange={(e) => taskField({ assignee: e.target.value })}
            />
          </PlanningField>
          <PlanningField label="Hasil yang diharapkan">
            <textarea
              className={CONTROL}
              rows={2}
              value={draft.expectedOutput || ""}
              onChange={(e) => taskField({ expectedOutput: e.target.value })}
            />
          </PlanningField>
          <PlanningField label="Catatan">
            <textarea
              className={CONTROL}
              rows={2}
              value={draft.notes || ""}
              onChange={(e) => taskField({ notes: e.target.value })}
            />
          </PlanningField>
          <details className="planning-disclosure">
            <summary>
              Menunggu tugas lain ({draft.dependencies.length})
              <ChevronDown width={16} height={16} />
            </summary>
            <p className="t-body-sm mb-2 text-muted">
              Pilih tugas yang perlu selesai lebih dahulu.
            </p>
            <div className="max-h-56 overflow-y-auto rounded-lg border border-line p-3">
              {plan.tasks
                .filter((t) => t.id !== draft.id)
                .map((t) => (
                  <label
                    key={t.id}
                    className="t-body-sm flex min-h-11 items-center gap-3 py-1"
                  >
                    <input
                      type="checkbox"
                      className="size-5 shrink-0 accent-green"
                      checked={draft.dependencies.includes(t.id)}
                      onChange={(e) =>
                        taskField({
                          dependencies: e.target.checked
                            ? [...draft.dependencies, t.id]
                            : draft.dependencies.filter((id) => id !== t.id),
                        })
                      }
                    />
                    {t.title}
                  </label>
                ))}
              {plan.tasks.length <= 1 && (
                <p className="t-meta p-2 text-muted">Belum ada tugas lain.</p>
              )}
            </div>
          </details>
        </div>
      </details>
    </Sheet>
  );
}
