import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import schema from "../convex/schema";
import { api } from "../convex/_generated/api";
import type { PlanningData } from "../lib/planning";
import { selectStandardConvexFlows } from "../lib/flow-ops";

const modules = {
  "../convex/flows.ts": () => import("../convex/flows"),
  "../convex/_generated/server.ts": () => import("../convex/_generated/server"),
};

function makePlanning(): PlanningData {
  return {
    schemaVersion: 1,
    targetDate: "2027-03-27",
    milestones: [
      {
        id: "m1",
        name: "Persiapan awal",
        startDate: "2026-11-09",
        endDate: "2026-12-20",
        definitionOfDone: ["Checklist selesai"],
      },
    ],
    tasks: [
      {
        id: "t1",
        title: "Susun daftar",
        milestoneIds: ["m1"],
        priority: "P0",
        status: "todo",
        startDate: "2026-11-09",
        dueDate: "2026-11-15",
        dependencies: [],
      },
      {
        id: "t2",
        title: "Konfirmasi jadwal",
        milestoneIds: ["m1"],
        priority: "P1",
        status: "todo",
        dueDate: "2026-12-01",
        dependencies: ["t1"],
      },
    ],
  };
}

describe("Convex backend compatibility (kept planning schema & mutations)", () => {
  it("keeps standard flow mutations compatible alongside planning schema", async () => {
    const t = convexTest(schema, modules);
    const id = await t.mutation(api.flows.create, {
      name: "Existing",
      tujuan: "Goal",
    });
    await t.mutation(api.flows.addStage, { flowId: id, name: "Tahap" });
    const stageId = (await t.query(api.flows.get, { id }))!.stages[0].id;
    await t.mutation(api.flows.addItem, { flowId: id, stageId, text: "Isi" });
    expect(
      (await t.query(api.flows.get, { id }))!.stages[0].items[0].text,
    ).toBe("Isi");
    await expect(
      t.mutation(api.flows.savePlanning, {
        id,
        planning: makePlanning(),
      }),
    ).rejects.toThrow(/tidak ditemukan/);
  });

  it("persists and reads planning flows without breaking list queries", async () => {
    const t = convexTest(schema, modules);
    const planning = makePlanning();
    const id = await t.mutation(api.flows.create, {
      name: "Planning",
      tujuan: "Goal",
      planning,
    });
    const updated = structuredClone(planning);
    updated.tasks[0].status = "done";
    updated.tasks[0].completedAt = "2026-11-12";
    await t.mutation(api.flows.savePlanning, { id, planning: updated });
    const flow = await t.query(api.flows.get, { id });
    expect(flow?.type).toBe("planning");
    expect(flow?.planning).toEqual(updated);
    expect((await t.query(api.flows.list))[0].planning?.tasks[0].status).toBe(
      "done",
    );
  });

  it("rejects invalid or cyclic plans atomically", async () => {
    const t = convexTest(schema, modules);
    const planning = makePlanning();
    const id = await t.mutation(api.flows.create, {
      name: "Planning",
      tujuan: "",
      planning,
    });
    const cyclic = structuredClone(planning);
    cyclic.tasks[0].dependencies = [cyclic.tasks[1].id];
    cyclic.tasks[1].dependencies = [cyclic.tasks[0].id];
    await expect(
      t.mutation(api.flows.savePlanning, { id, planning: cyclic }),
    ).rejects.toThrow(/melingkar/);
    expect((await t.query(api.flows.get, { id }))?.planning).toEqual(planning);

    const invalid = structuredClone(planning);
    invalid.milestones[0].endDate = "2020-01-01";
    await expect(
      t.mutation(api.flows.create, {
        name: "Invalid",
        tujuan: "",
        planning: invalid,
      }),
    ).rejects.toThrow(/Tanggal/);
    expect(await t.query(api.flows.list)).toHaveLength(1);
  });

  it("imports both standard and planning flows idempotently", async () => {
    const t = convexTest(schema, modules);
    const standardFlow = {
      name: "Standard Imported",
      tujuan: "Goal",
      createdAt: 1,
      stages: [],
    };
    const planningFlow = {
      name: "Planning Imported",
      tujuan: "",
      createdAt: 2,
      type: "planning" as const,
      stages: [],
      planning: makePlanning(),
    };
    expect(
      await t.mutation(api.flows.importFlows, {
        flows: [standardFlow, planningFlow],
      }),
    ).toBe(2);
    expect(
      await t.mutation(api.flows.importFlows, {
        flows: [standardFlow, planningFlow],
      }),
    ).toBe(0);
    const all = await t.query(api.flows.list);
    expect(all).toHaveLength(2);
    expect(all.find((f) => f.type === "planning")?.planning).toEqual(
      planningFlow.planning,
    );
  });

  it("filters planning flows out of the Convex list for the standard UI", async () => {
    const t = convexTest(schema, modules);
    const standardId = await t.mutation(api.flows.create, {
      name: "Standard Flow",
      tujuan: "Goal",
    });
    const planningId = await t.mutation(api.flows.create, {
      name: "Planning Flow",
      tujuan: "Plan",
      planning: makePlanning(),
    });
    await t.run(async (ctx) => {
      await ctx.db.insert("flows", {
        name: "Explicit Standard",
        tujuan: "Goal 2",
        createdAt: 10,
        stages: [],
        type: "standard",
      });
    });

    const rawFlows = await t.query(api.flows.list);
    expect(rawFlows).toHaveLength(3);

    const visible = selectStandardConvexFlows(rawFlows);
    expect(visible.map((f) => f.name)).toEqual([
      "Explicit Standard",
      "Standard Flow",
    ]);
    expect(visible.some((f) => f.id === standardId)).toBe(true);
    expect(visible.some((f) => f.id === planningId)).toBe(false);
  });
});
