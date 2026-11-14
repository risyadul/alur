import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import schema from "../convex/schema";
import { api } from "../convex/_generated/api";
import {
  createWeddingPlanning,
  proposeScenario,
} from "../lib/planning-template";
import { setTaskStatus } from "../lib/planning";

const modules = {
  "../convex/flows.ts": () => import("../convex/flows"),
  "../convex/_generated/server.ts": () => import("../convex/_generated/server"),
};
describe("Convex planning persistence", () => {
  it("keeps standard flow mutations compatible", async () => {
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
        planning: createWeddingPlanning(),
      }),
    ).rejects.toThrow(/tidak ditemukan/);
  });
  it("persists planning completion through scenario changes and reads", async () => {
    const t = convexTest(schema, modules);
    const planning = createWeddingPlanning("march");
    const id = await t.mutation(api.flows.create, {
      name: "Planning",
      tujuan: "Goal",
      planning,
    });
    const changed = proposeScenario(
      setTaskStatus(planning, "shared-1", "done"),
      "may",
    );
    await t.mutation(api.flows.savePlanning, { id, planning: changed });
    const flow = await t.query(api.flows.get, { id });
    expect(flow?.type).toBe("planning");
    expect(flow?.planning).toEqual(changed);
    expect((await t.query(api.flows.list))[0].planning?.tasks[0].status).toBe(
      "done",
    );
  });
  it("rejects invalid or cyclic plans atomically", async () => {
    const t = convexTest(schema, modules);
    const planning = createWeddingPlanning();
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
  it("imports planning from local storage without losing completion", async () => {
    const t = convexTest(schema, modules);
    const flow = {
      name: "Imported",
      tujuan: "",
      createdAt: 1,
      type: "planning" as const,
      stages: [],
      planning: setTaskStatus(createWeddingPlanning(), "shared-1", "done"),
    };
    expect(await t.mutation(api.flows.importFlows, { flows: [flow] })).toBe(1);
    expect(await t.mutation(api.flows.importFlows, { flows: [flow] })).toBe(0);
    expect((await t.query(api.flows.list))[0].planning).toEqual(flow.planning);
  });
});
