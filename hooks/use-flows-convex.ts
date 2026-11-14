"use client";

import { useMemo } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { validatePlanning, type PlanningData } from "@/lib/planning";
import type { Flow } from "@/lib/types";
import type { LegacyFlow } from "@/lib/legacy-import";
import { useFlows as useLocalFlows } from "./use-flows";
import {
  addFlow,
  addItem,
  addStage,
  moveStage,
  removeFlow,
  removeItem,
  removeStage,
  renameStage,
  toggleItemDone,
  updateFlow,
  updateItem,
} from "@/lib/flow-ops";

const isConvexEnabled = Boolean(process.env.NEXT_PUBLIC_CONVEX_URL);

/**
 * Hook kolaborasi reaktif Alur.
 * Bila Convex aktif (NEXT_PUBLIC_CONVEX_URL terisi), seluruh query dan mutasi berjalan
 * secara real-time via WebSocket. Jika belum, fallback mulus ke local storage store.
 */
export function useFlowsConvex() {
  const local = useLocalFlows();

  // Query & Mutations dari Convex
  const rawFlows = useQuery(api.flows.list, isConvexEnabled ? {} : "skip");
  const mutateSavePlanning = useMutation(api.flows.savePlanning);
  const mutateCreate = useMutation(api.flows.create);
  const mutateUpdateFlow = useMutation(api.flows.updateFlow);
  const mutateRemoveFlow = useMutation(api.flows.removeFlow);
  const mutateAddStage = useMutation(api.flows.addStage);
  const mutateRenameStage = useMutation(api.flows.renameStage);
  const mutateRemoveStage = useMutation(api.flows.removeStage);
  const mutateMoveStage = useMutation(api.flows.moveStage);
  const mutateAddItem = useMutation(api.flows.addItem);
  const mutateToggleItemDone = useMutation(api.flows.toggleItemDone);
  const mutateUpdateItem = useMutation(api.flows.updateItem);
  const mutateRemoveItem = useMutation(api.flows.removeItem);
  const mutateImportFlows = useMutation(api.flows.importFlows);

  const flows: Flow[] = useMemo(() => {
    if (!isConvexEnabled) return local.data.flows;
    if (!rawFlows) return [];
    return rawFlows.map((f): Flow => {
      const base = {
        id: f._id,
        _id: f._id,
        name: f.name,
        tujuan: f.tujuan,
        createdAt: f.createdAt,
        stages: f.stages,
      };
      return f.type === "planning" && f.planning
        ? { ...base, type: "planning", planning: f.planning }
        : base;
    });
  }, [rawFlows, local.data.flows]);

  if (!isConvexEnabled) {
    return {
      flows: local.data.flows,
      isLoaded: local.isLoaded,
      isRealtime: false,
      storageStatus: local.storageStatus,
      createFlow: async (
        name: string,
        tujuan: string,
        planning?: PlanningData,
      ): Promise<string> => {
        if (planning) {
          const error = validatePlanning(planning);
          if (error) throw new Error(error);
        }
        const id = Math.random().toString(36).slice(2, 10);
        const base = {
          id,
          name: name.trim(),
          tujuan: tujuan.trim(),
          createdAt: Date.now(),
          stages: [],
        };
        local.update((d) =>
          addFlow(d, planning ? { ...base, type: "planning", planning } : base),
        );
        return id;
      },
      savePlanning: async (flowId: string, planning: PlanningData) => {
        const error = validatePlanning(planning);
        if (error) throw new Error(error);
        local.update((d) => ({
          ...d,
          flows: d.flows.map((f) =>
            f.id === flowId && f.type === "planning" ? { ...f, planning } : f,
          ),
        }));
      },
      updateFlow: async (
        flowId: string,
        patch: { name: string; tujuan: string },
      ) => {
        local.update((d) => updateFlow(d, flowId, patch));
      },
      removeFlow: async (flowId: string) => {
        local.update((d) => removeFlow(d, flowId));
      },
      addStage: async (flowId: string, name: string) => {
        local.update((d) => addStage(d, flowId, name));
      },
      renameStage: async (flowId: string, stageId: string, name: string) => {
        local.update((d) => renameStage(d, flowId, stageId, name));
      },
      removeStage: async (flowId: string, stageId: string) => {
        local.update((d) => removeStage(d, flowId, stageId));
      },
      moveStage: async (flowId: string, stageId: string, direction: -1 | 1) => {
        local.update((d) => moveStage(d, flowId, stageId, direction));
      },
      addItem: async (flowId: string, stageId: string, text: string) => {
        local.update((d) => addItem(d, flowId, stageId, text));
      },
      toggleItemDone: async (
        flowId: string,
        stageId: string,
        itemId: string,
      ) => {
        local.update((d) => toggleItemDone(d, flowId, stageId, itemId));
      },
      updateItem: async (
        flowId: string,
        stageId: string,
        itemId: string,
        patch: { text: string; desc: string },
      ) => {
        local.update((d) => updateItem(d, flowId, stageId, itemId, patch));
      },
      removeItem: async (flowId: string, stageId: string, itemId: string) => {
        local.update((d) => removeItem(d, flowId, stageId, itemId));
      },
      // Mode lokal: data memang sudah di perangkat ini, tak ada yang perlu diimpor.
      importFlows: async (): Promise<number> => 0,
    };
  }

  return {
    flows,
    isLoaded: rawFlows !== undefined,
    isRealtime: true,
    storageStatus: "persisted" as const,
    savePlanning: async (flowId: string, planning: PlanningData) => {
      await mutateSavePlanning({ id: flowId as Id<"flows">, planning });
    },
    createFlow: async (
      name: string,
      tujuan: string,
      planning?: PlanningData,
    ): Promise<string> => {
      const id = await mutateCreate({
        name,
        tujuan,
        ...(planning ? { planning } : {}),
      });
      return id;
    },
    updateFlow: async (
      flowId: string,
      patch: { name: string; tujuan: string },
    ) => {
      await mutateUpdateFlow({
        id: flowId as Id<"flows">,
        name: patch.name,
        tujuan: patch.tujuan,
      });
    },
    removeFlow: async (flowId: string) => {
      await mutateRemoveFlow({ id: flowId as Id<"flows"> });
    },
    addStage: async (flowId: string, name: string) => {
      await mutateAddStage({ flowId: flowId as Id<"flows">, name });
    },
    renameStage: async (flowId: string, stageId: string, name: string) => {
      await mutateRenameStage({ flowId: flowId as Id<"flows">, stageId, name });
    },
    removeStage: async (flowId: string, stageId: string) => {
      await mutateRemoveStage({ flowId: flowId as Id<"flows">, stageId });
    },
    moveStage: async (flowId: string, stageId: string, direction: -1 | 1) => {
      await mutateMoveStage({
        flowId: flowId as Id<"flows">,
        stageId,
        direction,
      });
    },
    addItem: async (flowId: string, stageId: string, text: string) => {
      await mutateAddItem({ flowId: flowId as Id<"flows">, stageId, text });
    },
    toggleItemDone: async (flowId: string, stageId: string, itemId: string) => {
      await mutateToggleItemDone({
        flowId: flowId as Id<"flows">,
        stageId,
        itemId,
      });
    },
    updateItem: async (
      flowId: string,
      stageId: string,
      itemId: string,
      patch: { text: string; desc: string },
    ) => {
      await mutateUpdateItem({
        flowId: flowId as Id<"flows">,
        stageId,
        itemId,
        text: patch.text,
        desc: patch.desc,
      });
    },
    removeItem: async (flowId: string, stageId: string, itemId: string) => {
      await mutateRemoveItem({
        flowId: flowId as Id<"flows">,
        stageId,
        itemId,
      });
    },
    /** Memindahkan alur lama dari localStorage ke Convex; mengembalikan jumlah yang masuk. */
    importFlows: async (flows: LegacyFlow[]): Promise<number> => {
      if (flows.length === 0) return 0;
      return await mutateImportFlows({ flows });
    },
  };
}

/**
 * Hook untuk memuat 1 alur secara real-time berdasarkan ID.
 */
export function useSingleFlowConvex(flowId: string | null) {
  const { flows, isLoaded, isRealtime, ...actions } = useFlowsConvex();

  const flow = useMemo(
    () => flows.find((f) => f.id === flowId || f._id === flowId) ?? null,
    [flows, flowId],
  );

  return {
    flow,
    isLoaded,
    isRealtime,
    ...actions,
  };
}
