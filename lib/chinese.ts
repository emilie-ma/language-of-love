import type { ChineseVariant } from "./types";
import OpenCC from "opencc-js/cn2t";
import OpenCCReverse from "opencc-js/t2cn";

export type { ChineseVariant };

/** True for zh, zh-CN, zh-TW, etc. */
export function isChineseLang(code: string | undefined): boolean {
  if (!code) return false;
  const raw = code.trim().toLowerCase();
  return raw === "zh" || raw.startsWith("zh-") || raw.startsWith("zh_");
}

export function normalizeChineseVariant(
  v: string | undefined,
): ChineseVariant {
  return v === "traditional" ? "traditional" : "simplified";
}

const CHINESE_VARIANT_KEY = "lol_chinese_variant";

export function getChineseVariant(): ChineseVariant {
  if (typeof window === "undefined") return "simplified";
  try {
    const raw = localStorage.getItem(CHINESE_VARIANT_KEY);
    return normalizeChineseVariant(raw ?? undefined);
  } catch {
    return "simplified";
  }
}

export function setChineseVariant(variant: ChineseVariant): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(CHINESE_VARIANT_KEY, variant);
}

let s2tConverter: ((text: string) => string) | null = null;
let t2sConverter: ((text: string) => string) | null = null;

function simplifiedToTraditional(text: string): string {
  if (!s2tConverter) {
    s2tConverter = OpenCC.Converter({ from: "cn", to: "tw" });
  }
  return s2tConverter(text);
}

function traditionalToSimplified(text: string): string {
  if (!t2sConverter) {
    t2sConverter = OpenCCReverse.Converter({ from: "tw", to: "cn" });
  }
  // OpenCC tw→cn reads a bare 么 as traditional 幺 (yāo) and "simplifies" it
  // to 幺, mangling already-simplified text like 什么/怎么样. In this app 么
  // is always the particle, so map it back.
  return t2sConverter(text).replaceAll("幺", "么");
}

/**
 * Convert hanzi to the requested script. Idempotent when already in target form.
 * Sanity: convertHanzi("你今天好吗", "traditional") → "你今天好嗎"
 */
export function convertHanzi(text: string, variant: ChineseVariant): string {
  if (!text) return text;
  if (variant === "traditional") return simplifiedToTraditional(text);
  return traditionalToSimplified(text);
}

/** @deprecated Prefer convertHanzi — alias kept for existing imports. */
export function toChineseVariant(
  text: string,
  variant: ChineseVariant,
): string {
  return convertHanzi(text, variant);
}

/** Apply script conversion when the language code is Chinese. */
export function applyHanziForLang(
  text: string,
  lang: string | undefined,
  variant: ChineseVariant,
): string {
  if (!isChineseLang(lang)) return text;
  return convertHanzi(text, variant);
}
