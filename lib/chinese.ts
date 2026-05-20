import type { ChineseVariant } from "./types";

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

/** Minimal simplified ↔ traditional map for static fallbacks. */
const VARIANT_MAP: Record<string, string> = {
  什么: "什麼",
  怎么: "怎麼",
  怎么样: "怎麼樣",
  爱: "愛",
  听: "聽",
  说: "說",
  话: "話",
  这: "這",
  个: "個",
  会: "會",
  见: "見",
  吗: "嗎",
  们: "們",
  时: "時",
  间: "間",
  还: "還",
  让: "讓",
  给: "給",
  过: "過",
  来: "來",
  对: "對",
  开: "開",
  关: "關",
  乐: "樂",
  兴: "興",
  欢: "歡",
  觉: "覺",
  实: "實",
  现: "現",
  应: "應",
  该: "該",
  问: "問",
  题: "題",
  点: "點",
  东: "東",
  西: "西",
  饭: "飯",
  饿: "餓",
  睡: "睡",
  想: "想",
  念: "念",
  脸: "臉",
  样: "樣",
  笑: "笑",
  谢: "謝",
  请: "請",
  帮: "幫",
  忙: "忙",
  记: "記",
  忆: "憶",
  计: "計",
  划: "劃",
  周: "週",
  末: "末",
};

export function toChineseVariant(
  text: string,
  variant: ChineseVariant,
): string {
  if (variant === "simplified") return text;
  let out = text;
  const entries = Object.entries(VARIANT_MAP).sort(
    (a, b) => b[0].length - a[0].length,
  );
  for (const [simp, trad] of entries) {
    out = out.split(simp).join(trad);
  }
  return out;
}
