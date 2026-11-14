import { useMemo, useRef, useState } from "react";
import type { PlanningFlow } from "@/lib/types";
import type { StorageStatus } from "@/lib/storage";
import {
  blockedBy,
  formatDate,
  isCalendarDate,
  milestoneProgress,
  milestoneStatus,
  planningStages,
  progress,
  validatePlanning,
  type PlanningData,
  type ScenarioId,
} from "@/lib/planning";
import { proposeScenario, SCENARIOS } from "@/lib/planning-template";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { ArrowLeft, ChevronDown, Check, Pencil } from "@/components/ui/icons";
import { PetaCanvas } from "@/components/peta/PetaCanvas";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { PlanningEditor } from "./PlanningEditor";
import { PlanningDateField } from "./PlanningDateField";
import { PlanningOverview } from "./PlanningOverview";
import { PlanningTimeline } from "./PlanningTimeline";
import { PlanningWeekly } from "./PlanningWeekly";
import { PlanningField, PlanningSelect, ProgressBar } from "./PlanningFields";
import "./planning.css";

type Tab = "dashboard" | "susun" | "peta" | "timeline" | "mingguan";
const TABS: [Tab, string][] = [
  ["susun", "Rencana"],
  ["timeline", "Jadwal"],
  ["dashboard", "Ringkasan"],
  ["peta", "Peta"],
  ["mingguan", "Mingguan"],
];
type Props = {
  flow: PlanningFlow;
  onSave: (plan: PlanningData) => Promise<void>;
  onBack: () => void;
  onEditFlow: () => void;
  onDeleteFlow: () => void;
  isRealtime: boolean;
  storageStatus: StorageStatus;
};

export function PlanningView({
  flow,
  onSave,
  onBack,
  onEditFlow,
  onDeleteFlow,
  isRealtime,
  storageStatus,
}: Props) {
  const plan = flow.planning;
  const [tab, setActiveTab] = useState<Tab>("susun");
  function setTab(next: Tab) {
    setActiveTab(next);
    window.scrollTo({ top: 0 });
  }
  const [milestoneFilter, setMilestoneFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [scenario, setScenario] = useState<ScenarioId | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const [error, setError] = useState("");
  const [targetDraft, setTargetDraft] = useState(plan.targetDate);
  const [isEditingTarget, setIsEditingTarget] = useState(false);
  const stats = progress(plan.tasks);
  const tasks = plan.tasks.filter(
    (t) =>
      (!milestoneFilter || t.milestoneIds.includes(milestoneFilter)) &&
      (!priorityFilter || t.priority === priorityFilter) &&
      (!statusFilter || t.status === statusFilter),
  );
  const stages = useMemo(() => planningStages(plan), [plan]);
  const selected = plan.milestones.find((m) => m.id === selectedId);
  const proposal = scenario ? proposeScenario(plan, scenario) : null;
  const changedTasks =
    proposal?.tasks.filter((t) => {
      const old = plan.tasks.find((v) => v.id === t.id)!;
      return old.dueDate !== t.dueDate || old.startDate !== t.startDate;
    }) || [];
  async function save(next: PlanningData): Promise<boolean> {
    if (saving.current) return false;
    const validation = validatePlanning(next);
    if (validation) {
      setError(validation);
      return false;
    }
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      await onSave(next);
      return true;
    } catch {
      setError(
        "Perubahan belum tersimpan. Periksa koneksi dan coba simpan lagi.",
      );
      return false;
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  async function saveTargetDate() {
    const next = { ...plan, targetDate: targetDraft };
    delete next.scenarioId;
    if (await save(next)) {
      setTargetDraft(next.targetDate);
      setIsEditingTarget(false);
    }
  }
  function closeTargetEditor() {
    if (busy) return;
    setIsEditingTarget(false);
    setTargetDraft(plan.targetDate);
  }
  let saveStatus = "Disimpan di perangkat ini";
  if (isRealtime) saveStatus = "Disimpan di cloud";
  if (storageStatus === "memory")
    saveStatus =
      "Penyimpanan tidak tersedia. Ekspor JSON untuk menyimpan salinan sesi ini.";
  if (busy) saveStatus = "Menyimpan perubahan…";
  function exportJson() {
    const url = URL.createObjectURL(
      new Blob(
        [
          JSON.stringify(
            { ...flow, exportedAt: new Date().toISOString() },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      ),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `${flow.name.replace(/[^a-z0-9-]/gi, "-")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }
  const hasFilters = !!(milestoneFilter || priorityFilter || statusFilter);
  return (
    <div
      className={`planning-shell ${tab === "peta" ? "planning-shell-map" : ""}`}
    >
      <a href="#planning-main" className="planning-skip">
        Lewati navigasi
      </a>
      <header className="planning-topbar">
        <div className="planning-topbar-inner">
          <div className="planning-brand">
            <span className="t-wordmark">
              Alur<span className="text-green">.</span>
            </span>
            <button
              onClick={onBack}
              className="planning-back"
              aria-label="Kembali ke semua alur"
            >
              <ArrowLeft width={16} height={16} />
              <span>Semua alur</span>
            </button>
          </div>
          <div className="planning-actions">
            <details
              className="planning-options"
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.currentTarget.open = false;
                  event.currentTarget.querySelector("summary")?.focus();
                }
              }}
            >
              <summary>
                Lainnya
                <ChevronDown width={16} height={16} />
              </summary>
              <div>
                <p className="planning-menu-label">Tampilan lain</p>
                {TABS.slice(2).map(([id, label]) => (
                  <button
                    key={id}
                    aria-pressed={tab === id}
                    onClick={(event) => {
                      event.currentTarget
                        .closest("details")
                        ?.removeAttribute("open");
                      setTab(id);
                    }}
                  >
                    {label}
                  </button>
                ))}
                {plan.templateId === "wedding" && (
                  <>
                    <p className="planning-menu-label">Template pernikahan</p>
                    {(["march", "may"] as const).map((s) => (
                      <button
                        key={s}
                        disabled={busy}
                        onClick={(event) => {
                          event.currentTarget
                            .closest("details")
                            ?.removeAttribute("open");
                          setError("");
                          setScenario(s);
                        }}
                      >
                        Skenario {s === "march" ? "Maret" : "Mei"}
                      </button>
                    ))}
                  </>
                )}
                <p className="planning-menu-label">Alur</p>
                <button
                  onClick={(event) => {
                    event.currentTarget
                      .closest("details")
                      ?.removeAttribute("open");
                    onEditFlow();
                  }}
                >
                  Ubah alur
                </button>
                <button
                  onClick={(event) => {
                    exportJson();
                    event.currentTarget
                      .closest("details")
                      ?.removeAttribute("open");
                  }}
                >
                  Ekspor JSON
                </button>
                <button
                  className="text-danger"
                  onClick={(event) => {
                    event.currentTarget
                      .closest("details")
                      ?.removeAttribute("open");
                    onDeleteFlow();
                  }}
                >
                  Hapus alur
                </button>
              </div>
            </details>
          </div>
        </div>
      </header>
      <div className="planning-page-header">
        <div className="planning-heading">
          <div>
            <h1>{flow.name}</h1>
            {flow.tujuan && <p className="planning-purpose">{flow.tujuan}</p>}
          </div>
          <Button
            variant="sekunder"
            aria-label="Ubah target"
            className="planning-target-button"
            disabled={busy}
            onClick={() => {
              setTargetDraft(plan.targetDate);
              setError("");
              setIsEditingTarget(true);
            }}
          >
            <span>Target {formatDate(plan.targetDate)}</span>
            <Pencil width={14} height={14} />
          </Button>
        </div>
        <div className="planning-progress-line">
          <span>
            <strong>
              {stats.done}/{stats.total}
            </strong>{" "}
            tugas selesai
          </span>
          <ProgressBar
            percent={stats.percent}
            label="Progres keseluruhan rencana"
          />
        </div>
        <nav className="planning-nav" aria-label="Tampilan planning">
          {TABS.filter(
            ([id]) => id === "susun" || id === "timeline" || id === tab,
          ).map(([id, label]) => (
            <button
              key={id}
              aria-pressed={tab === id}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </nav>
      </div>
      <main
        id="planning-main"
        tabIndex={-1}
        className={tab === "peta" ? "planning-map-main" : "planning-main"}
      >
        {error && (
          <p role="alert" className="planning-error">
            {error}
          </p>
        )}
        {tab === "dashboard" && (
          <PlanningOverview
            plan={plan}
            busy={busy}
            onSave={save}
            onSelectMilestone={setSelectedId}
            onTimeline={() => setTab("timeline")}
            onWeekly={() => setTab("mingguan")}
            onEdit={() => setTab("susun")}
          />
        )}
        {tab === "peta" && (
          <>
            <p className="planning-map-hint">
              Ketuk milestone untuk detail. Jadwal paralel dapat dilihat di
              Jadwal.
            </p>
            <ErrorBoundary
              fallback={
                <div className="planning-empty">
                  <h2>Peta belum dapat ditampilkan</h2>
                  <p>Data tetap tersedia di Rencana.</p>
                  <Button onClick={() => setTab("susun")}>Buka Rencana</Button>
                </div>
              }
            >
              <PetaCanvas
                stages={stages}
                flowName={flow.name}
                sequential={false}
                onSelectStage={setSelectedId}
                onGoToSusun={() => setTab("susun")}
              />
            </ErrorBoundary>
          </>
        )}
        {tab === "susun" && (
          <PlanningEditor plan={plan} onSave={save} busy={busy} />
        )}
        {(tab === "timeline" || tab === "mingguan") && (
          <>
            <details
              className="planning-filters"
              open={hasFilters || undefined}
            >
              <summary>
                Filter tugas
                <span>
                  {hasFilters
                    ? `${tasks.length} dari ${plan.tasks.length} tugas`
                    : "Semua tugas"}
                  <ChevronDown width={16} height={16} />
                </span>
              </summary>
              <div className="planning-filter-fields">
                <PlanningField label="Milestone">
                  <PlanningSelect
                    value={milestoneFilter}
                    onChange={(e) => setMilestoneFilter(e.target.value)}
                  >
                    <option value="">Semua milestone</option>
                    {plan.milestones.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </PlanningSelect>
                </PlanningField>
                <PlanningField label="Prioritas">
                  <PlanningSelect
                    value={priorityFilter}
                    onChange={(e) => setPriorityFilter(e.target.value)}
                  >
                    <option value="">Semua prioritas</option>
                    <option value="P0">Utama</option>
                    <option value="P1">Normal</option>
                  </PlanningSelect>
                </PlanningField>
                <PlanningField label="Status">
                  <PlanningSelect
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                  >
                    <option value="">Semua status</option>
                    <option value="todo">Belum dimulai</option>
                    <option value="in_progress">Berjalan</option>
                    <option value="done">Selesai</option>
                  </PlanningSelect>
                </PlanningField>
                {hasFilters && (
                  <button
                    className="planning-text-action"
                    onClick={() => {
                      setMilestoneFilter("");
                      setPriorityFilter("");
                      setStatusFilter("");
                    }}
                  >
                    Hapus filter
                  </button>
                )}
              </div>
            </details>
            {hasFilters && !tasks.length && (
              <p className="planning-filter-empty" role="status">
                Tidak ada tugas yang cocok. Ubah atau hapus filter untuk melihat
                tugas lain.
              </p>
            )}
            {tab === "timeline" ? (
              <PlanningTimeline
                plan={plan}
                tasks={tasks}
                milestoneId={milestoneFilter}
                onSelectMilestone={setSelectedId}
              />
            ) : (
              <PlanningWeekly
                plan={plan}
                tasks={tasks}
                busy={busy}
                onSave={save}
                hasFilters={hasFilters}
              />
            )}
          </>
        )}
        {tab !== "peta" && (
          <footer className="planning-save-status" role="status">
            {!busy && storageStatus !== "memory" && (
              <Check width={14} height={14} />
            )}
            {saveStatus}
          </footer>
        )}
      </main>
      <Sheet
        isOpen={isEditingTarget}
        onClose={closeTargetEditor}
        title="Tentukan target rencana"
        footer={
          <>
            {error && (
              <p role="alert" className="t-body mb-3 text-danger">
                {error}
              </p>
            )}
            <div className="flex gap-3">
              <Button
                variant="sekunder"
                disabled={busy}
                onClick={closeTargetEditor}
              >
                Batal
              </Button>
              <Button
                className="flex-1"
                disabled={
                  busy ||
                  !isCalendarDate(targetDraft) ||
                  targetDraft === plan.targetDate
                }
                onClick={() => void saveTargetDate()}
              >
                {busy ? "Menyimpan…" : "Simpan target"}
              </Button>
            </div>
          </>
        }
      >
        <PlanningDateField
          label="Tanggal target"
          value={targetDraft}
          onChange={setTargetDraft}
        />
        <p className="t-body text-muted">
          Mengubah target tidak menggeser tanggal milestone atau tugas.
        </p>
      </Sheet>
      <Sheet
        isOpen={scenario !== null}
        onClose={() => {
          if (!busy) setScenario(null);
        }}
        title="Tinjau perubahan jadwal"
        isWide
        footer={
          proposal && (
            <div className="flex gap-3">
              <Button
                variant="sekunder"
                disabled={busy}
                onClick={() => setScenario(null)}
              >
                Batal
              </Button>
              <Button
                className="flex-1"
                disabled={busy}
                onClick={async () => {
                  if (await save(proposal)) {
                    setTargetDraft(proposal.targetDate);
                    setScenario(null);
                  }
                }}
              >
                {busy ? "Menyimpan…" : "Terapkan skenario"}
              </Button>
            </div>
          )
        }
      >
        {proposal && (
          <>
            <div className="planning-scenario-comparison">
              <div>
                <span>Saat ini</span>
                <strong>{formatDate(plan.targetDate)}</strong>
              </div>
              <div>
                <span>Usulan target</span>
                <strong>{SCENARIOS[scenario!].label}</strong>
              </div>
            </div>
            <p className="t-body text-muted">
              {changedTasks.length} jadwal tugas berubah. Status selesai, PIC,
              dan catatan tetap tersimpan. Tugas tambahan tanpa jadwal skenario
              tidak bergeser.
            </p>
            <div className="planning-schedule-changes">
              {proposal.milestones.map((m) => {
                const old = plan.milestones.find((v) => v.id === m.id)!;
                return (
                  <div key={m.id}>
                    <h3>{m.name}</h3>
                    <dl>
                      <div>
                        <dt>Saat ini</dt>
                        <dd>
                          {formatDate(old.startDate)} sampai{" "}
                          {formatDate(old.endDate)}
                        </dd>
                      </div>
                      <div>
                        <dt>Usulan</dt>
                        <dd>
                          {formatDate(m.startDate)} sampai{" "}
                          {formatDate(m.endDate)}
                        </dd>
                      </div>
                    </dl>
                  </div>
                );
              })}
            </div>
            <details className="planning-disclosure">
              <summary>
                Rincian {changedTasks.length} perubahan tugas
                <ChevronDown width={16} height={16} />
              </summary>
              <ul className="planning-date-changes">
                {changedTasks.map((t) => {
                  const old = plan.tasks.find((v) => v.id === t.id)!;
                  return (
                    <li key={t.id}>
                      <strong>{t.title}</strong>
                      <span>
                        Saat ini:{" "}
                        {old.startDate
                          ? `${formatDate(old.startDate)} sampai `
                          : ""}
                        {formatDate(old.dueDate)}
                      </span>
                      <span>
                        Usulan:{" "}
                        {t.startDate
                          ? `${formatDate(t.startDate)} sampai `
                          : ""}
                        {formatDate(t.dueDate)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </details>
            {error && (
              <p role="alert" className="planning-error">
                {error}
              </p>
            )}
          </>
        )}
      </Sheet>
      <Sheet
        isOpen={!!selected}
        onClose={() => setSelectedId(null)}
        title={selected?.name || "Milestone"}
        footer={
          selected && (
            <Button
              className="w-full"
              onClick={() => {
                setSelectedId(null);
                setTab("susun");
              }}
            >
              Buka Rencana
            </Button>
          )
        }
      >
        {selected && (
          <>
            <p className="t-body text-muted">
              {formatDate(selected.startDate)} sampai{" "}
              {formatDate(selected.endDate)}
            </p>
            {selected.description && (
              <p className="t-body">{selected.description}</p>
            )}
            <div className="planning-detail-progress">
              <strong>{milestoneProgress(plan, selected.id).percent}%</strong>
              <span>{milestoneStatus(plan, selected)}</span>
              <ProgressBar
                percent={milestoneProgress(plan, selected.id).percent}
              />
            </div>
            <div>
              <h3 className="t-seksi mb-3">Kriteria selesai (DoD)</h3>
              {selected.definitionOfDone.length ? (
                <ul className="planning-dod-list">
                  {selected.definitionOfDone.map((d, i) => (
                    <li key={i}>{d}</li>
                  ))}
                </ul>
              ) : (
                <p className="t-body text-muted">
                  Kriteria selesai belum diisi.
                </p>
              )}
            </div>
            <p className="t-body-sm text-muted">
              {selected.manuallyApproved
                ? "DoD telah dikonfirmasi."
                : "DoD belum dikonfirmasi."}{" "}
              {
                plan.tasks.filter(
                  (t) =>
                    t.milestoneIds.includes(selected.id) &&
                    t.status !== "done" &&
                    blockedBy(plan, t).length > 0,
                ).length
              }{" "}
              tugas menunggu dependensi.
            </p>
          </>
        )}
      </Sheet>
    </div>
  );
}
