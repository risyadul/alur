import {
  memo,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import {
  buildDependencyGroups,
  isSameDependencyDraft,
  type PlanningData,
  type PlanningTask,
} from "@/lib/planning";
import { Check, Close, Search } from "@/components/ui/icons";
import { CONTROL } from "./PlanningFields";

type Props = {
  plan: PlanningData;
  draft: PlanningTask;
  today: string;
  disabled?: boolean;
  onChangeDependencies: (nextIds: string[]) => void;
};

/**
 * Searchable dependency picker ("Menunggu tugas lain"):
 * - Selected dependencies rendered as keyboard-removable chips
 * - Accessible combobox + multi-select listbox grouped by milestone
 * - Shows due date, status, and assignee per candidate
 * - Disables candidates that would create a cycle with an inline Indonesian reason
 */
function DependencyPickerInner({
  plan,
  draft,
  today,
  disabled = false,
  onChangeDependencies,
}: Props) {
  const baseId = useId();
  const [query, setQuery] = useState("");
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const chipRemoveRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const optionRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const pendingChipFocusRef = useRef<
    { kind: "chip"; id: string } | { kind: "search" } | null
  >(null);

  const tasksById = useMemo(
    () => new Map(plan.tasks.map((t) => [t.id, t])),
    [plan.tasks],
  );

  const selectedTasks = useMemo(
    () =>
      draft.dependencies
        .map((id) => tasksById.get(id))
        .filter((t): t is PlanningTask => t !== undefined),
    [draft.dependencies, tasksById],
  );

  useEffect(() => {
    const target = pendingChipFocusRef.current;
    if (!target) return;
    pendingChipFocusRef.current = null;
    if (target.kind === "search") {
      searchInputRef.current?.focus();
    } else {
      const btn = chipRemoveRefs.current.get(target.id);
      if (btn) btn.focus();
      else searchInputRef.current?.focus();
    }
  }, [selectedTasks]);

  const depDraftSlice = useMemo<PlanningTask>(
    () => ({
      id: draft.id,
      title: draft.title,
      milestoneIds: draft.milestoneIds,
      priority: draft.priority,
      status: draft.status,
      startDate: draft.startDate,
      dueDate: draft.dueDate,
      dependencies: draft.dependencies,
    }),
    [
      draft.id,
      draft.title,
      draft.milestoneIds,
      draft.priority,
      draft.status,
      draft.startDate,
      draft.dueDate,
      draft.dependencies,
    ],
  );

  const result = useMemo(
    () => buildDependencyGroups(plan, depDraftSlice, query, today),
    [plan, depDraftSlice, query, today],
  );

  const flatCandidates = useMemo(
    () => result.groups.flatMap((g) => g.candidates),
    [result.groups],
  );

  const resolvedActiveId = useMemo(() => {
    if (!activeTaskId) return null;
    return flatCandidates.some((c) => c.task.id === activeTaskId)
      ? activeTaskId
      : null;
  }, [activeTaskId, flatCandidates]);

  const searchId = `${baseId}-search`;
  const listboxId = `${baseId}-listbox`;
  const activeOptionDomId = resolvedActiveId
    ? `${baseId}-opt-${resolvedActiveId}`
    : undefined;

  function toggleDependency(taskId: string) {
    if (disabled) return;
    const isSelected = draft.dependencies.includes(taskId);
    if (isSelected) {
      onChangeDependencies(draft.dependencies.filter((id) => id !== taskId));
    } else {
      onChangeDependencies([...draft.dependencies, taskId]);
    }
  }

  function removeChipAt(index: number, taskId: string) {
    if (disabled) return;
    const remainingSelected = selectedTasks.filter((t) => t.id !== taskId);
    if (remainingSelected.length === 0) {
      pendingChipFocusRef.current = { kind: "search" };
    } else {
      const nextChip =
        remainingSelected[
          Math.min(Math.max(index, 0), remainingSelected.length - 1)
        ];
      pendingChipFocusRef.current = { kind: "chip", id: nextChip.id };
    }
    onChangeDependencies(draft.dependencies.filter((id) => id !== taskId));
  }

  function moveActive(delta: 1 | -1) {
    if (!flatCandidates.length) return;
    const currentIndex = resolvedActiveId
      ? flatCandidates.findIndex((c) => c.task.id === resolvedActiveId)
      : -1;
    const nextIndex =
      currentIndex === -1
        ? delta === 1
          ? 0
          : flatCandidates.length - 1
        : (currentIndex + delta + flatCandidates.length) %
          flatCandidates.length;
    const target = flatCandidates[nextIndex];
    if (!target) return;
    setActiveTaskId(target.task.id);
    optionRefs.current.get(target.task.id)?.scrollIntoView({
      block: "nearest",
    });
  }

  function handleSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      moveActive(1);
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      moveActive(-1);
      return;
    }
    if (event.key === "Enter") {
      if (!resolvedActiveId) return;
      event.preventDefault();
      const active = flatCandidates.find(
        (c) => c.task.id === resolvedActiveId,
      );
      if (active && !active.disabled) {
        toggleDependency(active.task.id);
      }
      return;
    }
    if (event.key === "Escape" && query.length > 0) {
      event.preventDefault();
      event.stopPropagation();
      setQuery("");
      setActiveTaskId(null);
    }
  }

  return (
    <div className="planning-dep-picker" data-dep-picker>
      <p className="t-desk text-muted">
        Tugas ini baru bisa dikerjakan setelah tugas yang dipilih selesai.
      </p>

      {result.existingCycleWarning && (
        <div
          role="alert"
          data-dep-existing-cycle
          className="rounded-lg border-l-2 border-amber-rule bg-amber-soft px-3 py-2 text-xs leading-relaxed text-amber-ink"
        >
          {result.existingCycleWarning}
        </div>
      )}

      <div
        className="planning-dep-selected"
        data-dep-selected
        aria-label="Tugas yang ditunggu"
      >
        {selectedTasks.length === 0 ? (
          <span className="t-body-sm text-muted">
            Belum menunggu tugas apa pun.
          </span>
        ) : (
          selectedTasks.map((task, index) => (
            <span
              key={task.id}
              className="planning-dep-chip"
              data-dep-chip={task.id}
            >
              <span className="planning-dep-chip-label">{task.title}</span>
              <button
                ref={(el) => {
                  if (el) chipRemoveRefs.current.set(task.id, el);
                  else chipRemoveRefs.current.delete(task.id);
                }}
                type="button"
                className="planning-dep-chip-remove"
                disabled={disabled}
                aria-label={`Lepas ketergantungan: ${task.title}`}
                onClick={() => removeChipAt(index, task.id)}
              >
                <Close width={14} height={14} />
              </button>
            </span>
          ))
        )}
      </div>

      {result.totalCandidates === 0 ? (
        <div className="planning-dep-list">
          <p className="planning-dep-empty" data-dep-empty="no-other-tasks">
            Belum ada tugas lain.
          </p>
        </div>
      ) : (
        <>
          <div className="planning-field-stack">
            <label htmlFor={searchId} className="t-label text-ink">
              Cari tugas
            </label>
            <div className="planning-dep-search">
              <Search
                width={16}
                height={16}
                className="planning-dep-search-icon"
              />
              <input
                ref={searchInputRef}
                id={searchId}
                type="search"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={true}
                aria-controls={listboxId}
                aria-activedescendant={activeOptionDomId}
                className={`${CONTROL} pl-9`}
                value={query}
                disabled={disabled}
                placeholder="Ketik judul tugas"
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveTaskId(null);
                }}
                onKeyDown={handleSearchKeyDown}
              />
            </div>
          </div>

          <div
            id={listboxId}
            role="listbox"
            aria-multiselectable="true"
            aria-label="Pilihan tugas, dikelompokkan per milestone"
            className="planning-dep-list"
            data-dep-listbox
          >
            {result.matchedCount === 0 ? (
              <p className="planning-dep-empty" data-dep-empty="no-match">
                Tidak ada tugas yang cocok dengan “{query.trim()}”.
              </p>
            ) : (
              result.groups.map((group) => {
                const groupHeaderId = `${baseId}-grp-${group.milestoneId}`;
                return (
                  <div
                    key={group.milestoneId}
                    role="group"
                    aria-labelledby={groupHeaderId}
                    data-dep-group={group.milestoneId}
                  >
                    <div
                      id={groupHeaderId}
                      role="presentation"
                      className="planning-dep-group-head"
                    >
                      <span className="planning-dep-group-num">
                        {group.milestoneNumber}
                      </span>
                      <span>{group.milestoneName}</span>
                    </div>
                    {group.candidates.map((cand) => {
                      const optionId = `${baseId}-opt-${cand.task.id}`;
                      const reasonId = `${baseId}-why-${cand.task.id}`;
                      const isActive = resolvedActiveId === cand.task.id;
                      return (
                        <div
                          key={cand.task.id}
                          ref={(el) => {
                            if (el) optionRefs.current.set(cand.task.id, el);
                            else optionRefs.current.delete(cand.task.id);
                          }}
                          id={optionId}
                          role="option"
                          aria-selected={cand.selected}
                          aria-disabled={cand.disabled || undefined}
                          aria-describedby={
                            cand.cycleReason ? reasonId : undefined
                          }
                          data-dep-option={cand.task.id}
                          data-dep-disabled={cand.disabled ? "true" : "false"}
                          className={`planning-dep-opt${cand.disabled ? " is-disabled" : ""}${cand.selected ? " is-selected" : ""}${isActive ? " is-active" : ""}`}
                          onMouseDown={(e) => {
                            e.preventDefault();
                          }}
                          onClick={() => {
                            if (disabled || cand.disabled) return;
                            setActiveTaskId(cand.task.id);
                            toggleDependency(cand.task.id);
                          }}
                        >
                          <span
                            className={`planning-dep-check${cand.selected ? " is-checked" : ""}`}
                            aria-hidden="true"
                          >
                            {cand.selected && <Check width={12} height={12} />}
                          </span>
                          <span className="planning-dep-opt-body">
                            <span className="planning-dep-opt-title">
                              {cand.task.title}
                            </span>
                            <span className="planning-dep-opt-meta">
                              {cand.dueText} · {cand.statusLabel}
                              {cand.assignee ? ` · ${cand.assignee}` : ""}
                            </span>
                            {cand.cycleReason && (
                              <span
                                id={reasonId}
                                className="planning-dep-why"
                                data-dep-cycle-reason
                              >
                                {cand.cycleReason}
                              </span>
                            )}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                );
              })
            )}
          </div>
        </>
      )}
    </div>
  );
}

export function areDependencyPickerPropsEqual(prev: Props, next: Props): boolean {
  return (
    prev.plan === next.plan &&
    prev.today === next.today &&
    prev.disabled === next.disabled &&
    prev.onChangeDependencies === next.onChangeDependencies &&
    isSameDependencyDraft(prev.draft, next.draft)
  );
}

export const DependencyPicker = memo(
  DependencyPickerInner,
  areDependencyPickerPropsEqual,
);
