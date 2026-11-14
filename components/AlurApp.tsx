"use client";

import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  createBlankPlanning,
  createWeddingPlanning,
  SCENARIOS,
} from "@/lib/planning-template";
import {
  isCalendarDate,
  type PlanningData,
  type ScenarioId,
} from "@/lib/planning";
import { PlanningView } from "./planning/PlanningView";
import {
  CONTROL,
  PlanningField,
  PlanningSelect,
} from "./planning/PlanningFields";
import type { FlowTab, Item } from "@/lib/types";
import { useFlowsConvex } from "@/hooks/use-flows-convex";
import { Dashboard } from "./dashboard/Dashboard";
import { FlowView } from "./flow/FlowView";
import { Button } from "./ui/Button";
import { Field } from "./ui/Field";
import { Sheet } from "./ui/Sheet";
import { Trash } from "./ui/icons";

type Dialog =
  | { kind: "none" }
  | { kind: "buat" }
  | { kind: "ubah-alur" }
  | { kind: "hapus-alur" }
  | { kind: "ubah-isi"; stageId: string; item: Item };

const CLOSED: Dialog = { kind: "none" };

interface Props {
  initialFlowId?: string | null;
}

/**
 * Batas client untuk seluruh aplikasi.
 * Terhubung ke backend reaktif Convex untuk kolaborasi real-time.
 */
export function AlurApp({ initialFlowId = null }: Props) {
  const router = useRouter();
  const {
    flows,
    isLoaded,
    isRealtime,
    storageStatus,
    createFlow,
    savePlanning,
    updateFlow,
    removeFlow,
    addStage,
    renameStage,
    removeStage,
    moveStage,
    addItem,
    toggleItemDone,
    updateItem,
    removeItem,
    importFlows,
  } = useFlowsConvex();

  const [currentId, setCurrentId] = useState<string | null>(initialFlowId);
  const [tab, setTab] = useState<FlowTab>("peta");
  const [dialog, setDialog] = useState<Dialog>(CLOSED);
  const [flowDraft, setFlowDraft] = useState({ name: "", tujuan: "" });
  const [flowMode, setFlowMode] = useState<"standard" | "planning">("standard");
  const [template, setTemplate] = useState<"blank" | "wedding">("blank");
  const [scenario, setScenario] = useState<ScenarioId>("may");
  const [targetDate, setTargetDate] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [itemDraft, setItemDraft] = useState({ text: "", desc: "" });
  const canCreate =
    !!flowDraft.name.trim() &&
    !creating &&
    (flowMode !== "planning" ||
      template !== "blank" ||
      isCalendarDate(targetDate));

  const current = useMemo(
    () => flows.find((f) => f.id === currentId || f._id === currentId) ?? null,
    [flows, currentId],
  );

  const closeDialog = useCallback(() => setDialog(CLOSED), []);

  const handleCreate = async () => {
    const name = flowDraft.name.trim();
    if (!canCreate) return;
    setCreating(true);
    setCreateError("");
    try {
      let planning: PlanningData | undefined;
      if (flowMode === "planning") {
        planning =
          template === "wedding"
            ? createWeddingPlanning(scenario)
            : createBlankPlanning(targetDate);
      }
      const newId = await createFlow(name, flowDraft.tujuan, planning);
      setCurrentId(newId);
      setTab("susun");
      closeDialog();
      window.history.pushState(null, "", `/f/${newId}`);
    } catch {
      setCreateError(
        "Alur belum dibuat. Periksa tanggal dan koneksi, lalu coba lagi.",
      );
    } finally {
      setCreating(false);
    }
  };

  const handleUpdateFlow = async () => {
    if (!current || !flowDraft.name.trim()) return;
    const flowId = current.id || current._id || "";
    await updateFlow(flowId, flowDraft);
    closeDialog();
  };

  const handleDeleteFlow = async () => {
    if (!current) return;
    const flowId = current.id || current._id || "";
    await removeFlow(flowId);
    setCurrentId(null);
    closeDialog();
    router.push("/");
  };

  const handleSaveItem = async () => {
    if (dialog.kind !== "ubah-isi" || !current || !itemDraft.text.trim())
      return;
    const flowId = current.id || current._id || "";
    await updateItem(flowId, dialog.stageId, dialog.item.id, itemDraft);
    closeDialog();
  };

  const handleRemoveItem = async () => {
    if (dialog.kind !== "ubah-isi" || !current) return;
    const flowId = current.id || current._id || "";
    await removeItem(flowId, dialog.stageId, dialog.item.id);
    closeDialog();
  };

  const handleOpenFlow = (id: string) => {
    setCurrentId(id);
    setTab("peta");
    window.history.pushState(null, "", `/f/${id}`);
  };

  const handleBackToDashboard = () => {
    setCurrentId(null);
    window.history.pushState(null, "", "/");
  };

  if (!isLoaded) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <p role="status" className="t-body text-muted">
          Memuat daftar dan isi alur…
        </p>
      </div>
    );
  }

  return (
    <>
      {current?.type === "planning" ? (
        <PlanningView
          key={current.id}
          flow={current}
          isRealtime={isRealtime}
          storageStatus={storageStatus}
          onSave={(planning) => savePlanning(current.id, planning)}
          onBack={handleBackToDashboard}
          onEditFlow={() => {
            setFlowDraft({ name: current.name, tujuan: current.tujuan });
            setDialog({ kind: "ubah-alur" });
          }}
          onDeleteFlow={() => setDialog({ kind: "hapus-alur" })}
        />
      ) : current ? (
        <FlowView
          flow={current}
          tab={tab}
          editingTarget={
            dialog.kind === "ubah-isi" ? dialog.stageId : undefined
          }
          onTabChange={setTab}
          onBack={handleBackToDashboard}
          onEditFlow={() => {
            setFlowDraft({ name: current.name, tujuan: current.tujuan });
            setDialog({ kind: "ubah-alur" });
          }}
          onDeleteFlow={() => setDialog({ kind: "hapus-alur" })}
          onAddStage={(name) => addStage(current.id || current._id || "", name)}
          onRenameStage={(stageId, name) =>
            renameStage(current.id || current._id || "", stageId, name)
          }
          onRemoveStage={(stageId) =>
            removeStage(current.id || current._id || "", stageId)
          }
          onMoveStage={(stageId, direction) =>
            moveStage(current.id || current._id || "", stageId, direction)
          }
          onAddItem={(stageId, text) =>
            addItem(current.id || current._id || "", stageId, text)
          }
          onToggleItemDone={(stageId, itemId) =>
            toggleItemDone(current.id || current._id || "", stageId, itemId)
          }
          onEditItem={(stageId, item) => {
            setItemDraft({ text: item.text, desc: item.desc });
            setDialog({ kind: "ubah-isi", stageId, item });
          }}
        />
      ) : (
        <Dashboard
          flows={flows}
          onOpenFlow={handleOpenFlow}
          onImportLegacy={isRealtime ? importFlows : undefined}
          onCreate={() => {
            setFlowDraft({ name: "", tujuan: "" });
            setFlowMode("standard");
            setTemplate("blank");
            setTargetDate("");
            setCreateError("");
            setDialog({ kind: "buat" });
          }}
        />
      )}

      <Sheet
        isOpen={dialog.kind === "buat"}
        onClose={() => {
          if (!creating) closeDialog();
        }}
        title="Buat alur"
        footer={
          <>
            {createError && (
              <p role="alert" className="t-body mb-3 text-danger">
                {createError}
              </p>
            )}
            <div className="flex gap-3">
              <Button
                variant="sekunder"
                className="flex-1"
                disabled={creating}
                onClick={closeDialog}
              >
                Batal
              </Button>
              <Button
                className="flex-1"
                onClick={handleCreate}
                disabled={!canCreate}
              >
                {creating ? "Membuat…" : "Buat alur"}
              </Button>
            </div>
          </>
        }
      >
        <PlanningField label="Jenis alur">
          <PlanningSelect
            value={flowMode}
            onChange={(e) =>
              setFlowMode(e.target.value as "standard" | "planning")
            }
          >
            <option value="standard">Standard: peta proses</option>
            <option value="planning">Planning: milestone dan jadwal</option>
          </PlanningSelect>
        </PlanningField>
        <Field
          label="Nama alur"
          value={flowDraft.name}
          onChange={(name) => setFlowDraft((d) => ({ ...d, name }))}
          placeholder="Mis. Peluncuran produk"
          hasAutoFocus
        />
        <Field
          label="Tujuan akhir (opsional)"
          value={flowDraft.tujuan}
          onChange={(tujuan) => setFlowDraft((d) => ({ ...d, tujuan }))}
          placeholder="Hasil yang ingin dicapai"
        />
        {flowMode === "planning" && (
          <>
            <PlanningField label="Isi awal rencana">
              <PlanningSelect
                value={template}
                onChange={(e) => {
                  setTemplate(e.target.value as "blank" | "wedding");
                  if (!flowDraft.name.trim() && e.target.value === "wedding")
                    setFlowDraft({
                      name: "Menuju Pernikahan",
                      tujuan: "Persiapan pernikahan yang terencana",
                    });
                }}
              >
                <option value="blank">Susun sendiri</option>
                <option value="wedding">
                  Template opsional: persiapan pernikahan
                </option>
              </PlanningSelect>
            </PlanningField>
            {template === "wedding" ? (
              <PlanningField label="Skenario target">
                <PlanningSelect
                  value={scenario}
                  onChange={(e) => setScenario(e.target.value as ScenarioId)}
                >
                  <option value="march">{SCENARIOS.march.label}</option>
                  <option value="may">{SCENARIOS.may.label}</option>
                </PlanningSelect>
              </PlanningField>
            ) : (
              <PlanningField label="Tanggal target (wajib)">
                <input
                  type="date"
                  className={CONTROL}
                  required
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                />
              </PlanningField>
            )}
          </>
        )}
        {flowMode === "planning" && template === "blank" && (
          <p className="t-body-sm text-muted">
            Tentukan targetmu. Setelah dibuat, tambahkan milestone dan tugas
            sesuai kebutuhan.
          </p>
        )}
      </Sheet>

      <Sheet
        isOpen={dialog.kind === "ubah-alur"}
        onClose={closeDialog}
        title="Ubah alur"
      >
        <Field
          label="Nama alur"
          value={flowDraft.name}
          onChange={(name) => setFlowDraft((d) => ({ ...d, name }))}
          hasAutoFocus
        />
        <Field
          label="Tujuan akhir (opsional)"
          value={flowDraft.tujuan}
          onChange={(tujuan) => setFlowDraft((d) => ({ ...d, tujuan }))}
          placeholder="Mis. Menikah"
        />
        <div className="flex gap-2.5 pt-1">
          <Button variant="sekunder" className="flex-1" onClick={closeDialog}>
            Batal
          </Button>
          <Button
            className="flex-1"
            onClick={handleUpdateFlow}
            disabled={!flowDraft.name.trim()}
          >
            Simpan
          </Button>
        </div>
      </Sheet>

      <Sheet
        isOpen={dialog.kind === "hapus-alur"}
        onClose={closeDialog}
        title="Hapus alur ini?"
      >
        <div className="-mt-2 flex flex-col gap-4">
          <span className="grid size-11 place-items-center rounded-full bg-danger-soft text-danger">
            <Trash />
          </span>
          <p className="t-body text-muted">
            Seluruh{" "}
            {current?.type === "planning"
              ? "milestone dan tugas"
              : "tahap dan isi"}{" "}
            di dalam “{current?.name}” ikut terhapus. Tindakan ini tidak bisa
            dibatalkan.
          </p>
          <div className="flex gap-2.5 pt-1">
            <Button variant="sekunder" className="flex-1" onClick={closeDialog}>
              Batal
            </Button>
            <Button
              variant="bahaya"
              className="flex-1"
              onClick={handleDeleteFlow}
            >
              Hapus alur
            </Button>
          </div>
        </div>
      </Sheet>

      <Sheet
        isOpen={dialog.kind === "ubah-isi"}
        onClose={closeDialog}
        title="Ubah isi"
      >
        <Field
          label="Judul"
          value={itemDraft.text}
          onChange={(text) => setItemDraft((d) => ({ ...d, text }))}
          hasAutoFocus
        />
        <Field
          label="Deskripsi (opsional)"
          value={itemDraft.desc}
          onChange={(desc) => setItemDraft((d) => ({ ...d, desc }))}
          placeholder="Jelaskan isi ini lebih rinci…"
          isMultiline
        />
        <p className="t-meta text-muted">
          Deskripsi yang diisi akan tampil sebagai node tersendiri di peta.
        </p>
        <div className="flex gap-2.5 pt-1">
          <Button
            variant="teks"
            className="flex-1 text-danger"
            onClick={handleRemoveItem}
          >
            Hapus isi
          </Button>
          <Button
            className="flex-1"
            onClick={handleSaveItem}
            disabled={!itemDraft.text.trim()}
          >
            Simpan
          </Button>
        </div>
      </Sheet>
    </>
  );
}
