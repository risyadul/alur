import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const itemValidator = v.object({
  id: v.string(),
  text: v.string(),
  desc: v.string(),
  done: v.boolean(),
});

export const stageValidator = v.object({
  id: v.string(),
  name: v.string(),
  items: v.array(itemValidator),
});

export default defineSchema({
  flows: defineTable({
    name: v.string(),
    tujuan: v.string(),
    createdAt: v.number(),
    stages: v.array(stageValidator),
  }).index("by_createdAt", ["createdAt"]),
});
