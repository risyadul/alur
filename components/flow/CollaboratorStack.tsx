"use client";

import { useState } from "react";
import type { CollaboratorInfo } from "@/hooks/use-presence";
import type { CollaboratorProfile } from "@/lib/collaborator";
import { NamePromptModal } from "./NamePromptModal";

interface Props {
  collaborators: CollaboratorInfo[];
  myProfile: CollaboratorProfile;
  onUpdateProfile: (name: string, color: string) => void;
}

function getInitial(name: string): string {
  if (!name.trim()) return "?";
  return name.trim().charAt(0).toUpperCase();
}

export function CollaboratorStack({
  collaborators,
  myProfile,
  onUpdateProfile,
}: Props) {
  const [isOpenPopover, setIsOpenPopover] = useState(false);
  const [isOpenEditModal, setIsOpenEditModal] = useState(false);

  const totalCount = Math.max(1, collaborators.length);
  const displayList = collaborators.length > 0 ? collaborators : [
    {
      clientId: myProfile.clientId,
      name: myProfile.name,
      color: myProfile.color,
      tab: "peta",
      isMe: true,
    },
  ];

  const visibleAvatars = displayList.slice(0, 3);
  const remainingCount = displayList.length - visibleAvatars.length;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setIsOpenPopover((prev) => !prev)}
        className="flex items-center gap-1.5 rounded-full border border-line bg-surface py-1 pr-2.5 pl-1.5 text-ink shadow-node transition-colors hover:bg-paper"
        title="Daftar kolaborator aktif"
      >
        <div className="flex -space-x-2 overflow-hidden">
          {visibleAvatars.map((c) => (
            <span
              key={c.clientId}
              className="grid size-6 place-items-center rounded-full text-[11px] font-semibold text-white ring-2 ring-surface"
              style={{ backgroundColor: c.color }}
            >
              {getInitial(c.name)}
            </span>
          ))}
          {remainingCount > 0 && (
            <span className="grid size-6 place-items-center rounded-full bg-line-2 text-[10px] font-medium text-muted ring-2 ring-surface">
              +{remainingCount}
            </span>
          )}
        </div>

        <span className="flex items-center gap-1 text-[12px] font-medium text-muted sm:inline-flex">
          <span className="size-1.5 rounded-full bg-green animate-pulse" />
          <span>{totalCount}</span>
        </span>
      </button>

      {/* Popover daftar kolaborator */}
      {isOpenPopover && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setIsOpenPopover(false)}
          />
          <div className="absolute right-0 z-50 mt-2 w-64 rounded-xl border border-line bg-surface p-3 shadow-popover">
            <div className="flex items-center justify-between border-b border-line pb-2">
              <p className="t-label text-ink">Kolaborator Online ({totalCount})</p>
              <span className="flex items-center gap-1 text-[11px] text-green-deep">
                <span className="size-1.5 rounded-full bg-green" />
                Live
              </span>
            </div>

            <div className="flex max-h-48 flex-col gap-2 overflow-y-auto py-2">
              {displayList.map((c) => (
                <div key={c.clientId} className="flex items-center justify-between text-[13px]">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-semibold text-white"
                      style={{ backgroundColor: c.color }}
                    >
                      {getInitial(c.name)}
                    </span>
                    <span className="truncate text-ink">
                      {c.name} {c.isMe && <span className="text-muted">(Anda)</span>}
                    </span>
                  </div>
                  <span className="shrink-0 rounded bg-line-2 px-1.5 py-0.5 text-[10px] text-muted">
                    {c.tab === "susun" ? "Susun" : "Peta"}
                  </span>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setIsOpenPopover(false);
                setIsOpenEditModal(true);
              }}
              className="mt-2 w-full rounded-lg border border-line bg-paper py-1.5 text-center text-[12px] font-medium text-ink transition-colors hover:bg-line-2"
            >
              Ubah Nama & Warna Saya
            </button>
          </div>
        </>
      )}

      <NamePromptModal
        isOpen={isOpenEditModal}
        onClose={() => setIsOpenEditModal(false)}
        profile={myProfile}
        onSave={onUpdateProfile}
      />
    </div>
  );
}
