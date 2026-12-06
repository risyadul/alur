import { afterEach, describe, expect, it, vi } from "vitest";
import { computeMapLayout, MAP, stageKey } from "../lib/map-layout";
import {
  addDays,
  applyTargetDateChange,
  blockedBy,
  buildActiveFilterChips,
  buildDependencyGroups,
  buildTaskChips,
  buildTimelineMilestoneGroups,
  canApproveMilestone,
  computeRoadmapAxis,
  computeTimelineAxis,
  computeTimelineLegend,
  computeTimelineScrollTarget,
  defaultMilestoneDateRange,
  defaultPlanningTab,
  dependencyCycleReason,
  describeEmptyWeekRow,
  EMPTY_TASK_FILTERS,
  EXISTING_DRAFT_CYCLE_WARNING,
  extractAssigneeNames,
  filterPlanningTasks,
  findJumpTargetWeek,
  formatDate,
  formatDateRange,
  formatShortDate,
  formatTaskDue,
  groupWeeksByMonth,
  hasExistingDraftCycle,
  isCalendarDate,
  isPlanningData,
  isSameDependencyDraft,
  isTaskLate,
  mergeEditedTask,
  MILESTONE_STATUS_LABELS,
  milestoneProgress,
  milestoneStatus,
  milestoneStatusKey,
  msUntilNextLocalMidnight,
  normalizeCriteriaList,
  normalizeMilestoneForSave,
  normalizeTaskForSave,
  parseMilestoneLink,
  partitionTaskDependencies,
  planningAttention,
  planningCounts,
  planningStages,
  preparePlanningSave,
  progress,
  rebaseTaskDraft,
  reconcileMilestoneApprovals,
  removeMilestone,
  removeTask,
  resolveDeleteFailureMessage,
  resolveRetryPlan,
  resolveSavePillState,
  sanitizeTaskFilters,
  SAVE_BUSY_MESSAGE,
  SAVE_CONNECTION_ERROR_MESSAGE,
  DELETE_CONNECTION_ERROR_MESSAGE,
  saveFooterStatus,
  selectThisWeekAndOverdue,
  setTaskStatus,
  subscribeTodayDate,
  targetCountdown,
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  taskLateDays,
  toggleTaskCompletion,
  UNASSIGNED_FILTER,
  validatePlanning,
  weeklyPlan,
  type PlanningTaskFilters,
  type TaskStatus,
} from "../lib/planning";
import {
  activeScenarioSelection,
  computeScheduleDiff,
  createBlankPlanning,
  createWeddingPlanning,
  createWeddingPlanningForDate,
  detectHandEditedMilestones,
  formatDayDelta,
  proposeScenario,
  proposeWeddingSchedule,
  usesLegacyScenarioDates,
  WEDDING_QUICK_DATES,
  weddingScheduleFeasibility,
} from "../lib/planning-template";

describe("planning schedules and progress", () => {
  it.each([
    ["march", 20, "2027-03-27"],
    ["may", 28, "2027-05-22"],
  ] as const)(
    "generates %s weeks from dates with parallel workstreams",
    (scenario, count, target) => {
      const plan = createWeddingPlanning(scenario);
      expect(validatePlanning(plan)).toBeNull();
      expect(isPlanningData(plan)).toBe(true);
      expect(plan.targetDate).toBe(target);
      expect(plan.milestones.slice(0, 2).map((m) => m.startDate)).toEqual([
        "2026-11-09",
        "2026-11-09",
      ]);
      expect(weeklyPlan(plan)).toHaveLength(count);
      expect(weeklyPlan(plan).at(-1)?.endDate).toBe(target);
      expect(
        weeklyPlan(plan)
          .flatMap((w) => w.tasks)
          .map((t) => t.id)
          .sort(),
      ).toEqual(plan.tasks.map((t) => t.id).sort());
      expect(
        weeklyPlan(plan)
          .slice(0, 4)
          .map((w) => w.tasks.length),
      ).toEqual([4, 4, 4, 4]);
    },
  );
  it("uses calendar dates without timezone or daylight-saving drift", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-14", 1)).toBe("2027-03-15");
    expect(isCalendarDate("2027-02-29")).toBe(false);
    expect(isCalendarDate("2028-02-29")).toBe(true);
    expect(isCalendarDate("2027-03-01T00:00:00Z")).toBe(false);
  });
  it("updates canonical progress once overall and once per assigned milestone", () => {
    const plan = createWeddingPlanning();
    plan.tasks[0].milestoneIds = ["M1", "M2"];
    const next = setTaskStatus(plan, plan.tasks[0].id, "done");
    expect(progress(next.tasks).done).toBe(1);
    expect(milestoneProgress(next, "M1").done).toBe(1);
    expect(milestoneProgress(next, "M2").done).toBe(1);
    expect(
      planningStages(next)
        .slice(0, 2)
        .map((s) => s.items.filter((t) => t.done).length),
    ).toEqual([1, 1]);
    expect(plan.tasks[0].status).toBe("todo");
  });
  it("computes wedding template dates backwards from any chosen wedding date with compression and refusal under 2 weeks", () => {
    expect(WEDDING_QUICK_DATES.map((q) => q.date)).toEqual([
      "2027-03-27",
      "2027-05-22",
    ]);

    // Refuses dates less than 14 days away
    expect(weddingScheduleFeasibility("2026-12-19", "2026-12-06")).toMatchObject({
      level: "err",
      days: 13,
      weeks: 1,
    });
    expect(() =>
      createWeddingPlanningForDate("2026-12-19", "2026-12-06"),
    ).toThrow(/2 minggu/);

    // Too few weeks (< 20 weeks): warns and compresses starting from anchorDate
    expect(weddingScheduleFeasibility("2027-03-27", "2026-12-06")).toMatchObject({
      level: "warn",
      weeks: 15,
      compressed: true,
    });
    const tightPlan = createWeddingPlanningForDate("2027-03-27", "2026-12-06");
    expect(validatePlanning(tightPlan)).toBeNull();
    expect(isPlanningData(tightPlan)).toBe(true);
    expect(tightPlan.targetDate).toBe("2027-03-27");
    expect(tightPlan.scenarioId).toBe("march");
    expect(tightPlan.milestones[0].startDate).toBe("2026-12-06");
    expect(tightPlan.milestones[3].endDate).toBe("2027-03-27");
    expect(
      tightPlan.tasks.every(
        (t) =>
          (t.startDate ?? t.dueDate) >= "2026-12-06" &&
          t.dueDate <= "2027-03-27",
      ),
    ).toBe(true);

    // Full 28+ weeks away: computes backwards without compression
    expect(weddingScheduleFeasibility("2027-09-18", "2026-12-06")).toMatchObject({
      level: "ok",
      compressed: false,
    });
    const customPlan = createWeddingPlanningForDate("2027-09-18", "2026-12-06");
    expect(validatePlanning(customPlan)).toBeNull();
    expect(isPlanningData(customPlan)).toBe(true);
    expect(customPlan.targetDate).toBe("2027-09-18");
    expect(customPlan.scenarioId).toBeUndefined();
    expect(customPlan.milestones[0].startDate).toBe("2027-03-08");
    expect(customPlan.milestones[1].startDate).toBe("2027-03-08");
    expect(customPlan.milestones[3].endDate).toBe("2027-09-18");
    expect(customPlan.tasks.every((t) => t.dueDate >= "2027-03-08")).toBe(true);
    expect(
      customPlan.tasks.map((t) => t.id).filter((id) => id.startsWith("shared-")),
    ).toHaveLength(16);
    expect(
      customPlan.tasks
        .map((t) => t.id)
        .filter((id) => id.startsWith("followup-")),
    ).toHaveLength(15);
  });
  it("computes full schedule diffs with deltas and detects hand-edited milestone dates", () => {
    const plan = createWeddingPlanningForDate("2027-05-22", "2026-12-06");
    expect(detectHandEditedMilestones(plan)).toEqual([]);

    // Edit M1 end date by hand
    plan.milestones[0] = { ...plan.milestones[0], endDate: "2027-01-25" };
    // Mark one task done so its date stays preserved on relative schedule change
    const withDone = setTaskStatus(plan, "shared-1", "done");

    expect(detectHandEditedMilestones(withDone).map((m) => m.id)).toEqual([
      "M1",
    ]);

    const proposal = proposeWeddingSchedule(
      withDone,
      "2027-03-27",
      "2026-12-06",
    );
    expect(proposal.targetDate).toBe("2027-03-27");
    expect(proposal.tasks.find((t) => t.id === "shared-1")?.dueDate).toBe(
      withDone.tasks.find((t) => t.id === "shared-1")?.dueDate,
    );

    const diff = computeScheduleDiff(withDone, proposal);
    expect(diff.targetDeltaDays).toBe(-56);
    expect(formatDayDelta(diff.targetDeltaDays)).toBe("−56 hari");
    expect(formatDayDelta(14)).toBe("+14 hari");
    expect(formatDayDelta(0)).toBe("tetap");
    expect(diff.handEditedMilestones.map((m) => m.id)).toEqual(["M1"]);
    expect(diff.milestoneChanges.filter((m) => m.changed).length).toBe(4);
    expect(diff.taskChanges.length).toBeGreaterThan(0);
    expect(
      diff.taskChanges.every(
        (c) =>
          c.before.dueDate !== c.after.dueDate ||
          c.before.startDate !== c.after.startDate,
      ),
    ).toBe(true);

    // Legacy plan with scenarioDates also detects hand-edited milestones
    const legacy = createWeddingPlanning("may");
    expect(detectHandEditedMilestones(legacy)).toEqual([]);
    legacy.milestones[2] = { ...legacy.milestones[2], startDate: "2027-01-10" };
    expect(detectHandEditedMilestones(legacy).map((m) => m.id)).toEqual(["M3"]);
  });
  it("does not falsely flag milestones after a reschedule with done tasks or after Simpan target", () => {
    // Flow A: mark shared-1..4 done, reschedule a week later to 2027-06-19
    let plan = createWeddingPlanningForDate("2027-05-22", "2026-12-06");
    for (const id of ["shared-1", "shared-2", "shared-3", "shared-4"]) {
      plan = setTaskStatus(plan, id, "done");
    }
    const rescheduled = proposeWeddingSchedule(plan, "2027-06-19", "2026-12-13");
    expect(detectHandEditedMilestones(rescheduled)).toEqual([]);

    // Next preview after reschedule should report 0 hand-edited milestones
    const nextPreview = proposeWeddingSchedule(
      rescheduled,
      "2027-03-27",
      "2026-12-13",
    );
    expect(computeScheduleDiff(rescheduled, nextPreview).handEditedMilestones).toEqual([]);

    // Hand-editing M2 after that reschedule flags ONLY M2
    const editedAfterReschedule = {
      ...rescheduled,
      milestones: rescheduled.milestones.map((m) =>
        m.id === "M2" ? { ...m, endDate: "2027-03-20" } : m,
      ),
    };
    expect(
      detectHandEditedMilestones(editedAfterReschedule).map((m) => m.id),
    ).toEqual(["M2"]);

    // Flow B: "Simpan target" changes targetDate without moving milestone dates
    const savedTargetOnly = {
      ...createWeddingPlanningForDate("2027-05-22", "2026-12-06"),
      targetDate: "2027-06-01",
    };
    expect(detectHandEditedMilestones(savedTargetOnly)).toEqual([]);

    // Hand-editing M1 after "Simpan target" flags ONLY M1
    const editedAfterTargetOnly = {
      ...savedTargetOnly,
      milestones: savedTargetOnly.milestones.map((m) =>
        m.id === "M1" ? { ...m, endDate: "2027-01-25" } : m,
      ),
    };
    expect(
      detectHandEditedMilestones(editedAfterTargetOnly).map((m) => m.id),
    ).toEqual(["M1"]);

    // Hand-editing M4 alone still flags ONLY M4 (not M1..M3)
    const basePlan = createWeddingPlanningForDate("2027-05-22", "2026-12-06");
    const editedM4 = {
      ...basePlan,
      milestones: basePlan.milestones.map((m) =>
        m.id === "M4" ? { ...m, endDate: "2027-05-28" } : m,
      ),
    };
    expect(detectHandEditedMilestones(editedM4).map((m) => m.id)).toEqual([
      "M4",
    ]);

    // Legacy plan after "Simpan target" without reschedule flags 0 milestones
    const legacyTargetOnly = {
      ...createWeddingPlanning("may"),
      targetDate: "2027-06-01",
    };
    expect(detectHandEditedMilestones(legacyTargetOnly)).toEqual([]);

    // Legacy fixed-scenario detection matches only legacy scenarioDates plans on March/May
    const legacyPlan = createWeddingPlanning("may");
    expect(usesLegacyScenarioDates(legacyPlan, "2027-03-27")).toBe(true);
    expect(usesLegacyScenarioDates(legacyPlan, "2027-05-22")).toBe(true);
    expect(usesLegacyScenarioDates(legacyPlan, "2027-08-15")).toBe(false);
    expect(usesLegacyScenarioDates(basePlan, "2027-03-27")).toBe(false);
  });
  it("preserves work, IDs and custom tasks across scenario changes and round trips", () => {
    let plan = createWeddingPlanning("march");
    plan = setTaskStatus(plan, "followup-11", "done");
    plan.tasks[0].assignee = "Pasangan";
    plan.tasks[0].notes = "Sudah dibahas";
    plan.tasks.push({
      ...plan.tasks[0],
      id: "custom",
      scenarioDates: undefined,
      dueDate: "2027-01-03",
    });
    const original = structuredClone(plan);
    const proposal = proposeScenario(plan, "may");
    expect(plan).toEqual(original);
    expect(proposal.targetDate).toBe("2027-05-22");
    for (const task of plan.tasks) {
      const after = proposal.tasks.find((t) => t.id === task.id)!;
      expect([
        after.status,
        after.completedAt,
        after.assignee,
        after.notes,
        after.dependencies,
      ]).toEqual([
        task.status,
        task.completedAt,
        task.assignee,
        task.notes,
        task.dependencies,
      ]);
    }
    expect(proposal.tasks.at(-1)?.dueDate).toBe("2027-01-03");
    expect(proposeScenario(proposal, "march")).toEqual(original);
  });
  it("preserves a cleared optional start date after a scenario round trip and reload", () => {
    const plan = createWeddingPlanning("march");
    delete plan.tasks[0].startDate;
    delete plan.tasks[0].scenarioDates!.march.startDate;
    const reloaded = JSON.parse(JSON.stringify(plan));
    const returned = proposeScenario(proposeScenario(reloaded, "may"), "march");
    expect(returned.tasks[0].startDate).toBeUndefined();
    expect(validatePlanning(returned)).toBeNull();
  });
  it("does not move old tasks into the current week", () => {
    const plan = createWeddingPlanning();
    const first = plan.tasks[0];
    expect(
      weeklyPlan(plan).find((w) => w.tasks.includes(first))?.startDate,
    ).toBe("2026-11-09");
    expect(first.dueDate).toBe("2026-11-15");
  });
  it("requires separate DoD approval at 100% task progress", () => {
    const plan = createWeddingPlanning();
    for (const task of plan.tasks) task.status = "done";
    expect(milestoneProgress(plan, "M1").percent).toBe(100);
    expect(milestoneStatus(plan, plan.milestones[0])).toBe(
      "Menunggu pemeriksaan kriteria",
    );
    plan.milestones[0].manuallyApproved = true;
    expect(milestoneStatus(plan, plan.milestones[0])).toBe("Selesai");
  });
  it("gates Kriteria selesai approval and auto-resets with explanation on task reopen or unfinished task addition", () => {
    const plan = createWeddingPlanningForDate("2027-05-22", "2026-12-06");
    const m1 = plan.milestones[0];

    // Initially tasks are incomplete -> cannot approve, explains remaining tasks
    const initial = canApproveMilestone(plan, m1);
    expect(initial.canApprove).toBe(false);
    expect(initial.remainingTasks).toBeGreaterThan(0);
    expect(initial.reason).toMatch(/Selesaikan \d+ tugas lagi/);

    // Complete all M1 tasks
    const allM1Done: typeof plan = {
      ...plan,
      tasks: plan.tasks.map((t) =>
        t.milestoneIds.includes("M1") ? { ...t, status: "done" } : t,
      ),
    };
    expect(canApproveMilestone(allM1Done, allM1Done.milestones[0]).canApprove).toBe(true);

    // Without criteria, cannot approve even if all tasks are done
    const noCriteria: typeof plan = {
      ...allM1Done,
      milestones: allM1Done.milestones.map((m) =>
        m.id === "M1" ? { ...m, definitionOfDone: [] } : m,
      ),
    };
    const noCritCheck = canApproveMilestone(noCriteria, noCriteria.milestones[0]);
    expect(noCritCheck.canApprove).toBe(false);
    expect(noCritCheck.reason).toMatch(/minimal satu kriteria/i);

    // Approve M1
    const approved: typeof plan = {
      ...allM1Done,
      milestones: allM1Done.milestones.map((m) =>
        m.id === "M1" ? { ...m, manuallyApproved: true } : m,
      ),
    };

    // Reopening a done task resets approval and returns an inline explanation
    const reopenedTask = approved.tasks.find((t) => t.milestoneIds.includes("M1"))!;
    const afterReopen = setTaskStatus(approved, reopenedTask.id, "todo");
    expect(afterReopen.milestones[0].manuallyApproved).toBe(false);
    const reopenRec = reconcileMilestoneApprovals(approved, afterReopen);
    expect(reopenRec.plan.milestones[0].manuallyApproved).toBe(false);
    expect(reopenRec.resets).toHaveLength(1);
    expect(reopenRec.resets[0].milestoneId).toBe("M1");
    expect(reopenRec.resets[0].reason).toContain(reopenedTask.title);
    expect(reopenRec.resets[0].reason).toMatch(/dibuka ulang/i);

    // Adding an unfinished task to an approved milestone resets approval with explanation
    const withNewTask: typeof plan = {
      ...approved,
      tasks: [
        ...approved.tasks,
        {
          id: "extra-1",
          title: "Tugas tambahan",
          milestoneIds: ["M1"],
          priority: "P1",
          status: "todo",
          dueDate: approved.milestones[0].endDate,
          dependencies: [],
        },
      ],
    };
    const addRec = reconcileMilestoneApprovals(approved, withNewTask);
    expect(addRec.plan.milestones[0].manuallyApproved).toBe(false);
    expect(addRec.resets).toHaveLength(1);
    expect(addRec.resets[0].reason).toContain("Tugas tambahan");
    expect(addRec.resets[0].reason).toMatch(/ditambahkan/i);

    // Manual unapprove without task/criteria change produces no reset notice
    const manualUnapprove: typeof plan = {
      ...approved,
      milestones: approved.milestones.map((m) =>
        m.id === "M1" ? { ...m, manuallyApproved: false } : m,
      ),
    };
    expect(reconcileMilestoneApprovals(approved, manualUnapprove).resets).toEqual([]);
  });
  it("computes Peta trunkTop from measured stage node height and avoids Standard-flow copy in planningStages", () => {
    const plan = createWeddingPlanningForDate("2027-05-22", "2026-12-06");
    const stages = planningStages(plan);
    expect(stages[0].name).toBe("Persiapan awal");
    expect(stages[0].name).not.toContain("%");
    expect(
      stages.flatMap((s) => s.items).some((i) => i.desc.includes("dependensi")),
    ).toBe(false);
    expect(
      stages
        .flatMap((s) => s.items)
        .some((i) => i.desc.includes("Menunggu tugas lain")),
    ).toBe(true);

    const layout = computeMapLayout(stages, { [stageKey("M1")]: 79 });
    expect(layout.stages[0].trunkTop).toBe(79);
    expect(layout.stages[0].rows[0].itemY).toBeGreaterThanOrEqual(79 + MAP.ITOP);
    expect(layout.stages[1].trunkTop).toBe(MAP.SH);
  });
  it("returns 0 weeks for an empty plan, formats date ranges consistently, and restores previous task status on untick", () => {
    const empty = createBlankPlanning("2027-06-15");
    expect(weeklyPlan(empty)).toEqual([]);

    expect(formatDateRange("2026-11-09", "2026-12-27")).toBe(
      "9 Nov–27 Des 2026",
    );
    expect(formatDateRange("2026-11-09", "2027-02-28")).toBe(
      "9 Nov 2026–28 Feb 2027",
    );
    expect(formatDateRange("2026-11-09", "2026-11-15")).toBe("9–15 Nov 2026");
    expect(formatDateRange("2026-11-09", "2026-11-09")).toBe("9 Nov 2026");

    const plan = createWeddingPlanningForDate("2027-05-22", "2026-12-06");
    const taskId = plan.tasks[0].id;
    const inProg = setTaskStatus(plan, taskId, "in_progress");
    const prevMap = new Map<string, TaskStatus>();
    const ticked = toggleTaskCompletion(inProg, taskId, true, prevMap);
    expect(ticked.tasks[0].status).toBe("done");
    expect(prevMap.get(taskId)).toBe("in_progress");
    const unticked = toggleTaskCompletion(ticked, taskId, false, prevMap);
    expect(unticked.tasks[0].status).toBe("in_progress");

    expect(parseMilestoneLink("#milestone=M3", "", plan)).toBe("M3");
    expect(parseMilestoneLink("", "?milestone=M2", plan)).toBe("M2");
    expect(parseMilestoneLink("#milestone=%E0%A4", "", plan)).toBeNull();
    expect(parseMilestoneLink("#milestone=%ZZ", "", plan)).toBeNull();
    expect(parseMilestoneLink("#milestone=missing", "", plan)).toBeNull();
  });
});

describe("planning integrity", () => {
  it("rejects invalid ranges, missing references, duplicates and cyclic graphs", () => {
    const invalidRange = createWeddingPlanning();
    invalidRange.milestones[0].startDate = "2028-01-01";
    expect(validatePlanning(invalidRange)).toMatch(/Tanggal/);
    const cyclic = createWeddingPlanning();
    cyclic.tasks[0].dependencies = [cyclic.tasks[1].id];
    cyclic.tasks[1].dependencies = [cyclic.tasks[0].id];
    expect(validatePlanning(cyclic)).toMatch(/melingkar/);
    cyclic.tasks[1].dependencies = ["nonexistent"];
    expect(validatePlanning(cyclic)).toMatch(/tidak tersedia/);
    cyclic.tasks[1].dependencies = [];
    cyclic.tasks[0].milestoneIds = ["nonexistent"];
    expect(validatePlanning(cyclic)).toMatch(/milestone/);
    const duplicate = createWeddingPlanning();
    duplicate.tasks.push(duplicate.tasks[0]);
    expect(validatePlanning(duplicate)).toMatch(/unik/);
    const self = createWeddingPlanning();
    self.tasks[0].dependencies = [self.tasks[0].id];
    expect(validatePlanning(self)).toMatch(/melingkar/);
  });
  it("identifies blocked tasks and clears blockers when completed", () => {
    const plan = createWeddingPlanning();
    const task = plan.tasks.find((t) => t.id === "followup-1")!;
    expect(blockedBy(plan, task)).toHaveLength(3);
    const done = task.dependencies.reduce(
      (p, id) => setTaskStatus(p, id, "done"),
      plan,
    );
    expect(blockedBy(done, task)).toHaveLength(0);
  });
  it("cleans dependencies on deletion and preserves tasks shared by other milestones", () => {
    const plan = createWeddingPlanning();
    plan.tasks[0].milestoneIds = ["M1", "M2"];
    const next = removeMilestone(plan, "M1");
    expect(validatePlanning(next)).toBeNull();
    expect(next.tasks[0].milestoneIds).toEqual(["M2"]);
    expect(validatePlanning(removeTask(plan, "shared-9"))).toBeNull();
  });
  it("rejects malformed storage, unknown schema versions and invalid scenario dates", () => {
    const plan = createWeddingPlanning();
    expect(isPlanningData({ ...plan, schemaVersion: 2 })).toBe(false);
    expect(isPlanningData({ ...plan, tasks: [null] })).toBe(false);
    expect(
      isPlanningData({ ...plan, tasks: [{ ...plan.tasks[0], id: 123 }] }),
    ).toBe(false);
    plan.tasks[0].scenarioDates!.may.dueDate = "2027-02-30";
    expect(isPlanningData(plan)).toBe(false);
  });
});

describe("planning header and navigation helpers", () => {
  it("chooses Ringkasan for plans with milestones, Susun for empty plans or deep links", () => {
    const filled = createWeddingPlanning("may");
    const empty = createBlankPlanning("2027-06-15");

    expect(defaultPlanningTab(filled)).toBe("dashboard");
    expect(defaultPlanningTab(filled, null)).toBe("dashboard");
    expect(defaultPlanningTab(filled, "missing")).toBe("dashboard");
    expect(defaultPlanningTab(filled, "M2")).toBe("susun");
    expect(defaultPlanningTab(empty)).toBe("susun");
  });

  it("computes target countdown labels for future, near, same-day, and past dates", () => {
    expect(targetCountdown("2027-05-22", "2026-12-06")).toEqual({
      days: 167,
      weeks: 23,
      label: "167 hari lagi",
      sublabel: "23 minggu",
      overdue: false,
    });
    expect(targetCountdown("2026-12-10", "2026-12-06")).toEqual({
      days: 4,
      weeks: 0,
      label: "4 hari lagi",
      sublabel: "",
      overdue: false,
    });
    expect(targetCountdown("2026-12-06", "2026-12-06")).toEqual({
      days: 0,
      weeks: 0,
      label: "Hari ini",
      sublabel: "",
      overdue: false,
    });
    expect(targetCountdown("2026-12-01", "2026-12-06")).toEqual({
      days: -5,
      weeks: 0,
      label: "5 hari lalu",
      sublabel: "",
      overdue: true,
    });
  });

  it("computes header counts and progress for filled and empty plans", () => {
    const may = createWeddingPlanning("may");
    expect(planningCounts(may)).toEqual({
      milestones: 4,
      weeks: 28,
      tasks: 31,
      done: 0,
      percent: 0,
    });

    const threeDone = may.tasks
      .slice(0, 3)
      .reduce((acc, task) => setTaskStatus(acc, task.id, "done"), may);
    expect(planningCounts(threeDone)).toEqual({
      milestones: 4,
      weeks: 28,
      tasks: 31,
      done: 3,
      percent: 10,
    });

    const empty = createBlankPlanning("2027-06-15");
    expect(planningCounts(empty)).toEqual({
      milestones: 0,
      weeks: 0,
      tasks: 0,
      done: 0,
      percent: 0,
    });
  });

  it("identifies active scenario selection and formats compact custom dates", () => {
    const march = createWeddingPlanning("march");
    const may = createWeddingPlanning("may");
    const custom = createWeddingPlanningForDate("2027-10-16", "2026-12-06");
    const blank = createBlankPlanning("2027-05-22");

    expect(activeScenarioSelection(march)).toBe("march");
    expect(activeScenarioSelection(may)).toBe("may");
    expect(activeScenarioSelection(custom)).toBe("custom");
    expect(activeScenarioSelection(blank)).toBeNull();
    expect(formatShortDate("2027-10-16")).toBe("16 Okt");
    expect(formatShortDate("2027-05-22")).toBe("22 Mei");
  });

  it("resolves save pill and footer status consistently across saving, error, memory, and saved", () => {
    expect(
      resolveSavePillState({
        busy: true,
        saveFailed: true,
        storageStatus: "memory",
      }),
    ).toBe("saving");
    expect(
      resolveSavePillState({
        busy: false,
        saveFailed: true,
        storageStatus: "persisted",
      }),
    ).toBe("error");
    expect(
      resolveSavePillState({
        busy: false,
        saveFailed: false,
        storageStatus: "memory",
      }),
    ).toBe("memory");
    expect(
      resolveSavePillState({
        busy: false,
        saveFailed: false,
        storageStatus: "persisted",
      }),
    ).toBe("saved");

    expect(saveFooterStatus({ pillState: "saving", isRealtime: true })).toEqual(
      { text: "Menyimpan perubahan…", showCheck: false },
    );
    expect(saveFooterStatus({ pillState: "error", isRealtime: true })).toEqual({
      text: "Perubahan belum tersimpan. Periksa koneksi lalu coba lagi.",
      showCheck: false,
    });
    expect(
      saveFooterStatus({ pillState: "memory", isRealtime: false }),
    ).toEqual({
      text: "Hanya tersimpan di sesi ini. Ekspor JSON untuk menyimpan salinan.",
      showCheck: false,
    });
    expect(saveFooterStatus({ pillState: "saved", isRealtime: true })).toEqual({
      text: "Disimpan di cloud",
      showCheck: true,
    });
    expect(saveFooterStatus({ pillState: "saved", isRealtime: false })).toEqual(
      { text: "Disimpan di perangkat ini", showCheck: true },
    );
  });

  it("retries pending transforms against newer remote plans and refuses stale snapshots", () => {
    const base = createWeddingPlanning("may");
    const taskA = base.tasks[0].id;
    const taskB = base.tasks[1].id;
    const prevMap = new Map<string, TaskStatus>();

    // Transform retry replays user edit onto a newer remote plan without losing remote edits
    const remoteUpdated = setTaskStatus(base, taskB, "done");
    const retried = resolveRetryPlan(remoteUpdated, {
      kind: "transform",
      source: "inline",
      apply: (current) => toggleTaskCompletion(current, taskA, true, prevMap),
    });
    expect(retried).not.toBeNull();
    expect(retried!.tasks.find((t) => t.id === taskA)?.status).toBe("done");
    expect(retried!.tasks.find((t) => t.id === taskB)?.status).toBe("done");

    // Snapshot retry succeeds when plan has not changed remotely
    const localEdit = applyTargetDateChange(base, "2027-10-16", undefined);
    const sameBaseRetry = resolveRetryPlan(base, {
      kind: "snapshot",
      source: "inline",
      basePlan: base,
      nextPlan: localEdit,
    });
    expect(sameBaseRetry?.targetDate).toBe("2027-10-16");

    // Snapshot retry refuses to overwrite a newer remote plan
    const staleRetry = resolveRetryPlan(remoteUpdated, {
      kind: "snapshot",
      source: "inline",
      basePlan: base,
      nextPlan: localEdit,
    });
    expect(staleRetry).toBeNull();
  });

  describe("midnight date sync", () => {
    afterEach(() => {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    });

    it("refreshes today at local midnight, reschedules, and cleans up timer and listeners on unmount", () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2026, 11, 6, 23, 59, 50, 0));

      const winListeners = new Map<string, Set<() => void>>();
      const docListeners = new Map<string, Set<() => void>>();
      const mockWindow = {
        addEventListener: vi.fn((type: string, fn: () => void) => {
          if (!winListeners.has(type)) winListeners.set(type, new Set());
          winListeners.get(type)!.add(fn);
        }),
        removeEventListener: vi.fn((type: string, fn: () => void) => {
          winListeners.get(type)?.delete(fn);
        }),
      };
      const mockDocument = {
        visibilityState: "visible",
        addEventListener: vi.fn((type: string, fn: () => void) => {
          if (!docListeners.has(type)) docListeners.set(type, new Set());
          docListeners.get(type)!.add(fn);
        }),
        removeEventListener: vi.fn((type: string, fn: () => void) => {
          docListeners.get(type)?.delete(fn);
        }),
      };
      vi.stubGlobal("window", mockWindow);
      vi.stubGlobal("document", mockDocument);

      expect(msUntilNextLocalMidnight(new Date(2026, 11, 6, 23, 59, 50, 0))).toBe(
        10_050,
      );

      const updates: string[] = [];
      const cleanup = subscribeTodayDate((next) => updates.push(next));
      expect(vi.getTimerCount()).toBe(1);

      // Before midnight: no update yet
      vi.advanceTimersByTime(9_000);
      expect(updates).toEqual([]);

      // Cross midnight to 2026-12-07
      vi.advanceTimersByTime(1_100);
      expect(updates).toEqual(["2026-12-07"]);
      expect(vi.getTimerCount()).toBe(1);

      // Cross next midnight to 2026-12-08
      vi.advanceTimersByTime(24 * 60 * 60 * 1000 + 100);
      expect(updates).toEqual(["2026-12-07", "2026-12-08"]);

      // Focus event syncs immediately if clock jumped
      vi.setSystemTime(new Date(2026, 11, 9, 8, 0, 0, 0));
      for (const fn of winListeners.get("focus") ?? []) fn();
      expect(updates).toEqual(["2026-12-07", "2026-12-08", "2026-12-09"]);

      // Cleanup clears timer and removes both event listeners
      cleanup();
      expect(vi.getTimerCount()).toBe(0);
      expect(mockWindow.removeEventListener).toHaveBeenCalledWith(
        "focus",
        expect.any(Function),
      );
      expect(mockDocument.removeEventListener).toHaveBeenCalledWith(
        "visibilitychange",
        expect.any(Function),
      );

      // Advancing further after cleanup triggers no more updates
      vi.advanceTimersByTime(48 * 60 * 60 * 1000);
      expect(updates).toEqual(["2026-12-07", "2026-12-08", "2026-12-09"]);
    });
  });

  describe("shared visuals helpers (status mapping, late detection, fixed chip order)", () => {
    it("maps all four milestone status keys and Indonesian labels", () => {
      const plan = createWeddingPlanningForDate("2027-05-22", "2026-12-06");
      const m1 = plan.milestones[0];

      // 1. Belum dimulai
      expect(milestoneStatusKey(plan, m1)).toBe("todo");
      expect(milestoneStatus(plan, m1)).toBe(MILESTONE_STATUS_LABELS.todo);
      expect(milestoneStatus(plan, m1)).toBe("Belum dimulai");

      // 2. Berjalan (when a task is in_progress or done)
      const firstM1Task = plan.tasks.find((t) => t.milestoneIds.includes(m1.id))!;
      const inProgPlan = setTaskStatus(plan, firstM1Task.id, "in_progress");
      expect(milestoneStatusKey(inProgPlan, inProgPlan.milestones[0])).toBe("doing");
      expect(milestoneStatus(inProgPlan, inProgPlan.milestones[0])).toBe("Berjalan");

      // 3. Menunggu pemeriksaan kriteria (all tasks done, not approved)
      const allDonePlan = {
        ...plan,
        tasks: plan.tasks.map((t) =>
          t.milestoneIds.includes(m1.id) ? { ...t, status: "done" as const } : t,
        ),
      };
      expect(milestoneStatusKey(allDonePlan, allDonePlan.milestones[0])).toBe("review");
      expect(milestoneStatus(allDonePlan, allDonePlan.milestones[0])).toBe(
        "Menunggu pemeriksaan kriteria",
      );

      // 4. Selesai (all tasks done + approved + has criteria)
      const approvedPlan = {
        ...allDonePlan,
        milestones: allDonePlan.milestones.map((m) =>
          m.id === m1.id ? { ...m, manuallyApproved: true } : m,
        ),
      };
      expect(milestoneStatusKey(approvedPlan, approvedPlan.milestones[0])).toBe("done");
      expect(milestoneStatus(approvedPlan, approvedPlan.milestones[0])).toBe("Selesai");

      // Approved flag with zero criteria stays in review
      const zeroCriteriaPlan = {
        ...approvedPlan,
        milestones: approvedPlan.milestones.map((m) =>
          m.id === m1.id ? { ...m, definitionOfDone: [] } : m,
        ),
      };
      expect(milestoneStatusKey(zeroCriteriaPlan, zeroCriteriaPlan.milestones[0])).toBe(
        "review",
      );
    });

    it("detects late tasks accurately and formats due labels for late, today, same-year, and next-year dates", () => {
      const ref = "2026-12-06";

      expect(taskLateDays({ status: "todo", dueDate: "2026-11-22" }, ref)).toBe(14);
      expect(isTaskLate({ status: "todo", dueDate: "2026-11-22" }, ref)).toBe(true);
      expect(formatTaskDue({ status: "todo", dueDate: "2026-11-22" }, ref)).toEqual({
        text: "Terlambat 14 hari · 22 Nov",
        isLate: true,
        isToday: false,
        lateDays: 14,
      });

      // Completed task past due date is NOT late
      expect(taskLateDays({ status: "done", dueDate: "2026-11-22" }, ref)).toBe(0);
      expect(isTaskLate({ status: "done", dueDate: "2026-11-22" }, ref)).toBe(false);
      expect(formatTaskDue({ status: "done", dueDate: "2026-11-22" }, ref)).toEqual({
        text: "22 Nov",
        isLate: false,
        isToday: false,
        lateDays: 0,
      });

      // Due today
      expect(formatTaskDue({ status: "in_progress", dueDate: "2026-12-06" }, ref)).toEqual({
        text: "Hari ini",
        isLate: false,
        isToday: true,
        lateDays: 0,
      });

      // Future same year vs next year
      expect(formatTaskDue({ status: "todo", dueDate: "2026-12-27" }, ref)).toEqual({
        text: "27 Des",
        isLate: false,
        isToday: false,
        lateDays: 0,
      });
      expect(formatTaskDue({ status: "todo", dueDate: "2027-01-10" }, ref)).toEqual({
        text: "10 Jan 2027",
        isLate: false,
        isToday: false,
        lateDays: 0,
      });
    });

    it("builds task chips in fixed order with ghost Penanggung jawab, priority, status, waiting, and cross-view milestones", () => {
      const plan = createWeddingPlanning("may");
      expect(TASK_PRIORITY_LABELS).toEqual({ P0: "Utama", P1: "Normal" });
      expect(TASK_STATUS_LABELS).toEqual({
        todo: "Belum dimulai",
        in_progress: "Berjalan",
        done: "Selesai",
      });

      // Task without assignee, normal priority, todo, no blockers, inside single milestone view
      const unassigned = { ...plan.tasks[0], assignee: "   ", priority: "P1" as const, status: "todo" as const, dependencies: [] };
      const singleViewChips = buildTaskChips(plan, unassigned, { showMilestones: false });
      expect(singleViewChips.map((c) => c.kind)).toEqual(["assignee", "priority", "status"]);
      expect(singleViewChips[0]).toEqual({
        kind: "assignee",
        isEmpty: true,
        label: "Penanggung jawab",
      });
      expect(singleViewChips[1]).toEqual({
        kind: "priority",
        value: "P1",
        label: "Normal",
      });
      expect(singleViewChips[2]).toEqual({
        kind: "status",
        value: "todo",
        label: "Belum dimulai",
      });

      // Task with assignee, P0 Utama, in_progress, multiple incomplete blockers, cross-milestone view
      const gate = plan.tasks.find((t) => t.id === "followup-1")!;
      const richTask = {
        ...gate,
        assignee: "Nadia",
        status: "in_progress" as const,
        milestoneIds: ["M1", "M2"],
      };
      const crossViewChips = buildTaskChips(plan, richTask, { showMilestones: true });
      expect(crossViewChips.map((c) => c.kind)).toEqual([
        "assignee",
        "priority",
        "status",
        "waiting",
        "milestone",
        "milestone",
      ]);
      expect(crossViewChips[0]).toEqual({
        kind: "assignee",
        isEmpty: false,
        label: "Nadia",
      });
      expect(crossViewChips[1]).toEqual({
        kind: "priority",
        value: "P0",
        label: "Utama",
      });
      expect(crossViewChips[2]).toEqual({
        kind: "status",
        value: "in_progress",
        label: "Berjalan",
      });
      expect(crossViewChips[3]).toMatchObject({
        kind: "waiting",
        extraCount: 2,
      });
      if (crossViewChips[3].kind === "waiting") {
        expect(crossViewChips[3].label).toMatch(/^Menunggu: .+ \+2$/);
        expect(crossViewChips[3].allTitles).toHaveLength(3);
      }
      expect(crossViewChips[4]).toEqual({
        kind: "milestone",
        milestoneId: "M1",
        number: "01",
        label: "Persiapan awal",
      });
      expect(crossViewChips[5]).toEqual({
        kind: "milestone",
        milestoneId: "M2",
        number: "02",
        label: "Persiapan acara pernikahan",
      });

      // Completed task omits waiting chip even if dependencies are incomplete
      const doneGate = { ...richTask, status: "done" as const };
      const doneChips = buildTaskChips(plan, doneGate, { showMilestones: false });
      expect(doneChips.map((c) => c.kind)).toEqual(["assignee", "priority", "status"]);
      expect(doneChips[2]).toEqual({
        kind: "status",
        value: "done",
        label: "Selesai",
      });
    });

    it("marks late incomplete tasks with attention flag and overdue copy in planningStages for Peta", () => {
      const plan = createWeddingPlanning("may");
      // Make shared-1 done (due 2026-11-15) while shared-2 stays todo (due 2026-11-15)
      const next = setTaskStatus(plan, "shared-1", "done");
      const stages = planningStages(next, "2026-12-06");
      const allItems = stages.flatMap((s) => s.items);

      const doneItem = allItems.find((i) => i.id.endsWith("-shared-1"))!;
      expect(doneItem.attention).toBeFalsy();
      expect(doneItem.desc).not.toContain("Terlambat");

      const lateItem = allItems.find((i) => i.id.endsWith("-shared-2"))!;
      expect(lateItem.attention).toBe(true);
      expect(lateItem.desc).toContain("Terlambat 21 hari");

      const futureItem = allItems.find((i) => i.id.endsWith("-followup-15"))!;
      expect(futureItem.attention).toBeFalsy();
      expect(futureItem.desc).not.toContain("Terlambat");
    });

    it("partitions task dependencies into waiting and completed without hiding completed dependencies", () => {
      const plan = createWeddingPlanning("may");
      const gate = plan.tasks.find((t) => t.id === "followup-1")!;
      // followup-1 depends on shared-9, shared-13, shared-14
      const initial = partitionTaskDependencies(plan, gate);
      expect(initial.waiting.map((t) => t.id)).toEqual([
        "shared-9",
        "shared-13",
        "shared-14",
      ]);
      expect(initial.completed).toEqual([]);

      // Complete one dependency -> appears in completed, remaining two stay in waiting
      const oneDone = setTaskStatus(plan, "shared-9", "done");
      const mixed = partitionTaskDependencies(oneDone, gate);
      expect(mixed.waiting.map((t) => t.id)).toEqual(["shared-13", "shared-14"]);
      expect(mixed.completed.map((t) => t.id)).toEqual(["shared-9"]);

      // Complete all dependencies -> all three remain visible in completed
      const allDone = gate.dependencies.reduce(
        (acc, id) => setTaskStatus(acc, id, "done"),
        plan,
      );
      const finished = partitionTaskDependencies(allDone, gate);
      expect(finished.waiting).toEqual([]);
      expect(finished.completed.map((t) => t.id)).toEqual([
        "shared-9",
        "shared-13",
        "shared-14",
      ]);
    });

    it("merges disjoint task sheet edits onto latest plan, preserves concurrent completion, and detects conflicts or deletions", () => {
      const basePlan = createWeddingPlanning("may");
      const original = basePlan.tasks.find((t) => t.id === "shared-1")!;
      const baseTask = normalizeTaskForSave(original);

      // 1. Concurrent completion elsewhere while user only edits Penanggung jawab -> merge preserves both
      const remotelyCompletedPlan = setTaskStatus(basePlan, "shared-1", "done");
      const draftAssigneeOnly = { ...baseTask, assignee: "  Nadia  " };
      const merged = mergeEditedTask(
        remotelyCompletedPlan,
        baseTask,
        draftAssigneeOnly,
        true,
      );
      expect(merged.ok).toBe(true);
      if (merged.ok) {
        const saved = merged.plan.tasks.find((t) => t.id === "shared-1")!;
        expect(saved.assignee).toBe("Nadia");
        expect(saved.status).toBe("done");
        expect(saved.completedAt).toBeTruthy();
      }

      // 2. True field conflict: remote completed status while user changed status to in_progress -> conflict reported
      const draftConflictingStatus = {
        ...baseTask,
        status: "in_progress" as const,
      };
      const conflicted = mergeEditedTask(
        remotelyCompletedPlan,
        baseTask,
        draftConflictingStatus,
        true,
      );
      expect(conflicted.ok).toBe(false);
      if (!conflicted.ok && conflicted.kind === "conflict") {
        expect(conflicted.conflictingFields).toEqual(["status"]);
        expect(conflicted.message).toMatch(/Status/);
      } else {
        throw new Error("Expected conflict result");
      }

      // 3. Task deleted elsewhere while sheet open -> deleted error reported (not silently recreated)
      const remotelyDeletedPlan = removeTask(basePlan, "shared-1");
      const deleted = mergeEditedTask(
        remotelyDeletedPlan,
        baseTask,
        draftAssigneeOnly,
        true,
      );
      expect(deleted.ok).toBe(false);
      if (!deleted.ok) {
        expect(deleted.kind).toBe("deleted");
        expect(deleted.message).toMatch(/dihapus/i);
      }

      // 4. New task creation appends cleanly without conflict
      const newTask = {
        id: "new-task-1",
        title: "  Konfirmasi katering  ",
        milestoneIds: ["M2"],
        priority: "P0" as const,
        status: "todo" as const,
        dueDate: "2027-01-20",
        dependencies: [],
        assignee: "  Fikri ",
      };
      const created = mergeEditedTask(basePlan, newTask, newTask, false);
      expect(created.ok).toBe(true);
      if (created.ok) {
        const added = created.plan.tasks.find((t) => t.id === "new-task-1")!;
        expect(added.title).toBe("Konfirmasi katering");
        expect(added.assignee).toBe("Fikri");
      }

      // 5. User changes status while another field changed remotely -> sets completedAt and preserves remote edit;
      //    reopening a done task clears completedAt and resets milestone manuallyApproved
      const remoteAssigneeChanged: typeof basePlan = {
        ...basePlan,
        tasks: basePlan.tasks.map((t) =>
          t.id === "shared-1" ? { ...t, assignee: "Ibu Nadia" } : t,
        ),
      };
      const userMarkedDone = mergeEditedTask(
        remoteAssigneeChanged,
        baseTask,
        { ...baseTask, status: "done" },
        true,
      );
      expect(userMarkedDone.ok).toBe(true);
      if (userMarkedDone.ok) {
        const doneTask = userMarkedDone.plan.tasks.find(
          (t) => t.id === "shared-1",
        )!;
        expect(doneTask.status).toBe("done");
        expect(doneTask.completedAt).toBeTruthy();
        expect(doneTask.assignee).toBe("Ibu Nadia");
      }

      // Reopen a done task on an approved milestone while remote edited notes -> clears completedAt & resets approval
      const allM2Done = basePlan.tasks.reduce(
        (acc, t) =>
          t.milestoneIds.includes("M2")
            ? setTaskStatus(acc, t.id, "done")
            : acc,
        basePlan,
      );
      const approvedM2: typeof basePlan = {
        ...allM2Done,
        milestones: allM2Done.milestones.map((m) =>
          m.id === "M2" ? { ...m, manuallyApproved: true } : m,
        ),
      };
      const doneShared1 = approvedM2.tasks.find((t) => t.id === "shared-1")!;
      const approvedWithRemoteNote: typeof basePlan = {
        ...approvedM2,
        tasks: approvedM2.tasks.map((t) =>
          t.id === "shared-1" ? { ...t, notes: "Catatan dari perangkat lain" } : t,
        ),
      };
      const reopened = mergeEditedTask(
        approvedWithRemoteNote,
        doneShared1,
        { ...doneShared1, status: "in_progress" },
        true,
      );
      expect(reopened.ok).toBe(true);
      if (reopened.ok) {
        const reopenedTask = reopened.plan.tasks.find(
          (t) => t.id === "shared-1",
        )!;
        expect(reopenedTask.status).toBe("in_progress");
        expect(reopenedTask.completedAt).toBeUndefined();
        expect(reopenedTask.notes).toBe("Catatan dari perangkat lain");
        expect(
          reopened.plan.milestones.find((m) => m.id === "M2")?.manuallyApproved,
        ).toBe(false);
      }

      // 6. scenarioDates rewrite only when user edits dates, preserving other scenarios & untouched remote edits
      const userEditedDue = mergeEditedTask(
        remoteAssigneeChanged,
        baseTask,
        { ...baseTask, dueDate: "2026-11-18" },
        true,
      );
      expect(userEditedDue.ok).toBe(true);
      if (userEditedDue.ok) {
        const updated = userEditedDue.plan.tasks.find(
          (t) => t.id === "shared-1",
        )!;
        expect(updated.dueDate).toBe("2026-11-18");
        expect(updated.scenarioDates?.may.dueDate).toBe("2026-11-18");
        expect(updated.scenarioDates?.march).toEqual(
          original.scenarioDates?.march,
        );
        expect(updated.assignee).toBe("Ibu Nadia");
      }

      // 7. Equal concurrent changes on the same field do NOT report a conflict
      const equalConcurrent = mergeEditedTask(
        remotelyCompletedPlan,
        baseTask,
        { ...baseTask, status: "done" },
        true,
      );
      expect(equalConcurrent.ok).toBe(true);
      if (equalConcurrent.ok) {
        expect(
          equalConcurrent.plan.tasks.find((t) => t.id === "shared-1")?.status,
        ).toBe("done");
      }

      // 8. milestoneIds compared as a set: reordering ["M1", "M2"] -> ["M2", "M1"] is NOT treated as an edit
      const multiMsBasePlan: typeof basePlan = {
        ...basePlan,
        tasks: basePlan.tasks.map((t) =>
          t.id === "shared-1" ? { ...t, milestoneIds: ["M1", "M2"] } : t,
        ),
      };
      const multiMsBase = multiMsBasePlan.tasks.find(
        (t) => t.id === "shared-1",
      )!;
      const remoteAddedM3: typeof basePlan = {
        ...multiMsBasePlan,
        tasks: multiMsBasePlan.tasks.map((t) =>
          t.id === "shared-1" ? { ...t, milestoneIds: ["M1", "M2", "M3"] } : t,
        ),
      };
      const reorderedOnly = mergeEditedTask(
        remoteAddedM3,
        multiMsBase,
        { ...multiMsBase, milestoneIds: ["M2", "M1"], assignee: "Nadia" },
        true,
      );
      expect(reorderedOnly.ok).toBe(true);
      if (reorderedOnly.ok) {
        const saved = reorderedOnly.plan.tasks.find(
          (t) => t.id === "shared-1",
        )!;
        expect(saved.milestoneIds).toEqual(["M1", "M2", "M3"]);
        expect(saved.assignee).toBe("Nadia");
      }

      // 9. rebaseTaskDraft preserves user's non-conflicting edits while taking remote values for conflicts
      const latestAfterRemote = remotelyCompletedPlan.tasks.find(
        (t) => t.id === "shared-1",
      )!;
      const userDraftWithNotesAndConflict = {
        ...baseTask,
        status: "in_progress" as const,
        notes: "Catatan panjang yang tidak boleh hilang",
        assignee: "Nadia",
      };
      const rebased = rebaseTaskDraft(
        latestAfterRemote,
        baseTask,
        userDraftWithNotesAndConflict,
      );
      expect(rebased.status).toBe("done");
      expect(rebased.completedAt).toBe(latestAfterRemote.completedAt);
      expect(rebased.notes).toBe("Catatan panjang yang tidak boleh hilang");
      expect(rebased.assignee).toBe("Nadia");
    });
  });

  describe("complete forms & dependency picker helpers (issue #4)", () => {
    it("detects direct and transitive dependency cycles via validatePlanning with Indonesian reasons", () => {
      const plan = {
        schemaVersion: 1 as const,
        targetDate: "2027-05-22",
        milestones: [
          {
            id: "M1",
            name: "Persiapan awal",
            startDate: "2026-11-09",
            endDate: "2026-12-27",
            definitionOfDone: ["Siap"],
          },
          {
            id: "M2",
            name: "Persiapan acara",
            startDate: "2026-11-09",
            endDate: "2027-02-28",
            definitionOfDone: ["Tanggal disepakati"],
          },
        ],
        tasks: [
          {
            id: "t1",
            title: "Pertemuan keluarga",
            milestoneIds: ["M1"],
            priority: "P0" as const,
            status: "done" as const,
            dueDate: "2026-11-29",
            dependencies: [],
            assignee: "Ayah Fikri",
          },
          {
            id: "t2",
            title: "Pemeriksaan kesehatan",
            milestoneIds: ["M1"],
            priority: "P1" as const,
            status: "in_progress" as const,
            dueDate: "2026-12-06",
            dependencies: ["t1"],
            assignee: "Nadia",
          },
          {
            id: "t3",
            title: "Tinjau kesiapan keluarga",
            milestoneIds: ["M1"],
            priority: "P0" as const,
            status: "todo" as const,
            dueDate: "2026-12-27",
            dependencies: ["t2"],
            assignee: "Berdua",
          },
          {
            id: "t4",
            title: "Riset gedung",
            milestoneIds: ["M2"],
            priority: "P1" as const,
            status: "todo" as const,
            dueDate: "2026-12-20",
            dependencies: [],
            assignee: "Fikri",
          },
        ],
      };

      const t1 = plan.tasks[0];
      const t2 = plan.tasks[1];

      // Direct reverse cycle: t2 waits on t1 -> t1 cannot wait on t2
      const directReason = dependencyCycleReason(plan, t1, "t2");
      expect(directReason).toBeTruthy();
      expect(directReason).toMatch(/Pemeriksaan kesehatan/);
      expect(directReason).toMatch(/Pertemuan keluarga/);
      expect(directReason).toMatch(/ketergantungan melingkar/i);

      // Transitive cycle: t3 -> t2 -> t1 -> t1 cannot wait on t3
      const transitiveReason = dependencyCycleReason(plan, t1, "t3");
      expect(transitiveReason).toBeTruthy();
      expect(transitiveReason).toMatch(/Tinjau kesiapan keluarga/);
      expect(transitiveReason).toMatch(/ketergantungan melingkar/i);

      // Independent task t4 is valid for t1 and t2
      expect(dependencyCycleReason(plan, t1, "t4")).toBeNull();
      expect(dependencyCycleReason(plan, t2, "t4")).toBeNull();

      // Even if draft currently has blank title or empty milestoneIds, cycle check still runs cleanly
      const incompleteDraft = { ...t1, title: "   ", milestoneIds: [] };
      const reasonWithBlankDraft = dependencyCycleReason(
        plan,
        incompleteDraft,
        "t2",
      );
      expect(reasonWithBlankDraft).toMatch(/tugas ini/);
      expect(reasonWithBlankDraft).toMatch(/ketergantungan melingkar/i);

      // Brand-new task cannot create a cycle with any existing task
      const brandNew = {
        id: "new-task",
        title: "Tugas baru",
        milestoneIds: ["M1"],
        priority: "P1" as const,
        status: "todo" as const,
        dueDate: "2026-12-27",
        dependencies: [],
      };
      expect(dependencyCycleReason(plan, brandNew, "t1")).toBeNull();
      expect(dependencyCycleReason(plan, brandNew, "t3")).toBeNull();

      // If draft's own dependencies are already cyclic (e.g. concurrent remote edge t2 -> t1 while draft t1 holds t2),
      // do not falsely blame unrelated candidate t4; report existingCycleWarning instead.
      const cyclicDraft = { ...t1, dependencies: ["t2"] };
      expect(hasExistingDraftCycle(plan, cyclicDraft)).toBe(true);
      expect(dependencyCycleReason(plan, cyclicDraft, "t4")).toBeNull();
      const cyclicGroups = buildDependencyGroups(
        plan,
        cyclicDraft,
        "",
        "2026-12-06",
      );
      expect(cyclicGroups.existingCycleWarning).toBe(
        EXISTING_DRAFT_CYCLE_WARNING,
      );
      expect(cyclicGroups.existingCycleWarning).toMatch(/tidak bisa disimpan/i);
      const t4Candidate = cyclicGroups.groups
        .flatMap((g) => g.candidates)
        .find((c) => c.task.id === "t4");
      expect(t4Candidate?.disabled).toBe(false);
      expect(t4Candidate?.cycleReason).toBeNull();
    });

    it("ignores unrelated draft fields in isSameDependencyDraft so DependencyPicker skips redundant recomputation (finding 9)", () => {
      const plan = createWeddingPlanning("may");
      const base = plan.tasks[0];
      expect(
        isSameDependencyDraft(base, {
          ...base,
          notes: "Catatan baru",
          expectedOutput: "Hasil baru",
          assignee: "Nadia",
        }),
      ).toBe(true);
      expect(
        isSameDependencyDraft(base, { ...base, title: "Judul berubah" }),
      ).toBe(false);
      expect(
        isSameDependencyDraft(base, {
          ...base,
          dependencies: [...base.dependencies, plan.tasks[1].id],
        }),
      ).toBe(false);
      expect(
        isSameDependencyDraft(base, {
          ...base,
          milestoneIds: [...base.milestoneIds, "M2"],
        }),
      ).toBe(false);
      expect(
        isSameDependencyDraft(base, { ...base, dueDate: "2027-05-01" }),
      ).toBe(false);
    });

    it("guards date formatters and taskLateDays against empty or invalid draft dates", () => {
      expect(formatDate("")).toBe("—");
      expect(formatDate("not-a-date")).toBe("—");
      expect(formatShortDate("")).toBe("—");
      expect(formatDateRange("", "")).toBe("—");
      expect(formatDateRange("2026-11-09", "")).toBe("9 Nov 2026–—");
      expect(formatDateRange("", "2026-12-27")).toBe("—–27 Des 2026");
      expect(
        taskLateDays({ status: "todo", dueDate: "" }, "2026-12-06"),
      ).toBe(0);
    });

    it("groups dependency candidates by milestone, filters by search, and separates totalCandidates from matchedCount (bug 10)", () => {
      const plan = {
        schemaVersion: 1 as const,
        targetDate: "2027-05-22",
        milestones: [
          {
            id: "M1",
            name: "Persiapan awal",
            startDate: "2026-11-09",
            endDate: "2026-12-27",
            definitionOfDone: ["Siap"],
          },
          {
            id: "M2",
            name: "Persiapan acara",
            startDate: "2026-11-09",
            endDate: "2027-02-28",
            definitionOfDone: ["Tanggal disepakati"],
          },
        ],
        tasks: [
          {
            id: "t1",
            title: "Pertemuan keluarga",
            milestoneIds: ["M1"],
            priority: "P0" as const,
            status: "done" as const,
            dueDate: "2026-11-29",
            dependencies: [],
            assignee: "Ayah Fikri",
          },
          {
            id: "t2",
            title: "Pemeriksaan kesehatan",
            milestoneIds: ["M1", "M2"],
            priority: "P1" as const,
            status: "in_progress" as const,
            dueDate: "2026-12-06",
            dependencies: ["t1"],
            assignee: "Nadia",
          },
          {
            id: "t3",
            title: "Tinjau kesiapan keluarga",
            milestoneIds: ["M1"],
            priority: "P0" as const,
            status: "todo" as const,
            dueDate: "2026-12-27",
            dependencies: ["t2"],
            assignee: "Berdua",
          },
          {
            id: "t4",
            title: "Riset gedung",
            milestoneIds: ["M2"],
            priority: "P1" as const,
            status: "todo" as const,
            dueDate: "2027-01-15",
            dependencies: [],
            assignee: "Fikri",
          },
        ],
      };

      const res = buildDependencyGroups(plan, plan.tasks[1], "", "2026-12-06");
      expect(res.totalCandidates).toBe(3);
      expect(res.matchedCount).toBe(3);
      expect(res.groups.map((g) => g.milestoneId)).toEqual(["M1", "M2"]);
      expect(res.groups[0].milestoneNumber).toBe("01");
      expect(res.groups[0].candidates.map((c) => c.task.id)).toEqual([
        "t1",
        "t3",
      ]);
      // t1 is selected and enabled
      expect(res.groups[0].candidates[0].selected).toBe(true);
      expect(res.groups[0].candidates[0].disabled).toBe(false);
      expect(res.groups[0].candidates[0].statusLabel).toBe("Selesai");
      // t3 depends on t2, so selecting t3 for t2 is disabled with cycle reason
      expect(res.groups[0].candidates[1].disabled).toBe(true);
      expect(res.groups[0].candidates[1].cycleReason).toMatch(
        /ketergantungan melingkar/i,
      );
      // t4 is in M2 and due in 2027 so year is included
      expect(res.groups[1].candidates[0].dueText).toContain("2027");
      expect(res.groups[1].candidates[0].statusLabel).toBe("Belum dimulai");

      // Search filters candidates cleanly (including secondary milestone names for multi-milestone tasks)
      const filtered = buildDependencyGroups(
        plan,
        plan.tasks[1],
        "gedung",
        "2026-12-06",
      );
      expect(filtered.totalCandidates).toBe(3);
      expect(filtered.matchedCount).toBe(1);
      expect(filtered.groups.map((g) => g.milestoneId)).toEqual(["M2"]);

      const bySecondaryMilestone = buildDependencyGroups(
        plan,
        plan.tasks[0],
        "Persiapan acara",
        "2026-12-06",
      );
      expect(
        bySecondaryMilestone.groups
          .flatMap((g) => g.candidates)
          .map((c) => c.task.id),
      ).toContain("t2");

      const noMatch = buildDependencyGroups(
        plan,
        plan.tasks[1],
        "tidak ada",
        "2026-12-06",
      );
      expect(noMatch.totalCandidates).toBe(3);
      expect(noMatch.matchedCount).toBe(0);
      expect(noMatch.groups).toEqual([]);

      // Regression for Finding 10: plan with 1 existing task
      const singleTaskPlan = {
        ...plan,
        tasks: [plan.tasks[0]],
      };
      const addingNew = buildDependencyGroups(
        singleTaskPlan,
        {
          id: "brand-new",
          title: "",
          milestoneIds: ["M1"],
          priority: "P1",
          status: "todo",
          dueDate: "2026-12-27",
          dependencies: [],
        },
        "",
        "2026-12-06",
      );
      expect(addingNew.totalCandidates).toBe(1);
      expect(addingNew.matchedCount).toBe(1);

      const editingOnly = buildDependencyGroups(
        singleTaskPlan,
        singleTaskPlan.tasks[0],
        "",
        "2026-12-06",
      );
      expect(editingOnly.totalCandidates).toBe(0);
      expect(editingOnly.matchedCount).toBe(0);
    });

    it("extracts unique sorted assignee names for quick picks", () => {
      const plan = createWeddingPlanning("may");
      plan.tasks[0].assignee = "  Nadia  ";
      plan.tasks[1].assignee = "Fikri";
      plan.tasks[2].assignee = "Nadia";
      plan.tasks[3].assignee = "   ";
      plan.tasks[4].assignee = "Berdua";
      expect(extractAssigneeNames(plan)).toEqual(["Berdua", "Fikri", "Nadia"]);
    });

    it("normalises criteria list without saving empty rows and preserves schemaVersion 1 + approval reset", () => {
      expect(
        normalizeCriteriaList([
          "  Dokumen lengkap  ",
          "",
          "   ",
          "Vendor dikonfirmasi",
        ]),
      ).toEqual(["Dokumen lengkap", "Vendor dikonfirmasi"]);
      expect(normalizeCriteriaList(["", "   "])).toEqual([]);

      const normalized = normalizeMilestoneForSave({
        id: "M1",
        name: "  Persiapan awal  ",
        description: "   ",
        startDate: "2026-12-06",
        endDate: "2027-05-22",
        definitionOfDone: [" Kriteria satu ", "", "Kriteria dua"],
      });
      expect(normalized.name).toBe("Persiapan awal");
      expect(normalized.description).toBeUndefined();
      expect(normalized.definitionOfDone).toEqual([
        "Kriteria satu",
        "Kriteria dua",
      ]);

      // Editing criteria on an approved milestone triggers Kriteria selesai reset
      const approvedPlan = {
        schemaVersion: 1 as const,
        targetDate: "2027-05-22",
        milestones: [
          {
            id: "M1",
            name: "Tahap 1",
            startDate: "2026-12-06",
            endDate: "2027-05-22",
            definitionOfDone: ["Kriteria lama"],
            manuallyApproved: true,
          },
        ],
        tasks: [
          {
            id: "t1",
            title: "Tugas selesai",
            milestoneIds: ["M1"],
            priority: "P1" as const,
            status: "done" as const,
            dueDate: "2026-12-20",
            dependencies: [],
          },
        ],
      };
      const editedMilestone = normalizeMilestoneForSave({
        ...approvedPlan.milestones[0],
        definitionOfDone: ["Kriteria lama", "   ", "Kriteria tambahan"],
      });
      const nextPlan = {
        ...approvedPlan,
        milestones: [editedMilestone],
      };
      expect(isPlanningData(nextPlan)).toBe(true);
      const reconciled = reconcileMilestoneApprovals(approvedPlan, nextPlan);
      expect(reconciled.plan.milestones[0].manuallyApproved).toBe(false);
      expect(reconciled.resets).toHaveLength(1);
      expect(reconciled.resets[0].reason).toMatch(/Kriteria selesai diubah/i);
    });

    it("computes default milestone range as today to target and clamps when target is in the past", () => {
      expect(defaultMilestoneDateRange("2027-05-22", "2026-12-06")).toEqual({
        startDate: "2026-12-06",
        endDate: "2027-05-22",
      });
      expect(defaultMilestoneDateRange("2026-12-06", "2026-12-06")).toEqual({
        startDate: "2026-12-06",
        endDate: "2026-12-06",
      });
      expect(defaultMilestoneDateRange("2026-11-01", "2026-12-06")).toEqual({
        startDate: "2026-11-01",
        endDate: "2026-11-01",
      });
    });

    it("preserves distinct save/delete failure messages instead of defaulting to connection error (bug 12)", () => {
      const plan = createWeddingPlanning("may");

      // Concurrent save returns reason: "busy" with non-connection message
      const busyResult = preparePlanningSave(plan, plan, true);
      expect(busyResult).toEqual({
        ok: false,
        reason: "busy",
        message: SAVE_BUSY_MESSAGE,
      });

      // Invalid plan after reconcile returns reason: "validation" with exact validation reason
      const invalidNext = {
        ...plan,
        tasks: plan.tasks.map((t, i) => (i === 0 ? { ...t, title: "   " } : t)),
      };
      const validationResult = preparePlanningSave(plan, invalidNext, false);
      expect(validationResult).toEqual({
        ok: false,
        reason: "validation",
        message: "Judul tugas wajib diisi.",
      });

      // Valid plan passes with reconciled resets
      const okResult = preparePlanningSave(plan, plan, false);
      expect(okResult.ok).toBe(true);

      expect(
        resolveDeleteFailureMessage({
          ok: false,
          reason: "busy",
          message: SAVE_BUSY_MESSAGE,
        }),
      ).toBe(SAVE_BUSY_MESSAGE);
      expect(
        resolveDeleteFailureMessage({
          ok: false,
          reason: "validation",
          message: "Rentang tanggal tugas tidak valid.",
        }),
      ).toBe("Rentang tanggal tugas tidak valid.");
      expect(
        resolveDeleteFailureMessage({
          ok: false,
          reason: "error",
          message: SAVE_CONNECTION_ERROR_MESSAGE,
        }),
      ).toBe(DELETE_CONNECTION_ERROR_MESSAGE);
    });
  });

  describe("Ringkasan, Mingguan, Timeline, and filter view-model helpers", () => {
    it("selects this-week tasks (Mon-Sun) and overdue tasks timezone-safely", () => {
      const plan = createWeddingPlanning("may");
      // Mark one week-1 task done, leave others open; add a mid-week task due Thu 2026-12-03
      plan.tasks = plan.tasks.map((t) =>
        t.id === "shared-1"
          ? { ...t, status: "done" as const }
          : t.id === "shared-13"
            ? { ...t, status: "done" as const }
            : t.id === "shared-14"
              ? { ...t, dueDate: "2026-12-03" }
              : t,
      );

      // Sunday 2026-12-06 -> week is 2026-11-30..2026-12-06 (week 4 of 28)
      const sunday = selectThisWeekAndOverdue(plan, "2026-12-06");
      expect(sunday.weekStart).toBe("2026-11-30");
      expect(sunday.weekEnd).toBe("2026-12-06");
      expect(sunday.weekNumber).toBe(4);
      expect(sunday.totalWeeks).toBe(28);
      // 4 tasks in week 4 (shared-14 due Dec 3, then Dec 6 preserving plan order)
      expect(sunday.tasks.map((t) => t.id)).toEqual([
        "shared-14",
        "shared-13",
        "shared-15",
        "shared-16",
      ]);
      expect(sunday.doneCount).toBe(1);
      // Overdue excludes done shared-1 & shared-13 and excludes due-today shared-15/16,
      // includes shared-2..12 (11 tasks) + shared-14 (due Dec 3, earlier this week) = 12
      expect(sunday.overdue.some((t) => t.id === "shared-1")).toBe(false);
      expect(sunday.overdue.some((t) => t.id === "shared-13")).toBe(false);
      expect(sunday.overdue.some((t) => t.id === "shared-15")).toBe(false);
      expect(sunday.overdue.some((t) => t.id === "shared-14")).toBe(true);
      expect(sunday.overdue).toHaveLength(12);

      // Monday 2026-11-30 -> same Mon-Sun week boundaries
      const monday = selectThisWeekAndOverdue(plan, "2026-11-30");
      expect(monday.weekStart).toBe("2026-11-30");
      expect(monday.weekEnd).toBe("2026-12-06");
      expect(monday.weekNumber).toBe(4);

      // Year boundary: Thursday 2026-12-31 -> Mon 2026-12-28..Sun 2027-01-03
      const yearEdge = selectThisWeekAndOverdue(plan, "2026-12-31");
      expect(yearEdge.weekStart).toBe("2026-12-28");
      expect(yearEdge.weekEnd).toBe("2027-01-03");
      expect(yearEdge.weekNumber).toBe(8);
      expect(yearEdge.tasks).toHaveLength(0);
      expect(yearEdge.upcoming.length).toBeGreaterThan(0);
      expect(yearEdge.upcoming.length).toBeLessThanOrEqual(4);
      expect(yearEdge.upcoming.every((t) => t.dueDate > "2027-01-03")).toBe(
        true,
      );
    });

    it("computes Perlu perhatian lists: waiting, unassigned, and milestones awaiting criteria review", () => {
      const plan = createWeddingPlanning("may");
      // Assign everyone except shared-6 (missing) and shared-10 (whitespace);
      // complete all M3 tasks without approving M3; approve M1 after completing all M1 tasks
      plan.milestones = plan.milestones.map((m) =>
        m.id === "M1" ? { ...m, manuallyApproved: true } : m,
      );
      plan.tasks = plan.tasks.map((t) => {
        const assignee =
          t.id === "shared-6"
            ? undefined
            : t.id === "shared-10"
              ? "   "
              : "Nadia";
        if (t.milestoneIds.includes("M1") || t.milestoneIds.includes("M3")) {
          return { ...t, status: "done" as const, assignee };
        }
        return { ...t, assignee };
      });

      const attn = planningAttention(plan);
      // M1 & M3 tasks are done, so followup-1 (M1) and followup-10 (M3) are not waiting;
      // remaining open blocked tasks: followup-4 (depends on followup-2), followup-14, followup-15
      expect(attn.waiting.map((w) => w.task.id)).toEqual([
        "followup-4",
        "followup-14",
        "followup-15",
      ]);
      expect(attn.waiting[0].blockers.map((b) => b.id)).toEqual(["followup-2"]);

      // Both shared-6 and shared-10 belong to M1 which is done, so unassigned open tasks should be 0
      expect(attn.unassigned).toHaveLength(0);

      // Make one open M2 task unassigned
      const withOpenUnassigned = {
        ...plan,
        tasks: plan.tasks.map((t) =>
          t.id === "shared-4"
            ? { ...t, assignee: undefined }
            : t.id === "shared-8"
              ? { ...t, assignee: "  " }
              : t,
        ),
      };
      expect(
        planningAttention(withOpenUnassigned).unassigned.map((t) => t.id),
      ).toEqual(["shared-4", "shared-8"]);

      // M3 has all tasks done and manuallyApproved false -> awaiting criteria review; M1 is approved -> not in review
      expect(attn.reviewMilestones.map((r) => r.milestone.id)).toEqual(["M3"]);
      expect(attn.reviewMilestones[0].index).toBe(2);
    });

    it("computes shared Roadmap month axis with timezone-safe today and target lines", () => {
      const plan = createWeddingPlanning("may");
      const axis = computeRoadmapAxis(plan, "2026-12-06");
      expect(axis.startDate).toBe("2026-11-01");
      expect(axis.endExclusive).toBe("2027-06-01");
      expect(axis.months.map((m) => m.key)).toEqual([
        "2026-11",
        "2026-12",
        "2027-01",
        "2027-02",
        "2027-03",
        "2027-04",
        "2027-05",
      ]);
      expect(axis.todayInRange).toBe(true);
      expect(axis.todayPercent).toBeGreaterThan(15);
      expect(axis.todayPercent).toBeLessThan(20);
      expect(axis.targetPercent).toBeGreaterThan(90);
      expect(axis.targetPercent).toBeLessThan(100);

      // Out-of-range today is flagged without NaN or >100% overflow
      const beforePlan = computeRoadmapAxis(plan, "2026-01-15");
      expect(beforePlan.todayInRange).toBe(false);
      const afterPlan = computeRoadmapAxis(plan, "2028-01-15");
      expect(afterPlan.todayInRange).toBe(false);
    });

    it("groups Mingguan weeks by month keeping empty weeks intact and resolves jump-to-current-week", () => {
      const plan = createWeddingPlanning("may");
      const weeks = weeklyPlan(plan);
      const groups = groupWeeksByMonth(weeks);
      expect(groups.length).toBeGreaterThanOrEqual(7);
      expect(groups[0].monthKey).toBe("2026-11");
      expect(groups[0].label).toBe("November 2026");

      // Total weeks across all month groups equals weeklyPlan length (empty weeks never dropped)
      const flattened = groups.flatMap((g) => g.weeks);
      expect(flattened).toHaveLength(weeks.length);
      const emptyWeeks = flattened.filter((w) => w.tasks.length === 0);
      expect(emptyWeeks.length).toBeGreaterThan(0);

      // Jump target resolves exact week inside range and clamps before/after
      const exact = findJumpTargetWeek(weeks, "2026-12-06");
      expect(exact?.exact).toBe(true);
      expect(exact?.week.number).toBe(4);

      const before = findJumpTargetWeek(weeks, "2026-01-01");
      expect(before?.exact).toBe(false);
      expect(before?.reason).toBe("before");
      expect(before?.week.number).toBe(1);

      const after = findJumpTargetWeek(weeks, "2028-01-01");
      expect(after?.exact).toBe(false);
      expect(after?.reason).toBe("after");
      expect(after?.week.number).toBe(weeks.length);

      expect(findJumpTargetWeek([], "2026-12-06")).toBeNull();
    });

    it("filters tasks by milestone, Penanggung jawab (including Tanpa), priority, and status, and builds active chips", () => {
      const plan = createWeddingPlanning("may");
      plan.tasks = plan.tasks.map((t) => {
        if (t.id === "shared-1")
          return { ...t, assignee: "Nadia", status: "done" as const };
        if (t.id === "shared-2")
          return { ...t, assignee: "Nadia", status: "in_progress" as const };
        if (t.id === "shared-3") return { ...t, assignee: "   " };
        if (t.id === "shared-4") return { ...t, assignee: "Fikri" };
        return { ...t, assignee: "Fikri" };
      });

      // Unassigned filter ("tanpa") catches undefined and whitespace-only assignees
      const unassigned = filterPlanningTasks(plan, {
        ...EMPTY_TASK_FILTERS,
        assignee: UNASSIGNED_FILTER,
      });
      expect(unassigned.map((t) => t.id)).toEqual(["shared-3"]);

      // Assignee + status="open" excludes done tasks
      const nadiaOpen = filterPlanningTasks(plan, {
        ...EMPTY_TASK_FILTERS,
        assignee: "Nadia",
        status: "open",
      });
      expect(nadiaOpen.map((t) => t.id)).toEqual(["shared-2"]);

      // Combined milestone + priority + status
      const m4PrimaryTodo = filterPlanningTasks(plan, {
        milestoneId: "M4",
        assignee: "",
        priority: "P0",
        status: "todo",
      });
      expect(m4PrimaryTodo).toHaveLength(5);

      // Active chips match Indonesian glossary
      const filters: PlanningTaskFilters = {
        milestoneId: "M1",
        assignee: UNASSIGNED_FILTER,
        priority: "P0",
        status: "open",
      };
      const chips = buildActiveFilterChips(plan, filters);
      expect(chips).toEqual([
        {
          key: "milestoneId",
          label: "Milestone",
          valueLabel: "01 Persiapan awal",
        },
        {
          key: "assignee",
          label: "Penanggung jawab",
          valueLabel: "Tanpa penanggung jawab",
        },
        { key: "status", label: "Status", valueLabel: "Belum selesai" },
        { key: "priority", label: "Prioritas", valueLabel: "Utama" },
      ]);
      expect(buildActiveFilterChips(plan, EMPTY_TASK_FILTERS)).toEqual([]);
    });

    it("computes Timeline axis (Bulanan/Mingguan), today/target positions, scroll target, and screen-only legend", () => {
      const plan = createWeddingPlanning("may");
      const monthly = computeTimelineAxis(plan, "month", "2026-12-06");
      const weekly = computeTimelineAxis(plan, "week", "2026-12-06");

      expect(monthly.from).toBe("2026-11-01");
      expect(monthly.toExclusive).toBe("2027-06-01");
      expect(weekly.laneWidth).toBeGreaterThan(monthly.laneWidth);
      expect(monthly.todayInRange).toBe(true);
      expect(monthly.targetInRange).toBe(true);
      expect(monthly.todayX).toBeGreaterThan(0);
      expect(monthly.targetX).toBeGreaterThan(monthly.todayX);
      expect(monthly.targetX).toBeLessThanOrEqual(monthly.laneWidth);

      // Last month starts well before laneWidth so its label has full month column room
      const lastMonth = monthly.months.at(-1)!;
      expect(lastMonth.label).toBe("Mei");
      expect(monthly.laneWidth - lastMonth.x).toBeGreaterThanOrEqual(100);

      // Weekly scale includes Monday ticks inside [from, toExclusive)
      expect(weekly.weekTicks.length).toBeGreaterThanOrEqual(28);
      expect(weekly.weekTicks[0].x).toBeGreaterThanOrEqual(0);

      // Mobile scroll target keeps today ~25% from visible lane left edge, clamped to valid range
      const scrollLeft = computeTimelineScrollTarget({
        todayX: 250,
        viewportWidth: 358,
        labelWidth: 136,
        totalWidth: 136 + monthly.laneWidth,
      });
      expect(scrollLeft).toBeGreaterThan(0);
      expect(scrollLeft).toBeLessThanOrEqual(136 + monthly.laneWidth - 358);

      // Legend shows ONLY encodings actually on screen
      const milestonesOnly = computeTimelineLegend({
        hasMilestones: true,
        showTasks: false,
        visibleTasks: plan.tasks,
        plan,
        today: "2026-12-06",
        todayInRange: true,
        targetInRange: true,
      });
      expect(milestonesOnly.map((i) => i.key)).toEqual([
        "milestone",
        "today",
        "target",
      ]);

      // With tasks shown, includes only task states actually present among visibleTasks
      const onlyDoneTask = [{ ...plan.tasks[0], status: "done" as const }];
      const doneOnlyLegend = computeTimelineLegend({
        hasMilestones: true,
        showTasks: true,
        visibleTasks: onlyDoneTask,
        plan: { ...plan, tasks: onlyDoneTask },
        today: "2026-12-06",
        todayInRange: false,
        targetInRange: true,
      });
      expect(doneOnlyLegend.map((i) => i.key)).toEqual([
        "milestone",
        "task-done",
        "target",
      ]);

      // With mixed late, waiting, in-progress, todo, and done tasks
      const mixedTasks = [
        { ...plan.tasks[0], status: "done" as const }, // done
        { ...plan.tasks[1], status: "todo" as const, dueDate: "2026-11-15" }, // late
        {
          ...plan.tasks[16],
          status: "todo" as const,
          dueDate: "2027-02-10",
          dependencies: [plan.tasks[1].id],
        }, // waiting (non-late, blocked)
        {
          ...plan.tasks[17],
          status: "in_progress" as const,
          dueDate: "2027-02-15",
          dependencies: [],
        }, // in_progress
        {
          ...plan.tasks[18],
          status: "todo" as const,
          dueDate: "2027-02-20",
          dependencies: [],
        }, // todo
      ];
      const mixedLegend = computeTimelineLegend({
        hasMilestones: true,
        showTasks: true,
        visibleTasks: mixedTasks,
        plan: { ...plan, tasks: mixedTasks },
        today: "2026-12-06",
        todayInRange: true,
        targetInRange: true,
      });
      expect(mixedLegend.map((i) => i.key)).toEqual([
        "milestone",
        "task-todo",
        "task-in-progress",
        "task-done",
        "task-late",
        "task-waiting",
        "today",
        "target",
      ]);
    });

    it("distinguishes truly empty weeks from filter-hidden weeks (M1), keeps empty/filtered milestones on Timeline (M2), and drops deleted milestone filters (L1)", () => {
      // M1: truly empty week vs filtered-out week with hidden count
      expect(describeEmptyWeekRow(0, false)).toEqual({
        kind: "empty",
        hiddenCount: 0,
        suffix: "tidak ada tugas",
      });
      expect(describeEmptyWeekRow(0, true)).toEqual({
        kind: "empty",
        hiddenCount: 0,
        suffix: "tidak ada tugas",
      });
      expect(describeEmptyWeekRow(3, true)).toEqual({
        kind: "filtered-out",
        hiddenCount: 3,
        suffix: "tidak ada tugas yang cocok (3 tersembunyi oleh filter)",
      });

      // M2: Timeline keeps milestones with 0 tasks AND keeps filtered-out milestones with hidden count
      const basePlan = createWeddingPlanning("may");
      const planWithEmptyMs = {
        ...basePlan,
        milestones: [
          ...basePlan.milestones,
          {
            id: "M5",
            name: "Bulan madu",
            startDate: "2027-05-01",
            endDate: "2027-05-22",
            definitionOfDone: ["Tiket terpesan"],
          },
        ],
      };

      // Filtering to empty milestone M5 still keeps M5 visible (not hidden or marked allFilteredOut)
      const onlyEmptyMs = buildTimelineMilestoneGroups(planWithEmptyMs, [], {
        milestoneId: "M5",
        showTasks: true,
        hasFilters: true,
      });
      expect(onlyEmptyMs).toHaveLength(1);
      expect(onlyEmptyMs[0].milestone.id).toBe("M5");
      expect(onlyEmptyMs[0].totalTasks).toBe(0);
      expect(onlyEmptyMs[0].allFilteredOut).toBe(false);
      expect(onlyEmptyMs[0].hiddenTasksCount).toBe(0);

      // Filtering tasks by status="done" when only 1 task in M1 is done keeps ALL 5 milestones visible
      const doneTasks = [
        { ...planWithEmptyMs.tasks[1], status: "done" as const }, // belongs to M1
      ];
      const allUnderFilter = buildTimelineMilestoneGroups(
        planWithEmptyMs,
        doneTasks,
        { milestoneId: "", showTasks: true, hasFilters: true },
      );
      expect(allUnderFilter.map((g) => g.milestone.id)).toEqual([
        "M1",
        "M2",
        "M3",
        "M4",
        "M5",
      ]);
      // M1 has 1 matching task and 9 hidden
      expect(allUnderFilter[0].visibleTasks).toHaveLength(1);
      expect(allUnderFilter[0].hiddenTasksCount).toBe(9);
      expect(allUnderFilter[0].allFilteredOut).toBe(false);
      // M2 has 0 matching tasks out of 11 -> stays visible with allFilteredOut=true and hiddenTasksCount=11
      expect(allUnderFilter[1].visibleTasks).toHaveLength(0);
      expect(allUnderFilter[1].hiddenTasksCount).toBe(11);
      expect(allUnderFilter[1].allFilteredOut).toBe(true);
      // M5 has 0 total tasks -> stays visible, NOT dimmed as filtered-out
      expect(allUnderFilter[4].allFilteredOut).toBe(false);

      // L1: sanitizeTaskFilters & buildActiveFilterChips drop deleted milestoneId (no raw ID chip)
      const staleFilters: PlanningTaskFilters = {
        milestoneId: "deleted-ms-999",
        assignee: "",
        priority: "P0",
        status: "",
      };
      const sanitized = sanitizeTaskFilters(basePlan, staleFilters);
      expect(sanitized.milestoneId).toBe("");
      expect(sanitized.priority).toBe("P0");
      expect(buildActiveFilterChips(basePlan, staleFilters)).toEqual([
        { key: "priority", label: "Prioritas", valueLabel: "Utama" },
      ]);
      // Filtering with sanitized filters does NOT wipe out all tasks
      expect(filterPlanningTasks(basePlan, sanitized).length).toBeGreaterThan(0);

      // P1: sanitizing against the live plan preserves a filter on a milestone added
      // concurrently (absent from an older saved snapshot), while still dropping truly deleted ids
      const livePlanWithConcurrentMs = {
        ...basePlan,
        milestones: [
          ...basePlan.milestones,
          {
            id: "M-live-concurrent",
            name: "Milestone kolaborator",
            startDate: "2027-04-01",
            endDate: "2027-05-01",
            definitionOfDone: ["Disetujui"],
          },
        ],
      };
      const concurrentFilter: PlanningTaskFilters = {
        milestoneId: "M-live-concurrent",
        assignee: "",
        priority: "",
        status: "",
      };
      expect(
        sanitizeTaskFilters(livePlanWithConcurrentMs, concurrentFilter)
          .milestoneId,
      ).toBe("M-live-concurrent");
      expect(
        sanitizeTaskFilters(basePlan, concurrentFilter).milestoneId,
      ).toBe("");
    });
  });
});
