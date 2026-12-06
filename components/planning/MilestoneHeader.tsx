import type { ReactNode } from "react";
import {
  formatDateRange,
  milestoneProgress,
  milestoneStatus,
  milestoneStatusKey,
  type MilestoneStatusKey,
  type PlanningData,
  type PlanningMilestone,
} from "@/lib/planning";

export type MilestoneHeaderVariant = "card" | "roadmap" | "timeline" | "detail";

export function MilestoneStatusChip({
  statusKey,
  label,
}: {
  statusKey: MilestoneStatusKey;
  label: string;
}) {
  return (
    <span
      className={`planning-status planning-status--${statusKey}`}
      data-milestone-status={statusKey}
    >
      {label}
    </span>
  );
}

type MilestoneHeaderProps = {
  milestone: PlanningMilestone;
  index: number;
  plan: PlanningData;
  variant?: MilestoneHeaderVariant;
  asHeading?: boolean;
  hideTitle?: boolean;
  trailing?: ReactNode;
};

/**
 * Shared milestone header used across Susun, Ringkasan, Timeline, and milestone detail.
 * Uses phrasing-safe spans internally so it stays valid HTML inside both <summary> and <button>.
 */
export function MilestoneHeader({
  milestone,
  index,
  plan,
  variant = "card",
  asHeading = false,
  hideTitle = false,
  trailing,
}: MilestoneHeaderProps) {
  const progress = milestoneProgress(plan, milestone.id);
  const statusKey = milestoneStatusKey(plan, milestone);
  const statusLabel = milestoneStatus(plan, milestone);
  const num = String(index + 1).padStart(2, "0");

  return (
    <span
      className={`planning-ms-head planning-ms-head--${variant}${trailing ? " has-trailing" : ""}${hideTitle ? " is-title-hidden" : ""}`}
      data-milestone-header={variant}
      data-milestone-id={milestone.id}
    >
      {!hideTitle && (
        <span className="planning-ms-num" aria-hidden="true">
          {num}
        </span>
      )}
      <span className="planning-ms-title-wrap">
        {!hideTitle &&
          (asHeading ? (
            <h3 className="planning-ms-name">{milestone.name}</h3>
          ) : (
            <span className="planning-ms-name">{milestone.name}</span>
          ))}
        <span className="planning-ms-range">
          {formatDateRange(milestone.startDate, milestone.endDate)}
        </span>
      </span>
      {trailing && <span className="planning-ms-trailing">{trailing}</span>}
      <span className="planning-ms-stats">
        <MilestoneStatusChip statusKey={statusKey} label={statusLabel} />
        <span className="planning-ms-count">
          <strong>
            {progress.done}/{progress.total}
          </strong>{" "}
          tugas
        </span>
      </span>
      <span className="planning-ms-prog">
        <span
          className="planning-ms-track"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress.percent}
          aria-label={`Progres ${milestone.name}`}
          data-milestone-progress-bar
        >
          <span
            className="planning-ms-fill"
            style={{ width: `${progress.percent}%` }}
          />
        </span>
        <span className="planning-ms-pct">{progress.percent}%</span>
      </span>
    </span>
  );
}
