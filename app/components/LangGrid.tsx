"use client";

import { LANGUAGES } from "@/lib/languages";

export default function LangGrid({
  value,
  onChange,
  exclude = [],
}: {
  value: string;
  onChange: (code: string) => void;
  exclude?: string[];
}) {
  const options = LANGUAGES.filter(
    (l) => !exclude.includes(l.code) && l.code !== "zh",
  );
  return (
    <div className="onboarding-langs lang-grid-compact">
      {options.map((l) => (
        <button
          key={l.code}
          type="button"
          className={`lang-pick-btn ${value === l.code ? "selected" : ""}`}
          onClick={() => onChange(l.code)}
        >
          <span>{l.flag}</span>
          {l.displayName}
        </button>
      ))}
    </div>
  );
}
