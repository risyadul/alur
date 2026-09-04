import { useState } from "react";
import {
  loadPendingLegacyFlows,
  markLegacyImported,
  type LegacyFlow,
} from "@/lib/legacy-import";
import { Button } from "@/components/ui/Button";

type Props = {
  onImport: (flows: LegacyFlow[]) => Promise<number>;
};

type Status =
  | { kind: "idle" }
  | { kind: "importing" }
  | { kind: "done"; inserted: number }
  | { kind: "error" };

/**
 * Ajakan sekali-jalan: bila perangkat ini masih menyimpan alur dari versi
 * sebelum Convex (localStorage), tawarkan memindahkannya ke database bersama.
 * Data lama tidak dihapus — hanya ditandai agar ajakan tak muncul lagi.
 */
export function LegacyImportBanner({ onImport }: Props) {
  // Dibaca sekali saat mount. Aman dari ketidakcocokan hidrasi karena Dashboard
  // baru dirender setelah query Convex selesai — yakni selalu di klien.
  const [pending, setPending] = useState<LegacyFlow[]>(loadPendingLegacyFlows);
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  if (pending.length === 0) return null;

  const totalItems = pending.reduce(
    (n, f) => n + f.stages.reduce((m, s) => m + s.items.length, 0),
    0,
  );

  const handleImport = async () => {
    setStatus({ kind: "importing" });
    try {
      const inserted = await onImport(pending);
      markLegacyImported();
      setStatus({ kind: "done", inserted });
    } catch {
      setStatus({ kind: "error" });
    }
  };

  const handleDismiss = () => {
    markLegacyImported();
    setPending([]);
  };

  if (status.kind === "done") {
    return (
      <section
        role="status"
        className="mx-auto mb-4 w-full max-w-[560px] px-5"
      >
        <div className="rounded-[14px] border border-green-soft bg-green-soft/60 px-4 py-3">
          <p className="t-body text-ink">
            {status.inserted > 0
              ? `${status.inserted} alur berhasil dipindahkan. Sekarang tersimpan di server dan bisa dibuka dari perangkat mana pun.`
              : "Semua alur lama ternyata sudah ada di server. Tidak ada yang perlu dipindahkan."}
          </p>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="impor-lama-judul"
      className="mx-auto mb-4 w-full max-w-[560px] px-5"
    >
      <div className="flex flex-col gap-3 rounded-[14px] border border-amber bg-amber-soft px-4 py-[14px] shadow-node">
        <div className="flex flex-col gap-1">
          <span className="t-overline text-muted">Data dari versi sebelumnya</span>
          <h2 id="impor-lama-judul" className="t-kartu text-ink">
            {pending.length} alur masih tersimpan di perangkat ini
          </h2>
          <p className="t-body-sm text-muted">
            {pending.map((f) => f.name).join(", ")} · {totalItems} isi. Pindahkan ke
            server supaya ikut tersinkron dan bisa dikolaborasikan.
          </p>
        </div>

        {status.kind === "error" && (
          <p role="alert" className="t-meta text-danger">
            Gagal memindahkan. Periksa koneksi lalu coba lagi.
          </p>
        )}

        <div className="flex gap-2.5">
          <Button
            variant="teks"
            className="flex-1"
            onClick={handleDismiss}
            disabled={status.kind === "importing"}
          >
            Abaikan
          </Button>
          <Button
            className="flex-1"
            onClick={handleImport}
            disabled={status.kind === "importing"}
          >
            {status.kind === "importing" ? "Memindahkan…" : "Pindahkan ke server"}
          </Button>
        </div>
      </div>
    </section>
  );
}
