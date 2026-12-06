import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import type { PlanningFlow } from "@/lib/types";
import type { StorageStatus } from "@/lib/storage";
import {
  addDays,
  applyTargetDateChange,
  blockedBy,
  buildActiveFilterChips,
  canApproveMilestone,
  defaultPlanningTab,
  EMPTY_TASK_FILTERS,
  extractAssigneeNames,
  filterPlanningTasks,
  formatDate,
  formatShortDate,
  hasActiveTaskFilters,
  isCalendarDate,
  parseMilestoneLink,
  planningCounts,
  planningStages,
  preparePlanningSave,
  resolveRetryPlan,
  resolveSavePillState,
  sanitizeTaskFilters,
  SAVE_CONNECTION_ERROR_MESSAGE,
  saveFooterStatus,
  subscribeTodayDate,
  targetCountdown,
  TASK_FILTER_STATUS_LABELS,
  TASK_PRIORITY_LABELS,
  todayDate,
  toggleTaskCompletion,
  UNASSIGNED_FILTER,
  type PendingSaveRetry,
  type PlanningData,
  type PlanningTab,
  type PlanningTask,
  type PlanningTaskFilters,
  type Priority,
  type SavePlanningResult,
  type StatusFilterValue,
  type TaskStatus,
} from "@/lib/planning";
import {
  activeScenarioSelection,
  computeScheduleDiff,
  formatDayDelta,
  proposeWeddingSchedule,
  SCENARIOS,
  scenarioIdForTargetDate,
  TEMPLATE_MIN_DAYS,
  TEMPLATE_MIN_WEEKS,
  usesLegacyScenarioDates,
  WEDDING_QUICK_DATES,
  weddingScheduleFeasibility,
} from "@/lib/planning-template";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import {
  ArrowLeft,
  Calendar,
  Check,
  Close,
  Download,
  MoreHorizontal,
  Pencil,
  Trash,
} from "@/components/ui/icons";
import { PetaCanvas } from "@/components/peta/PetaCanvas";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { PlanningEditor } from "./PlanningEditor";
import { PlanningDateField } from "./PlanningDateField";
import { PlanningOverview } from "./PlanningOverview";
import {
  PlanningTaskSheet,
  type EditingTaskSession,
} from "./PlanningTaskSheet";
import { PlanningTimeline } from "./PlanningTimeline";
import { PlanningWeekly } from "./PlanningWeekly";
import { MilestoneHeader } from "./MilestoneHeader";
import { TaskList, type TaskEditOptions } from "./TaskRow";
import {
  formatDateRange,
  PlanningField,
  PlanningSelect,
  ProgressBar,
} from "./PlanningFields";
import "./planning.css";

const TABS: [PlanningTab, string][] = [
  ["dashboard", "Ringkasan"],
  ["susun", "Susun"],
  ["mingguan", "Mingguan"],
  ["timeline", "Timeline"],
  ["peta", "Peta"],
];

type TabFadeState = "none" | "left" | "right" | "both";
type Props = {
  flow: PlanningFlow;
  onSave: (plan: PlanningData) => Promise<void>;
  onBack: () => void;
  onEditFlow: () => void;
  onDeleteFlow: () => void;
  isRealtime: boolean;
  storageStatus: StorageStatus;
};

function readInitialMilestoneLink(plan: PlanningData): string | null {
  if (typeof window === "undefined") return null;
  return parseMilestoneLink(window.location.hash, window.location.search, plan);
}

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
  const [tab, setActiveTab] = useState<PlanningTab>(() =>
    defaultPlanningTab(plan, readInitialMilestoneLink(plan)),
  );
  const [menuOpen, setMenuOpen] = useState(false);
  const [tabFade, setTabFade] = useState<TabFadeState>("none");
  const [today, setToday] = useState<string>(() => todayDate());
  const [scenarioNotice, setScenarioNotice] = useState("");
  const scenarioNoticeTimerRef = useRef<number | null>(null);
  const menuWrapRef = useRef<HTMLDivElement>(null);
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const pageHeaderRef = useRef<HTMLElement>(null);
  const tabsScrollRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Partial<Record<PlanningTab, HTMLButtonElement | null>>>(
    {},
  );
  const previousStatusRef = useRef<Map<string, TaskStatus>>(new Map());

  const updateTabFade = useCallback(() => {
    const el = tabsScrollRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 1) {
      setTabFade("none");
      return;
    }
    const hasLeft = el.scrollLeft > 2;
    const hasRight = el.scrollLeft < maxScroll - 2;
    setTabFade(
      hasLeft && hasRight
        ? "both"
        : hasLeft
          ? "left"
          : hasRight
            ? "right"
            : "none",
    );
  }, []);

  const scrollTabIntoViewHorizontally = useCallback((targetTab: PlanningTab) => {
    const scroller = tabsScrollRef.current;
    const activeEl = tabRefs.current[targetTab];
    if (!scroller || !activeEl) return;
    const left = activeEl.offsetLeft;
    const right = left + activeEl.offsetWidth;
    if (left < scroller.scrollLeft) {
      scroller.scrollLeft = left;
    } else if (right > scroller.scrollLeft + scroller.clientWidth) {
      scroller.scrollLeft = right - scroller.clientWidth;
    }
  }, []);

  function showScenarioNotice(message: string) {
    setScenarioNotice(message);
    if (scenarioNoticeTimerRef.current !== null) {
      window.clearTimeout(scenarioNoticeTimerRef.current);
    }
    scenarioNoticeTimerRef.current = window.setTimeout(() => {
      setScenarioNotice("");
      scenarioNoticeTimerRef.current = null;
    }, 3000);
  }

  function setTab(
    next: PlanningTab,
    { focusTab = false, addMilestone = false } = {},
  ) {
    setInitialAddMilestone(addMilestone);
    setActiveTab(next);
    setMenuOpen(false);
    setScenarioNotice("");
    if (typeof window !== "undefined") {
      const header = pageHeaderRef.current;
      const tabBarTop = header
        ? Math.max(
            0,
            Math.round(header.getBoundingClientRect().bottom + window.scrollY),
          )
        : 0;
      if (window.scrollY > tabBarTop) {
        window.scrollTo({ top: tabBarTop });
      }
    }
    scrollTabIntoViewHorizontally(next);
    if (focusTab) {
      tabRefs.current[next]?.focus({ preventScroll: true });
    }
  }

  function handleTabKeyDown(
    event: ReactKeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % TABS.length;
    else if (event.key === "ArrowLeft")
      nextIndex = (index - 1 + TABS.length) % TABS.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = TABS.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    setTab(TABS[nextIndex][0], { focusTab: true });
  }

  function handleMenuKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      setMenuOpen(false);
      menuBtnRef.current?.focus();
      return;
    }
    if (event.key === "Tab") {
      setMenuOpen(false);
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>(
        '[role="menuitem"]',
      ) ?? [],
    ).filter((btn) => btn.offsetParent !== null);
    if (!items.length) return;
    event.preventDefault();
    const currentIndex = items.indexOf(
      document.activeElement as HTMLButtonElement,
    );
    const delta = event.key === "ArrowDown" ? 1 : -1;
    const nextIndex =
      currentIndex === -1
        ? 0
        : (currentIndex + delta + items.length) % items.length;
    items[nextIndex]?.focus();
  }

  const [openMilestoneIds, setOpenMilestoneIds] = useState<Set<string>>(() => {
    const initial = new Set<string>();
    const linked = readInitialMilestoneLink(plan);
    if (linked) initial.add(linked);
    else if (plan.milestones[0]) initial.add(plan.milestones[0].id);
    return initial;
  });
  const [focusedMilestone, setFocusedMilestone] = useState<{
    id: string;
    seq: number;
  } | null>(() => {
    const linked = readInitialMilestoneLink(plan);
    return linked ? { id: linked, seq: 1 } : null;
  });
  const [initialAddMilestone, setInitialAddMilestone] = useState(false);

  const handleAddMilestoneDone = useCallback(() => {
    setInitialAddMilestone(false);
  }, []);

  function startAddingMilestone() {
    setTab("susun", { addMilestone: true });
  }

  useEffect(() => {
    if (!menuOpen) return;
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>(
        '[role="menuitem"]',
      ) ?? [],
    ).filter((btn) => btn.offsetParent !== null);
    items[0]?.focus();

    const handlePointerDown = (event: PointerEvent) => {
      if (!menuWrapRef.current?.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [menuOpen]);

  useEffect(() => {
    scrollTabIntoViewHorizontally(tab);
    const raf = window.requestAnimationFrame(updateTabFade);
    return () => window.cancelAnimationFrame(raf);
  }, [tab, scrollTabIntoViewHorizontally, updateTabFade]);

  useEffect(() => {
    const unsubscribeToday = subscribeTodayDate(setToday);
    return () => {
      unsubscribeToday();
      if (scenarioNoticeTimerRef.current !== null) {
        window.clearTimeout(scenarioNoticeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const el = tabsScrollRef.current;
    if (!el) return;
    const raf = window.requestAnimationFrame(updateTabFade);
    window.addEventListener("resize", updateTabFade);
    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => updateTabFade())
        : null;
    observer?.observe(el);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", updateTabFade);
      observer?.disconnect();
    };
  }, [updateTabFade]);

  function openMilestoneInEditor(milestoneId: string) {
    setInitialAddMilestone(false);
    setSelectedId(null);
    setOpenMilestoneIds((prev) => {
      const next = new Set(prev);
      next.add(milestoneId);
      return next;
    });
    setActiveTab("susun");
    setFocusedMilestone((prev) => ({
      id: milestoneId,
      seq: (prev?.seq ?? 0) + 1,
    }));
    if (typeof window !== "undefined") {
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}${window.location.search}#milestone=${encodeURIComponent(milestoneId)}`,
      );
    }
  }
  const [filters, setFilters] =
    useState<PlanningTaskFilters>(EMPTY_TASK_FILTERS);
  const milestoneIdsKey = plan.milestones.map((m) => m.id).join("\0");
  const [prevMilestoneIdsKey, setPrevMilestoneIdsKey] =
    useState(milestoneIdsKey);
  if (milestoneIdsKey !== prevMilestoneIdsKey) {
    setPrevMilestoneIdsKey(milestoneIdsKey);
    const sanitized = sanitizeTaskFilters(plan, filters);
    if (sanitized.milestoneId !== filters.milestoneId) {
      setFilters(sanitized);
    }
  }
  const [previewTargetDate, setPreviewTargetDate] = useState<string | null>(
    null,
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingTask, setEditingTask] = useState<EditingTaskSession | null>(
    null,
  );
  const [returnMilestoneId, setReturnMilestoneId] = useState<string | null>(
    null,
  );
  const taskEditSeqRef = useRef(0);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const [pendingRetry, setPendingRetry] = useState<PendingSaveRetry | null>(
    null,
  );
  const [error, setError] = useState("");
  const [modalError, setModalError] = useState("");
  const [resetReasons, setResetReasons] = useState<Record<string, string>>({});
  const [targetDraft, setTargetDraft] = useState(plan.targetDate);
  const [isEditingTarget, setIsEditingTarget] = useState(false);
  const isWeddingTemplate = plan.templateId === "wedding";
  const counts = useMemo(() => planningCounts(plan), [plan]);
  const countdown = targetCountdown(plan.targetDate, today);
  const activeScenario = useMemo(() => activeScenarioSelection(plan), [plan]);
  const savePillState = resolveSavePillState({
    busy,
    saveFailed: pendingRetry !== null,
    storageStatus,
  });
  const footerSave = saveFooterStatus({ pillState: savePillState, isRealtime });
  const effectiveFilters = useMemo(
    () => sanitizeTaskFilters(plan, filters),
    [plan, filters],
  );
  const assignees = useMemo(() => extractAssigneeNames(plan), [plan]);
  const tasks = useMemo(
    () => filterPlanningTasks(plan, effectiveFilters),
    [plan, effectiveFilters],
  );
  const activeFilterChips = useMemo(
    () => buildActiveFilterChips(plan, effectiveFilters),
    [plan, effectiveFilters],
  );
  const hasFilters = hasActiveTaskFilters(effectiveFilters);
  const clearFilters = () => setFilters(EMPTY_TASK_FILTERS);
  const clearSingleFilter = (key: keyof PlanningTaskFilters) =>
    setFilters((prev) => ({ ...prev, [key]: "" }));
  const stages = useMemo(() => planningStages(plan, today), [plan, today]);
  const selectedIndex = plan.milestones.findIndex((m) => m.id === selectedId);
  const selected =
    selectedIndex >= 0 ? plan.milestones[selectedIndex] : undefined;
  const selectedTasks = useMemo(
    () =>
      selected
        ? plan.tasks
            .filter((t) => t.milestoneIds.includes(selected.id))
            .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
        : [],
    [plan.tasks, selected],
  );
  const proposal = useMemo(
    () =>
      previewTargetDate
        ? proposeWeddingSchedule(plan, previewTargetDate)
        : null,
    [plan, previewTargetDate],
  );
  const scheduleDiff = useMemo(
    () => (proposal ? computeScheduleDiff(plan, proposal) : null),
    [plan, proposal],
  );
  const targetFeasibility = useMemo(
    () =>
      plan.templateId === "wedding"
        ? weddingScheduleFeasibility(targetDraft)
        : null,
    [plan.templateId, targetDraft],
  );
  const isLegacyTargetDraft = useMemo(
    () => usesLegacyScenarioDates(plan, targetDraft),
    [plan, targetDraft],
  );
  const previewFeasibility = useMemo(
    () =>
      previewTargetDate ? weddingScheduleFeasibility(previewTargetDate) : null,
    [previewTargetDate],
  );
  const isLegacyPreview = useMemo(
    () =>
      previewTargetDate
        ? usesLegacyScenarioDates(plan, previewTargetDate)
        : false,
    [plan, previewTargetDate],
  );
  async function save(
    next: PlanningData,
    {
      inModal = false,
      inSheet = false,
      retry,
    }: {
      inModal?: boolean;
      inSheet?: boolean;
      retry?: PendingSaveRetry;
    } = {},
  ): Promise<SavePlanningResult> {
    const setErr = inModal ? setModalError : setError;
    const prepared = preparePlanningSave(plan, next, saving.current);
    if (!prepared.ok) {
      if (prepared.reason === "validation" && !inSheet) {
        setErr(prepared.message);
      }
      return prepared;
    }
    saving.current = true;
    setBusy(true);
    if (!inSheet) setErr("");
    try {
      await onSave(prepared.plan);
      setFilters((prev) => {
        const sanitized = sanitizeTaskFilters(prepared.plan, prev);
        return sanitized.milestoneId === prev.milestoneId ? prev : sanitized;
      });
      setPendingRetry(null);
      setError("");
      if (inModal) setModalError("");
      if (prepared.resets.length > 0) {
        setResetReasons((prev) => {
          const updated = { ...prev };
          for (const item of prepared.resets) {
            updated[item.milestoneId] = item.reason;
          }
          return updated;
        });
      }
      return { ok: true };
    } catch {
      setPendingRetry(
        retry ?? {
          kind: "snapshot",
          source: inModal ? "target-modal" : "inline",
          basePlan: plan,
          nextPlan: prepared.plan,
        },
      );
      if (!inSheet) setErr(SAVE_CONNECTION_ERROR_MESSAGE);
      return {
        ok: false,
        reason: "error",
        message: SAVE_CONNECTION_ERROR_MESSAGE,
      };
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  async function handleRetrySave() {
    if (!pendingRetry) return;
    const retry = pendingRetry;
    const resolved = resolveRetryPlan(plan, retry);
    if (!resolved) {
      setPendingRetry(null);
      setError(
        "Rencana sudah diperbarui di tempat lain. Periksa perubahan terbaru lalu simpan lagi.",
      );
      return;
    }
    const result = await save(resolved, {
      inModal: retry.source !== "inline",
      retry,
    });
    if (result.ok) {
      if (retry.source === "target-modal") {
        setTargetDraft(resolved.targetDate);
        setIsEditingTarget(false);
      } else if (retry.source === "scenario-modal") {
        setTargetDraft(resolved.targetDate);
        setPreviewTargetDate(null);
      }
    }
  }
  async function saveTargetDate() {
    const draft = targetDraft;
    const apply = (current: PlanningData) =>
      applyTargetDateChange(
        current,
        draft,
        current.templateId === "wedding"
          ? scenarioIdForTargetDate(draft)
          : undefined,
      );
    const next = apply(plan);
    const result = await save(next, {
      inModal: true,
      retry: { kind: "transform", source: "target-modal", apply },
    });
    if (result.ok) {
      setTargetDraft(next.targetDate);
      setIsEditingTarget(false);
    }
  }
  function closeTargetEditor() {
    if (busy) return;
    setIsEditingTarget(false);
    setModalError("");
    setTargetDraft(plan.targetDate);
    setPendingRetry((prev) => (prev?.source === "target-modal" ? null : prev));
  }
  function closeScenarioPreview() {
    if (busy) return;
    setPreviewTargetDate(null);
    setModalError("");
    setPendingRetry((prev) =>
      prev?.source === "scenario-modal" ? null : prev,
    );
  }
  function handleToggleTask(taskId: string, checked: boolean) {
    const apply = (current: PlanningData) =>
      toggleTaskCompletion(current, taskId, checked, previousStatusRef.current);
    void save(apply(plan), {
      retry: { kind: "transform", source: "inline", apply },
    });
  }
  function openTaskEditor(task: PlanningTask, options?: TaskEditOptions) {
    if (selectedId) {
      setReturnMilestoneId(selectedId);
      setSelectedId(null);
    } else {
      setReturnMilestoneId(null);
    }
    taskEditSeqRef.current += 1;
    setEditingTask({
      task,
      focusField: options?.focusField ?? "title",
      seq: taskEditSeqRef.current,
    });
  }
  function closeTaskEditor() {
    setEditingTask(null);
    if (returnMilestoneId) {
      const target = returnMilestoneId;
      setReturnMilestoneId(null);
      if (plan.milestones.some((m) => m.id === target)) {
        setSelectedId(target);
      }
    }
  }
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
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
  const showFilterBar =
    (tab === "mingguan" && plan.tasks.length > 0) ||
    (tab === "timeline" && plan.milestones.length > 0);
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
            <span className="t-wordmark planning-wordmark">
              Alur<span className="text-green">.</span>
            </span>
            <button
              type="button"
              onClick={onBack}
              className="planning-back"
              aria-label="Kembali ke semua alur"
            >
              <ArrowLeft width={16} height={16} />
              <span>Semua alur</span>
            </button>
          </div>
          <span className="planning-topbar-spacer" aria-hidden="true" />
          <div className="planning-actions">
            <span
              className="planning-save-pill"
              data-state={savePillState}
              role="status"
              aria-live="polite"
            >
              {savePillState === "saving" ? (
                <>
                  <span className="planning-save-dot" aria-hidden="true" />
                  <span>Menyimpan…</span>
                </>
              ) : savePillState === "error" ? (
                <>
                  <span className="planning-save-dot" aria-hidden="true" />
                  <span>Gagal menyimpan</span>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    className="planning-save-retry"
                    disabled={busy}
                    onClick={() => void handleRetrySave()}
                  >
                    Coba lagi
                  </button>
                </>
              ) : savePillState === "memory" ? (
                <>
                  <span className="planning-save-dot" aria-hidden="true" />
                  <span>Hanya di sesi ini</span>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    className="planning-save-retry"
                    onClick={exportJson}
                  >
                    Ekspor JSON
                  </button>
                </>
              ) : (
                <>
                  <Check width={13} height={13} />
                  <span>Tersimpan</span>
                </>
              )}
            </span>
            <button
              type="button"
              className="planning-topbar-btn planning-only-wide"
              onClick={onEditFlow}
            >
              Ubah alur
            </button>
            <div
              ref={menuWrapRef}
              className="planning-menu-wrap"
              onBlur={(event) => {
                // Ignore null relatedTarget: WebKit fires blur(null) on button mousedown before click.
                const next = event.relatedTarget as Node | null;
                if (menuOpen && next !== null && !event.currentTarget.contains(next)) {
                  setMenuOpen(false);
                }
              }}
            >
              <button
                ref={menuBtnRef}
                type="button"
                className="planning-icon-btn"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-controls="planning-flow-menu"
                aria-label="Lainnya"
                onClick={() => setMenuOpen((open) => !open)}
              >
                <MoreHorizontal width={20} height={20} />
              </button>
              {menuOpen && (
                <div
                  ref={menuRef}
                  id="planning-flow-menu"
                  role="menu"
                  aria-label="Lainnya"
                  className="planning-menu"
                  onKeyDown={handleMenuKeyDown}
                >
                  <button
                    type="button"
                    role="menuitem"
                    className="planning-only-narrow"
                    onClick={() => {
                      setMenuOpen(false);
                      onEditFlow();
                    }}
                  >
                    <Pencil width={16} height={16} />
                    <span>Ubah alur</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      exportJson();
                      setMenuOpen(false);
                    }}
                  >
                    <Download width={16} height={16} />
                    <span>Ekspor JSON</span>
                  </button>
                  <hr />
                  <button
                    type="button"
                    role="menuitem"
                    className="planning-menu-danger"
                    onClick={() => {
                      setMenuOpen(false);
                      onDeleteFlow();
                    }}
                  >
                    <Trash width={16} height={16} />
                    <span>Hapus alur</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>
      <section
        ref={pageHeaderRef}
        className="planning-page-header"
        aria-labelledby="planning-title"
      >
        <div className="planning-heading">
          <h1 id="planning-title">{flow.name}</h1>
          {flow.tujuan && <p className="planning-purpose">{flow.tujuan}</p>}
        </div>
        <div className="planning-meta">
          <button
            type="button"
            className="planning-target-btn"
            disabled={busy}
            aria-label={`${isWeddingTemplate ? "Tanggal pernikahan" : "Target selesai"} ${formatDate(plan.targetDate)}, ${countdown.label}. Ubah target`}
            onClick={() => {
              setTargetDraft(plan.targetDate);
              setModalError("");
              setIsEditingTarget(true);
            }}
          >
            <Calendar width={20} height={20} className="planning-target-cal" />
            <span className="planning-target-text">
              <span className="planning-target-lbl">
                {isWeddingTemplate ? "Tanggal pernikahan" : "Target selesai"}
              </span>
              <span className="planning-target-val">
                {formatDate(plan.targetDate)}
              </span>
            </span>
            <span
              className={`planning-target-count ${countdown.overdue ? "is-overdue" : ""}`}
            >
              {countdown.label}
              {countdown.sublabel && <small>{countdown.sublabel}</small>}
            </span>
            <Pencil width={16} height={16} className="planning-target-pen" />
          </button>
          {isWeddingTemplate && (
            <>
              <span className="planning-meta-sep" aria-hidden="true" />
              <div className="planning-scenario">
                <span
                  className="planning-scenario-lbl"
                  id="planning-scenario-label"
                >
                  Skenario
                </span>
                <div
                  className="planning-seg"
                  role="group"
                  aria-labelledby="planning-scenario-label"
                >
                  {(
                    [
                      ["march", "Maret", SCENARIOS.march.targetDate],
                      ["may", "Mei", SCENARIOS.may.targetDate],
                    ] as const
                  ).map(([id, label, date]) => {
                    const active = activeScenario === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        disabled={busy}
                        aria-pressed={active}
                        onClick={() => {
                          if (plan.targetDate === date) {
                            showScenarioNotice("Skenario ini sudah aktif.");
                            return;
                          }
                          setScenarioNotice("");
                          setModalError("");
                          setPreviewTargetDate(date);
                        }}
                      >
                        {active && (
                          <Check
                            width={14}
                            height={14}
                            className="planning-seg-tick"
                          />
                        )}
                        <span>{label}</span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    disabled={busy}
                    aria-pressed={activeScenario === "custom"}
                    onClick={() => {
                      setTargetDraft(plan.targetDate);
                      setModalError("");
                      setIsEditingTarget(true);
                    }}
                  >
                    {activeScenario === "custom" && (
                      <Check
                        width={14}
                        height={14}
                        className="planning-seg-tick"
                      />
                    )}
                    <span>
                      {activeScenario === "custom"
                        ? `Lain: ${formatShortDate(plan.targetDate)}`
                        : "Tanggal lain…"}
                    </span>
                  </button>
                </div>
              </div>
            </>
          )}
          <span className="planning-meta-sep" aria-hidden="true" />
          <p className="planning-counts">
            <strong>{counts.milestones}</strong> milestone ·{" "}
            <strong>{counts.weeks}</strong> minggu ·{" "}
            <strong>{counts.tasks}</strong> tugas
          </p>
          <div className="planning-progress">
            <span className="planning-progress-pct">{counts.percent}%</span>
            <div className="planning-progress-bar">
              <ProgressBar
                percent={counts.percent}
                label="Progres keseluruhan rencana"
              />
            </div>
            <span className="planning-progress-ratio">
              {counts.done}/{counts.tasks} tugas
            </span>
          </div>
        </div>
      </section>
      <nav className="planning-tabs-wrap" aria-label="Tampilan rencana">
        <div className="planning-tabs-inner">
          <div
            ref={tabsScrollRef}
            className="planning-tabs-scroll"
            data-fade={tabFade}
            onScroll={updateTabFade}
          >
            <div
              className="planning-tabs"
              role="tablist"
              aria-label="Tampilan rencana"
            >
              {TABS.map(([id, label], index) => (
                <button
                  key={id}
                  ref={(el) => {
                    tabRefs.current[id] = el;
                  }}
                  type="button"
                  role="tab"
                  id={`planning-tab-${id}`}
                  aria-selected={tab === id}
                  aria-controls="planning-tabpanel"
                  tabIndex={tab === id ? 0 : -1}
                  className="planning-tab"
                  onClick={() => setTab(id)}
                  onKeyDown={(event) => handleTabKeyDown(event, index)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </nav>
      <main
        id="planning-main"
        tabIndex={-1}
        className={tab === "peta" ? "planning-map-main" : "planning-main"}
      >
        <div
          id="planning-tabpanel"
          role="tabpanel"
          aria-labelledby={`planning-tab-${tab}`}
          className={tab === "peta" ? "planning-map-tabpanel" : undefined}
        >
        {error && (
          <p role="alert" className="planning-error">
            {error}
          </p>
        )}
        {tab === "dashboard" && (
          <PlanningOverview
            plan={plan}
            today={today}
            busy={busy}
            onToggleTask={handleToggleTask}
            onEditTask={openTaskEditor}
            onSelectMilestone={setSelectedId}
            onGoToMilestone={openMilestoneInEditor}
            onAddMilestone={startAddingMilestone}
            onTimeline={() => setTab("timeline")}
            onWeekly={() => setTab("mingguan")}
            onEdit={() => setTab("susun")}
          />
        )}
        {tab === "peta" && (
          <>
            <p className="planning-map-hint">
              Ketuk milestone untuk detail. Ikon di pojok simpul melipat tugas.
              Jadwal paralel dapat dilihat di Timeline.
            </p>
            <ErrorBoundary
              fallback={
                <div className="planning-empty">
                  <h2>Peta belum dapat ditampilkan</h2>
                  <p>Data tetap tersedia di Susun.</p>
                  <Button onClick={() => setTab("susun")}>Buka Susun</Button>
                </div>
              }
            >
              <PetaCanvas
                stages={stages}
                flowName={flow.name}
                sequential={false}
                onSelectStage={setSelectedId}
                onGoToSusun={() => setTab("susun")}
                labels={{
                  itemUnit: "tugas",
                  showPercent: true,
                  emptyTitle: "Belum ada milestone",
                  emptyBody:
                    "Peta menampilkan milestone sebagai simpul dan tugas di bawahnya di atas kanvas yang bisa digeser. Tambahkan milestone pertama di Susun.",
                  emptyCta: "Buka Susun",
                  hint: "Ketuk milestone untuk detail · ikon di pojok simpul untuk melipat · geser peta · cubit/gulir zoom",
                }}
              />
            </ErrorBoundary>
          </>
        )}
        {tab === "susun" && (
          <PlanningEditor
            plan={plan}
            today={today}
            onSave={save}
            onToggleTask={handleToggleTask}
            onEditTask={openTaskEditor}
            busy={busy}
            resetReasons={resetReasons}
            onDismissResetReason={(milestoneId) =>
              setResetReasons((prev) => {
                const next = { ...prev };
                delete next[milestoneId];
                return next;
              })
            }
            openMilestoneIds={openMilestoneIds}
            onToggleMilestoneOpen={(milestoneId, isOpen) =>
              setOpenMilestoneIds((prev) => {
                if (prev.has(milestoneId) === isOpen) return prev;
                const next = new Set(prev);
                if (isOpen) next.add(milestoneId);
                else next.delete(milestoneId);
                return next;
              })
            }
            focusedMilestone={focusedMilestone}
            initialAddMilestone={initialAddMilestone}
            onAddMilestoneHandled={handleAddMilestoneDone}
          />
        )}
        {(tab === "timeline" || tab === "mingguan") && (
          <>
            {showFilterBar && (
              <section
                className="planning-filter-bar"
                aria-label="Filter tugas"
                data-filter-bar
              >
                <div className="planning-filter-bar-head">
                  <span className="planning-filter-bar-title">
                    Filter tugas
                  </span>
                  <span
                    className="planning-filter-bar-count"
                    role="status"
                    aria-live="polite"
                    data-filter-count
                  >
                    {hasFilters
                      ? `Menampilkan ${tasks.length} dari ${plan.tasks.length} tugas`
                      : `Semua ${plan.tasks.length} tugas`}
                  </span>
                </div>
                <div className="planning-filter-fields">
                  <PlanningField label="Milestone">
                    <PlanningSelect
                      value={effectiveFilters.milestoneId}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          milestoneId: e.target.value,
                        }))
                      }
                    >
                      <option value="">Semua milestone</option>
                      {plan.milestones.map((m, idx) => (
                        <option key={m.id} value={m.id}>
                          {String(idx + 1).padStart(2, "0")} {m.name}
                        </option>
                      ))}
                    </PlanningSelect>
                  </PlanningField>
                  <PlanningField label="Penanggung jawab">
                    <PlanningSelect
                      value={effectiveFilters.assignee}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          assignee: e.target.value,
                        }))
                      }
                    >
                      <option value="">Semua orang</option>
                      {assignees.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                      {effectiveFilters.assignee &&
                        effectiveFilters.assignee !== UNASSIGNED_FILTER &&
                        !assignees.includes(effectiveFilters.assignee) && (
                          <option value={effectiveFilters.assignee}>
                            {effectiveFilters.assignee}
                          </option>
                        )}
                      <option value={UNASSIGNED_FILTER}>
                        Tanpa penanggung jawab
                      </option>
                    </PlanningSelect>
                  </PlanningField>
                  <PlanningField label="Status">
                    <PlanningSelect
                      value={effectiveFilters.status}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          status: e.target.value as StatusFilterValue,
                        }))
                      }
                    >
                      <option value="">Semua status</option>
                      {(
                        ["open", "todo", "in_progress", "done"] as const
                      ).map((key) => (
                        <option key={key} value={key}>
                          {TASK_FILTER_STATUS_LABELS[key]}
                        </option>
                      ))}
                    </PlanningSelect>
                  </PlanningField>
                  <PlanningField label="Prioritas">
                    <PlanningSelect
                      value={effectiveFilters.priority}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          priority: e.target.value as "" | Priority,
                        }))
                      }
                    >
                      <option value="">Semua prioritas</option>
                      {(["P0", "P1"] as const).map((key) => (
                        <option key={key} value={key}>
                          {TASK_PRIORITY_LABELS[key]}
                        </option>
                      ))}
                    </PlanningSelect>
                  </PlanningField>
                </div>
                {activeFilterChips.length > 0 && (
                  <div
                    className="planning-active-filters"
                    role="group"
                    aria-label="Filter aktif"
                    data-active-filters
                  >
                    {activeFilterChips.map((chip) => (
                      <span
                        key={chip.key}
                        className="planning-active-chip"
                        data-active-filter={chip.key}
                      >
                        <span className="planning-active-chip-text">
                          <strong>{chip.label}:</strong> {chip.valueLabel}
                        </span>
                        <button
                          type="button"
                          className="planning-active-chip-remove"
                          aria-label={`Hapus filter ${chip.label}: ${chip.valueLabel}`}
                          onClick={() => clearSingleFilter(chip.key)}
                        >
                          <Close width={14} height={14} />
                        </button>
                      </span>
                    ))}
                    <button
                      type="button"
                      className="planning-filter-reset"
                      onClick={clearFilters}
                    >
                      Kosongkan filter
                    </button>
                  </div>
                )}
              </section>
            )}
            {tab === "timeline" ? (
              <PlanningTimeline
                plan={plan}
                tasks={tasks}
                today={today}
                busy={busy}
                milestoneId={effectiveFilters.milestoneId}
                hasFilters={hasFilters}
                onSelectMilestone={setSelectedId}
                onEditTask={openTaskEditor}
                onGoToSusun={() => setTab("susun")}
                onClearFilters={clearFilters}
              />
            ) : (
              <PlanningWeekly
                plan={plan}
                tasks={tasks}
                today={today}
                busy={busy}
                onToggleTask={handleToggleTask}
                onEditTask={openTaskEditor}
                onGoToSusun={() => setTab("susun")}
                onClearFilters={clearFilters}
                hasFilters={hasFilters}
              />
            )}
          </>
        )}
        {tab !== "peta" && (
          <footer className="planning-save-status" role="status">
            {footerSave.showCheck && <Check width={14} height={14} />}
            {footerSave.text}
          </footer>
        )}
        </div>
      </main>
      <div role="status" aria-live="polite">
        {scenarioNotice && (
          <div className="planning-toast">{scenarioNotice}</div>
        )}
      </div>
      <Sheet
        isOpen={isEditingTarget}
        onClose={closeTargetEditor}
        title={
          plan.templateId === "wedding"
            ? "Ubah tanggal pernikahan"
            : "Tentukan target rencana"
        }
        footer={
          <>
            {modalError && (
              <p role="alert" className="t-body mb-3 text-danger">
                {modalError}
              </p>
            )}
            <div className="flex flex-wrap gap-3">
              <Button
                variant="sekunder"
                disabled={busy}
                onClick={closeTargetEditor}
              >
                Batal
              </Button>
              {plan.templateId === "wedding" && (
                <Button
                  variant="sekunder"
                  disabled={
                    busy ||
                    !isCalendarDate(targetDraft) ||
                    (!isLegacyTargetDraft && targetFeasibility?.level === "err")
                  }
                  onClick={() => {
                    setIsEditingTarget(false);
                    setModalError("");
                    setPreviewTargetDate(targetDraft);
                  }}
                >
                  Tinjau perubahan jadwal
                </Button>
              )}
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
        {plan.templateId === "wedding" && (
          <div className="flex flex-col gap-2">
            <span className="t-label text-ink">Pilihan cepat</span>
            <div
              role="group"
              aria-label="Pilihan cepat tanggal pernikahan"
              className="flex flex-wrap gap-2"
            >
              {WEDDING_QUICK_DATES.map((quick) => {
                const active = targetDraft === quick.date;
                return (
                  <button
                    key={quick.date}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setTargetDraft(quick.date)}
                    className={`t-body-sm inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3 py-2 font-medium transition-colors ${
                      active
                        ? "border-green bg-green-soft text-green-deep"
                        : "border-[#8b857b] bg-surface text-ink hover:bg-paper"
                    }`}
                  >
                    {active && <Check width={14} height={14} />}
                    {quick.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <PlanningDateField
          label="Tanggal target"
          value={targetDraft}
          onChange={setTargetDraft}
        />
        {plan.templateId === "wedding" &&
          isCalendarDate(targetDraft) &&
          (isLegacyTargetDraft ? (
            <div
              role="status"
              className="t-body-sm rounded-lg border border-line bg-paper px-3.5 py-3 text-muted"
            >
              <strong className="font-semibold text-ink">
                Jadwal skenario tetap tersimpan.
              </strong>{" "}
              Pilihan ini memakai tanggal skenario yang tersimpan di rencana ini
              dan tidak dipadatkan ulang dari hari ini.
            </div>
          ) : (
            targetFeasibility && (
              <div
                role="status"
                className={`t-body-sm rounded-lg px-3.5 py-3 ${
                  targetFeasibility.level === "err"
                    ? "border border-dashed border-[#8b857b] bg-line-2 text-ink"
                    : targetFeasibility.level === "warn"
                      ? "border-l-2 border-amber-rule bg-amber-soft text-amber-ink"
                      : "bg-green-soft text-green-deep"
                }`}
              >
                {targetFeasibility.level === "err" ? (
                  <>
                    <strong className="font-semibold">
                      Tanggal terlalu dekat.
                    </strong>{" "}
                    Untuk menghitung ulang jadwal template, pilih minimal 2
                    minggu dari hari ini (
                    {formatDate(addDays(todayDate(), TEMPLATE_MIN_DAYS))} atau
                    sesudahnya).
                  </>
                ) : targetFeasibility.level === "warn" ? (
                  <>
                    <strong className="font-semibold">
                      Terlalu sedikit minggu: hanya {targetFeasibility.weeks}{" "}
                      minggu sampai {formatDate(targetDraft)}.
                    </strong>{" "}
                    Template butuh sekitar {TEMPLATE_MIN_WEEKS} minggu.
                  </>
                ) : (
                  <>
                    <strong className="font-semibold">
                      {targetFeasibility.weeks} minggu tersedia.
                    </strong>{" "}
                    Pilih “Tinjau perubahan jadwal” untuk melihat setiap
                    perubahan sebelum diterapkan.
                  </>
                )}
              </div>
            )
          ))}
        <p className="t-body text-muted">
          Mengubah target saja tidak menggeser tanggal milestone atau tugas.
        </p>
      </Sheet>
      <Sheet
        isOpen={previewTargetDate !== null}
        onClose={closeScenarioPreview}
        title="Tinjau perubahan jadwal"
        isWide
        footer={
          proposal && (
            <>
              {modalError && (
                <p role="alert" className="t-body mb-3 text-danger">
                  {modalError}
                </p>
              )}
              <div className="flex gap-3">
                <Button
                  variant="sekunder"
                  disabled={busy}
                  onClick={closeScenarioPreview}
                >
                  Batal
                </Button>
                <Button
                  className="flex-1"
                  disabled={
                    busy ||
                    (!isLegacyPreview && previewFeasibility?.level === "err")
                  }
                  onClick={async () => {
                    const targetDate = previewTargetDate;
                    if (!targetDate) return;
                    const apply = (current: PlanningData) =>
                      proposeWeddingSchedule(current, targetDate);
                    const result = await save(proposal, {
                      inModal: true,
                      retry: {
                        kind: "transform",
                        source: "scenario-modal",
                        apply,
                      },
                    });
                    if (result.ok) {
                      setTargetDraft(proposal.targetDate);
                      setPreviewTargetDate(null);
                    }
                  }}
                >
                  {busy ? "Menyimpan…" : "Terapkan jadwal"}
                </Button>
              </div>
            </>
          )
        }
      >
        {proposal && scheduleDiff && previewTargetDate && (
          <>
            <p className="t-body-sm text-muted">
              {isLegacyPreview ? (
                <>
                  Usulan memakai jadwal skenario tetap untuk target{" "}
                  <strong className="text-ink">
                    {formatDate(proposal.targetDate)}
                  </strong>{" "}
                  ({formatDayDelta(scheduleDiff.targetDeltaDays)}). Status
                  selesai, penanggung jawab, catatan, dan ketergantungan tetap
                  tersimpan. Tugas tambahan tanpa jadwal skenario tidak
                  bergeser.
                </>
              ) : (
                <>
                  Usulan jadwal untuk target{" "}
                  <strong className="text-ink">
                    {formatDate(proposal.targetDate)}
                  </strong>{" "}
                  ({formatDayDelta(scheduleDiff.targetDeltaDays)}). Tugas
                  selesai, penanggung jawab, catatan, dan ketergantungan tetap
                  tersimpan. Tugas buatanmu sendiri tidak bergeser.
                </>
              )}
            </p>
            {isLegacyPreview ? (
              <div
                role="status"
                className="t-body-sm rounded-lg border border-line bg-paper px-3.5 py-3 text-muted"
              >
                <strong className="font-semibold text-ink">
                  Jadwal skenario tetap tersimpan.
                </strong>{" "}
                Pratinjau ini menerapkan tanggal skenario yang tersimpan pada
                rencana ini tanpa memadatkan ulang rentang dari hari ini.
              </div>
            ) : (
              previewFeasibility &&
              previewFeasibility.level !== "ok" && (
                <div
                  role="status"
                  className={`t-body-sm rounded-lg px-3.5 py-3 ${
                    previewFeasibility.level === "err"
                      ? "border border-dashed border-[#8b857b] bg-line-2 text-ink"
                      : previewFeasibility.level === "warn"
                        ? "border-l-2 border-amber-rule bg-amber-soft text-amber-ink"
                        : "bg-green-soft text-green-deep"
                  }`}
                >
                  {previewFeasibility.level === "err" ? (
                    <>
                      <strong className="font-semibold">
                        Tanggal terlalu dekat.
                      </strong>{" "}
                      Pilih tanggal minimal 2 minggu dari hari ini.
                    </>
                  ) : previewFeasibility.level === "warn" ? (
                    <>
                      <strong className="font-semibold">
                        Terlalu sedikit minggu: hanya {previewFeasibility.weeks}{" "}
                        minggu sampai {formatDate(proposal.targetDate)}.
                      </strong>{" "}
                      Template butuh sekitar {TEMPLATE_MIN_WEEKS} minggu,
                      sehingga semua rentang dipadatkan.
                    </>
                  ) : (
                    <>
                      <strong className="font-semibold">
                        {previewFeasibility.weeks} minggu tersedia.
                      </strong>{" "}
                      Rentang milestone dipadatkan mulai dari hari ini.
                    </>
                  )}
                </div>
              )
            )}
            {scheduleDiff.handEditedMilestones.length > 0 && (
              <div
                role="status"
                className="t-body-sm rounded-lg border-l-2 border-amber-rule bg-amber-soft px-3.5 py-3 text-amber-ink"
              >
                <strong className="font-semibold">
                  Tanggal milestone yang kamu ubah manual akan diganti:
                </strong>{" "}
                {scheduleDiff.handEditedMilestones
                  .map((m) => {
                    const idx =
                      plan.milestones.findIndex((x) => x.id === m.id) + 1;
                    return `${String(idx).padStart(2, "0")} ${m.name} (${formatDateRange(m.startDate, m.endDate)})`;
                  })
                  .join(", ")}
                .
              </div>
            )}
            <div className="planning-diff-wrap">
              <table className="planning-diff-table">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Saat ini</th>
                    <th>Usulan</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>
                      <strong>Tanggal pernikahan</strong>
                      <span className="planning-diff-delta">
                        {formatDayDelta(scheduleDiff.targetDeltaDays)}
                      </span>
                    </td>
                    <td>{formatDate(plan.targetDate)}</td>
                    <td className="planning-diff-new">
                      {formatDate(proposal.targetDate)}
                    </td>
                  </tr>
                  {scheduleDiff.milestoneChanges.map((change, idx) => (
                    <tr key={change.after.id}>
                      <td>
                        <span className="planning-diff-num">
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                        <strong>{change.after.name}</strong>
                        <span className="planning-diff-delta">
                          {change.changed
                            ? change.startDeltaDays === change.endDeltaDays
                              ? formatDayDelta(change.endDeltaDays)
                              : `mulai ${formatDayDelta(change.startDeltaDays)}, selesai ${formatDayDelta(change.endDeltaDays)}`
                            : "tetap"}
                          {change.handEdited && change.changed && (
                            <span className="planning-diff-manual">
                              {" "}
                              · diubah manual
                            </span>
                          )}
                        </span>
                      </td>
                      <td>
                        {formatDateRange(
                          change.before.startDate,
                          change.before.endDate,
                        )}
                      </td>
                      <td className="planning-diff-new">
                        {formatDateRange(
                          change.after.startDate,
                          change.after.endDate,
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div>
              <h3 className="t-seksi mb-2">
                Tugas yang bergeser ({scheduleDiff.taskChanges.length})
              </h3>
              {scheduleDiff.taskChanges.length > 0 ? (
                <div className="planning-diff-wrap">
                  <table className="planning-diff-table">
                    <thead>
                      <tr>
                        <th>Tugas</th>
                        <th>Saat ini</th>
                        <th>Usulan</th>
                      </tr>
                    </thead>
                    <tbody>
                      {plan.milestones.map((m, idx) => {
                        const rows = scheduleDiff.taskChanges.filter(
                          (c) => c.after.milestoneIds[0] === m.id,
                        );
                        if (!rows.length) return null;
                        return [
                          <tr key={`hdr-${m.id}`} className="planning-diff-group">
                            <th colSpan={3}>
                              <span className="planning-diff-num">
                                {String(idx + 1).padStart(2, "0")}
                              </span>
                              {m.name}
                            </th>
                          </tr>,
                          ...rows.map((c) => (
                            <tr key={c.after.id}>
                              <td>
                                <span>{c.after.title}</span>
                                <span className="planning-diff-delta">
                                  {c.startDeltaDays !== null &&
                                  c.startDeltaDays !== c.dueDeltaDays
                                    ? `mulai ${formatDayDelta(c.startDeltaDays)}, tenggat ${formatDayDelta(c.dueDeltaDays)}`
                                    : formatDayDelta(c.dueDeltaDays)}
                                </span>
                              </td>
                              <td>
                                {c.before.startDate
                                  ? formatDateRange(
                                      c.before.startDate,
                                      c.before.dueDate,
                                    )
                                  : formatDate(c.before.dueDate)}
                              </td>
                              <td className="planning-diff-new">
                                {c.after.startDate
                                  ? formatDateRange(
                                      c.after.startDate,
                                      c.after.dueDate,
                                    )
                                  : formatDate(c.after.dueDate)}
                              </td>
                            </tr>
                          )),
                        ];
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="t-body-sm text-muted">
                  Tidak ada tugas yang bergeser.
                </p>
              )}
            </div>
          </>
        )}
      </Sheet>
      <PlanningTaskSheet
        plan={plan}
        today={today}
        session={editingTask}
        busy={busy}
        onSave={(next) => save(next, { inSheet: true })}
        onClose={closeTaskEditor}
      />
      <Sheet
        isOpen={!!selected}
        onClose={() => setSelectedId(null)}
        title={
          selected
            ? `${String(selectedIndex + 1).padStart(2, "0")} ${selected.name}`
            : "Milestone"
        }
        isWide
        footer={
          selected && (
            <Button
              className="w-full"
              onClick={() => openMilestoneInEditor(selected.id)}
            >
              Lihat di Susun
            </Button>
          )
        }
      >
        {selected && (
          <>
            <MilestoneHeader
              milestone={selected}
              index={selectedIndex}
              plan={plan}
              variant="detail"
              hideTitle
            />
            {selected.description && (
              <p className="t-body text-muted">{selected.description}</p>
            )}
            <div>
              <h3 className="t-seksi mb-2">Tugas</h3>
              <div className="planning-surface-card">
                <TaskList
                  tasks={selectedTasks}
                  plan={plan}
                  today={today}
                  busy={busy}
                  onToggle={handleToggleTask}
                  onEdit={openTaskEditor}
                  emptyMessage="Belum ada tugas di milestone ini."
                />
              </div>
            </div>
            <div>
              <h3 className="t-seksi mb-3">Kriteria selesai</h3>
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
              {resetReasons[selected.id] && (
                <div className="planning-dod-reset mt-3" role="status">
                  <p>
                    <strong>Tanda kriteria dibuka lagi.</strong>{" "}
                    {resetReasons[selected.id]}
                  </p>
                </div>
              )}
            </div>
            <p className="t-body-sm text-muted">
              {selected.manuallyApproved &&
              canApproveMilestone(plan, selected).canApprove
                ? "Kriteria selesai terpenuhi."
                : canApproveMilestone(plan, selected).reason}{" "}
              {
                plan.tasks.filter(
                  (t) =>
                    t.milestoneIds.includes(selected.id) &&
                    t.status !== "done" &&
                    blockedBy(plan, t).length > 0,
                ).length
              }{" "}
              tugas menunggu tugas lain.
            </p>
          </>
        )}
      </Sheet>
    </div>
  );
}
