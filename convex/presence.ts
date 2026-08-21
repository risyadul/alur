import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

export const list = query({
  args: { flowId: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("presence")
      .withIndex("by_flowId", (q) => q.eq("flowId", args.flowId))
      .collect();
  },
});

export const heartbeat = mutation({
  args: {
    flowId: v.string(),
    clientId: v.string(),
    name: v.string(),
    color: v.string(),
    tab: v.string(),
    editingTarget: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("presence")
      .withIndex("by_flowId_and_clientId", (q) =>
        q.eq("flowId", args.flowId).eq("clientId", args.clientId),
      )
      .first();

    const now = Date.now();

    if (existing) {
      await ctx.db.patch(existing._id, {
        name: args.name.trim() || "Anonim",
        color: args.color,
        tab: args.tab,
        editingTarget: args.editingTarget,
        updatedAt: now,
      });
    } else {
      await ctx.db.insert("presence", {
        flowId: args.flowId,
        clientId: args.clientId,
        name: args.name.trim() || "Anonim",
        color: args.color,
        tab: args.tab,
        editingTarget: args.editingTarget,
        updatedAt: now,
      });
    }
  },
});

export const leave = mutation({
  args: {
    flowId: v.string(),
    clientId: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("presence")
      .withIndex("by_flowId_and_clientId", (q) =>
        q.eq("flowId", args.flowId).eq("clientId", args.clientId),
      )
      .first();

    if (existing) {
      await ctx.db.delete(existing._id);
    }
  },
});
