"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { FlowTab } from "@/lib/types";
import {
  getOrCreateCollaboratorProfile,
  saveCollaboratorProfile,
  type CollaboratorProfile,
} from "@/lib/collaborator";

const isConvexEnabled = Boolean(process.env.NEXT_PUBLIC_CONVEX_URL);
const HEARTBEAT_INTERVAL_MS = 10000;
const PRESENCE_TIMEOUT_MS = 30000;

export interface CollaboratorInfo {
  clientId: string;
  name: string;
  color: string;
  tab: string;
  editingTarget?: string;
  isMe: boolean;
}

export function usePresence(
  flowId: string | null,
  tab: FlowTab,
  editingTarget?: string,
) {
  const [profile, setProfile] = useState<CollaboratorProfile>(getOrCreateCollaboratorProfile);
  const [now, setNow] = useState(() => Date.now());

  const rawPresence = useQuery(
    api.presence.list,
    isConvexEnabled && flowId ? { flowId } : "skip",
  );

  const mutateHeartbeat = useMutation(api.presence.heartbeat);
  const mutateLeave = useMutation(api.presence.leave);

  const updateMyProfile = useCallback((name: string, color?: string) => {
    const updated = saveCollaboratorProfile(name, color);
    setProfile(updated);
  }, []);

  // Update tick berkala untuk pembersihan kehadiran kedaluwarsa secara murni
  useEffect(() => {
    const interval = setInterval(() => {
      setNow(Date.now());
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  // Heartbeat & Lifecycle
  useEffect(() => {
    if (!isConvexEnabled || !flowId) return;

    let isMounted = true;

    const sendHeartbeat = async () => {
      if (!isMounted) return;
      try {
        await mutateHeartbeat({
          flowId,
          clientId: profile.clientId,
          name: profile.name,
          color: profile.color,
          tab,
          editingTarget,
        });
      } catch {
        // Abaikan kegagalan jaringan sementara
      }
    };

    sendHeartbeat();
    const interval = setInterval(sendHeartbeat, HEARTBEAT_INTERVAL_MS);

    const handleBeforeUnload = () => {
      mutateLeave({ flowId, clientId: profile.clientId }).catch(() => {});
    };

    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      isMounted = false;
      clearInterval(interval);
      window.removeEventListener("beforeunload", handleBeforeUnload);
      mutateLeave({ flowId, clientId: profile.clientId }).catch(() => {});
    };
  }, [flowId, tab, editingTarget, profile.clientId, profile.name, profile.color, mutateHeartbeat, mutateLeave]);

  const collaborators = useMemo(() => {
    if (!rawPresence) return [];

    return rawPresence
      .filter((p) => now - p.updatedAt < PRESENCE_TIMEOUT_MS)
      .map((p): CollaboratorInfo => ({
        clientId: p.clientId,
        name: p.name,
        color: p.color,
        tab: p.tab,
        editingTarget: p.editingTarget,
        isMe: p.clientId === profile.clientId,
      }));
  }, [rawPresence, now, profile.clientId]);

  const otherCollaborators = useMemo(
    () => collaborators.filter((c) => !c.isMe),
    [collaborators],
  );

  return {
    collaborators,
    otherCollaborators,
    myProfile: profile,
    updateMyProfile,
  };
}
