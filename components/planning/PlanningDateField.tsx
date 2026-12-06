import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { addDays, isCalendarDate, mondayOf, todayDate } from "@/lib/planning";
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  ChevronDown,
} from "@/components/ui/icons";
import { CONTROL, PlanningSelect } from "./PlanningFields";

const MONTHS = Array.from({ length: 12 }, (_, month) =>
  new Intl.DateTimeFormat("id-ID", { month: "long", timeZone: "UTC" }).format(
    new Date(Date.UTC(2027, month, 1)),
  ),
);
const DATE_LABEL = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const CALENDAR_BUTTON =
  "min-h-11 min-w-11 rounded-lg px-2 text-sm text-ink hover:bg-paper active:bg-line-2 disabled:cursor-not-allowed disabled:opacity-40";

type Props = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  allowEmpty?: boolean;
  hint?: ReactNode;
  compact?: boolean;
};

export function PlanningDateField({
  label,
  value,
  onChange,
  required,
  allowEmpty,
  hint,
  compact = false,
}: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState("");
  const [yearDraft, setYearDraft] = useState("");
  const [focusedDate, setFocusedDate] = useState("");
  const calendarRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const focusDay = useRef(false);
  const firstDate = month ? `${month}-01` : todayDate();
  const start = mondayOf(firstDate);
  const dates = Array.from({ length: 42 }, (_, index) => addDays(start, index));
  const today = todayDate();

  useEffect(() => {
    if (!open || !focusDay.current) return;
    calendarRef.current
      ?.querySelector<HTMLButtonElement>(`[data-date="${focusedDate}"]`)
      ?.focus();
    focusDay.current = false;
  }, [open, focusedDate, month]);

  function showCalendar() {
    const date = isCalendarDate(value) ? value : today;
    setMonth(date.slice(0, 7));
    setYearDraft(date.slice(0, 4));
    setFocusedDate(date);
    focusDay.current = true;
    setOpen(true);
  }

  function closeCalendar() {
    setOpen(false);
    toggleRef.current?.focus();
  }

  function chooseDate(date: string) {
    onChange(date);
    closeCalendar();
  }

  function changeMonth(next: string) {
    setMonth(next);
    setYearDraft(next.slice(0, 4));
    setFocusedDate(`${next}-01`);
  }

  function moveMonth(offset: number) {
    const date = new Date(`${firstDate}T00:00:00Z`);
    date.setUTCMonth(date.getUTCMonth() + offset);
    if (date.getUTCFullYear() < 1 || date.getUTCFullYear() > 9999) return;
    changeMonth(date.toISOString().slice(0, 7));
  }

  function handleDayKey(event: KeyboardEvent<HTMLButtonElement>, date: string) {
    const offsets: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    let next: string;
    if (event.key in offsets) next = addDays(date, offsets[event.key]);
    else if (event.key === "Home") next = mondayOf(date);
    else if (event.key === "End") next = addDays(mondayOf(date), 6);
    else return;
    event.preventDefault();
    if (!isCalendarDate(next)) return;
    focusDay.current = true;
    setFocusedDate(next);
    setMonth(next.slice(0, 7));
    setYearDraft(next.slice(0, 4));
  }

  return (
    <div
      className="planning-date-field flex min-w-0 flex-col gap-2"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          closeCalendar();
        }
      }}
    >
      <label htmlFor={id} className="t-label text-ink">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          aria-label={label}
          aria-describedby={hint ? `${id}-hint` : undefined}
          type="date"
          required={required}
          className={`${CONTROL} planning-date-input ${compact ? "pr-12" : "pr-28"}`}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.altKey && event.key === "ArrowDown") {
              event.preventDefault();
              showCalendar();
            }
          }}
        />
        <button
          ref={toggleRef}
          type="button"
          aria-label={`${open ? "Tutup" : "Buka"} kalender: ${label}`}
          aria-expanded={open}
          aria-controls={`${id}-calendar`}
          onClick={() => (open ? closeCalendar() : showCalendar())}
          className={`absolute inset-y-0 right-0 flex min-h-11 items-center justify-center gap-1 rounded-r-lg border-l border-[#8b857b] text-sm transition-colors ${
            compact ? "w-11 px-0" : "px-3"
          } ${
            open
              ? "bg-green-soft text-green-deep"
              : "text-ink hover:bg-paper active:bg-line-2"
          }`}
        >
          {compact ? (
            <Calendar width={18} height={18} />
          ) : (
            <>
              Kalender <ChevronDown width={14} height={14} />
            </>
          )}
        </button>
      </div>
      {hint && (
        <span id={`${id}-hint`} className="t-desk text-muted">
          {hint}
        </span>
      )}
      {open && (
        <div
          ref={calendarRef}
          id={`${id}-calendar`}
          role="group"
          aria-label={`Kalender: ${label}`}
          className="rounded-lg border border-[#8b857b] bg-surface p-2"
          data-calendar
        >
          <div className="mb-2 flex items-center gap-1">
            <button
              type="button"
              aria-label="Bulan sebelumnya"
              className={`${CALENDAR_BUTTON} shrink-0`}
              onClick={() => moveMonth(-1)}
            >
              <ArrowLeft width={18} height={18} />
            </button>
            <PlanningSelect
              aria-label="Bulan kalender"
              value={month.slice(5)}
              onChange={(event) =>
                changeMonth(`${month.slice(0, 4)}-${event.target.value}`)
              }
            >
              {MONTHS.map((name, index) => (
                <option key={name} value={String(index + 1).padStart(2, "0")}>
                  {name}
                </option>
              ))}
            </PlanningSelect>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={4}
              aria-label="Tahun kalender"
              className={`${CONTROL} max-w-20 shrink-0 px-2`}
              value={yearDraft}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  calendarRef.current
                    ?.querySelector<HTMLButtonElement>(
                      `[data-date="${focusedDate}"]`,
                    )
                    ?.focus();
                }
              }}
              onChange={(event) => {
                const cleaned = event.target.value.replace(/\D/g, "").slice(0, 4);
                setYearDraft(cleaned);
                if (cleaned.length === 4) {
                  const year = Number(cleaned);
                  if (Number.isInteger(year) && year >= 1 && year <= 9999) {
                    setMonth(`${cleaned}-${month.slice(5)}`);
                    setFocusedDate(`${cleaned}-${month.slice(5)}-01`);
                  }
                }
              }}
              onBlur={() => {
                if (
                  yearDraft.length !== 4 ||
                  !Number.isInteger(Number(yearDraft)) ||
                  Number(yearDraft) < 1
                ) {
                  setYearDraft(month.slice(0, 4));
                }
              }}
            />
            <button
              type="button"
              aria-label="Bulan berikutnya"
              className={`${CALENDAR_BUTTON} shrink-0`}
              onClick={() => moveMonth(1)}
            >
              <ArrowRight width={18} height={18} />
            </button>
          </div>
          <div className="grid grid-cols-7 text-center">
            {["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map((day) => (
              <span key={day} className="py-2 text-xs text-muted">
                {day}
              </span>
            ))}
            {dates.map((date) => (
              <button
                key={date}
                type="button"
                data-date={date}
                aria-label={DATE_LABEL.format(new Date(`${date}T00:00:00Z`))}
                aria-pressed={date === value}
                aria-current={date === today ? "date" : undefined}
                tabIndex={date === focusedDate ? 0 : -1}
                className={`min-h-11 rounded-lg text-sm active:brightness-90 ${date === value ? "bg-green text-white hover:bg-green-deep" : date.startsWith(month) ? "text-ink hover:bg-paper" : "text-muted hover:bg-paper"}`}
                onClick={() => chooseDate(date)}
                onKeyDown={(event) => handleDayKey(event, date)}
              >
                {Number(date.slice(8))}
              </button>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap justify-between gap-2 border-t border-line pt-2">
            <button
              type="button"
              className={CALENDAR_BUTTON}
              onClick={() => chooseDate(today)}
            >
              Hari ini
            </button>
            {allowEmpty && (
              <button
                type="button"
                className={CALENDAR_BUTTON}
                onClick={() => chooseDate("")}
              >
                Kosongkan
              </button>
            )}
            <button
              type="button"
              className={CALENDAR_BUTTON}
              onClick={closeCalendar}
            >
              Tutup kalender
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
