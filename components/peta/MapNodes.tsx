import type { StageRole } from "@/lib/map-layout";
import { readMapEdgeColors } from "@/lib/map-colors";
import { STAGE_ACCENT } from "@/components/ui/stage-tone";
import { ChevronDown } from "@/components/ui/icons";

type StageNodeProps = {
  name: string;
  itemCount: number;
  doneCount: number;
  role: StageRole;
  isCollapsed: boolean;
  measureKey: string;
  sequential?: boolean;
  itemUnit?: string;
  showPercent?: boolean;
  hasSelectLayout?: boolean;
  isExport?: boolean;
  onSelect?: () => void;
  onToggle?: () => void;
};

/** 168 (atau 220 dengan tombol lipat terpisah) × min 58 — tinggi diukur dari DOM. */
export function StageNode({
  name,
  itemCount,
  doneCount,
  role,
  isCollapsed,
  measureKey,
  sequential = true,
  itemUnit = "isi",
  showPercent = false,
  hasSelectLayout = false,
  isExport = false,
  onSelect,
  onToggle,
}: StageNodeProps) {
  const hasProgress = itemCount > 0 && doneCount > 0;
  const percent = itemCount > 0 ? Math.round((doneCount / itemCount) * 100) : 0;
  const meta = showPercent
    ? `${doneCount}/${itemCount} ${itemUnit} · ${percent}%`
    : hasProgress
      ? `${doneCount}/${itemCount} selesai`
      : `${itemCount} ${itemUnit}`;

  const accentClass = sequential
    ? STAGE_ACCENT[role]
    : itemCount > 0 && doneCount === itemCount
      ? "bg-green"
      : "bg-line";

  if (hasSelectLayout) {
    return (
      <div
        data-measure-key={measureKey}
        className="flex min-h-[58px] w-[220px] items-stretch overflow-hidden rounded-xl border border-line bg-surface text-left shadow-node"
      >
        <span className={`w-1 shrink-0 ${accentClass}`} aria-hidden="true" />
        <button
          type="button"
          onClick={onSelect}
          className="flex min-w-0 flex-1 flex-col justify-center gap-[3px] px-3 py-[10px] text-left transition-colors hover:bg-paper"
        >
          <span className="t-tahap text-ink">{name}</span>
          <span
            className={`t-meta ${hasProgress ? "text-green-deep" : "text-muted"}`}
          >
            {meta}
          </span>
        </button>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={!isCollapsed}
          aria-label={
            isCollapsed
              ? `Buka ${itemUnit}: ${name}`
              : `Lipat ${itemUnit}: ${name}`
          }
          className={`grid w-11 shrink-0 place-items-center border-l border-line-2 text-muted transition-colors hover:bg-paper hover:text-ink ${isExport ? "invisible" : ""}`}
        >
          <ChevronDown
            width={16}
            height={16}
            className={
              isCollapsed
                ? "-rotate-90 transition-transform"
                : "transition-transform"
            }
          />
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      data-measure-key={measureKey}
      onClick={onToggle}
      aria-expanded={!isCollapsed}
      className="flex min-h-[58px] w-[168px] overflow-hidden rounded-xl border border-line bg-surface text-left shadow-node transition-colors hover:bg-paper"
    >
      <span className={`w-1 shrink-0 ${accentClass}`} aria-hidden="true" />
      <span className="flex min-w-0 flex-1 flex-col justify-center gap-[3px] px-3 py-[10px]">
        <span className="t-tahap text-ink">{name}</span>
        <span
          className={`t-meta ${hasProgress ? "text-green-deep" : "text-muted"}`}
        >
          {meta}
        </span>
      </span>
    </button>
  );
}

type ItemNodeProps = {
  text: string;
  isDone: boolean;
  isAttention?: boolean;
  /** Dibaca PetaCanvas lewat querySelector saat mengukur tinggi (PRD §7.2). */
  measureKey: string;
};

/**
 * Lebar tetap 150 (ITW); tinggi menyesuaikan konten dan diukur — PRD §7.1–7.2.
 *
 * Centang selesai memakai stroke hex eksplisit, bukan `currentColor`/kelas Tailwind:
 * html-to-image meng-clone subtree SVG apa adanya tanpa meng-inline computed style, jadi
 * warna berbasis kelas hilang di ekspor PNG (alasan sama dengan garis peta di MapEdges).
 */
export function ItemNode({
  text,
  isDone,
  isAttention = false,
  measureKey,
}: ItemNodeProps) {
  const green = readMapEdgeColors().flow;

  return (
    <div
      data-measure-key={measureKey}
      data-attention={isAttention ? "late" : undefined}
      className={
        isAttention
          ? "flex min-h-[40px] w-[150px] items-center gap-1.5 rounded-[10px] border border-amber-border bg-amber-soft px-3 py-[9px] shadow-[inset_2px_0_0_var(--color-amber-rule),var(--shadow-node)]"
          : "flex min-h-[40px] w-[150px] items-center gap-1.5 rounded-[10px] border border-line bg-surface px-3 py-[9px] shadow-node"
      }
    >
      {isDone && (
        <svg
          width={14}
          height={14}
          viewBox="0 0 24 24"
          fill="none"
          stroke={green}
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="mt-px shrink-0 self-start"
          aria-hidden="true"
        >
          <path d="M20 6 9 17l-5-5" />
        </svg>
      )}
      <span
        className={`t-isi ${
          isDone
            ? "text-muted line-through"
            : isAttention
              ? "text-amber-ink"
              : "text-ink"
        }`}
      >
        {text}
      </span>
    </div>
  );
}

type DescNodeProps = {
  text: string;
  isAttention?: boolean;
  measureKey: string;
};

/** Lebar tetap 210 (DW); node tersendiri, bukan menyatu dengan isinya — PRD §4. */
export function DescNode({
  text,
  isAttention = false,
  measureKey,
}: DescNodeProps) {
  return (
    <div
      data-measure-key={measureKey}
      data-attention={isAttention ? "late" : undefined}
      className={
        isAttention
          ? "flex min-h-[40px] w-[210px] items-center rounded-[10px] border border-amber-border bg-amber-soft px-3 py-[9px] shadow-[inset_2px_0_0_var(--color-amber-rule),var(--shadow-node)]"
          : "flex min-h-[40px] w-[210px] items-center rounded-[10px] border border-line-2 bg-surface px-3 py-[9px] shadow-node"
      }
    >
      {/* pre-line: pertahankan newline yang diketik pengguna; tetap membungkus di lebar tetap. */}
      <span
        className={`t-desk whitespace-pre-line ${isAttention ? "text-amber-ink" : "text-muted"}`}
      >
        {text}
      </span>
    </div>
  );
}
