"use client";

import { useMemo } from "react";
import { prepareBreakdownForPhrase } from "@/lib/breakdown-align";
import { rubyPairsFromWord } from "@/lib/pinyin-ruby";
import type { ChineseVariant, WordBreakdown } from "@/lib/types";
import "./phrase-vocab-grid.css";

interface PhraseVocabGridProps {
  phrase: string;
  words: WordBreakdown[];
  variant?: ChineseVariant;
  isChinese?: boolean;
  className?: string;
}

/** Vocabulary row: pronunciation on top, word in the middle, gloss underneath. */
export default function PhraseVocabGrid({
  phrase,
  words,
  variant,
  isChinese = false,
  className = "",
}: PhraseVocabGridProps) {
  const segments = useMemo(
    () => prepareBreakdownForPhrase(phrase, words),
    [phrase, words],
  );

  if (!segments.length) return null;

  return (
    <div className={`phrase-vocab-grid ${className}`.trim()} role="list">
      {segments.map((w, i) => {
        const pairs = isChinese
          ? rubyPairsFromWord(w.hanzi, w.pinyin, variant)
          : [{ char: w.hanzi, py: w.pinyin || "\u00A0" }];

        return (
          <div key={`${w.hanzi}-${i}`} className="phrase-vocab-card" role="listitem">
            {isChinese ? (
              <div className="phrase-vocab-chars">
                {pairs.map(({ char, py }, j) => (
                  <div key={`${char}-${j}`} className="phrase-vocab-char-col">
                    <span className="phrase-vocab-pron">{py || "\u00A0"}</span>
                    <span className="phrase-vocab-word">{char}</span>
                  </div>
                ))}
              </div>
            ) : (
              <>
                <span className="phrase-vocab-pron">
                  {w.pinyin?.trim() || "\u00A0"}
                </span>
                <span className="phrase-vocab-word">{w.hanzi}</span>
              </>
            )}
            <span className="phrase-vocab-gloss">{w.gloss}</span>
          </div>
        );
      })}
    </div>
  );
}
