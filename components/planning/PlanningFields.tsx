import type { ReactNode, SelectHTMLAttributes } from "react";
import { formatDate } from "@/lib/planning";
import { ChevronDown } from "@/components/ui/icons";

export function formatDateRange(start: string, end: string): string {
  if (start === end) return formatDate(start);
  if (start.slice(0, 4) !== end.slice(0, 4))
    return `${formatDate(start)} sampai ${formatDate(end)}`;
  const startDay = Number(start.slice(8));
  const endLabel = formatDate(end);
  if (start.slice(0, 7) === end.slice(0, 7)) return `${startDay}–${endLabel}`;
  const startMonth = new Intl.DateTimeFormat("id-ID", {
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${start}T00:00:00Z`));
  return `${startDay} ${startMonth}–${endLabel}`;
}
export const CONTROL =
  "planning-control min-h-11 min-w-0 w-full rounded-lg border border-[#8b857b] bg-surface px-3 py-2 text-base text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green sm:text-sm";

export function PlanningSelect({
  className = "",
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className="planning-select relative block min-w-0 w-full">
      <select
        {...props}
        className={`${CONTROL} block appearance-none truncate pr-11 ${className}`}
      >
        {children}
      </select>
      <ChevronDown
        data-select-chevron
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted"
        width={16}
        height={16}
      />
    </span>
  );
}
export function PlanningField({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="t-label flex min-w-0 flex-col gap-2 text-ink">
      {label}
      {children}
    </label>
  );
}
export function ProgressBar({
  percent,
  label = "Progres tugas",
}: {
  percent: number;
  label?: string;
}) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
      className="h-1.5 overflow-hidden rounded-full bg-line-2"
    >
      <div
        className="h-full rounded-full bg-green transition-[width]"
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}
