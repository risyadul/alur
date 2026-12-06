import { useEffect, useState } from "react";
import { createId } from "@/lib/id";
import {
  canApproveMilestone,
  removeMilestone,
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
import { CONTROL, PlanningField } from "./PlanningFields";
import { MilestoneHeader } from "./MilestoneHeader";
import { TaskList, type TaskEditOptions } from "./TaskRow";

export type SavePlanning = (plan: PlanningData) => Promise<boolean>;

export function PlanningEditor({
  plan,
  today,
  onSave,
  onToggleTask,
  onEditTask,
  busy,
  resetReasons = {},
  onDismissResetReason,
  openMilestoneIds,
  onToggleMilestoneOpen,
  focusedMilestone,
}: {
  plan: PlanningData;
  today: string;
  onSave: SavePlanning;
  onToggleTask?: (taskId: string, checked: boolean) => void;
  onEditTask: (task: PlanningTask, options?: TaskEditOptions) => void;
  busy: boolean;
  resetReasons?: Readonly<Record<string, string>>;
  onDismissResetReason?: (milestoneId: string) => void;
  openMilestoneIds?: ReadonlySet<string>;
  onToggleMilestoneOpen?: (milestoneId: string, open: boolean) => void;
  focusedMilestone?: { id: string; seq: number } | null;
}) {
  const [editingMilestone, setEditingMilestone] =
    useState<PlanningMilestone | null>(null);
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

  const openMilestone = (next: PlanningMilestone) => {
    setEditingMilestone(next);
    setError("");
    setDeleting(false);
  };
  const close = () => {
    if (!busy) setEditingMilestone(null);
  };
  function addTask(milestone: PlanningMilestone) {
    onEditTask(
      {
        id: createId(),
        title: "",
        milestoneIds: [milestone.id],
        priority: "P1",
        status: "todo",
        dueDate: milestone.endDate,
        dependencies: [],
      },
      { focusField: "title" },
    );
  }
  const existing =
    editingMilestone !== null &&
    plan.milestones.some((v) => v.id === editingMilestone.id);

  async function saveMilestone() {
    if (!editingMilestone) return;
    const value: PlanningMilestone = {
      ...editingMilestone,
      name: editingMilestone.name.trim(),
      definitionOfDone: editingMilestone.definitionOfDone
        .map((d) => d.trim())
        .filter(Boolean),
    };
    const original = plan.milestones.find((m) => m.id === value.id);
    if (
      original &&
      original.definitionOfDone.join("\n") !==
        value.definitionOfDone.join("\n")
    ) {
      value.manuallyApproved = false;
    }
    const next: PlanningData = {
      ...plan,
      milestones: plan.milestones.some((m) => m.id === value.id)
        ? plan.milestones.map((m) => (m.id === value.id ? value : m))
        : [...plan.milestones, value],
    };
    const validation = validatePlanning(next);
    if (validation) {
      setError(validation);
      return;
    }
    if (await onSave(next)) {
      if (!existing) {
        onToggleMilestoneOpen?.(editingMilestone.id, true);
      }
      setEditingMilestone(null);
    } else {
      setError("Perubahan belum tersimpan. Periksa koneksi dan coba lagi.");
    }
  }

  function milestoneField(patch: Partial<PlanningMilestone>) {
    setEditingMilestone((prev) => (prev ? { ...prev, ...patch } : prev));
  }

  async function deleteEdited() {
    if (!editingMilestone) return;
    const next = removeMilestone(plan, editingMilestone.id);
    if (await onSave(next)) setEditingMilestone(null);
    else setError("Penghapusan belum tersimpan. Coba lagi.");
  }

  const handleToggle = (taskId: string, checked: boolean) => {
    if (onToggleTask) {
      onToggleTask(taskId, checked);
    } else {
      void onSave(setTaskStatus(plan, taskId, checked ? "done" : "todo"));
    }
  };

  return (
    <>
      <div className="planning-section-heading flex-wrap">
        <div>
          <h2>Milestone &amp; tugas</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="sekunder"
            onClick={() => {
              const now = todayDate();
              openMilestone({
                id: createId(),
                name: "",
                startDate: now <= plan.targetDate ? now : plan.targetDate,
                endDate: plan.targetDate,
                definitionOfDone: [],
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
          const isOpen = openMilestoneIds
            ? openMilestoneIds.has(m.id)
            : index === 0;
          const milestoneTasks = plan.tasks
            .filter((t) => t.milestoneIds.includes(m.id))
            .sort(
              (a, b) =>
                a.dueDate.localeCompare(b.dueDate) ||
                a.title.localeCompare(b.title, "id"),
            );
          return (
            <details
              key={m.id}
              id={`milestone-${m.id}`}
              data-milestone-id={m.id}
              className="planning-editor-milestone planning-ms-card"
              open={isOpen}
              onToggle={(event) => {
                if (onToggleMilestoneOpen) {
                  onToggleMilestoneOpen(m.id, event.currentTarget.open);
                }
              }}
            >
              <summary className="planning-editor-summary">
                <MilestoneHeader
                  milestone={m}
                  index={index}
                  plan={plan}
                  variant="card"
                  asHeading
                  trailing={
                    <ChevronDown
                      width={18}
                      height={18}
                      className="planning-ms-chevron shrink-0 text-muted"
                    />
                  }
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
                    aria-label={`Ubah milestone: ${m.name}`}
                    disabled={busy}
                    onClick={() => openMilestone(m)}
                  >
                    <Pencil width={16} height={16} />
                    Ubah milestone
                  </Button>
                </div>
                <TaskList
                  tasks={milestoneTasks}
                  plan={plan}
                  today={today}
                  busy={busy}
                  onToggle={handleToggle}
                  onEdit={onEditTask}
                  rowClassName="planning-editor-task"
                  emptyMessage="Belum ada tugas. Tambahkan tugas pertama untuk milestone ini."
                />
                <div className="planning-editor-footer">
                  {m.description && (
                    <p className="planning-editor-description">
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
                              Tanda ini terbuka lagi otomatis bila ada tugas
                              baru atau tugas yang dibuka ulang.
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
              </div>
            </details>
          );
        })}
      </div>
      <Sheet
        isOpen={editingMilestone !== null}
        onClose={close}
        title={existing ? "Ubah milestone" : "Tambah milestone"}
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
                  Hapus milestone dan tugas yang hanya terkait dengannya?
                  Referensi dependensi ikut dilepas.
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
                <Button disabled={busy} onClick={() => void saveMilestone()}>
                  {busy ? "Menyimpan…" : "Simpan"}
                </Button>
              </div>
            )}
          </>
        }
      >
        {editingMilestone && (
          <>
            <PlanningField label="Nama milestone">
              <input
                className={CONTROL}
                value={editingMilestone.name}
                onChange={(e) => milestoneField({ name: e.target.value })}
              />
            </PlanningField>
            <div className="grid gap-3 sm:grid-cols-2">
              <PlanningDateField
                label="Mulai"
                value={editingMilestone.startDate}
                onChange={(startDate) => milestoneField({ startDate })}
              />
              <PlanningDateField
                label="Selesai"
                value={editingMilestone.endDate}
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
                    value={editingMilestone.description || ""}
                    onChange={(e) =>
                      milestoneField({ description: e.target.value })
                    }
                  />
                </PlanningField>
                <PlanningField label="Kriteria selesai (satu per baris)">
                  <textarea
                    className={CONTROL}
                    rows={4}
                    value={editingMilestone.definitionOfDone.join("\n")}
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
      </Sheet>
    </>
  );
}
