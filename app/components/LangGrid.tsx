"use client";

import { LanguageBadge } from "./AppIcons";
import { SUPPORTED_LANGUAGES } from "@/lib/languages";

export default function LangGrid({
  value,
  onChange,
  exclude = [],
}: {
  value: string;
  onChange: (code: string) => void;
  exclude?: string[];
}) {
  const options = SUPPORTED_LANGUAGES.filter((l) => !exclude.includes(l.code));
  return (
    <div className="onboarding-langs lang-grid-compact">
      {options.map((l) => (
        <button
          key={l.code}
          type="button"
          className={`lang-pick-btn ${value === l.code ? "selected" : ""}`}
          onClick={() => onChange(l.code)}
        >
          <LanguageBadge code={l.code} />
          {l.displayName}
        </button>
      ))}
    </div>
  );
}
