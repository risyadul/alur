import { useEffect, useState } from "react";
import { createId } from "@/lib/id";
import {
  blockedBy,
  canApproveMilestone,
  formatDate,
  milestoneProgress,
  removeMilestone,
  removeTask,
  setTaskStatus,
  todayDate,
  validatePlanning,
  type PlanningData,
  type PlanningMilestone,
  type PlanningTask,
} from "@/lib/planning";
import { Button } from "@/components/ui/Button";
import { PlanningDateField } from "./PlanningDateField";
import { Sheet } from "@/components/ui/Sheet";
import { Check, ChevronDown, Pencil, Plus } from "@/components/ui/icons";
import {
  CONTROL,
  PlanningField,
  PlanningSelect,
  formatDateRange,
} from "./PlanningFields";

export type SavePlanning = (plan: PlanningData) => Promise<boolean>;
type Editing =
  | { kind: "milestone"; value: PlanningMilestone }
  | { kind: "task"; value: PlanningTask }
  | null;

export function PlanningEditor({
  plan,
  onSave,
  onToggleTask,
  busy,
  resetReasons = {},
  onDismissResetReason,
  openMilestoneIds,
  onToggleMilestoneOpen,
  focusedMilestone,
}: {
  plan: PlanningData;
  onSave: SavePlanning;
  onToggleTask?: (taskId: string, checked: boolean) => void;
  busy: boolean;
  resetReasons?: Readonly<Record<string, string>>;
  onDismissResetReason?: (milestoneId: string) => void;
  openMilestoneIds?: ReadonlySet<string>;
  onToggleMilestoneOpen?: (milestoneId: string, open: boolean) => void;
  focusedMilestone?: { id: string; seq: number } | null;
}) {
  const [editing, setEditing] = useState<Editing>(null);
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!focusedMilestone) return;
    const el = document.getElementById(`milestone-${focusedMilestone.id}`);
    if (!el) return;
    el.scrollIntoView({ behavior: "auto", block: "start" });
    const summary = el.querySelector<HTMLElement>("summary");
    summary?.focus({ preventScroll: true });
  }, [focusedMilestone]);
  const open = (next: Editing) => {
    setEditing(next);
    setError("");
    setDeleting(false);
  };
  const close = () => {
    if (!busy) setEditing(null);
  };
  function addTask(milestone: PlanningMilestone) {
    open({
      kind: "task",
      value: {
        id: createId(),
        title: "",
        milestoneIds: [milestone.id],
        priority: "P1",
        status: "todo",
        dueDate: milestone.endDate,
        dependencies: [],
      },
    });
  }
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
    if (await onSave(next)) {
      if (editing.kind === "milestone" && !existing) {
        onToggleMilestoneOpen?.(editing.value.id, true);
      }
      setEditing(null);
    } else {
      setError("Perubahan belum tersimpan. Periksa koneksi dan coba lagi.");
    }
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
          <h2>Milestone</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="sekunder"
            onClick={() => {
              const today = todayDate();
              open({
                kind: "milestone",
                value: {
                  id: createId(),
                  name: "",
                  startDate: today <= plan.targetDate ? today : plan.targetDate,
                  endDate: plan.targetDate,
                  definitionOfDone: [],
                },
              });
            }}
          >
            <Plus width={16} height={16} /> Tambah milestone
          </Button>
        </div>
      </div>
      {!plan.milestones.length && (
        <div className="planning-empty">
          <h3>Apa yang ingin kamu capai?</h3>
          <p>Tambah milestone, tentukan tanggalnya, lalu isi tugasnya.</p>
        </div>
      )}
      <div className="planning-editor-list">
        {plan.milestones.map((m, index) => {
          const p = milestoneProgress(plan, m.id);
          const isOpen = openMilestoneIds
            ? openMilestoneIds.has(m.id)
            : index === 0;
          return (
            <details
              key={m.id}
              id={`milestone-${m.id}`}
              data-milestone-id={m.id}
              className="planning-editor-milestone"
              open={isOpen}
              onToggle={(event) => {
                if (onToggleMilestoneOpen) {
                  onToggleMilestoneOpen(m.id, event.currentTarget.open);
                }
              }}
            >
              <summary className="planning-editor-summary">
                <span className="planning-index">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div>
                  <h3>{m.name}</h3>
                  <p>{formatDateRange(m.startDate, m.endDate)}</p>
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
                <div className="planning-editor-tools">
                  <Button
                    variant="teks"
                    aria-label={`Tambah tugas: ${m.name}`}
                    disabled={busy}
                    onClick={() => addTask(m)}
                  >
                    <Plus width={16} height={16} /> Tambah tugas
                  </Button>
                  <Button
                    variant="teks"
                    disabled={busy}
                    onClick={() => open({ kind: "milestone", value: m })}
                  >
                    <Pencil width={16} height={16} />
                    Ubah milestone
                  </Button>
                </div>
                <ul>
                  {plan.tasks
                    .filter((t) => t.milestoneIds.includes(m.id))
                    .map((t) => (
                      <li key={t.id} className="planning-editor-task">
                        <label className="planning-editor-check">
                          <input
                            type="checkbox"
                            aria-label={`Selesaikan ${t.title}`}
                            className="size-5 accent-green"
                            checked={t.status === "done"}
                            disabled={busy}
                            onChange={(event) => {
                              if (onToggleTask) {
                                onToggleTask(t.id, event.target.checked);
                              } else {
                                void onSave(
                                  setTaskStatus(
                                    plan,
                                    t.id,
                                    event.target.checked ? "done" : "todo",
                                  ),
                                );
                              }
                            }}
                          />
                        </label>
                        <button
                          aria-label={`Ubah tugas: ${t.title}`}
                          onClick={() => open({ kind: "task", value: t })}
                        >
                          <span>
                            <span
                              className={`planning-editor-task-title ${t.status === "done" ? "text-muted line-through" : ""}`}
                            >
                              {t.title}
                            </span>
                            <span className="planning-editor-task-meta">
                              {formatDate(t.dueDate)}
                              {t.status !== "done" &&
                                t.dueDate < todayDate() &&
                                " · Terlambat"}
                              {t.assignee && ` · ${t.assignee}`}
                              {t.priority === "P0" && " · Utama"}
                              {t.status === "in_progress" && " · Berjalan"}
                              {t.status !== "done" &&
                                blockedBy(plan, t).length > 0 &&
                                " · Menunggu tugas lain"}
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
                    Belum ada tugas. Tambahkan tugas pertama untuk milestone
                    ini.
                  </p>
                )}
                {m.description && (
                  <p className="planning-editor-description mb-3">
                    {m.description}
                  </p>
                )}
                {(() => {
                  const readiness = canApproveMilestone(plan, m);
                  const isApproved =
                    m.manuallyApproved === true && readiness.canApprove;
                  const resetNote = resetReasons[m.id];
                  const helpId = `dod-help-${m.id}`;
                  return (
                    <section
                      className={`planning-dod-panel ${isApproved ? "is-ok" : ""}`}
                      aria-labelledby={`dod-title-${m.id}`}
                    >
                      <div className="planning-dod-head">
                        <h4 id={`dod-title-${m.id}`}>
                          {isApproved ? (
                            <span className="planning-dod-ok">
                              <Check width={16} height={16} />
                              Kriteria terpenuhi
                            </span>
                          ) : (
                            "Kriteria selesai"
                          )}
                        </h4>
                        <span className="t-meta text-muted">
                          {readiness.criteriaCount} kriteria
                        </span>
                      </div>
                      {m.definitionOfDone.length > 0 ? (
                        <ul>
                          {m.definitionOfDone.map((d, i) => (
                            <li key={i}>{d}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="t-body-sm text-muted">
                          Belum ada kriteria. Tambahkan lewat Ubah milestone.
                        </p>
                      )}
                      {resetNote && !isApproved && (
                        <div className="planning-dod-reset" role="status">
                          <p>
                            <strong>Tanda kriteria dibuka lagi.</strong>{" "}
                            {resetNote}
                          </p>
                          {onDismissResetReason && (
                            <Button
                              variant="sekunder"
                              className="mt-2 min-h-9 px-3 py-1 text-xs"
                              onClick={() => onDismissResetReason(m.id)}
                            >
                              Mengerti
                            </Button>
                          )}
                        </div>
                      )}
                      {isApproved ? (
                        <div className="planning-dod-actions">
                          <p className="planning-dod-help">
                            Tanda ini terbuka lagi otomatis bila ada tugas baru
                            atau tugas yang dibuka ulang.
                          </p>
                          <Button
                            variant="sekunder"
                            disabled={busy}
                            onClick={() =>
                              void onSave({
                                ...plan,
                                milestones: plan.milestones.map((v) =>
                                  v.id === m.id
                                    ? { ...v, manuallyApproved: false }
                                    : v,
                                ),
                              })
                            }
                          >
                            Batalkan tanda
                          </Button>
                        </div>
                      ) : (
                        <div className="planning-dod-actions">
                          <Button
                            disabled={busy || !readiness.canApprove}
                            aria-describedby={helpId}
                            onClick={() => {
                              onDismissResetReason?.(m.id);
                              void onSave({
                                ...plan,
                                milestones: plan.milestones.map((v) =>
                                  v.id === m.id
                                    ? { ...v, manuallyApproved: true }
                                    : v,
                                ),
                              });
                            }}
                          >
                            <Check width={16} height={16} />
                            Tandai kriteria terpenuhi
                          </Button>
                          <p id={helpId} className="planning-dod-help">
                            {readiness.reason}
                          </p>
                        </div>
                      )}
                    </section>
                  );
                })()}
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
                    variant="teks-bahaya"
                    className="mr-auto"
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
              <PlanningDateField
                label="Mulai"
                value={editing.value.startDate}
                onChange={(startDate) => milestoneField({ startDate })}
              />
              <PlanningDateField
                label="Selesai"
                value={editing.value.endDate}
                onChange={(endDate) => milestoneField({ endDate })}
              />
            </div>
            <details className="planning-disclosure planning-extra-fields">
              <summary>
                Detail tambahan <ChevronDown width={16} height={16} />
              </summary>
              <div className="mt-3 grid gap-4">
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
                <PlanningField label="Kriteria selesai (satu per baris)">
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
              </div>
            </details>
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
                <span>
                  Milestone:{" "}
                  {plan.milestones
                    .filter((m) => editing.value.milestoneIds.includes(m.id))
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
            <PlanningDateField
              label="Tenggat"
              value={editing.value.dueDate}
              onChange={(date) => changeTaskDates("dueDate", date)}
            />
            <details className="planning-disclosure planning-extra-fields">
              <summary>
                Detail tambahan <ChevronDown width={16} height={16} />
              </summary>
              <div className="mt-3 grid gap-4">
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
                      <option value="P0">Utama</option>
                      <option value="P1">Normal</option>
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
                <PlanningDateField
                  label="Mulai (opsional)"
                  value={editing.value.startDate || ""}
                  allowEmpty
                  onChange={(date) => changeTaskDates("startDate", date)}
                />
                <PlanningField label="Penanggung jawab">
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
                    onChange={(e) =>
                      taskField({ expectedOutput: e.target.value })
                    }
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
                    Menunggu tugas lain ({editing.value.dependencies.length})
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
                      <p className="t-meta p-2 text-muted">
                        Belum ada tugas lain.
                      </p>
                    )}
                  </div>
                </details>
              </div>
            </details>
          </>
        )}
      </Sheet>
    </>
  );
}
