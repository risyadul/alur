import { afterEach, describe, expect, it, vi } from "vitest";
import { loadData, normalizeData, saveData } from "../lib/storage";
import { createWeddingPlanning } from "../lib/planning-template";
import { setTaskStatus } from "../lib/planning";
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
describe("versioned local persistence", () => {
  it("round trips old standard flows without changing contents", () => {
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
  it("restores planning state after reload alongside existing standard flows", () => {
    storage();
    const planning = {
      ...standard,
      id: "plan",
      type: "planning" as const,
      stages: [],
      planning: setTaskStatus(createWeddingPlanning(), "shared-1", "done"),
    };
    saveData({ flows: [standard, planning] });
    expect(loadData()).toEqual({
      data: { flows: [standard, planning] },
      status: "persisted",
    });
    expect(loadPendingLegacyFlows()[1].planning).toEqual(planning.planning);
  });
  it("backs up before writing and recovers corrupted data without overwriting its original", () => {
    const data = storage();
    saveData({ flows: [standard] });
    saveData({ flows: [] });
    data.set("alurflow:data", "{broken");
    expect(loadData().data.flows).toEqual([standard]);
    expect(data.get("alurflow:data:recovery")).toBe("{broken");
    expect(data.get("alurflow:data")).toBe("{broken");
  });
  it("preserves unreadable planning and future versions rather than stripping fields", () => {
    const data = storage();
    saveData({ flows: [standard] });
    saveData({ flows: [] });
    const corrupt = JSON.stringify({
      flows: [{ ...standard, type: "planning", planning: {} }],
    });
    data.set("alurflow:data", corrupt);
    expect(loadData().data.flows).toEqual([standard]);
    expect(data.get("alurflow:data:recovery")).toBe(corrupt);
    expect(() =>
      normalizeData({ schemaVersion: 2, flows: [standard] }),
    ).toThrow();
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
