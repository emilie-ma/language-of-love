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
  isChinese?: boolean;
  colorScheme?: "onLight" | "onDark";
  activeIndex: number | null;
  onWordTap: (idx: number) => void;
  className?: string;
}

function filteredGloss(word: WordBreakdown): string {
  const g = word.gloss.trim();
  const h = word.hanzi.toLowerCase().trim();
  if (g.toLowerCase() === h) return "";
  const allCjk = [...g].every((ch) => /\p{Script=Han}/u.test(ch));
  if (allCjk && word.hanzi.includes(g)) return "";
  return g;
}

/** Inline phrase with pronunciation cues; tap a segment for its definition. */
export default function PhraseBreakdownPhrase({
  phrase,
  words,
  variant,
  isChinese = true,
  colorScheme = "onLight",
  activeIndex,
  onWordTap,
  className = "",
}: PhraseBreakdownPhraseProps) {
  const segments = useMemo(
    () => prepareBreakdownForPhrase(phrase, words),
    [phrase, words],
  );
  const dark = colorScheme === "onDark";

  if (!segments.length) return null;

  return (
    <div
      className={`phrase-breakdown-inline ${dark ? "phrase-breakdown-inline-dark" : ""} ${className}`.trim()}
    >
      <div className="phrase-breakdown-flow" role="list">
        {segments.map((w, i) => {
          const active = activeIndex === i;
          const gloss = filteredGloss(w);
          const pairs = isChinese
            ? rubyPairsFromWord(w.hanzi, w.pinyin, variant)
            : [];
          const reading = w.pinyin.trim();
          return (
            <span key={`${w.hanzi}-${i}`} className="phrase-breakdown-unit">
              <button
                type="button"
                className={`phrase-breakdown-seg ${active ? "active" : ""}`}
                onClick={() => onWordTap(i)}
                aria-expanded={active}
                aria-label={gloss ? `${w.hanzi}: ${gloss}` : w.hanzi}
              >
                {pairs.length > 0 ? (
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
                ) : (
                  <span className="phrase-breakdown-latin-seg">
                    {reading ? (
                      <span className="phrase-breakdown-py" aria-hidden>
                        {reading}
                      </span>
                    ) : null}
                    <span className="phrase-breakdown-hz">{w.hanzi}</span>
                  </span>
                )}
              </button>
              {gloss ? (
                <span
                  className={`phrase-breakdown-popover ${active ? "visible" : ""}${dark ? " phrase-breakdown-popover-dark" : ""}`}
                  role="tooltip"
                  aria-hidden={!active}
                >
                  {gloss}
                </span>
              ) : null}
            </span>
          );
        })}
      </div>
    </div>
  );
}
