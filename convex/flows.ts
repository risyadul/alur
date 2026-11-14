import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { planningValidator, stageValidator } from "./schema";
import { validatePlanning } from "../lib/planning";

function createId(): string {
  return Math.random().toString(36).slice(2, 10);
}

// ————— Queries —————

export const list = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("flows").order("desc").collect();
  },
});

export const get = query({
  args: { id: v.id("flows") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});

// ————— Flow Mutations —————

export const create = mutation({
  args: {
    name: v.string(),
    tujuan: v.string(),
    planning: v.optional(planningValidator),
  },
  returns: v.id("flows"),
  handler: async (ctx, args) => {
    const name = args.name.trim();
    if (!name) throw new Error("Nama alur tidak boleh kosong");
    if (args.planning) {
      const error = validatePlanning(args.planning);
      if (error) throw new Error(error);
    }
    const id = await ctx.db.insert("flows", {
      name,
      tujuan: args.tujuan.trim(),
      createdAt: Date.now(),
      stages: [],
      ...(args.planning
        ? { type: "planning" as const, planning: args.planning }
        : {}),
    });
    return id;
  },
});

export const updateFlow = mutation({
  args: {
    id: v.id("flows"),
    name: v.string(),
    tujuan: v.string(),
  },
  handler: async (ctx, args) => {
    const flow = await ctx.db.get(args.id);
    if (!flow) throw new Error("Alur tidak ditemukan");
    const name = args.name.trim();
    if (!name) throw new Error("Nama alur tidak boleh kosong");
    await ctx.db.patch(args.id, {
      name,
      tujuan: args.tujuan.trim(),
    });
  },
});

export const removeFlow = mutation({
  args: { id: v.id("flows") },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.id);
  },
});

// ————— Stage Mutations —————

export const addStage = mutation({
  args: {
    flowId: v.id("flows"),
    name: v.string(),
  },
  handler: async (ctx, args) => {
    const flow = await ctx.db.get(args.flowId);
    if (!flow) throw new Error("Alur tidak ditemukan");
    const name = args.name.trim();
    if (!name) return;

    const newStage = {
      id: createId(),
      name,
      items: [],
    };

    await ctx.db.patch(args.flowId, {
      stages: [...flow.stages, newStage],
    });
  },
});

export const renameStage = mutation({
  args: {
    flowId: v.id("flows"),
    stageId: v.string(),
    name: v.string(),
  },
  handler: async (ctx, args) => {
    const flow = await ctx.db.get(args.flowId);
    if (!flow) throw new Error("Alur tidak ditemukan");
    const name = args.name.trim();
    if (!name) return;

    const stages = flow.stages.map((s) =>
      s.id === args.stageId ? { ...s, name } : s,
    );

    await ctx.db.patch(args.flowId, { stages });
  },
});

export const removeStage = mutation({
  args: {
    flowId: v.id("flows"),
    stageId: v.string(),
  },
  handler: async (ctx, args) => {
    const flow = await ctx.db.get(args.flowId);
    if (!flow) throw new Error("Alur tidak ditemukan");

    const stages = flow.stages.filter((s) => s.id !== args.stageId);
    await ctx.db.patch(args.flowId, { stages });
  },
});

export const moveStage = mutation({
  args: {
    flowId: v.id("flows"),
    stageId: v.string(),
    direction: v.union(v.literal(-1), v.literal(1)),
  },
  handler: async (ctx, args) => {
    const flow = await ctx.db.get(args.flowId);
    if (!flow) throw new Error("Alur tidak ditemukan");

    const from = flow.stages.findIndex((s) => s.id === args.stageId);
    const to = from + args.direction;
    if (from < 0 || to < 0 || to >= flow.stages.length) return;

    const stages = [...flow.stages];
    [stages[from], stages[to]] = [stages[to], stages[from]];

    await ctx.db.patch(args.flowId, { stages });
  },
});

// ————— Item Mutations —————

export const addItem = mutation({
  args: {
    flowId: v.id("flows"),
    stageId: v.string(),
    text: v.string(),
  },
  handler: async (ctx, args) => {
    const flow = await ctx.db.get(args.flowId);
    if (!flow) throw new Error("Alur tidak ditemukan");
    const text = args.text.trim();
    if (!text) return;

    const newItem = {
      id: createId(),
      text,
      desc: "",
      done: false,
    };

    const stages = flow.stages.map((s) =>
      s.id === args.stageId ? { ...s, items: [...s.items, newItem] } : s,
    );

    await ctx.db.patch(args.flowId, { stages });
  },
});

export const toggleItemDone = mutation({
  args: {
    flowId: v.id("flows"),
    stageId: v.string(),
    itemId: v.string(),
  },
  handler: async (ctx, args) => {
    const flow = await ctx.db.get(args.flowId);
    if (!flow) throw new Error("Alur tidak ditemukan");

    const stages = flow.stages.map((s) => {
      if (s.id !== args.stageId) return s;
      return {
        ...s,
        items: s.items.map((item) =>
          item.id === args.itemId ? { ...item, done: !item.done } : item,
        ),
      };
    });

    await ctx.db.patch(args.flowId, { stages });
  },
});

export const updateItem = mutation({
  args: {
    flowId: v.id("flows"),
    stageId: v.string(),
    itemId: v.string(),
    text: v.string(),
    desc: v.string(),
  },
  handler: async (ctx, args) => {
    const flow = await ctx.db.get(args.flowId);
    if (!flow) throw new Error("Alur tidak ditemukan");
    const text = args.text.trim();
    if (!text) return;

    const stages = flow.stages.map((s) => {
      if (s.id !== args.stageId) return s;
      return {
        ...s,
        items: s.items.map((item) =>
          item.id === args.itemId
            ? { ...item, text, desc: args.desc.trim() }
            : item,
        ),
      };
    });

    await ctx.db.patch(args.flowId, { stages });
  },
});

export const removeItem = mutation({
  args: {
    flowId: v.id("flows"),
    stageId: v.string(),
    itemId: v.string(),
  },
  handler: async (ctx, args) => {
    const flow = await ctx.db.get(args.flowId);
    if (!flow) throw new Error("Alur tidak ditemukan");

    const stages = flow.stages.map((s) => {
      if (s.id !== args.stageId) return s;
      return {
        ...s,
        items: s.items.filter((item) => item.id !== args.itemId),
      };
    });

    await ctx.db.patch(args.flowId, { stages });
  },
});

// ————— Impor data lama (localStorage → Convex) —————

const legacyFlowValidator = v.object({
  name: v.string(),
  tujuan: v.string(),
  createdAt: v.number(),
  stages: v.array(stageValidator),
  type: v.optional(v.union(v.literal("standard"), v.literal("planning"))),
  planning: v.optional(planningValidator),
});

/**
 * Memindahkan alur dari penyimpanan perangkat (versi sebelum Convex) ke database.
 * Idempoten: alur dengan nama + createdAt yang sama dianggap sudah diimpor dan dilewati,
 * sehingga aman diklik dua kali atau dijalankan dari beberapa perangkat.
 * Mengembalikan jumlah alur yang benar-benar ditambahkan.
 */
export const importFlows = mutation({
  args: { flows: v.array(legacyFlowValidator) },
  returns: v.number(),
  handler: async (ctx, args) => {
    const existing = await ctx.db.query("flows").collect();
    const seen = new Set(existing.map((f) => `${f.name} ${f.createdAt}`));

    let inserted = 0;
    for (const flow of args.flows) {
      if (flow.type === "planning") {
        if (!flow.planning) throw new Error("Data planning tidak lengkap");
        const error = validatePlanning(flow.planning);
        if (error) throw new Error(error);
      }
      const name = flow.name.trim();
      if (!name) continue;
      const key = `${name} ${flow.createdAt}`;
      if (seen.has(key)) continue;
      seen.add(key);

      await ctx.db.insert("flows", {
        name,
        tujuan: flow.tujuan.trim(),
        createdAt: flow.createdAt,
        stages: flow.stages,
        ...(flow.type === "planning"
          ? { type: flow.type, planning: flow.planning }
          : {}),
      });
      inserted += 1;
    }
    return inserted;
  },
});

/** Atomic planning save: all views read the same validated tasks. */
export const savePlanning = mutation({
  args: { id: v.id("flows"), planning: planningValidator },
  returns: v.null(),
  handler: async (ctx, args) => {
    const flow = await ctx.db.get(args.id);
    if (!flow || flow.type !== "planning")
      throw new Error("Planning tidak ditemukan");
    const error = validatePlanning(args.planning);
    if (error) throw new Error(error);
    await ctx.db.patch(args.id, { planning: args.planning });
    return null;
  },
});
