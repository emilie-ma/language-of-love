"use client";

import { useMemo } from "react";
import type { ChineseVariant } from "@/lib/chinese";
import {
  hanziRubyPairs,
  rubyPairsForText,
  type RubyChar,
} from "@/lib/pinyin-ruby";
import "./ruby-hanzi.css";

interface RubyHanziProps {
  text?: string;
  variant?: ChineseVariant;
  className?: string;
  onDark?: boolean;
  pairs?: RubyChar[];
}

export default function RubyHanzi({
  text = "",
  variant,
  className = "",
  onDark = false,
  pairs: pairsProp,
}: RubyHanziProps) {
  const pairs = useMemo(() => {
    if (pairsProp) return pairsProp;
    if (variant) return rubyPairsForText(text, variant);
    return hanziRubyPairs(text);
  }, [text, variant, pairsProp]);

  const segments = useMemo(() => {
    const out: { py: string | null; text: string }[] = [];
    for (const { char, py } of pairs) {
      if (!py) {
        const last = out[out.length - 1];
        if (last && last.py === null) {
          last.text += char;
        } else {
          out.push({ py: null, text: char });
        }
      } else {
        out.push({ py, text: char });
      }
    }
    return out;
  }, [pairs]);

  const cls = ["ruby-hanzi", onDark ? "on-dark" : "", className]
    .filter(Boolean)
    .join(" ");

  return (
    <span className={cls}>
      {segments.map(({ py, text: segmentText }, i) =>
        py ? (
          <ruby key={`${i}-${segmentText}`} className="ruby-char">
            {segmentText}
            <rt>{py}</rt>
          </ruby>
        ) : (
          <span key={`${i}-${segmentText}`} className="ruby-plain">
            {segmentText}
          </span>
        ),
      )}
    </span>
  );
}
