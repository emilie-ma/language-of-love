import { langName } from "./languages";
import type { ChineseVariant, WordBreakdown } from "./types";
import { isChineseLang, convertHanzi } from "./chinese";

interface DictEntry {
  simplified: string;
  traditional: string;
  pinyin: string;
  gloss: string;
}

/** Common Mandarin words — static fallback when Anthropic is unavailable. */
const WORD_DICT: DictEntry[] = [
  { simplified: "今天", traditional: "今天", pinyin: "jīn tiān", gloss: "today" },
  { simplified: "明天", traditional: "明天", pinyin: "míng tiān", gloss: "tomorrow" },
  { simplified: "昨天", traditional: "昨天", pinyin: "zuó tiān", gloss: "yesterday" },
  { simplified: "什么", traditional: "什麼", pinyin: "shén me", gloss: "what" },
  { simplified: "怎么", traditional: "怎麼", pinyin: "zěn me", gloss: "how" },
  { simplified: "怎么样", traditional: "怎麼樣", pinyin: "zěn me yàng", gloss: "how is it" },
  { simplified: "你", traditional: "你", pinyin: "nǐ", gloss: "you" },
  { simplified: "我", traditional: "我", pinyin: "wǒ", gloss: "I / me" },
  { simplified: "他", traditional: "他", pinyin: "tā", gloss: "he" },
  { simplified: "她", traditional: "她", pinyin: "tā", gloss: "she" },
  { simplified: "我们", traditional: "我們", pinyin: "wǒ men", gloss: "we" },
  { simplified: "你们", traditional: "你們", pinyin: "nǐ men", gloss: "you (plural)" },
  { simplified: "他们", traditional: "他們", pinyin: "tā men", gloss: "they" },
  { simplified: "好", traditional: "好", pinyin: "hǎo", gloss: "good / well" },
  { simplified: "很", traditional: "很", pinyin: "hěn", gloss: "very" },
  { simplified: "吗", traditional: "嗎", pinyin: "ma", gloss: "(question)" },
  { simplified: "呢", traditional: "呢", pinyin: "ne", gloss: "(particle)" },
  { simplified: "的", traditional: "的", pinyin: "de", gloss: "(possessive)" },
  { simplified: "了", traditional: "了", pinyin: "le", gloss: "(completed)" },
  { simplified: "在", traditional: "在", pinyin: "zài", gloss: "at / in" },
  { simplified: "是", traditional: "是", pinyin: "shì", gloss: "is / are" },
  { simplified: "有", traditional: "有", pinyin: "yǒu", gloss: "have" },
  { simplified: "没有", traditional: "沒有", pinyin: "méi yǒu", gloss: "don't have" },
  { simplified: "想", traditional: "想", pinyin: "xiǎng", gloss: "want / miss" },
  { simplified: "爱", traditional: "愛", pinyin: "ài", gloss: "love" },
  { simplified: "喜欢", traditional: "喜歡", pinyin: "xǐ huan", gloss: "like" },
  { simplified: "听", traditional: "聽", pinyin: "tīng", gloss: "listen" },
  { simplified: "说", traditional: "說", pinyin: "shuō", gloss: "say / speak" },
  { simplified: "看", traditional: "看", pinyin: "kàn", gloss: "see / watch" },
  { simplified: "吃", traditional: "吃", pinyin: "chī", gloss: "eat" },
  { simplified: "喝", traditional: "喝", pinyin: "hē", gloss: "drink" },
  { simplified: "做", traditional: "做", pinyin: "zuò", gloss: "do / make" },
  { simplified: "去", traditional: "去", pinyin: "qù", gloss: "go" },
  { simplified: "来", traditional: "來", pinyin: "lái", gloss: "come" },
  { simplified: "要", traditional: "要", pinyin: "yào", gloss: "want / need" },
  { simplified: "可以", traditional: "可以", pinyin: "kě yǐ", gloss: "can" },
  { simplified: "会", traditional: "會", pinyin: "huì", gloss: "can / will" },
  { simplified: "知道", traditional: "知道", pinyin: "zhī dào", gloss: "know" },
  { simplified: "告诉", traditional: "告訴", pinyin: "gào su", gloss: "tell" },
  { simplified: "问", traditional: "問", pinyin: "wèn", gloss: "ask" },
  { simplified: "回答", traditional: "回答", pinyin: "huí dá", gloss: "answer" },
  { simplified: "一天", traditional: "一天", pinyin: "yì tiān", gloss: "one day" },
  { simplified: "每天", traditional: "每天", pinyin: "měi tiān", gloss: "every day" },
  { simplified: "现在", traditional: "現在", pinyin: "xiàn zài", gloss: "now" },
  { simplified: "时候", traditional: "時候", pinyin: "shí hou", gloss: "time / moment" },
  { simplified: "一起", traditional: "一起", pinyin: "yì qǐ", gloss: "together" },
  { simplified: "见面", traditional: "見面", pinyin: "jiàn miàn", gloss: "meet" },
  { simplified: "想念", traditional: "想念", pinyin: "xiǎng niàn", gloss: "miss (someone)" },
  { simplified: "开心", traditional: "開心", pinyin: "kāi xīn", gloss: "happy" },
  { simplified: "高兴", traditional: "高興", pinyin: "gāo xìng", gloss: "glad" },
  { simplified: "累", traditional: "累", pinyin: "lèi", gloss: "tired" },
  { simplified: "忙", traditional: "忙", pinyin: "máng", gloss: "busy" },
  { simplified: "饭", traditional: "飯", pinyin: "fàn", gloss: "meal / rice" },
  { simplified: "午餐", traditional: "午餐", pinyin: "wǔ cān", gloss: "lunch" },
  { simplified: "晚餐", traditional: "晚餐", pinyin: "wǎn cān", gloss: "dinner" },
  { simplified: "咖啡", traditional: "咖啡", pinyin: "kā fēi", gloss: "coffee" },
  { simplified: "周末", traditional: "週末", pinyin: "zhōu mò", gloss: "weekend" },
  { simplified: "计划", traditional: "計劃", pinyin: "jì huà", gloss: "plan" },
  { simplified: "事情", traditional: "事情", pinyin: "shì qing", gloss: "things / matter" },
  { simplified: "所有", traditional: "所有", pinyin: "suǒ yǒu", gloss: "all" },
  { simplified: "一点", traditional: "一點", pinyin: "yì diǎn", gloss: "a little" },
  { simplified: "更", traditional: "更", pinyin: "gèng", gloss: "more" },
  { simplified: "最", traditional: "最", pinyin: "zuì", gloss: "most" },
  { simplified: "真的", traditional: "真的", pinyin: "zhēn de", gloss: "really" },
  { simplified: "特别", traditional: "特別", pinyin: "tè bié", gloss: "especially" },
  { simplified: "因为", traditional: "因為", pinyin: "yīn wèi", gloss: "because" },
  { simplified: "所以", traditional: "所以", pinyin: "suǒ yǐ", gloss: "so / therefore" },
  { simplified: "如果", traditional: "如果", pinyin: "rú guǒ", gloss: "if" },
  { simplified: "已经", traditional: "已經", pinyin: "yǐ jīng", gloss: "already" },
  { simplified: "还", traditional: "還", pinyin: "hái", gloss: "still / also" },
  { simplified: "再", traditional: "再", pinyin: "zài", gloss: "again" },
  { simplified: "也", traditional: "也", pinyin: "yě", gloss: "also" },
  { simplified: "都", traditional: "都", pinyin: "dōu", gloss: "all / both" },
  { simplified: "就", traditional: "就", pinyin: "jiù", gloss: "then / just" },
  { simplified: "才", traditional: "才", pinyin: "cái", gloss: "only then" },
  { simplified: "跟", traditional: "跟", pinyin: "gēn", gloss: "with" },
  { simplified: "给", traditional: "給", pinyin: "gěi", gloss: "give / for" },
  { simplified: "对", traditional: "對", pinyin: "duì", gloss: "correct / to" },
  { simplified: "关于", traditional: "關於", pinyin: "guān yú", gloss: "about" },
  { simplified: "样子", traditional: "樣子", pinyin: "yàng zi", gloss: "appearance" },
  { simplified: "笑容", traditional: "笑容", pinyin: "xiào róng", gloss: "smile" },
  { simplified: "脸", traditional: "臉", pinyin: "liǎn", gloss: "face" },
  { simplified: "生活", traditional: "生活", pinyin: "shēng huó", gloss: "life" },
  { simplified: "工作", traditional: "工作", pinyin: "gōng zuò", gloss: "work" },
  { simplified: "学习", traditional: "學習", pinyin: "xué xí", gloss: "study" },
  { simplified: "谢谢", traditional: "謝謝", pinyin: "xiè xie", gloss: "thank you" },
  { simplified: "请", traditional: "請", pinyin: "qǐng", gloss: "please" },
  { simplified: "你好", traditional: "你好", pinyin: "nǐ hǎo", gloss: "hi / hello" },
  { simplified: "请问", traditional: "請問", pinyin: "qǐng wèn", gloss: "may I ask (polite)" },
  { simplified: "两个", traditional: "兩個", pinyin: "liǎng gè", gloss: "two" },
  { simplified: "人", traditional: "人", pinyin: "rén", gloss: "person / people" },
  { simplified: "桌子", traditional: "桌子", pinyin: "zhuō zi", gloss: "table" },
  { simplified: "用", traditional: "用", pinyin: "yòng", gloss: "use" },
  { simplified: "用的", traditional: "用的", pinyin: "yòng de", gloss: "for using / used for" },
  { simplified: "对不起", traditional: "對不起", pinyin: "duì bu qǐ", gloss: "sorry" },
  { simplified: "没关系", traditional: "沒關係", pinyin: "méi guān xi", gloss: "no problem" },
  { simplified: "当然", traditional: "當然", pinyin: "dāng rán", gloss: "of course" },
  { simplified: "可能", traditional: "可能", pinyin: "kě néng", gloss: "maybe" },
  { simplified: "一定", traditional: "一定", pinyin: "yí dìng", gloss: "definitely" },
  { simplified: "马上", traditional: "馬上", pinyin: "mǎ shàng", gloss: "right away" },
  { simplified: "很快", traditional: "很快", pinyin: "hěn kuài", gloss: "very soon" },
  { simplified: "等", traditional: "等", pinyin: "děng", gloss: "wait" },
  { simplified: "准备", traditional: "準備", pinyin: "zhǔn bèi", gloss: "ready" },
  { simplified: "觉得", traditional: "覺得", pinyin: "jué de", gloss: "feel / think" },
  { simplified: "认为", traditional: "認為", pinyin: "rèn wéi", gloss: "believe" },
  { simplified: "希望", traditional: "希望", pinyin: "xī wàng", gloss: "hope" },
  { simplified: "需要", traditional: "需要", pinyin: "xū yào", gloss: "need" },
  { simplified: "帮助", traditional: "幫助", pinyin: "bāng zhù", gloss: "help" },
  { simplified: "记得", traditional: "記得", pinyin: "jì de", gloss: "remember" },
  { simplified: "忘记", traditional: "忘記", pinyin: "wàng jì", gloss: "forget" },
];

const SORTED_DICT = [...WORD_DICT].sort(
  (a, b) => b.simplified.length - a.simplified.length,
);

function hanziFor(entry: DictEntry, variant: ChineseVariant): string {
  return variant === "traditional" ? entry.traditional : entry.simplified;
}

/** Greedy longest-match segmentation for demo reliability. */
export function staticPhraseBreakdown(
  phrase: string,
  variant: ChineseVariant,
): WordBreakdown[] {
  const normalized = phrase.replace(/\s+/g, "").trim();
  if (!normalized) return [];

  const words: WordBreakdown[] = [];
  let pos = 0;

  while (pos < normalized.length) {
    let matched: DictEntry | null = null;
    for (const entry of SORTED_DICT) {
      const simp = entry.simplified;
      const trad = entry.traditional;
      const slice = normalized.slice(pos);
      if (slice.startsWith(simp) || slice.startsWith(trad)) {
        matched = entry;
        break;
      }
    }
    if (matched) {
      const len = Math.max(
        matched.simplified.length,
        matched.traditional.length,
      );
      const hanzi = hanziFor(matched, variant);
      words.push({
        gloss: matched.gloss,
        hanzi,
        pinyin: matched.pinyin,
        startChar: pos,
        endChar: pos + len,
      });
      pos += matched.simplified.length;
    } else {
      const ch = normalized[pos];
      words.push({
        gloss: ch,
        hanzi: convertHanzi(ch, variant),
        pinyin: "",
        startChar: pos,
        endChar: pos + 1,
      });
      pos += 1;
    }
  }

  return words;
}

export function buildBreakdownAnthropicPrompt(opts: {
  phrase: string;
  spokenLang: string;
  learnerNative: string;
  variant: ChineseVariant;
}): string {
  const { phrase, spokenLang, learnerNative, variant } = opts;
  const charRule =
    variant === "traditional"
      ? "Use Traditional Chinese characters (繁體) in hanzi fields."
      : "Use Simplified Chinese characters (简体) in hanzi fields.";
  return `Segment this Mandarin phrase into learner-friendly words for a language-exchange app.

Phrase (${langName(spokenLang)}): ${phrase}
Gloss language for "gloss" fields: ${langName(learnerNative)} — short English-style labels like "today", "what", "you".
${charRule}
Include tone-marked pinyin with spaces between syllables (e.g. "jīn tiān").

Return ONLY JSON: { "words": [ { "gloss": string, "hanzi": string, "pinyin": string, "startChar": number, "endChar": number } ] }
- startChar/endChar are character indices in the original phrase string (0-based).
- Cover the full phrase without gaps or overlaps.
- Split into intuitive learner chunks (e.g. 你好, 请问, 有, 两个, 人, 用的, 桌子, 吗) — NOT one character per word unless unavoidable.
- gloss: short meaning in ${langName(learnerNative)} (e.g. "hi/hello", "may I ask", "have").`;
}

export async function breakdownPhrase(
  phrase: string,
  spokenLang: string,
  learnerNative: string,
  variant: ChineseVariant,
  apiKey?: string,
): Promise<WordBreakdown[]> {
  if (!isChineseLang(spokenLang)) return [];
  if (apiKey) {
    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: "claude-sonnet-4-20250514",
          max_tokens: 500,
          messages: [
            {
              role: "user",
              content: buildBreakdownAnthropicPrompt({
                phrase,
                spokenLang,
                learnerNative,
                variant,
              }),
            },
          ],
        }),
      });
      if (!res.ok) throw new Error(`Anthropic ${res.status}`);
      const data = await res.json();
      const text = data.content?.[0]?.text ?? "";
      const match = text.match(/\{[\s\S]*\}/);
      if (match) {
        const parsed = JSON.parse(match[0]) as { words?: WordBreakdown[] };
        if (Array.isArray(parsed.words) && parsed.words.length > 0) {
          return parsed.words.map((w) => ({
            gloss: w.gloss ?? "",
            hanzi: convertHanzi(w.hanzi ?? "", variant),
            pinyin: w.pinyin ?? "",
            startChar: w.startChar,
            endChar: w.endChar,
          }));
        }
      }
    } catch {
      // fall through to static
    }
  }
  return staticPhraseBreakdown(phrase, variant);
}
