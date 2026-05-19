import { NextResponse } from "next/server";
import { langName } from "@/lib/languages";

interface Body {
  /** Language the partner is LEARNING — i.e. the language the recorder will speak on camera.
   *  This becomes the language of the on-screen `cue`. */
  partnerLearning: string;
  /** Recorder's native language — used as the language of the small italic `hint`.
   *  If we don't have a translation in this language, we drop the hint rather
   *  than show something in the wrong language. */
  speakerNative: string;
  /** Optional topical context. */
  recentTopics?: string[];
}

interface Suggestion {
  cue: string;
  hint: string;
}

/**
 * Curated phrase pool. Each entry stores the same sweet romantic line in
 * every supported language; the route picks `cue = entry[partnerLearning]`
 * and `hint = entry[speakerNative]` so the on-camera prompt is in the
 * language the recorder will speak and the hint underneath is in the
 * recorder's native language.
 *
 * When `speakerNative === partnerLearning` (the common balanced-exchange
 * case) the hint would be identical to the cue and is dropped client-side.
 */
type LangCode = "en" | "es" | "fr" | "ko" | "zh" | "ja" | "pt" | "de" | "it";
type PhraseEntry = Partial<Record<LangCode, string>>;

const PHRASES: PhraseEntry[] = [
  {
    en: "I love you more every day",
    es: "Te amo más cada día",
    fr: "Je t'aime plus chaque jour",
    ko: "매일 더 사랑해",
    zh: "我每天都更爱你",
    ja: "毎日もっと好きになる",
    pt: "Te amo mais a cada dia",
    de: "Ich liebe dich jeden Tag mehr",
    it: "Ti amo di più ogni giorno",
  },
  {
    en: "You make me really happy",
    es: "Me haces muy feliz",
    fr: "Tu me rends si heureux",
    ko: "너 때문에 행복해",
    zh: "你让我很开心",
    ja: "あなたといると幸せ",
    pt: "Você me deixa muito feliz",
    de: "Du machst mich so glücklich",
    it: "Mi fai così felice",
  },
  {
    en: "You're my favorite person",
    es: "Eres mi persona favorita",
    fr: "Tu es ma personne préférée",
    ko: "넌 내 사람이야",
    zh: "你是我最喜欢的人",
    ja: "君が一番好き",
    pt: "Você é minha pessoa favorita",
    de: "Du bist mein Lieblingsmensch",
    it: "Sei la mia persona preferita",
  },
  {
    en: "I miss you so much",
    es: "Te extraño tanto",
    fr: "Tu me manques tellement",
    ko: "많이 보고 싶어",
    zh: "我好想你",
    ja: "とても会いたいよ",
    pt: "Estou com saudades de você",
    de: "Ich vermisse dich sehr",
    it: "Mi manchi tantissimo",
  },
  {
    en: "Let's go on a date this weekend",
    es: "Vamos a una cita este finde",
    fr: "On sort en rendez-vous ce week-end ?",
    ko: "이번 주말에 데이트하자",
    zh: "这周末我们约会吧",
    ja: "週末にデートしよう",
    pt: "Vamos sair em um encontro no fim de semana",
    de: "Lass uns dieses Wochenende ein Date machen",
    it: "Andiamo a un appuntamento questo weekend",
  },
  {
    en: "I'm proud of us",
    es: "Estoy orgulloso de nosotros",
    fr: "Je suis fier de nous",
    ko: "우리가 자랑스러워",
    zh: "我为我们感到骄傲",
    ja: "私たちが誇らしい",
    pt: "Tenho orgulho da gente",
    de: "Ich bin stolz auf uns",
    it: "Sono orgoglioso di noi",
  },
  {
    en: "I think about you all day",
    es: "Pienso en ti todo el día",
    fr: "Je pense à toi toute la journée",
    ko: "하루 종일 네 생각해",
    zh: "我整天都在想你",
    ja: "一日中あなたのこと考えてる",
    pt: "Penso em você o dia todo",
    de: "Ich denke den ganzen Tag an dich",
    it: "Penso a te tutto il giorno",
  },
  {
    en: "I want to grow old with you",
    es: "Quiero envejecer contigo",
    fr: "Je veux vieillir avec toi",
    ko: "너와 함께 늙고 싶어",
    zh: "我想和你一起变老",
    ja: "君と一緒に歳を取りたい",
    pt: "Quero envelhecer com você",
    de: "Ich will mit dir alt werden",
    it: "Voglio invecchiare con te",
  },
  {
    en: "Your smile makes my day",
    es: "Tu sonrisa me alegra el día",
    fr: "Ton sourire fait ma journée",
    ko: "네 미소가 내 하루를 빛내",
    zh: "你的笑容让我开心一整天",
    ja: "君の笑顔で一日が明るくなる",
    pt: "Seu sorriso ilumina meu dia",
    de: "Dein Lächeln macht meinen Tag",
    it: "Il tuo sorriso mi illumina la giornata",
  },
  {
    en: "I can't wait to see you",
    es: "No puedo esperar a verte",
    fr: "J'ai hâte de te voir",
    ko: "빨리 보고 싶어",
    zh: "我等不及见你",
    ja: "早く会いたい",
    pt: "Mal posso esperar para te ver",
    de: "Ich kann es kaum erwarten, dich zu sehen",
    it: "Non vedo l'ora di vederti",
  },
  {
    en: "I love you with all my heart",
    es: "Te amo con todo mi corazón",
    fr: "Je t'aime de tout mon cœur",
    ko: "온 마음으로 사랑해",
    zh: "我全心全意爱你",
    ja: "心から愛してる",
    pt: "Te amo de todo coração",
    de: "Ich liebe dich von ganzem Herzen",
    it: "Ti amo con tutto il cuore",
  },
  {
    en: "My heart is yours",
    es: "Mi corazón es tuyo",
    fr: "Mon cœur t'appartient",
    ko: "내 마음은 네 거야",
    zh: "我的心是你的",
    ja: "私の心は君のもの",
    pt: "Meu coração é seu",
    de: "Mein Herz gehört dir",
    it: "Il mio cuore è tuo",
  },
  {
    en: "You're my everything",
    es: "Eres mi todo",
    fr: "Tu es tout pour moi",
    ko: "넌 내 전부야",
    zh: "你是我的全部",
    ja: "君が私の全て",
    pt: "Você é tudo pra mim",
    de: "Du bist mein Alles",
    it: "Sei tutto per me",
  },
  {
    en: "I'll love you forever",
    es: "Te querré para siempre",
    fr: "Je t'aimerai pour toujours",
    ko: "영원히 사랑할게",
    zh: "我会永远爱你",
    ja: "ずっと愛してる",
    pt: "Vou te amar para sempre",
    de: "Ich werde dich für immer lieben",
    it: "Ti amerò per sempre",
  },
  {
    en: "You're my home",
    es: "Eres mi hogar",
    fr: "Tu es ma maison",
    ko: "너는 내 집이야",
    zh: "你是我的家",
    ja: "君は私の居場所",
    pt: "Você é minha casa",
    de: "Du bist mein Zuhause",
    it: "Sei la mia casa",
  },
  {
    en: "I love the way you laugh",
    es: "Me encanta cómo te ríes",
    fr: "J'adore ton rire",
    ko: "네 웃음 소리가 좋아",
    zh: "我喜欢你笑的样子",
    ja: "君の笑い方が好き",
    pt: "Amo o seu jeito de rir",
    de: "Ich liebe dein Lachen",
    it: "Adoro come ridi",
  },
];

function normalizeCode(code: string | undefined): LangCode {
  const c = (code ?? "en").slice(0, 2).toLowerCase();
  if (c === "zh") return "zh";
  if (
    c === "en" ||
    c === "es" ||
    c === "fr" ||
    c === "ko" ||
    c === "ja" ||
    c === "pt" ||
    c === "de" ||
    c === "it"
  ) {
    return c;
  }
  // Unsupported in the static pool — fall back to English so we still return
  // a phrase; the calling page is responsible for deciding whether to show
  // the hint when speakerNative is unsupported.
  return "en";
}

function pickStatic(partnerLearning: string, speakerNative: string): Suggestion {
  const cueLang = normalizeCode(partnerLearning);
  const hintLang = normalizeCode(speakerNative);
  const pool = PHRASES.filter((p) => Boolean(p[cueLang]));
  const entry = pool.length
    ? pool[Math.floor(Math.random() * pool.length)]
    : PHRASES[Math.floor(Math.random() * PHRASES.length)];
  const cue = entry[cueLang] ?? entry.en ?? "I love you";
  // Drop hint when:
  //  - speakerNative is the same language as partnerLearning (redundant)
  //  - we don't have a translation in that native language
  //  - the speakerNative isn't a supported pool language (could be ar/hi/ru)
  const supportedNative =
    (speakerNative ?? "").slice(0, 2).toLowerCase() === hintLang;
  const hintRaw = entry[hintLang];
  const hint =
    hintLang === cueLang || !hintRaw || !supportedNative ? "" : hintRaw;
  return { cue, hint };
}

export async function POST(request: Request) {
  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    body = { partnerLearning: "en", speakerNative: "en" };
  }
  const { partnerLearning, speakerNative, recentTopics } = body;
  const partnerLearningCode = partnerLearning ?? "en";
  const speakerNativeCode = speakerNative ?? "en";

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return NextResponse.json({
      ...pickStatic(partnerLearningCode, speakerNativeCode),
      source: "static",
    });
  }

  const cueLang = langName(partnerLearningCode);
  const hintLang = langName(speakerNativeCode);
  const sameLang =
    partnerLearningCode.slice(0, 2).toLowerCase() ===
    speakerNativeCode.slice(0, 2).toLowerCase();

  const topicHint =
    recentTopics && recentTopics.length
      ? `Avoid repeating these recent themes: ${recentTopics.slice(0, 3).join(", ")}.`
      : "";

  const hintInstruction = sameLang
    ? `- Hint: return an empty string for "hint" — the recorder reads the cue language natively.`
    : `- Hint language: ${hintLang} (a short translation of the cue, 6-12 words). The hint MUST be written in ${hintLang} — do not return a hint in any other language.`;

  const prompt = `You are writing ONE short on-screen cue for a couple's language-exchange recording.

The speaker will say this phrase out loud, on camera, for their romantic partner. The cue should be the kind of thing someone would want their significant other to KNOW — sweet, romantic, real. Examples: "I love you", "Let's go on a date this weekend", "You make my heart happy", "I'm proud of us", "Te amo más cada día".

Constraints:
- Cue language: ${cueLang} (4-8 words, no quotes, no markdown). The cue MUST be written in ${cueLang}.
${hintInstruction}
- Keep it sweet and wholesome — no crude or risky content.
- Avoid greetings like "Hi" or "Hello".
${topicHint}

Return ONLY a JSON object: { "cue": string, "hint": string }`;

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
        max_tokens: 200,
        messages: [{ role: "user", content: prompt }],
      }),
    });
    if (!res.ok) throw new Error(`Anthropic ${res.status}`);
    const data = await res.json();
    const text = data.content?.[0]?.text ?? "";
    const match = text.match(/\{[\s\S]*\}/);
    if (match) {
      const parsed = JSON.parse(match[0]) as Suggestion;
      if (parsed.cue) {
        // Defensive: if same-lang, drop hint regardless of what AI returned.
        const hint = sameLang ? "" : parsed.hint ?? "";
        return NextResponse.json({ cue: parsed.cue, hint, source: "ai" });
      }
    }
    throw new Error("Bad cue payload");
  } catch {
    return NextResponse.json({
      ...pickStatic(partnerLearningCode, speakerNativeCode),
      source: "static",
    });
  }
}
