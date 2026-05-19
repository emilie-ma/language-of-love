import { NextResponse } from "next/server";
import { langName } from "@/lib/languages";

interface Body {
  /** Language the partner is LEARNING — i.e. the language the recorder will speak. */
  partnerLearning: string;
  /** Language the recorder reads natively, used for the hint line. */
  speakerNative: string;
  /** Optional topical context. */
  recentTopics?: string[];
}

interface Suggestion {
  cue: string;
  hint: string;
}

/**
 * Curated, sweet, non-cringey romantic starter cues for each language.
 * Used when ANTHROPIC_API_KEY isn't set OR when the API call fails.
 *
 * Hints are written in English (the most common speaker-native fallback);
 * if speakerNative differs and we have no AI, we still return the English
 * hint — partners can usually follow them.
 */
const STATIC_CUES: Record<string, Suggestion[]> = {
  es: [
    { cue: "Te amo más cada día", hint: "I love you more every day" },
    { cue: "Me haces muy feliz", hint: "You make me really happy" },
    { cue: "Eres mi persona favorita", hint: "You're my favorite person" },
    { cue: "Te extraño tanto", hint: "I miss you so much" },
    { cue: "Vamos a una cita este finde", hint: "Let's go on a date this weekend" },
    { cue: "Estoy orgulloso de nosotros", hint: "I'm proud of us" },
    { cue: "Pienso en ti todo el día", hint: "I think about you all day" },
    { cue: "Eres mi lugar favorito", hint: "You're my favorite place" },
    { cue: "Quiero envejecer contigo", hint: "I want to grow old with you" },
    { cue: "Tu sonrisa me alegra el día", hint: "Your smile makes my day" },
    { cue: "No puedo esperar a verte", hint: "I can't wait to see you" },
    { cue: "Eres lo mejor que me pasó", hint: "You're the best thing that ever happened to me" },
    { cue: "Sueño contigo cada noche", hint: "I dream about you every night" },
    { cue: "Eres mi razón de sonreír", hint: "You're my reason to smile" },
    { cue: "Te amo con toda mi alma", hint: "I love you with all my soul" },
    { cue: "Mi corazón es tuyo", hint: "My heart is yours" },
    { cue: "Eres mi todo", hint: "You're my everything" },
    { cue: "Bésame cuando te vea", hint: "Kiss me when you see me" },
    { cue: "Te quiero para siempre", hint: "I love you forever" },
    { cue: "Eres mi hogar", hint: "You're my home" },
    { cue: "Me encanta cuando ríes", hint: "I love it when you laugh" },
  ],
  fr: [
    { cue: "Je t'aime plus chaque jour", hint: "I love you more every day" },
    { cue: "Tu me rends si heureux", hint: "You make me so happy" },
    { cue: "Tu es ma personne préférée", hint: "You're my favorite person" },
    { cue: "Tu me manques tellement", hint: "I miss you so much" },
    { cue: "On sort ce week-end ?", hint: "Want to go out this weekend?" },
    { cue: "Je suis fier de nous", hint: "I'm proud of us" },
    { cue: "Je pense à toi tout le temps", hint: "I think about you all the time" },
    { cue: "Tu es mon endroit préféré", hint: "You're my favorite place" },
    { cue: "Je veux vieillir avec toi", hint: "I want to grow old with you" },
    { cue: "Ton sourire fait ma journée", hint: "Your smile makes my day" },
    { cue: "J'ai hâte de te voir", hint: "I can't wait to see you" },
    { cue: "Tu es le meilleur de ma vie", hint: "You're the best thing in my life" },
    { cue: "Je rêve de toi chaque nuit", hint: "I dream of you every night" },
    { cue: "Tu me fais sourire", hint: "You make me smile" },
    { cue: "Je t'aime de tout mon cœur", hint: "I love you with all my heart" },
    { cue: "Mon cœur t'appartient", hint: "My heart belongs to you" },
    { cue: "Tu es tout pour moi", hint: "You're everything to me" },
    { cue: "Embrasse-moi quand tu me vois", hint: "Kiss me when you see me" },
    { cue: "Je t'aimerai pour toujours", hint: "I'll love you forever" },
    { cue: "Tu es ma maison", hint: "You're my home" },
    { cue: "J'adore ton rire", hint: "I love your laugh" },
  ],
  ko: [
    { cue: "매일 더 사랑해", hint: "I love you more every day" },
    { cue: "너 때문에 행복해", hint: "You make me happy" },
    { cue: "너는 내 사람이야", hint: "You're my person" },
    { cue: "보고 싶어 많이", hint: "I miss you a lot" },
    { cue: "이번 주말에 데이트하자", hint: "Let's go on a date this weekend" },
    { cue: "우리가 자랑스러워", hint: "I'm proud of us" },
    { cue: "하루 종일 네 생각해", hint: "I think of you all day" },
    { cue: "너는 내 안식처야", hint: "You're my safe place" },
    { cue: "같이 늙고 싶어", hint: "I want to grow old with you" },
    { cue: "네 웃음이 좋아", hint: "I love your smile" },
    { cue: "빨리 보고 싶어", hint: "I can't wait to see you" },
    { cue: "넌 내 최고야", hint: "You're my best" },
    { cue: "매일 밤 너 꿈 꿔", hint: "I dream of you every night" },
    { cue: "넌 내 이유야", hint: "You're my reason" },
    { cue: "진심으로 사랑해", hint: "I love you with my whole heart" },
    { cue: "내 마음은 네 거야", hint: "My heart is yours" },
    { cue: "넌 내 전부야", hint: "You're my everything" },
    { cue: "보면 뽀뽀해줘", hint: "Kiss me when you see me" },
    { cue: "영원히 사랑할게", hint: "I'll love you forever" },
    { cue: "너는 내 집이야", hint: "You're my home" },
    { cue: "네 목소리 좋아해", hint: "I love your voice" },
  ],
  zh: [
    { cue: "我每天都更爱你", hint: "I love you more every day" },
    { cue: "你让我很开心", hint: "You make me really happy" },
    { cue: "你是我最喜欢的人", hint: "You're my favorite person" },
    { cue: "我好想你", hint: "I really miss you" },
    { cue: "这周末我们约会吧", hint: "Let's go on a date this weekend" },
    { cue: "我为我们感到骄傲", hint: "I'm proud of us" },
    { cue: "我整天都在想你", hint: "I think about you all day" },
    { cue: "你是我的避风港", hint: "You're my safe harbor" },
    { cue: "我想和你一起变老", hint: "I want to grow old with you" },
    { cue: "你的笑容真好看", hint: "Your smile is beautiful" },
    { cue: "我等不及见你", hint: "I can't wait to see you" },
    { cue: "你是我最大的幸运", hint: "You're my greatest fortune" },
    { cue: "我每晚都梦到你", hint: "I dream about you every night" },
    { cue: "你是我笑的原因", hint: "You're the reason I smile" },
    { cue: "我全心全意爱你", hint: "I love you with all my heart" },
    { cue: "我的心是你的", hint: "My heart belongs to you" },
    { cue: "你是我的全部", hint: "You're my everything" },
    { cue: "见到我就亲我", hint: "Kiss me when you see me" },
    { cue: "我会永远爱你", hint: "I'll love you forever" },
    { cue: "你是我的家", hint: "You're my home" },
    { cue: "我喜欢你笑的样子", hint: "I love the way you laugh" },
  ],
  ja: [
    { cue: "毎日もっと好きになる", hint: "I love you more every day" },
    { cue: "あなたといると幸せ", hint: "I'm happy with you" },
    { cue: "君が一番好き", hint: "I love you most" },
    { cue: "会いたいよ", hint: "I want to see you" },
    { cue: "週末デートしよう", hint: "Let's go on a date this weekend" },
    { cue: "私たちが誇らしい", hint: "I'm proud of us" },
    { cue: "ずっと考えてる", hint: "I'm always thinking of you" },
    { cue: "君は私の居場所", hint: "You're my place" },
    { cue: "一緒に歳を取りたい", hint: "I want to grow old with you" },
    { cue: "君の笑顔が好き", hint: "I love your smile" },
    { cue: "早く会いたい", hint: "I want to see you soon" },
    { cue: "君は私の宝物", hint: "You're my treasure" },
    { cue: "毎晩夢に見る", hint: "I dream of you every night" },
    { cue: "君は私の理由", hint: "You're my reason" },
    { cue: "心から愛してる", hint: "I love you from my heart" },
    { cue: "心は君のもの", hint: "My heart is yours" },
    { cue: "君が全て", hint: "You're everything" },
    { cue: "会ったらキスして", hint: "Kiss me when you see me" },
    { cue: "ずっと愛してる", hint: "I'll love you forever" },
    { cue: "君は私の家", hint: "You're my home" },
    { cue: "君の声が好き", hint: "I love your voice" },
  ],
  en: [
    { cue: "I love you more every day", hint: "te quiero cada día más" },
    { cue: "You make my heart happy", hint: "haces feliz a mi corazón" },
    { cue: "You're my favorite person", hint: "eres mi persona favorita" },
    { cue: "I miss you so much", hint: "te extraño un montón" },
    { cue: "Let's go on a date this weekend", hint: "tengamos una cita este finde" },
    { cue: "I'm proud of us", hint: "estoy orgullosa de nosotros" },
    { cue: "I think about you all day", hint: "pienso en ti todo el día" },
    { cue: "You're my favorite place", hint: "eres mi lugar favorito" },
    { cue: "I want to grow old with you", hint: "quiero envejecer contigo" },
    { cue: "Your smile makes my day", hint: "tu sonrisa me alegra el día" },
    { cue: "I can't wait to see you", hint: "no aguanto las ganas de verte" },
    { cue: "You're the best thing", hint: "eres lo mejor que tengo" },
    { cue: "I dream about you every night", hint: "sueño contigo cada noche" },
    { cue: "You're the reason I smile", hint: "eres mi razón de sonreír" },
    { cue: "I love you with all my heart", hint: "te amo con todo mi corazón" },
    { cue: "My heart is yours", hint: "mi corazón es tuyo" },
    { cue: "You're my everything", hint: "eres mi todo" },
    { cue: "Kiss me when you see me", hint: "bésame cuando me veas" },
    { cue: "I'll love you forever", hint: "te querré para siempre" },
    { cue: "You're my home", hint: "eres mi hogar" },
    { cue: "I love the way you laugh", hint: "me encanta cómo te ríes" },
  ],
};

const PT_CUES: Suggestion[] = [
  { cue: "Te amo mais a cada dia", hint: "I love you more every day" },
  { cue: "Você me deixa muito feliz", hint: "You make me really happy" },
  { cue: "Você é minha pessoa favorita", hint: "You're my favorite person" },
  { cue: "Estou com saudades de você", hint: "I miss you so much" },
  { cue: "Vamos sair no fim de semana?", hint: "Want to go out this weekend?" },
  { cue: "Tenho orgulho da gente", hint: "I'm proud of us" },
  { cue: "Penso em você o dia todo", hint: "I think about you all day" },
  { cue: "Você é meu lugar favorito", hint: "You're my favorite place" },
  { cue: "Quero envelhecer com você", hint: "I want to grow old with you" },
  { cue: "Seu sorriso ilumina meu dia", hint: "Your smile lights up my day" },
  { cue: "Mal posso esperar para te ver", hint: "I can't wait to see you" },
  { cue: "Te amo de coração", hint: "I love you with my whole heart" },
];

const DE_CUES: Suggestion[] = [
  { cue: "Ich liebe dich jeden Tag mehr", hint: "I love you more every day" },
  { cue: "Du machst mich so glücklich", hint: "You make me so happy" },
  { cue: "Du bist mein Lieblingsmensch", hint: "You're my favorite person" },
  { cue: "Ich vermisse dich sehr", hint: "I miss you a lot" },
  { cue: "Lass uns dieses Wochenende ausgehen", hint: "Let's go out this weekend" },
  { cue: "Ich bin stolz auf uns", hint: "I'm proud of us" },
  { cue: "Ich denke den ganzen Tag an dich", hint: "I think about you all day" },
  { cue: "Du bist mein Zuhause", hint: "You're my home" },
  { cue: "Ich will mit dir alt werden", hint: "I want to grow old with you" },
  { cue: "Dein Lächeln macht meinen Tag", hint: "Your smile makes my day" },
];

const IT_CUES: Suggestion[] = [
  { cue: "Ti amo di più ogni giorno", hint: "I love you more every day" },
  { cue: "Mi fai così felice", hint: "You make me so happy" },
  { cue: "Sei la mia persona preferita", hint: "You're my favorite person" },
  { cue: "Mi manchi tantissimo", hint: "I miss you so much" },
  { cue: "Andiamo a un appuntamento questo weekend", hint: "Let's go on a date this weekend" },
  { cue: "Sono orgoglioso di noi", hint: "I'm proud of us" },
  { cue: "Penso a te tutto il giorno", hint: "I think about you all day" },
  { cue: "Sei il mio posto preferito", hint: "You're my favorite place" },
  { cue: "Voglio invecchiare con te", hint: "I want to grow old with you" },
  { cue: "Il tuo sorriso illumina la giornata", hint: "Your smile lights up the day" },
];

function staticPool(lang: string): Suggestion[] {
  if (STATIC_CUES[lang]) return STATIC_CUES[lang];
  if (lang === "pt") return PT_CUES;
  if (lang === "de") return DE_CUES;
  if (lang === "it") return IT_CUES;
  // Default to English so we never return an empty pool.
  return STATIC_CUES.en;
}

function pickStatic(lang: string): Suggestion {
  const pool = staticPool(lang);
  return pool[Math.floor(Math.random() * pool.length)];
}

export async function POST(request: Request) {
  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    body = { partnerLearning: "en", speakerNative: "en" };
  }
  const { partnerLearning, speakerNative, recentTopics } = body;

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return NextResponse.json({
      ...pickStatic(partnerLearning ?? "en"),
      source: "static",
    });
  }

  const cueLang = langName(partnerLearning ?? "en");
  const hintLang = langName(speakerNative ?? "en");

  const topicHint =
    recentTopics && recentTopics.length
      ? `Avoid repeating these recent themes: ${recentTopics.slice(0, 3).join(", ")}.`
      : "";

  const prompt = `You are writing ONE short on-screen cue for a couple's language-exchange recording.

The speaker will say this phrase out loud, on camera, for their romantic partner. The cue should be the kind of thing someone would want their significant other to KNOW — sweet, romantic, real. Examples: "I love you", "Let's go on a date this weekend", "You make my heart happy", "I'm proud of us", "Te amo más cada día".

Constraints:
- Cue language: ${cueLang} (4-8 words, no quotes, no markdown).
- Hint language: ${hintLang} (a short translation, 6-12 words).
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
      if (parsed.cue && parsed.hint) {
        return NextResponse.json({ ...parsed, source: "ai" });
      }
    }
    throw new Error("Bad cue payload");
  } catch {
    return NextResponse.json({
      ...pickStatic(partnerLearning ?? "en"),
      source: "static",
    });
  }
}
