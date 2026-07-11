"use client";

import { useMemo, useState } from "react";
import {
  buildAnswerMatches,
  buildWordBank,
  collectDistractorWords,
  targetWordsForPhrase,
} from "@/lib/build-drill";
import type { WordBreakdown } from "@/lib/types";

interface BuildPhraseDrillProps {
  phrase: string;
  breakdown?: WordBreakdown[];
  allPhrases: string[];
  onCorrect: () => void;
  feedback: "correct" | "wrong" | null;
  feedbackMsg: string;
  onCheck: (ok: boolean, message: string) => void;
}

export default function BuildPhraseDrill({
  phrase,
  breakdown,
  allPhrases,
  onCorrect,
  feedback,
  feedbackMsg,
  onCheck,
}: BuildPhraseDrillProps) {
  const targetWords = useMemo(
    () => targetWordsForPhrase(phrase, breakdown),
    [phrase, breakdown],
  );

  const bankSeed = useMemo(() => {
    const distractors = collectDistractorWords(allPhrases, phrase);
    return buildWordBank(targetWords, distractors);
  }, [targetWords, allPhrases, phrase]);

  const [placed, setPlaced] = useState<(string | null)[]>(() =>
    targetWords.map(() => null),
  );
  const [available, setAvailable] = useState(bankSeed);

  const reset = () => {
    setPlaced(targetWords.map(() => null));
    setAvailable(bankSeed);
  };

  const placeWord = (chipId: string) => {
    if (feedback === "correct") return;
    const chip = available.find((c) => c.id === chipId);
    if (!chip) return;
    const slot = placed.findIndex((w) => w == null);
    if (slot < 0) return;
    const next = [...placed];
    next[slot] = chip.word;
    setPlaced(next);
    setAvailable(available.filter((c) => c.id !== chipId));
  };

  const removeFromSlot = (slotIndex: number) => {
    if (feedback === "correct") return;
    const word = placed[slotIndex];
    if (!word) return;
    const next = [...placed];
    next[slotIndex] = null;
    setPlaced(next);
    setAvailable([
      ...available,
      { id: `${word}-return-${slotIndex}`, word },
    ]);
  };

  const handleCheck = () => {
    const filled = placed.filter(Boolean) as string[];
    const ok = buildAnswerMatches(filled, targetWords);
    if (ok) {
      onCheck(true, "Nice — you built the phrase!");
      onCorrect();
    } else {
      onCheck(false, "Not quite — tap a filled word to remove it, then try again.");
    }
  };

  const allFilled = placed.every(Boolean);

  return (
    <div className="drill-build partner-build-drill">
      <p className="partner-practice-hint">
        Drag words into the blanks to rebuild what they said.
      </p>

      <div
        className={`build-answer-zone ${feedback === "correct" ? "correct" : feedback === "wrong" ? "wrong" : ""}`}
      >
        {placed.map((word, i) =>
          word ? (
            <button
              key={`slot-${i}`}
              type="button"
              className="drag-chip placed"
              onClick={() => removeFromSlot(i)}
              aria-label={`Remove ${word}`}
            >
              {word}
            </button>
          ) : (
            <span key={`blank-${i}`} className="build-blank">
              _____
            </span>
          ),
        )}
      </div>

      <div className="build-bank-zone">
        {available.length === 0 ? (
          <span className="build-placeholder">All words placed</span>
        ) : (
          available.map((chip) => (
            <button
              key={chip.id}
              type="button"
              className="drag-chip"
              draggable
              onClick={() => placeWord(chip.id)}
              onDragStart={(e) => {
                e.dataTransfer.setData("text/plain", chip.id);
              }}
              aria-label={`Place ${chip.word}`}
            >
              {chip.word}
            </button>
          ))
        )}
      </div>

      {feedback ? (
        <p
          className={`partner-practice-feedback ${feedback === "correct" ? "ok" : "bad"}`}
        >
          {feedbackMsg}
        </p>
      ) : null}

      <div className="partner-build-actions">
        {feedback !== "correct" && (
          <button type="button" className="partner-build-reset" onClick={reset}>
            Reset
          </button>
        )}
        <button
          type="button"
          className="partner-practice-btn"
          disabled={!allFilled && feedback !== "correct"}
          onClick={feedback === "correct" ? onCorrect : handleCheck}
        >
          {feedback === "correct" ? "Continue" : "Check"}
        </button>
      </div>
    </div>
  );
}
