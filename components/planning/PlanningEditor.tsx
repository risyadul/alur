import { useEffect, useId, useRef, useState } from "react";
import { createId } from "@/lib/id";
import {
  canApproveMilestone,
  defaultMilestoneDateRange,
  formatDateRange,
  isCalendarDate,
  normalizeMilestoneForSave,
  removeMilestone,
  resolveDeleteFailureMessage,
  validatePlanning,
  type PlanningData,
  type PlanningMilestone,
  type PlanningTask,
  type SavePlanningResult,
} from "@/lib/planning";
import { Button } from "@/components/ui/Button";
import { PlanningDateField } from "./PlanningDateField";
import { Sheet } from "@/components/ui/Sheet";
import {
  Check,
  ChevronDown,
  Close,
  Pencil,
  Plus,
} from "@/components/ui/icons";
import { CONTROL, PlanningField } from "./PlanningFields";
import { MilestoneHeader } from "./MilestoneHeader";
import { TaskList, type TaskEditOptions } from "./TaskRow";

export type SavePlanning = (
  plan: PlanningData,
  options?: { inSheet?: boolean },
) => Promise<SavePlanningResult>;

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
  initialAddMilestone = false,
  onAddMilestoneHandled,
}: {
  plan: PlanningData;
  today: string;
  onSave: SavePlanning;
  onToggleTask: (taskId: string, checked: boolean) => void;
  onEditTask: (task: PlanningTask, options?: TaskEditOptions) => void;
  busy: boolean;
  resetReasons?: Readonly<Record<string, string>>;
  onDismissResetReason?: (milestoneId: string) => void;
  openMilestoneIds?: ReadonlySet<string>;
  onToggleMilestoneOpen?: (milestoneId: string, open: boolean) => void;
  focusedMilestone?: { id: string; seq: number } | null;
  initialAddMilestone?: boolean;
  onAddMilestoneHandled?: () => void;
}) {
  const formId = useId();
  const [editingMilestone, setEditingMilestone] =
    useState<PlanningMilestone | null>(() => {
      if (!initialAddMilestone) return null;
      const range = defaultMilestoneDateRange(plan.targetDate, today);
      return {
        id: createId(),
        name: "",
        startDate: range.startDate,
        endDate: range.endDate,
        definitionOfDone: [""],
      };
    });
  const [criteriaRows, setCriteriaRows] = useState<
    Array<{ key: string; value: string }>
  >(() => (initialAddMilestone ? [{ key: createId(), value: "" }] : []));
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const criteriaInputRefs = useRef<Map<string, HTMLTextAreaElement>>(new Map());
  const addCriteriaBtnRef = useRef<HTMLButtonElement>(null);
  const pendingCriteriaFocusRef = useRef<
    { kind: "row"; key: string } | { kind: "add" } | null
  >(null);

  useEffect(() => {
    const target = pendingCriteriaFocusRef.current;
    if (!target) return;
    pendingCriteriaFocusRef.current = null;
    if (target.kind === "add") {
      addCriteriaBtnRef.current?.focus();
    } else {
      criteriaInputRefs.current.get(target.key)?.focus();
    }
  }, [criteriaRows]);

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
    setCriteriaRows(
      next.definitionOfDone.map((value) => ({ key: createId(), value })),
    );
    pendingCriteriaFocusRef.current = null;
    setError("");
    setDeleting(false);
  };
  const close = () => {
    if (!busy) {
      pendingCriteriaFocusRef.current = null;
      setEditingMilestone(null);
      setCriteriaRows([]);
      onAddMilestoneHandled?.();
    }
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
  const existingIndex =
    editingMilestone !== null
      ? plan.milestones.findIndex((v) => v.id === editingMilestone.id)
      : -1;
  const existing = existingIndex >= 0;

  async function saveMilestone() {
    if (!editingMilestone) return;
    const value = normalizeMilestoneForSave({
      ...editingMilestone,
      definitionOfDone: criteriaRows.map((row) => row.value),
    });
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
    const result = await onSave(next, { inSheet: true });
    if (result.ok) {
      if (!existing) {
        onToggleMilestoneOpen?.(editingMilestone.id, true);
      }
      setEditingMilestone(null);
      setCriteriaRows([]);
      onAddMilestoneHandled?.();
    } else {
      setError(result.message);
    }
  }

  function milestoneField(patch: Partial<PlanningMilestone>) {
    setEditingMilestone((prev) => (prev ? { ...prev, ...patch } : prev));
  }

  function updateCriterion(rowKey: string, value: string) {
    setCriteriaRows((prev) =>
      prev.map((row) => (row.key === rowKey ? { ...row, value } : row)),
    );
  }

  function addCriterion() {
    const nextKey = createId();
    pendingCriteriaFocusRef.current = { kind: "row", key: nextKey };
    setCriteriaRows((prev) => [...prev, { key: nextKey, value: "" }]);
  }

  function removeCriterion(rowKey: string) {
    const index = criteriaRows.findIndex((row) => row.key === rowKey);
    const remaining = criteriaRows.filter((row) => row.key !== rowKey);
    if (remaining.length === 0) {
      pendingCriteriaFocusRef.current = { kind: "add" };
    } else {
      const nextRow =
        remaining[Math.min(Math.max(index, 0), remaining.length - 1)];
      pendingCriteriaFocusRef.current = { kind: "row", key: nextRow.key };
    }
    setCriteriaRows(remaining);
  }

  async function deleteEdited() {
    if (!editingMilestone) return;
    const next = removeMilestone(plan, editingMilestone.id);
    const result = await onSave(next, { inSheet: true });
    if (result.ok) {
      setEditingMilestone(null);
    } else {
      setError(resolveDeleteFailureMessage(result));
    }
  }

  const openNewMilestone = () => {
    const range = defaultMilestoneDateRange(plan.targetDate, today);
    openMilestone({
      id: createId(),
      name: "",
      startDate: range.startDate,
      endDate: range.endDate,
      definitionOfDone: [""],
    });
  };

  return (
    <>
      {!plan.milestones.length ? (
        <section className="planning-empty planning-empty--actionable">
          <h2>Mulai dari milestone pertama</h2>
          <p>
            Milestone adalah jalur kerja dengan rentang tanggal, misalnya
            “Persiapan acara”. Beberapa milestone boleh berjalan bersamaan.
            Setelah itu, tambahkan tugas di dalam tiap milestone.
          </p>
          <div className="planning-empty-actions">
            <Button onClick={openNewMilestone}>
              <Plus width={16} height={16} /> Tambah milestone pertama
            </Button>
          </div>
        </section>
      ) : (
        <div className="planning-section-heading flex-wrap">
          <div>
            <h2>Milestone &amp; tugas</h2>
            <p>
              Centang untuk menandai selesai. Ketuk judul tugas untuk mengubah
              semua detailnya.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="sekunder" onClick={openNewMilestone}>
              <Plus width={16} height={16} /> Tambah milestone
            </Button>
          </div>
        </div>
      )}
      <div className="planning-editor-list">
        {plan.milestones.map((m, index) => {
          const isOpen = openMilestoneIds
            ? openMilestoneIds.has(m.id)
            : index === 0;
          const milestoneTasks = plan.tasks
            .filter((t) => t.milestoneIds.includes(m.id))
            .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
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
                  onToggle={onToggleTask}
                  onEdit={onEditTask}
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
        subtitle={
          editingMilestone
            ? existing
              ? isCalendarDate(editingMilestone.startDate) &&
                isCalendarDate(editingMilestone.endDate)
                ? `${String(existingIndex + 1).padStart(2, "0")} · ${formatDateRange(editingMilestone.startDate, editingMilestone.endDate)}`
                : `${String(existingIndex + 1).padStart(2, "0")} · Rentang tanggal belum lengkap`
              : "Default: hari ini sampai target"
            : undefined
        }
        isWide
        footer={
          <>
            {error && (
              <p role="alert" className="t-body mb-3 text-danger-ink">
                {error}
              </p>
            )}
            {deleting ? (
              <div>
                <p className="t-body mb-3">
                  Hapus milestone dan tugas yang hanya terkait dengannya?
                  Ketergantungan pada tugas tersebut ikut dilepas.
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
          <div className="planning-form-col" data-milestone-form>
            <fieldset className="planning-form-group" data-form-group="milestone">
              <legend>Milestone</legend>
              <PlanningField label="Nama milestone">
                <input
                  className={CONTROL}
                  value={editingMilestone.name}
                  disabled={busy}
                  onChange={(e) => milestoneField({ name: e.target.value })}
                />
              </PlanningField>
            </fieldset>

            <fieldset className="planning-form-group" data-form-group="rentang">
              <legend>
                Rentang{" "}
                <small>Boleh berlangsung bersamaan dengan milestone lain.</small>
              </legend>
              <div className="planning-form-two">
                <PlanningDateField
                  label="Mulai"
                  value={editingMilestone.startDate}
                  required
                  compact
                  onChange={(startDate) => milestoneField({ startDate })}
                />
                <PlanningDateField
                  label="Selesai"
                  value={editingMilestone.endDate}
                  required
                  compact
                  onChange={(endDate) => milestoneField({ endDate })}
                />
              </div>
              {editingMilestone.templateKey && (
                <p className="t-desk text-muted">
                  Milestone ini dari template. Bila tanggalnya kamu ubah,
                  pratinjau skenario akan memberi tahu sebelum menggantinya.
                </p>
              )}
            </fieldset>

            <fieldset className="planning-form-group" data-form-group="deskripsi">
              <legend id={`${formId}-desc-legend`}>Deskripsi</legend>
              <textarea
                className={CONTROL}
                rows={3}
                aria-labelledby={`${formId}-desc-legend`}
                value={editingMilestone.description || ""}
                disabled={busy}
                placeholder="Ringkasan ruang lingkup atau hasil utama milestone ini"
                onChange={(e) =>
                  milestoneField({ description: e.target.value })
                }
              />
            </fieldset>

            <fieldset
              className="planning-form-group"
              data-form-group="kriteria-selesai"
            >
              <legend>
                Kriteria selesai{" "}
                <small>Tanda “kriteria terpenuhi” butuh minimal satu.</small>
              </legend>
              <div className="planning-crit-list" data-criteria-list>
                {criteriaRows.length === 0 ? (
                  <p className="t-body-sm text-muted">Belum ada kriteria.</p>
                ) : (
                  criteriaRows.map((row, index) => {
                    const rowId = `${formId}-crit-${row.key}`;
                    return (
                      <div
                        key={row.key}
                        className="planning-crit-row"
                        data-criteria-row
                      >
                        <label htmlFor={rowId} className="sr-only">
                          Kriteria {index + 1}
                        </label>
                        <textarea
                          ref={(el) => {
                            if (el) criteriaInputRefs.current.set(row.key, el);
                            else criteriaInputRefs.current.delete(row.key);
                          }}
                          id={rowId}
                          rows={2}
                          className={CONTROL}
                          value={row.value}
                          disabled={busy}
                          placeholder="Contoh: Semua dokumen sudah diverifikasi"
                          onChange={(e) =>
                            updateCriterion(row.key, e.target.value)
                          }
                        />
                        <button
                          type="button"
                          className="planning-icon-btn planning-crit-remove"
                          aria-label={`Hapus kriteria ${index + 1}`}
                          disabled={busy}
                          onClick={() => removeCriterion(row.key)}
                        >
                          <Close width={18} height={18} />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
              <div>
                <Button
                  ref={addCriteriaBtnRef}
                  variant="teks"
                  disabled={busy}
                  onClick={addCriterion}
                >
                  <Plus width={16} height={16} /> Tambah kriteria
                </Button>
              </div>
            </fieldset>
          </div>
        )}
      </Sheet>
    </>
  );
}
