// Lihat catatan di Field.tsx — batas client dipegang AlurApp, bukan file ini.
import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { Close } from "./icons";

type Props = {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  isWide?: boolean;
  size?: "default" | "wide" | "xl";
};

/** PRD §10 — bottom sheet di mobile, terpusat di layar lebar. */
export function Sheet({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  footer,
  isWide = false,
  size,
}: Props) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === "Escape") onClose();
      if (e.key !== "Tab") return;
      const controls = panelRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), summary, a[href], [tabindex="0"]',
      );
      const visible = Array.from(controls ?? []).filter(
        (el) => el.getClientRects().length > 0,
      );
      const first = visible[0];
      const last = visible.at(-1);
      if (!first) {
        e.preventDefault();
        return;
      }
      if (
        e.shiftKey &&
        (document.activeElement === first ||
          document.activeElement === panelRef.current)
      ) {
        e.preventDefault();
        last?.focus();
      } else if (
        !e.shiftKey &&
        (document.activeElement === last ||
          document.activeElement === panelRef.current)
      ) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handleKey);

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", handleKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const previousFocus = document.activeElement;
    const firstInput =
      panelRef.current?.querySelector<HTMLElement>("input, textarea, select") ??
      panelRef.current?.querySelector<HTMLElement>("button");
    (firstInput ?? panelRef.current)?.focus();
    return () => {
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected)
        previousFocus.focus();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const widthClass =
    size === "xl"
      ? "max-w-[920px]"
      : size === "wide" || (!size && isWide)
        ? "max-w-[620px]"
        : "max-w-[420px]";

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <button
        type="button"
        aria-label="Tutup"
        tabIndex={-1}
        onClick={onClose}
        className="absolute inset-0 animate-[fade-in_160ms_ease-out] bg-ink/40"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={`relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl bg-surface shadow-sheet outline-none sm:rounded-2xl ${widthClass}`}
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-line px-5 py-3 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <h2 className="t-kartu text-ink">{title}</h2>
            {subtitle && (
              <p className="t-meta mt-0.5 text-muted">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="grid size-11 shrink-0 place-items-center rounded-lg text-muted hover:bg-paper active:bg-line-2"
          >
            <Close />
          </button>
        </div>
        <div
          data-sheet-body
          className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-contain scroll-pb-6 px-5 py-5 sm:px-6"
        >
          {children}
        </div>
        {footer && (
          <div
            data-sheet-footer
            className="shrink-0 border-t border-line bg-surface px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6"
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
