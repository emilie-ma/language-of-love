"use client";

import { useMemo } from "react";
import { prepareBreakdownForPhrase } from "@/lib/breakdown-align";
import { rubyPairsFromWord } from "@/lib/pinyin-ruby";
import type { ChineseVariant, WordBreakdown } from "@/lib/types";
import "./phrase-breakdown-phrase.css";

interface PhraseBreakdownPhraseProps {
  phrase: string;
  words: WordBreakdown[];
  variant?: ChineseVariant;
  activeIndex: number | null;
  onWordTap: (idx: number) => void;
  className?: string;
}

/** Inline phrase with per-char pinyin, underlined tappable segments, gloss popover below. */
export default function PhraseBreakdownPhrase({
  phrase,
  words,
  variant,
  activeIndex,
  onWordTap,
  className = "",
}: PhraseBreakdownPhraseProps) {
  const segments = useMemo(
    () => prepareBreakdownForPhrase(phrase, words),
    [phrase, words],
  );

  if (!segments.length) return null;

  return (
    <div className={`phrase-breakdown-inline ${className}`.trim()}>
      <div className="phrase-breakdown-flow" role="list">
        {segments.map((w, i) => {
          const active = activeIndex === i;
          const pairs = rubyPairsFromWord(w.hanzi, w.pinyin, variant);
          return (
            <span key={`${w.hanzi}-${i}`} className="phrase-breakdown-unit">
              <button
                type="button"
                className={`phrase-breakdown-seg ${active ? "active" : ""}`}
                onClick={() => onWordTap(i)}
                aria-expanded={active}
                aria-label={`${w.hanzi}: ${w.gloss}`}
              >
                <span className="phrase-breakdown-ruby-group">
                  {pairs.map(({ char, py }, j) => (
                    <span key={`${char}-${j}`} className="phrase-ruby-cell">
                      <span className="phrase-breakdown-py" aria-hidden>
                        {py || "\u00A0"}
                      </span>
                      <span className="phrase-breakdown-hz">{char}</span>
                    </span>
                  ))}
                </span>
              </button>
              <span
                className={`phrase-breakdown-popover ${active ? "visible" : ""}`}
                role="tooltip"
                aria-hidden={!active}
              >
                {w.gloss}
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
