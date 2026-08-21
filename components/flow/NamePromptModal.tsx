"use client";

import { useState } from "react";
import { Sheet } from "@/components/ui/Sheet";
import { Field } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { COLLABORATOR_COLORS, type CollaboratorProfile } from "@/lib/collaborator";
import { Check } from "@/components/ui/icons";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  profile: CollaboratorProfile;
  onSave: (name: string, color: string) => void;
}

export function NamePromptModal({ isOpen, onClose, profile, onSave }: Props) {
  const [name, setName] = useState(profile.name);
  const [color, setColor] = useState(profile.color);

  const handleSave = () => {
    if (!name.trim()) return;
    onSave(name.trim(), color);
    onClose();
  };

  return (
    <Sheet isOpen={isOpen} onClose={onClose} title="Profil Kolaborator">
      <div className="flex flex-col gap-4">
        <Field
          label="Nama Anda"
          value={name}
          onChange={setName}
          placeholder="Mis. Risyad"
          hasAutoFocus
        />

        <div>
          <label className="t-label block pb-2 text-ink">Warna Avatar</label>
          <div className="flex flex-wrap gap-2.5">
            {COLLABORATOR_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className="relative size-8 rounded-full transition-transform hover:scale-105 active:scale-95"
                style={{ backgroundColor: c }}
                aria-label={`Pilih warna ${c}`}
              >
                {color === c && (
                  <span className="grid size-full place-items-center text-white">
                    <Check width={14} height={14} />
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        <div className="flex gap-2.5 pt-2">
          <Button variant="sekunder" className="flex-1" onClick={onClose}>
            Batal
          </Button>
          <Button className="flex-1" onClick={handleSave} disabled={!name.trim()}>
            Simpan
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
