'use client';

import { LANGUAGES, type LanguageId } from '@pairprep/shared';

/** The room language is shared: changing it here changes it for everyone. */
export function LanguageSelect({
  value,
  onChange,
}: {
  value: LanguageId;
  onChange: (language: LanguageId) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-sm text-slate-400">
      <span className="sr-only sm:not-sr-only">Language</span>
      <select
        className="h-8 rounded-md border border-panel-line bg-panel px-2 text-sm font-medium text-slate-100 focus:border-marker-blue focus:outline-none"
        value={value}
        onChange={(e) => onChange(e.target.value as LanguageId)}
        data-testid="language-select"
      >
        {LANGUAGES.map((l) => (
          <option key={l.id} value={l.id}>
            {l.label}
          </option>
        ))}
      </select>
    </label>
  );
}
