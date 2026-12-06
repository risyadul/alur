import { describe, expect, it } from "vitest";
import {
  addDays,
  blockedBy,
  isCalendarDate,
  isPlanningData,
  milestoneProgress,
  milestoneStatus,
  planningStages,
  progress,
  removeMilestone,
  removeTask,
  setTaskStatus,
  validatePlanning,
  weeklyPlan,
} from "../lib/planning";
import {
  createWeddingPlanning,
  createWeddingPlanningForDate,
  proposeScenario,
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
      "Menunggu konfirmasi DoD",
    );
    plan.milestones[0].manuallyApproved = true;
    expect(milestoneStatus(plan, plan.milestones[0])).toBe("Selesai");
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
