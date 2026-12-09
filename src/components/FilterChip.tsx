/** Чип-фильтр с нативным <select> поверх (родной выбор iOS). */
export function FilterChip({
  label,
  active,
  value,
  onChange,
  options,
  className = "",
}: {
  label: string;
  active: boolean;
  value: string;
  onChange: (v: string) => void;
  options: { v: string; label: string }[];
  className?: string;
}) {
  return (
    <label
      className={`relative shrink-0 rounded-pill border px-3.5 py-2 text-sm ${
        active ? "border-accent bg-accent text-on-accent" : "border-line text-muted"
      } ${className}`}
    >
      {label}
      <select
        className="absolute inset-0 opacity-0"
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map((o) => (
          <option key={o.v} value={o.v}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
