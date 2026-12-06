import { Fragment } from "react";
import type { Stage } from "@/lib/types";
import {
  descKey,
  itemKey,
  stageKey,
  stageRole,
  type MapLayout,
} from "@/lib/map-layout";
import { MapEdges } from "./MapEdges";
import { DescNode, ItemNode, StageNode } from "./MapNodes";

type Props = {
  stages: Stage[];
  sequential?: boolean;
  itemUnit?: string;
  showPercent?: boolean;
  hasSelectLayout?: boolean;
  isExport?: boolean;
  layout: MapLayout;
  collapsedIds: ReadonlySet<string>;
  /** Dibiarkan kosong saat dipakai pohon ekspor — di sana peta tidak interaktif. */
  onSelectStage?: (stageId: string) => void;
  onToggleStage?: (stageId: string) => void;
};

/**
 * Isi peta dalam koordinat peta (skala 1, tanpa kamera).
 * Dipakai dua kali: oleh kanvas hidup di dalam transform kamera, dan oleh pohon
 * ekspor tersembunyi — supaya gambar hasil ekspor tidak mungkin menyimpang dari
 * apa yang tergambar di layar.
 */
export function MapContent({
  stages,
  layout,
  collapsedIds,
  onSelectStage,
  onToggleStage,
  sequential = true,
  itemUnit = "isi",
  showPercent = false,
  hasSelectLayout = false,
  isExport = false,
}: Props) {
  return (
    <>
      <MapEdges
        sequential={sequential}
        layout={layout}
        collapsedIds={collapsedIds}
      />

      {stages.map((stage, i) => {
        const sl = layout.stages[i];
        if (!sl) return null;
        const isCollapsed = collapsedIds.has(stage.id);

        return (
          <Fragment key={stage.id}>
            <div className="absolute" style={{ left: sl.x, top: 0 }}>
              <StageNode
                name={stage.name}
                itemCount={stage.items.length}
                doneCount={stage.items.filter((it) => it.done).length}
                role={stageRole(i, stages.length)}
                isCollapsed={isCollapsed}
                measureKey={stageKey(stage.id)}
                sequential={sequential}
                itemUnit={itemUnit}
                showPercent={showPercent}
                hasSelectLayout={hasSelectLayout}
                isExport={isExport}
                onSelect={
                  onSelectStage ? () => onSelectStage(stage.id) : undefined
                }
                onToggle={
                  onToggleStage ? () => onToggleStage(stage.id) : undefined
                }
              />
            </div>

            {/*
             * Isi + deskripsi satu tahap. Tetap di DOM saat dilipat (hanya memudar)
             * agar tingginya tetap terukur — itu yang menjamin node lain tidak
             * bergeser saat sebuah tahap ditutup (PRD §7.5).
             */}
            <div
              className="absolute top-0 left-0 transition-[opacity,transform] duration-200 ease-out"
              style={{
                opacity: isCollapsed ? 0 : 1,
                transform: isCollapsed ? "scale(0.97)" : "none",
                transformOrigin: `${sl.trunkX}px ${sl.stageH}px`,
                pointerEvents: isCollapsed ? "none" : "auto",
              }}
              aria-hidden={isCollapsed}
            >
              {stage.items.map((item, j) => {
                const row = sl.rows[j];
                if (!row) return null;
                return (
                  <Fragment key={item.id}>
                    <div
                      className="absolute"
                      style={{ left: sl.itemX, top: row.itemY }}
                    >
                      <ItemNode
                        text={item.text}
                        isDone={item.done}
                        isAttention={item.attention === true}
                        measureKey={itemKey(item.id)}
                      />
                    </div>
                    {row.hasDesc && (
                      <div
                        className="absolute"
                        style={{ left: sl.descX, top: row.descY }}
                      >
                        <DescNode
                          text={item.desc}
                          isAttention={item.attention === true}
                          measureKey={descKey(item.id)}
                        />
                      </div>
                    )}
                  </Fragment>
                );
              })}
            </div>
          </Fragment>
        );
      })}
    </>
  );
}
