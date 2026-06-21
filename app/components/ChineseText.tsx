"use client";

import { convertHanzi, type ChineseVariant } from "@/lib/chinese";
import type { RubyChar } from "@/lib/pinyin-ruby";
import RubyHanzi from "./RubyHanzi";

interface ChineseTextProps {
  text: string;
  isChinese: boolean;
  variant: ChineseVariant;
  className?: string;
  onDark?: boolean;
  withRuby?: boolean;
  pairs?: RubyChar[];
}

export default function ChineseText({
  text,
  isChinese,
  variant,
  className,
  onDark = false,
  withRuby = true,
  pairs,
}: ChineseTextProps) {
  if (!text) return null;
  if (!isChinese || !withRuby) {
    return (
      <span className={className}>
        {isChinese ? convertHanzi(text, variant) : text}
      </span>
    );
  }
  return (
    <RubyHanzi
      text={text}
      variant={variant}
      className={className}
      onDark={onDark}
      pairs={pairs}
    />
  );
}
