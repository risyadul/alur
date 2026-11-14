import type { Flow } from "./types";
import { loadData } from "./storage";

/**
 * Data versi sebelum Convex tersimpan di localStorage perangkat (kunci `alurflow:data`).
 * Setelah dipindahkan ke Convex, data lama TIDAK dihapus — tetap jadi cadangan —
 * hanya ditandai lewat kunci ini supaya ajakan impor tidak muncul lagi.
 */
const MIGRATED_KEY = "alurflow:migrated";

export type LegacyFlow = Pick<
  Flow,
  "name" | "tujuan" | "createdAt" | "stages" | "type" | "planning"
>;

/** Alur lama yang masih menunggu diimpor; kosong bila tak ada atau sudah ditandai. */
export function loadPendingLegacyFlows(): LegacyFlow[] {
  if (typeof window === "undefined") return [];
  try {
    if (window.localStorage.getItem(MIGRATED_KEY)) return [];
  } catch {
    return [];
  }
  return loadData().data.flows.map(
    ({ name, tujuan, createdAt, stages, type, planning }) => ({
      name,
      tujuan,
      createdAt,
      stages,
      ...(type === "planning" ? { type, planning } : {}),
    }),
  );
}

export function markLegacyImported(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MIGRATED_KEY, new Date().toISOString());
  } catch {
    // Penyimpanan diblokir — ajakan akan muncul lagi, tapi impor tetap idempoten di server.
  }
}
