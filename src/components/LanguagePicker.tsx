import { updateProfile } from "../data/profile";
import { changeLocale, LOCALE_NAMES, locales, useLocale } from "../lib/i18n";

export function LanguagePicker({
  compact,
  className = "",
}: {
  compact?: boolean;
  className?: string;
}) {
  const cur = useLocale();
  return (
    <div className={`grid grid-cols-3 gap-2 ${className}`}>
      {locales.map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          aria-pressed={cur === l}
          onClick={() => {
            changeLocale(l);
            void updateProfile({ locale: l });
          }}
          className={`rounded-2xl border text-sm transition-colors ${compact ? "py-2" : "py-3"} ${
            cur === l ? "border-accent bg-surface2 text-accent" : "border-line text-muted"
          }`}
        >
          {LOCALE_NAMES[l]}
        </button>
      ))}
    </div>
  );
}
