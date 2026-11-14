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

const taskDatesValidator = v.object({
  startDate: v.optional(v.string()),
  dueDate: v.string(),
});
export const planningValidator = v.object({
  schemaVersion: v.literal(1),
  targetDate: v.string(),
  templateId: v.optional(v.literal("wedding")),
  scenarioId: v.optional(v.union(v.literal("march"), v.literal("may"))),
  milestones: v.array(
    v.object({
      id: v.string(),
      name: v.string(),
      description: v.optional(v.string()),
      startDate: v.string(),
      endDate: v.string(),
      definitionOfDone: v.array(v.string()),
      manuallyApproved: v.optional(v.boolean()),
      templateKey: v.optional(
        v.union(
          v.literal("M1"),
          v.literal("M2"),
          v.literal("M3"),
          v.literal("M4"),
        ),
      ),
    }),
  ),
  tasks: v.array(
    v.object({
      id: v.string(),
      title: v.string(),
      milestoneIds: v.array(v.string()),
      priority: v.union(v.literal("P0"), v.literal("P1")),
      status: v.union(
        v.literal("todo"),
        v.literal("in_progress"),
        v.literal("done"),
      ),
      startDate: v.optional(v.string()),
      dueDate: v.string(),
      dependencies: v.array(v.string()),
      assignee: v.optional(v.string()),
      expectedOutput: v.optional(v.string()),
      notes: v.optional(v.string()),
      completedAt: v.optional(v.string()),
      scenarioDates: v.optional(
        v.object({ march: taskDatesValidator, may: taskDatesValidator }),
      ),
    }),
  ),
});

export default defineSchema({
  flows: defineTable({
    name: v.string(),
    tujuan: v.string(),
    createdAt: v.number(),
    stages: v.array(stageValidator),
    type: v.optional(v.union(v.literal("standard"), v.literal("planning"))),
    planning: v.optional(planningValidator),
  }).index("by_createdAt", ["createdAt"]),

  presence: defineTable({
    flowId: v.string(),
    clientId: v.string(),
    name: v.string(),
    color: v.string(),
    tab: v.string(), // "peta" | "susun"
    editingTarget: v.optional(v.string()), // stageId atau itemId yang sedang difokuskan
    updatedAt: v.number(),
  })
    .index("by_flowId", ["flowId"])
    .index("by_flowId_and_clientId", ["flowId", "clientId"]),
});
