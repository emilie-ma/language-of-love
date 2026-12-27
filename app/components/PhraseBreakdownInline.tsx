"use client";

import { useEffect, useState } from "react";
import { isLikelyEnglishGloss } from "@/lib/lesson-translations";
import type { ChineseVariant, WordBreakdown } from "@/lib/types";
import PhraseBreakdownPhrase from "./PhraseBreakdownPhrase";
import "./phrase-breakdown-phrase.css";

type ColorScheme = "onLight" | "onDark";

export default function PhraseBreakdownInline({
  phrase,
  words,
  isChinese,
  variant,
  overallTranslation,
  colorScheme = "onLight",
  hidePhraseHeader = false,
  englishOnTop = false,
}: {
  phrase: string;
  words: WordBreakdown[];
  isChinese: boolean;
  variant: ChineseVariant;
  overallTranslation?: string | null;
  colorScheme?: ColorScheme;
  hidePhraseHeader?: boolean;
  /** When header is hidden, show English above the inline flow instead of below. */
  englishOnTop?: boolean;
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const dark = colorScheme === "onDark";
  const englishTranslation = isLikelyEnglishGloss(overallTranslation)
    ? overallTranslation!.trim()
    : null;

  useEffect(() => {
    setActiveIndex(null);
  }, [phrase]);

  return (
    <div
      className={`phrase-breakdown-inline-wrap${dark ? " phrase-breakdown-inline-wrap-dark" : ""}`}
    >
      {!hidePhraseHeader ? (
        <div
          className={`phrase-breakdown-inline-card${dark ? " phrase-breakdown-inline-card-dark" : ""}`}
        >
          {englishOnTop && englishTranslation ? (
            <div className="phrase-breakdown-inline-translation phrase-breakdown-inline-translation-top">
              {englishTranslation}
            </div>
          ) : null}
          <div className="phrase-breakdown-inline-phrase">{phrase}</div>
          {!englishOnTop && englishTranslation ? (
            <div className="phrase-breakdown-inline-translation">{englishTranslation}</div>
          ) : null}
        </div>
      ) : null}

      {hidePhraseHeader && englishOnTop && englishTranslation ? (
        <div
          className={`phrase-breakdown-inline-translation phrase-breakdown-inline-translation-top phrase-breakdown-inline-translation-prominent${dark ? " phrase-breakdown-inline-translation-dark" : ""}`}
        >
          {englishTranslation}
        </div>
      ) : null}

      <PhraseBreakdownPhrase
        phrase={phrase}
        words={words}
        variant={isChinese ? variant : undefined}
        isChinese={isChinese}
        colorScheme={colorScheme}
        activeIndex={activeIndex}
        onWordTap={(idx) => setActiveIndex((prev) => (prev === idx ? null : idx))}
        className="phrase-breakdown-inline-compact"
      />

      {hidePhraseHeader && !englishOnTop && englishTranslation ? (
        <div className={`phrase-breakdown-inline-translation${dark ? " phrase-breakdown-inline-translation-dark" : ""}`}>
          {englishTranslation}
        </div>
      ) : null}
    </div>
  );
}
