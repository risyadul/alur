import type { ButtonHTMLAttributes, ReactNode } from "react";

export type ButtonVariant =
  | "primer"
  | "sekunder"
  | "teks"
  | "teks-bahaya"
  | "bahaya";

type Props = {
  variant?: ButtonVariant;
  children: ReactNode;
} & ButtonHTMLAttributes<HTMLButtonElement>;

const VARIANTS: Record<ButtonVariant, string> = {
  primer: "bg-green text-surface hover:bg-green-deep",
  sekunder: "bg-surface text-ink border border-[#8b857b] hover:bg-paper",
  teks: "text-green-deep hover:bg-green-soft",
  "teks-bahaya": "text-danger hover:bg-danger-soft",
  bahaya: "bg-danger text-surface hover:brightness-95",
};

/** Tinggi 40px — target sentuh PRD §10. */
export function Button({
  variant = "primer",
  className = "",
  children,
  ...rest
}: Props) {
  return (
    <button
      type="button"
      className={`t-label inline-flex min-h-11 min-w-[88px] items-center justify-center gap-2 rounded-[10px] px-4 py-2 transition-colors active:brightness-90 disabled:cursor-not-allowed disabled:opacity-40 ${VARIANTS[variant]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
