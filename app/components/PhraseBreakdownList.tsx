"use client";

import { prepareBreakdownForPhrase } from "@/lib/breakdown-align";
import { rubyPairsFromWord } from "@/lib/pinyin-ruby";
import type { ChineseVariant, WordBreakdown } from "@/lib/types";

type ColorScheme = "onLight" | "onDark";

function filteredGloss(word: WordBreakdown): string {
  const g = word.gloss.trim();
  const h = word.hanzi.toLowerCase().trim();
  if (g.toLowerCase() === h) return "";
  const allCjk = [...g].every((ch) => /\p{Script=Han}/u.test(ch));
  if (allCjk && word.hanzi.includes(g)) return "";
  return g;
}

export default function PhraseBreakdownList({
  phrase,
  words,
  isChinese,
  variant,
  overallTranslation,
  colorScheme = "onLight",
}: {
  phrase: string;
  words: WordBreakdown[];
  isChinese: boolean;
  variant: ChineseVariant;
  overallTranslation?: string | null;
  colorScheme?: ColorScheme;
}) {
  const segments = prepareBreakdownForPhrase(phrase, words);
  const dark = colorScheme === "onDark";

  return (
    <div className={`phrase-breakdown-list${dark ? " phrase-breakdown-list-dark" : ""}`}>
      <div className="phrase-breakdown-list-phrase-card">
        <div className="phrase-breakdown-list-phrase">{phrase}</div>
        {overallTranslation?.trim() ? (
          <div className="phrase-breakdown-list-translation">
            {overallTranslation}
          </div>
        ) : null}
      </div>

      {segments.length === 0 ? null : (
        <div className="phrase-breakdown-list-rows">
          {segments.map((word, idx) => {
            const gloss = filteredGloss(word);
            const reading = word.pinyin.trim();
            // Skip bare whole-phrase duplicates with no learning value.
            if (
              !gloss &&
              !reading &&
              word.hanzi.trim() === phrase.trim()
            ) {
              return null;
            }
            return (
              <div key={idx}>
                {idx > 0 ? <hr className="phrase-breakdown-list-divider" /> : null}
                <div className="phrase-breakdown-list-row">
                  <div className="phrase-breakdown-list-word-col">
                    {isChinese ? (
                      <div className="phrase-breakdown-list-ruby">
                        {rubyPairsFromWord(word.hanzi, word.pinyin, variant).map(
                          (pair, i) => (
                            <span key={i} className="phrase-breakdown-list-ruby-unit">
                              <span className="phrase-breakdown-list-ruby-py">
                                {pair.py || "\u00a0"}
                              </span>
                              <span className="phrase-breakdown-list-ruby-hz">
                                {pair.char}
                              </span>
                            </span>
                          ),
                        )}
                      </div>
                    ) : (
                      <>
                        <span className="phrase-breakdown-list-hanzi">
                          {word.hanzi}
                        </span>
                        {reading ? (
                          <span className="phrase-breakdown-list-pinyin">
                            {reading}
                          </span>
                        ) : null}
                      </>
                    )}
                  </div>
                  {gloss ? (
                    <span className="phrase-breakdown-list-gloss">{gloss}</span>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
