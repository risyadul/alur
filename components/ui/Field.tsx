// Tanpa "use client": komponen ini selalu ditarik ke graf klien lewat AlurApp,
// yang memegang batas client. Menandainya sebagai entry akan mewajibkan props
// serializable — padahal props-nya memang berisi callback.
import { useId } from "react";

type Props = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  isMultiline?: boolean;
  hasAutoFocus?: boolean;
};

/** Cincin fokus hijau — PRD §10 mensyaratkan fokus keyboard terlihat. */
const FIELD_CLASS =
  "min-h-11 min-w-0 w-full rounded-lg border border-[#8b857b] bg-surface px-3 text-base text-ink transition placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green sm:text-sm";

export function Field({
  label,
  value,
  onChange,
  placeholder,
  isMultiline = false,
  hasAutoFocus = false,
}: Props) {
  const id = useId();

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <label htmlFor={id} className="t-label text-ink">
        {label}
      </label>
      {isMultiline ? (
        <textarea
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          rows={4}
          autoFocus={hasAutoFocus}
          className={`${FIELD_CLASS} resize-y py-2`}
        />
      ) : (
        <input
          id={id}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoFocus={hasAutoFocus}
          className={`${FIELD_CLASS} h-11`}
        />
      )}
    </div>
  );
}
