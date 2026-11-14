import { useState } from "react";
import { createId } from "@/lib/id";
import {
  blockedBy,
  formatDate,
  milestoneProgress,
  milestoneStatus,
  removeMilestone,
  removeTask,
  setTaskStatus,
  validatePlanning,
  type PlanningData,
  type PlanningMilestone,
  type PlanningTask,
} from "@/lib/planning";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { ChevronDown, Pencil, Plus } from "@/components/ui/icons";
import {
  CONTROL,
  PlanningField,
  PlanningSelect,
  ProgressBar,
} from "./PlanningFields";

export type SavePlanning = (plan: PlanningData) => Promise<boolean>;
type Editing =
  | { kind: "milestone"; value: PlanningMilestone }
  | { kind: "task"; value: PlanningTask }
  | null;

export function PlanningEditor({
  plan,
  onSave,
  busy,
}: {
  plan: PlanningData;
  onSave: SavePlanning;
  busy: boolean;
}) {
  const [editing, setEditing] = useState<Editing>(null);
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const open = (next: Editing) => {
    setEditing(next);
    setError("");
    setDeleting(false);
  };
  const close = () => {
    if (!busy) setEditing(null);
  };
  async function save() {
    if (!editing) return;
    let next: PlanningData;
    if (editing.kind === "milestone") {
      const value = {
        ...editing.value,
        name: editing.value.name.trim(),
        definitionOfDone: editing.value.definitionOfDone
          .map((d) => d.trim())
          .filter(Boolean),
      };
      const original = plan.milestones.find((m) => m.id === value.id);
      if (
        original &&
        original.definitionOfDone.join("\n") !==
          value.definitionOfDone.join("\n")
      )
        value.manuallyApproved = false;
      next = {
        ...plan,
        milestones: plan.milestones.some((m) => m.id === value.id)
          ? plan.milestones.map((m) => (m.id === value.id ? value : m))
          : [...plan.milestones, value],
      };
    } else {
      const value = { ...editing.value, title: editing.value.title.trim() };
      const withStatus = setTaskStatus(
        { ...plan, tasks: [value] },
        value.id,
        value.status,
      ).tasks[0];
      next = {
        ...plan,
        tasks: plan.tasks.some((t) => t.id === value.id)
          ? plan.tasks.map((t) => (t.id === value.id ? withStatus : t))
          : [...plan.tasks, withStatus],
      };
    }
    const validation = validatePlanning(next);
    if (validation) {
      setError(validation);
      return;
    }
    if (await onSave(next)) setEditing(null);
    else setError("Perubahan belum tersimpan. Periksa koneksi dan coba lagi.");
  }
  function milestoneField(patch: Partial<PlanningMilestone>) {
    if (editing?.kind === "milestone")
      setEditing({ ...editing, value: { ...editing.value, ...patch } });
  }
  function taskField(patch: Partial<PlanningTask>) {
    if (editing?.kind === "task")
      setEditing({ ...editing, value: { ...editing.value, ...patch } });
  }
  function changeTaskDates(field: "startDate" | "dueDate", value: string) {
    if (editing?.kind !== "task") return;
    const next = { ...editing.value, [field]: value };
    if (field === "startDate" && !value) delete next.startDate;
    // Remember edits within the active scenario when the user switches away and back.
    if (plan.scenarioId && next.scenarioDates)
      next.scenarioDates = {
        ...next.scenarioDates,
        [plan.scenarioId]: { startDate: next.startDate, dueDate: next.dueDate },
      };
    setEditing({ ...editing, value: next });
  }
  const existing =
    editing &&
    (editing.kind === "milestone" ? plan.milestones : plan.tasks).some(
      (v) => v.id === editing.value.id,
    );
  async function deleteEdited() {
    if (!editing) return;
    const next =
      editing.kind === "milestone"
        ? removeMilestone(plan, editing.value.id)
        : removeTask(plan, editing.value.id);
    if (await onSave(next)) setEditing(null);
    else setError("Penghapusan belum tersimpan. Coba lagi.");
  }
  return (
    <>
      <div className="planning-section-heading flex-wrap">
        <div>
          <h2>Milestone & tugas</h2>
          <p>Buka milestone untuk mengelola tugas dan kriteria selesainya.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="sekunder"
            onClick={() =>
              open({
                kind: "milestone",
                value: {
                  id: createId(),
                  name: "",
                  startDate: plan.targetDate,
                  endDate: plan.targetDate,
                  definitionOfDone: [],
                },
              })
            }
          >
            <Plus width={16} height={16} /> Tambah milestone
          </Button>
          <Button
            disabled={!plan.milestones.length}
            onClick={() =>
              open({
                kind: "task",
                value: {
                  id: createId(),
                  title: "",
                  milestoneIds: [plan.milestones[0].id],
                  priority: "P1",
                  status: "todo",
                  dueDate: plan.targetDate,
                  dependencies: [],
                },
              })
            }
          >
            <Plus width={16} height={16} /> Tambah tugas
          </Button>
        </div>
      </div>
      {!plan.milestones.length && (
        <div className="planning-empty">
          <h3>Mulai dari milestone pertama</h3>
          <p>
            Gunakan Tambah milestone untuk menentukan hasil dan rentang
            waktunya, lalu tambahkan tugas.
          </p>
        </div>
      )}
      <div className="planning-editor-list">
        {plan.milestones.map((m, index) => {
          const p = milestoneProgress(plan, m.id);
          return (
            <details
              key={m.id}
              className="planning-editor-milestone"
              open={index === 0 || undefined}
            >
              <summary className="planning-editor-summary">
                <span className="planning-index">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div>
                  <h3>{m.name}</h3>
                  <p>
                    {formatDate(m.startDate)} sampai {formatDate(m.endDate)}
                  </p>
                </div>
                <span>
                  {p.done}/{p.total} tugas
                </span>
                <ChevronDown
                  width={18}
                  height={18}
                  className="shrink-0 text-muted"
                />
              </summary>
              <div className="planning-editor-body">
                {m.description && (
                  <p className="planning-editor-description">{m.description}</p>
                )}
                <div className="planning-editor-tools">
                  <Button
                    variant="sekunder"
                    onClick={() => open({ kind: "milestone", value: m })}
                  >
                    <Pencil width={16} height={16} />
                    Ubah milestone
                  </Button>
                  <span className="t-meta text-muted">
                    {p.percent}% selesai · {milestoneStatus(plan, m)}
                  </span>
                </div>
                <ProgressBar percent={p.percent} />
                <div className="planning-dod-panel">
                  <h4>Kriteria selesai (DoD)</h4>
                  <ul>
                    {m.definitionOfDone.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                  {!m.definitionOfDone.length && (
                    <p className="t-body-sm text-muted">
                      Tambahkan kriteria selesai melalui Ubah milestone.
                    </p>
                  )}
                  <label>
                    <input
                      type="checkbox"
                      className="size-5 shrink-0 accent-green"
                      checked={m.manuallyApproved === true}
                      disabled={busy}
                      onChange={(e) =>
                        void onSave({
                          ...plan,
                          milestones: plan.milestones.map((v) =>
                            v.id === m.id
                              ? { ...v, manuallyApproved: e.target.checked }
                              : v,
                          ),
                        })
                      }
                    />
                    Saya sudah memeriksa kriteria selesai
                  </label>
                </div>
                <ul>
                  {plan.tasks
                    .filter((t) => t.milestoneIds.includes(m.id))
                    .map((t) => (
                      <li key={t.id} className="planning-editor-task">
                        <button
                          onClick={() => open({ kind: "task", value: t })}
                        >
                          <span>
                            <span
                              className={`planning-editor-task-title ${t.status === "done" ? "text-muted line-through" : ""}`}
                            >
                              {t.title}
                            </span>
                            <span className="planning-editor-task-meta">
                              {formatDate(t.dueDate)} ·{" "}
                              {t.assignee || "PIC belum ditentukan"} ·{" "}
                              {t.priority} ·{" "}
                              {t.status === "done"
                                ? "Selesai"
                                : t.status === "in_progress"
                                  ? "Berjalan"
                                  : "Belum dimulai"}
                              {blockedBy(plan, t).length > 0 &&
                                " · Menunggu dependensi"}
                            </span>
                          </span>
                          <Pencil
                            width={16}
                            height={16}
                            className="shrink-0 text-muted"
                          />
                        </button>
                      </li>
                    ))}
                </ul>
                {!plan.tasks.some((t) => t.milestoneIds.includes(m.id)) && (
                  <p className="planning-empty-inline">
                    Belum ada tugas di milestone ini. Gunakan Tambah tugas untuk
                    menambahkannya.
                  </p>
                )}
              </div>
            </details>
          );
        })}
      </div>
      <Sheet
        isOpen={editing !== null}
        onClose={close}
        title={
          editing?.kind === "milestone"
            ? existing
              ? "Ubah milestone"
              : "Tambah milestone"
            : existing
              ? "Ubah tugas"
              : "Tambah tugas"
        }
        isWide
        footer={
          <>
            {error && (
              <p role="alert" className="t-body mb-3 text-danger">
                {error}
              </p>
            )}
            {deleting ? (
              <div>
                <p className="t-body mb-3">
                  {editing?.kind === "milestone"
                    ? "Hapus milestone dan tugas yang hanya terkait dengannya? Referensi dependensi ikut dilepas."
                    : "Hapus tugas ini dan lepaskan referensi dependensinya?"}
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
                    variant="teks"
                    className="mr-auto text-danger"
                    disabled={busy}
                    onClick={() => setDeleting(true)}
                  >
                    Hapus
                  </Button>
                )}
                <Button variant="sekunder" onClick={close} disabled={busy}>
                  Batal
                </Button>
                <Button disabled={busy} onClick={() => void save()}>
                  {busy ? "Menyimpan…" : "Simpan"}
                </Button>
              </div>
            )}
          </>
        }
      >
        {editing?.kind === "milestone" && (
          <>
            <PlanningField label="Nama milestone">
              <input
                className={CONTROL}
                value={editing.value.name}
                onChange={(e) => milestoneField({ name: e.target.value })}
              />
            </PlanningField>
            <div className="grid gap-3 sm:grid-cols-2">
              <PlanningField label="Mulai">
                <input
                  type="date"
                  className={CONTROL}
                  value={editing.value.startDate}
                  onChange={(e) =>
                    milestoneField({ startDate: e.target.value })
                  }
                />
              </PlanningField>
              <PlanningField label="Selesai">
                <input
                  type="date"
                  className={CONTROL}
                  value={editing.value.endDate}
                  onChange={(e) => milestoneField({ endDate: e.target.value })}
                />
              </PlanningField>
            </div>
            <PlanningField label="Deskripsi">
              <textarea
                className={CONTROL}
                rows={3}
                value={editing.value.description || ""}
                onChange={(e) =>
                  milestoneField({ description: e.target.value })
                }
              />
            </PlanningField>
            <PlanningField label="Definition of Done (satu per baris)">
              <textarea
                className={CONTROL}
                rows={4}
                value={editing.value.definitionOfDone.join("\n")}
                onChange={(e) =>
                  milestoneField({
                    definitionOfDone: e.target.value.split("\n"),
                  })
                }
              />
            </PlanningField>
          </>
        )}
        {editing?.kind === "task" && (
          <>
            <PlanningField label="Judul tugas">
              <input
                className={CONTROL}
                value={editing.value.title}
                onChange={(e) => taskField({ title: e.target.value })}
              />
            </PlanningField>
            <details
              className="planning-disclosure"
              open={!editing.value.milestoneIds.length || undefined}
            >
              <summary>
                Milestone terkait ({editing.value.milestoneIds.length})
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
                      checked={editing.value.milestoneIds.includes(m.id)}
                      onChange={(e) =>
                        taskField({
                          milestoneIds: e.target.checked
                            ? [...editing.value.milestoneIds, m.id]
                            : editing.value.milestoneIds.filter(
                                (id) => id !== m.id,
                              ),
                        })
                      }
                    />
                    {m.name}
                  </label>
                ))}
              </div>
            </details>
            <div className="grid gap-3 sm:grid-cols-2">
              <PlanningField label="Prioritas">
                <PlanningSelect
                  value={editing.value.priority}
                  onChange={(e) =>
                    taskField({
                      priority: e.target.value as PlanningTask["priority"],
                    })
                  }
                >
                  <option>P0</option>
                  <option>P1</option>
                </PlanningSelect>
              </PlanningField>
              <PlanningField label="Status">
                <PlanningSelect
                  value={editing.value.status}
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
            <div className="grid gap-3 sm:grid-cols-2">
              <PlanningField label="Mulai (opsional)">
                <input
                  type="date"
                  className={CONTROL}
                  value={editing.value.startDate || ""}
                  onChange={(e) => changeTaskDates("startDate", e.target.value)}
                />
              </PlanningField>
              <PlanningField label="Tenggat">
                <input
                  type="date"
                  className={CONTROL}
                  value={editing.value.dueDate}
                  onChange={(e) => changeTaskDates("dueDate", e.target.value)}
                />
              </PlanningField>
            </div>
            <PlanningField label="PIC / pemilik">
              <input
                className={CONTROL}
                value={editing.value.assignee || ""}
                onChange={(e) => taskField({ assignee: e.target.value })}
              />
            </PlanningField>
            <PlanningField label="Hasil yang diharapkan">
              <textarea
                className={CONTROL}
                rows={2}
                value={editing.value.expectedOutput || ""}
                onChange={(e) => taskField({ expectedOutput: e.target.value })}
              />
            </PlanningField>
            <PlanningField label="Catatan">
              <textarea
                className={CONTROL}
                rows={2}
                value={editing.value.notes || ""}
                onChange={(e) => taskField({ notes: e.target.value })}
              />
            </PlanningField>
            <details className="planning-disclosure">
              <summary>
                Dependensi ({editing.value.dependencies.length})
                <ChevronDown width={16} height={16} />
              </summary>
              <p className="t-body-sm mb-2 text-muted">
                Pilih tugas yang perlu selesai lebih dahulu.
              </p>
              <div className="max-h-56 overflow-y-auto rounded-lg border border-line p-3">
                {plan.tasks
                  .filter((t) => t.id !== editing.value.id)
                  .map((t) => (
                    <label
                      key={t.id}
                      className="t-body-sm flex min-h-11 items-center gap-3 py-1"
                    >
                      <input
                        type="checkbox"
                        className="size-5 shrink-0 accent-green"
                        checked={editing.value.dependencies.includes(t.id)}
                        onChange={(e) =>
                          taskField({
                            dependencies: e.target.checked
                              ? [...editing.value.dependencies, t.id]
                              : editing.value.dependencies.filter(
                                  (id) => id !== t.id,
                                ),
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
          </>
        )}
      </Sheet>
    </>
  );
}
