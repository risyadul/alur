import { afterEach, describe, expect, it, vi } from "vitest";
import { loadData, normalizeData, saveData } from "../lib/storage";
import { loadPendingLegacyFlows } from "../lib/legacy-import";

const standard = {
  id: "old",
  name: "Alur lama",
  tujuan: "Tujuan",
  createdAt: 1,
  stages: [
    {
      id: "stage",
      name: "Tahap",
      items: [{ id: "item", text: "Isi", desc: "Detail", done: true }],
    },
  ],
};

const planningRaw = {
  id: "plan",
  name: "Rencana",
  tujuan: "Target",
  createdAt: 2,
  type: "planning",
  stages: [],
  planning: {
    schemaVersion: 1,
    targetDate: "2027-03-27",
    milestones: [],
    tasks: [],
  },
};

function storage() {
  const data = new Map<string, string>();
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => data.set(key, value),
    },
  });
  return data;
}

afterEach(() => vi.unstubAllGlobals());

describe("local persistence and planning guard", () => {
  it("round trips standard flows without changing contents", () => {
    storage();
    expect(normalizeData({ flows: [standard] })).toEqual({ flows: [standard] });
    expect(saveData({ flows: [standard] })).toBe("persisted");
    expect(loadData().data.flows).toEqual([standard]);
    const older = structuredClone(standard);
    Reflect.deleteProperty(older.stages[0].items[0], "done");
    expect(
      normalizeData({ flows: [older] }).flows[0].stages[0].items[0].done,
    ).toBe(false);
  });

  it("hides planning flows from UI/import and preserves them on local saves", () => {
    const data = storage();
    data.set("alurflow:data", JSON.stringify({ flows: [standard, planningRaw] }));

    expect(loadData()).toEqual({
      data: { flows: [standard] },
      status: "persisted",
    });
    expect(loadPendingLegacyFlows()).toHaveLength(1);
    expect(loadPendingLegacyFlows()[0].name).toBe("Alur lama");

    const updatedStandard = { ...standard, name: "Alur diperbarui" };
    expect(saveData({ flows: [updatedStandard] })).toBe("persisted");
    const saved = JSON.parse(data.get("alurflow:data")!);
    expect(saved.flows).toEqual([updatedStandard, planningRaw]);
    const backedUp = JSON.parse(data.get("alurflow:data:backup")!);
    expect(backedUp.flows).toEqual([standard, planningRaw]);
  });

  it("backs up before writing and recovers corrupted data without overwriting its original", () => {
    const data = storage();
    saveData({ flows: [standard] });
    saveData({ flows: [] });
    data.set("alurflow:data", "{broken");

    expect(loadData()).toEqual({
      data: { flows: [standard] },
      status: "memory",
    });
    expect(data.get("alurflow:data:recovery")).toBe("{broken");
    expect(data.get("alurflow:data")).toBe("{broken");
  });

  it("retains raw corrupt JSON containing planning records and preserves backup planning flows on subsequent save", () => {
    const data = storage();
    data.set("alurflow:data", JSON.stringify({ flows: [standard, planningRaw] }));
    saveData({ flows: [standard] });

    const corruptWithPlanning = `{"flows":[${JSON.stringify(planningRaw)},{broken`;
    data.set("alurflow:data", corruptWithPlanning);

    expect(loadData()).toEqual({
      data: { flows: [standard] },
      status: "memory",
    });
    expect(data.get("alurflow:data:recovery")).toBe(corruptWithPlanning);
    expect(data.get("alurflow:data")).toBe(corruptWithPlanning);
    expect(JSON.parse(data.get("alurflow:data:backup")!).flows).toEqual([
      standard,
      planningRaw,
    ]);

    const updatedStandard = { ...standard, name: "Pulih" };
    expect(saveData({ flows: [updatedStandard] })).toBe("persisted");
    expect(data.get("alurflow:data:recovery")).toBe(corruptWithPlanning);
    expect(JSON.parse(data.get("alurflow:data")!).flows).toEqual([
      updatedStandard,
      planningRaw,
    ]);
  });

  it("keeps the app usable if localStorage is blocked", () => {
    vi.stubGlobal("window", {
      localStorage: {
        getItem: () => {
          throw new Error("blocked");
        },
        setItem: () => {
          throw new Error("blocked");
        },
      },
    });
    expect(loadData().status).toBe("memory");
    expect(saveData({ flows: [standard] })).toBe("memory");
  });
});
