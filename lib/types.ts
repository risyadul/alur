/** Model data — PRD §5. Urutan larik = urutan tampil. */

export interface Item {
  id: string;
  /** Judul isi (wajib). */
  text: string;
  /** Deskripsi detail (opsional). Kosong = tidak ada node deskripsi di peta. */
  desc: string;
  /** Penanda selesai — dicentang di tab Susun, ditampilkan (baca-saja) di peta. */
  done: boolean;
  /** Penanda perhatian baca-saja (mis. tugas terlambat di Peta Planning); tidak disimpan. */
  attention?: boolean;
}

export interface Stage {
  id: string;
  name: string;
  items: Item[];
}

interface FlowBase {
  id: string;
  _id?: string;
  name: string;
  /** Tujuan akhir (opsional). */
  tujuan: string;
  createdAt: number;
  stages: Stage[];
}

export interface StandardFlow extends FlowBase {
  type?: "standard";
  planning?: never;
}

export interface PlanningFlow extends FlowBase {
  type: "planning";
  planning: import("./planning").PlanningData;
}

export type Flow = StandardFlow | PlanningFlow;

export interface AlurData {
  flows: Flow[];
}

/** Tab pada tampilan alur — PRD §6.2. Peta adalah default. */
export type FlowTab = "peta" | "susun";
