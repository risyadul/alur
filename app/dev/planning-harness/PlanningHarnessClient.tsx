"use client";

import { useEffect, useRef, useState } from "react";
import { PlanningView } from "@/components/planning/PlanningView";
import {
  PlanningTaskSheet,
  type EditingTaskSession,
} from "@/components/planning/PlanningTaskSheet";
import {
  removeTask,
  setTaskStatus,
  type PlanningData,
  type SavePlanningResult,
} from "@/lib/planning";
import { createWeddingPlanning } from "@/lib/planning-template";
import type { PlanningFlow } from "@/lib/types";

interface HarnessApi {
  setShouldFail: (shouldFail: boolean) => void;
  applyRemoteTaskDone: (taskId: string) => void;
  applyRemoteTaskDelete: (taskId: string) => void;
  openControlledTaskSheet: (
    taskId: string,
    nextSaveResult: SavePlanningResult,
  ) => void;
  closeControlledTaskSheet: () => void;
  getSavedPlans: () => PlanningData[];
  getPlan: () => PlanningData;
}

declare global {
  interface Window {
    __planningHarness?: HarnessApi;
  }
}

function makeInitialFlow(): PlanningFlow {
  return {
    id: "harness-wedding",
    name: "Menuju Pernikahan",
    tujuan: "Persiapan pernikahan yang terencana",
    createdAt: 1700000000000,
    type: "planning",
    stages: [],
    planning: createWeddingPlanning("may"),
  };
}

export function PlanningHarnessClient() {
  const [flow, setFlow] = useState<PlanningFlow>(() => makeInitialFlow());
  const [controlledSession, setControlledSession] =
    useState<EditingTaskSession | null>(null);
  const controlledResultRef = useRef<SavePlanningResult>({ ok: true });
  const controlledSeqRef = useRef(0);
  const shouldFailRef = useRef(false);
  const savedPlansRef = useRef<PlanningData[]>([]);
  const latestPlanRef = useRef<PlanningData>(flow.planning);

  useEffect(() => {
    latestPlanRef.current = flow.planning;
  }, [flow.planning]);

  useEffect(() => {
    window.__planningHarness = {
      setShouldFail: (shouldFail: boolean) => {
        shouldFailRef.current = shouldFail;
      },
      applyRemoteTaskDone: (taskId: string) => {
        setFlow((prev) => ({
          ...prev,
          planning: setTaskStatus(prev.planning, taskId, "done"),
        }));
      },
      applyRemoteTaskDelete: (taskId: string) => {
        setFlow((prev) => ({
          ...prev,
          planning: removeTask(prev.planning, taskId),
        }));
      },
      openControlledTaskSheet: (
        taskId: string,
        nextSaveResult: SavePlanningResult,
      ) => {
        const task = latestPlanRef.current.tasks.find((t) => t.id === taskId);
        if (!task) return;
        controlledResultRef.current = nextSaveResult;
        controlledSeqRef.current += 1;
        setControlledSession({
          task,
          focusField: "title",
          seq: controlledSeqRef.current,
        });
      },
      closeControlledTaskSheet: () => {
        setControlledSession(null);
      },
      getSavedPlans: () => savedPlansRef.current,
      getPlan: () => latestPlanRef.current,
    };
    return () => {
      delete window.__planningHarness;
    };
  }, []);

  async function handleSave(next: PlanningData): Promise<void> {
    if (shouldFailRef.current) {
      throw new Error("Simulated Convex save failure");
    }
    savedPlansRef.current.push(next);
    setFlow((prev) => ({ ...prev, planning: next }));
  }

  return (
    <>
      <PlanningView
        flow={flow}
        isRealtime
        storageStatus="persisted"
        onSave={handleSave}
        onBack={() => {}}
        onEditFlow={() => {}}
        onDeleteFlow={() => {}}
      />
      <PlanningTaskSheet
        plan={flow.planning}
        session={controlledSession}
        busy={false}
        onSave={async () => controlledResultRef.current}
        onClose={() => setControlledSession(null)}
      />
    </>
  );
}
