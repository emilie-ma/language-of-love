/**
 * Shared cue/prompt content for recording — static fallbacks, dice seeds,
 * tone rotation, and Anthropic prompt helpers.
 */

export type CueTone = "tender" | "conversational" | "playful";

export const CUE_TONES: readonly CueTone[] = [
  "tender",
  "conversational",
  "playful",
];

/** Rotate tender → conversational → playful on each re-roll. */
export function nextTone(prev?: CueTone): CueTone {
  if (!prev) return "conversational";
  const i = CUE_TONES.indexOf(prev);
  return CUE_TONES[(i + 1) % CUE_TONES.length];
}

import { normalizeLangCode as normalizeLang } from "./languages";
import {
  applyHanziForLang,
  type ChineseVariant,
} from "./chinese";

export type LangCode =
  | "en"
  | "es"
  | "fr"
  | "ko"
  | "zh"
  | "ru"
  | "ja"
  | "pt"
  | "de"
  | "it";

export type PhraseEntry = Partial<Record<LangCode, string>> & { tone?: CueTone };

/** ~8–18 word phrases — tender, everyday couple talk, playful planning. */
export const PHRASE_POOL: PhraseEntry[] = [
  // tender
  {
    tone: "tender",
    en: "I love you more every single day we are together",
    es: "Te amo más cada día que pasamos juntos",
    fr: "Je t'aime un peu plus chaque jour qu'on passe ensemble",
    ko: "우리가 함께하는 날마다 더 사랑하게 돼",
    zh: "我们在一起的日子，我每天都更爱你一点",
    ja: "一緒にいる日々、毎日もっと好きになってる",
    pt: "Te amo mais a cada dia que passamos juntos",
    de: "Ich liebe dich jeden Tag ein bisschen mehr",
    it: "Ti amo di più ogni giorno che passiamo insieme",
    ru: "Я люблю тебя с каждым днём, который мы проводим вместе",
  },
  {
    tone: "tender",
    en: "You make me really happy just by being you",
    es: "Me haces muy feliz solo por ser quien eres",
    fr: "Tu me rends vraiment heureux juste en étant toi",
    ko: "너는 그냥 너인 것만으로도 나를 행복하게 해",
    zh: "你只要做你自己就让我觉得特别幸福",
    ja: "あなたがあなたでいてくれるだけで幸せになる",
    pt: "Você me deixa muito feliz só por ser quem é",
    de: "Du machst mich glücklich, nur weil du du bist",
    it: "Mi rendi felice solo per il fatto che sei te stesso",
    ru: "Ты делаешь меня по-настоящему счастливым просто тем, кто ты есть",
  },
  {
    tone: "tender",
    en: "I miss your face and I cannot wait to see you",
    es: "Extraño tu cara y no puedo esperar a verte",
    fr: "Ton visage me manque et j'ai hâte de te revoir",
    ko: "네 얼굴이 보고 싶어, 빨리 만나고 싶어",
    zh: "我想念你的样子，已经等不及要见到你了",
    ja: "あなたの顔が恋しくて、早く会いたい",
    pt: "Sinto falta do seu rosto e mal posso esperar para te ver",
    de: "Ich vermisse dein Gesicht und kann es kaum erwarten, dich zu sehen",
    it: "Mi manca il tuo viso e non vedo l'ora di vederti",
    ru: "Мне не хватает твоего лица, и я не могу дождаться встречи",
  },
  {
    tone: "tender",
    en: "Your smile is the best part of my whole day",
    es: "Tu sonrisa es la mejor parte de todo mi día",
    fr: "Ton sourire est la meilleure partie de ma journée",
    ko: "네 미소가 내 하루에서 제일 좋은 순간이야",
    zh: "你的笑容是我一整天里最棒的部分",
    ja: "あなたの笑顔が私の一日で一番いいところ",
    pt: "Seu sorriso é a melhor parte do meu dia inteiro",
    de: "Dein Lächeln ist der beste Teil meines ganzen Tages",
    it: "Il tuo sorriso è la parte migliore della mia giornata",
    ru: "Твоя улыбка — лучшая часть моего дня",
  },
  // conversational (priority)
  {
    tone: "conversational",
    en: "How was your day? I want to hear everything about it",
    es: "¿Cómo estuvo tu día? Quiero escucharlo todo",
    fr: "Comment s'est passée ta journée ? Raconte-moi tout",
    ko: "오늘 하루 어땠어? 다 듣고 싶어",
    zh: "你今天过得怎么样？我想听你讲所有的事情",
    ja: "今日はどうだった？全部聞かせてほしい",
    pt: "Como foi o seu dia? Quero ouvir tudo sobre ele",
    de: "Wie war dein Tag? Ich will alles darüber hören",
    it: "Com'è andata la tua giornata? Voglio sentire tutto",
    ru: "Как прошёл твой день? Я хочу услышать об этом всё",
  },
  {
    tone: "conversational",
    en: "Did you eat lunch yet? Tell me what you had today",
    es: "¿Ya almorzaste? Cuéntame qué comiste hoy",
    fr: "Tu as déjà déjeuné ? Dis-moi ce que tu as mangé",
    ko: "점심 먹었어? 오늘 뭐 먹었는지 말해줘",
    zh: "你吃午饭了吗？告诉我你今天吃了什么",
    ja: "もうお昼食べた？今日何を食べたか教えて",
    pt: "Já almoçou? Me conta o que você comeu hoje",
    de: "Hast du schon zu Mittag gegessen? Erzähl mir, was du hattest",
    it: "Hai già pranzato? Dimmi cosa hai mangiato oggi",
    ru: "Ты уже пообедал? Расскажи, что ты ел сегодня",
  },
  {
    tone: "conversational",
    en: "What are you doing right now? I am thinking about you",
    es: "¿Qué estás haciendo ahora? Estoy pensando en ti",
    fr: "Qu'est-ce que tu fais là tout de suite ? Je pense à toi",
    ko: "지금 뭐 하고 있어? 네 생각하고 있었어",
    zh: "你现在在做什么？我刚刚一直在想你",
    ja: "今何してる？あなたのことを考えてた",
    pt: "O que você está fazendo agora? Estou pensando em você",
    de: "Was machst du gerade? Ich habe an dich gedacht",
    it: "Cosa stai facendo adesso? Stavo pensando a te",
    ru: "Что ты сейчас делаешь? Я думал о тебе",
  },
  {
    tone: "conversational",
    en: "I missed you today — what kept you so busy?",
    es: "Te extrañé hoy — ¿qué te tuvo tan ocupado?",
    fr: "Tu m'as manqué aujourd'hui — qu'est-ce qui t'a occupé ?",
    ko: "오늘 많이 보고 싶었어 — 뭐 때문에 바빴어?",
    zh: "我今天很想你——是什么让你那么忙？",
    ja: "今日は会いたかった — 何でそんなに忙しかったの？",
    pt: "Senti sua falta hoje — o que te deixou tão ocupado?",
    de: "Ich habe dich heute vermisst — was hat dich so beschäftigt?",
    it: "Mi sei mancato oggi — cosa ti ha tenuto così occupato?",
    ru: "Я скучал по тебе сегодня — чем ты так занят?",
  },
  {
    tone: "conversational",
    en: "Are you tired? You should rest soon if you can",
    es: "¿Estás cansado? Deberías descansar pronto si puedes",
    fr: "Tu es fatigué ? Repose-toi bientôt si tu peux",
    ko: "피곤해? 할 수 있으면 곧 쉬어",
    zh: "你累了吗？如果可以的话早点休息一下",
    ja: "疲れてる？できたらもう少し休んでね",
    pt: "Você está cansado? Deveria descansar logo se puder",
    de: "Bist du müde? Du solltest bald ausruhen, wenn du kannst",
    it: "Sei stanco? Dovresti riposarti presto se puoi",
    ru: "Ты устал? Тебе стоит отдохнуть, если можешь",
  },
  {
    tone: "conversational",
    en: "What made you laugh today? I want to hear that story",
    es: "¿Qué te hizo reír hoy? Quiero escuchar esa historia",
    fr: "Qu'est-ce qui t'a fait rire aujourd'hui ? Raconte-moi",
    ko: "오늘 뭐 때문에 웃었어? 그 이야기 듣고 싶어",
    zh: "今天什么让你笑了？我想听那个故事",
    ja: "今日何で笑った？その話を聞かせて",
    pt: "O que te fez rir hoje? Quero ouvir essa história",
    de: "Was hat dich heute zum Lachen gebracht? Erzähl mir die Geschichte",
    it: "Cosa ti ha fatto ridere oggi? Voglio sentire quella storia",
    ru: "Что заставило тебя смеяться сегодня? Хочу услышать эту историю",
  },
  {
    tone: "conversational",
    en: "Did anything annoying happen today? Tell me about it",
    es: "¿Pasó algo molesto hoy? Cuéntame de eso",
    fr: "Il s'est passé quelque chose d'énervant aujourd'hui ? Dis-moi",
    ko: "오늘 짜증 나는 일 있었어? 말해줘",
    zh: "今天有什么烦人的事吗？跟我说说",
    ja: "今日イライラすることあった？教えて",
    pt: "Aconteceu algo chato hoje? Me conta sobre isso",
    de: "Ist heute etwas Ärgerliches passiert? Erzähl mir davon",
    it: "È successo qualcosa di fastidioso oggi? Raccontami",
    ru: "Сегодня что-нибудь раздражало? Расскажи мне об этом",
  },
  {
    tone: "conversational",
    en: "What song have you had stuck in your head lately?",
    es: "¿Qué canción no se te sale de la cabeza últimamente?",
    fr: "Quelle chanson tourne dans ta tête en ce moment ?",
    ko: "요즘 머릿속에서 안 떠나는 노래 뭐야?",
    zh: "最近有什么歌一直在你脑子里转？",
    ja: "最近頭から離れない曲は何？",
    pt: "Qual música não sai da sua cabeça ultimamente?",
    de: "Welches Lied geht dir in letzter Zeit nicht aus dem Kopf?",
    it: "Quale canzone ti è rimasta in testa ultimamente?",
    ru: "Какая песня застряла у тебя в голове в последнее время?",
  },
  // playful / planning
  {
    tone: "playful",
    en: "Let's plan something fun for this weekend together",
    es: "Planeemos algo divertido para este fin de semana juntos",
    fr: "Planifions quelque chose de fun ce week-end ensemble",
    ko: "이번 주말에 같이 재밌는 거 하자",
    zh: "我们这个周末一起计划点好玩的事吧",
    ja: "今週末、一緒に楽しいことを計画しよう",
    pt: "Vamos planejar algo divertido para este fim de semana juntos",
    de: "Lass uns etwas Lustiges für dieses Wochenende planen",
    it: "Organizziamo qualcosa di divertente per questo weekend insieme",
    ru: "Давай спланируем что-то весёлое на эти выходные вместе",
  },
  {
    tone: "playful",
    en: "I have a silly compliment for you — ready to hear it?",
    es: "Tengo un cumplido tonto para ti — ¿listo para escucharlo?",
    fr: "J'ai un compliment un peu bête pour toi — prêt à l'entendre ?",
    ko: "바보 같은 칭찬 하나 있는데 — 들을 준비 됐어?",
    zh: "我有个傻傻的夸奖要给你——准备好了吗？",
    ja: "ばかみたいな褒め言葉があるんだけど — 聞く準備できた？",
    pt: "Tenho um elogio bobo para você — pronto para ouvir?",
    de: "Ich habe ein albernes Kompliment für dich — bereit?",
    it: "Ho un complimento sciocco per te — pronto ad ascoltarlo?",
    ru: "У меня есть глупый комплимент — готов услышать?",
  },
  {
    tone: "playful",
    en: "If we could order anything right now, what would you pick?",
    es: "Si pudiéramos pedir lo que sea ahora, ¿qué elegirías?",
    fr: "Si on pouvait commander n'importe quoi maintenant, tu prendrais quoi ?",
    ko: "지금 뭐든 시킬 수 있다면 뭐 고를 거야?",
    zh: "如果现在我们什么都可以点，你会选什么？",
    ja: "今何でも注文できるなら、何を選ぶ？",
    pt: "Se pudéssemos pedir qualquer coisa agora, o que você escolheria?",
    de: "Wenn wir jetzt alles bestellen könnten, was würdest du nehmen?",
    it: "Se potessimo ordinare qualsiasi cosa adesso, cosa sceglieresti?",
    ru: "Если бы мы могли заказать что угодно прямо сейчас, что бы ты выбрал?",
  },
  {
    tone: "playful",
    en: "Tell me one tiny thing you are proud of yourself for today",
    es: "Dime una cosita de la que estés orgulloso hoy",
    fr: "Dis-moi une petite chose dont tu es fier aujourd'hui",
    ko: "오늘 네가 스스로 자랑스러워한 작은 일 하나 말해줘",
    zh: "告诉我一件你今天为自己感到骄傲的小事",
    ja: "今日自分を誇りに思った小さなことを一つ教えて",
    pt: "Me diga uma coisinha da qual você se orgulha hoje",
    de: "Sag mir eine kleine Sache, auf die du heute stolz bist",
    it: "Dimmi una piccola cosa di cui sei orgoglioso oggi",
    ru: "Расскажи одну маленькую вещь, которой ты сегодня гордишься",
  },
];

/** Dice / Ideas sheet seeds — longer, everyday couple talk, minimal emoji. */
export const INSPO_SEEDS: readonly string[] = [
  "How was your day? I want to hear everything.",
  "Did you eat lunch yet? Tell me what you had.",
  "What are you doing right now? I was thinking about you.",
  "I missed you today — what kept you busy?",
  "Are you tired? You should rest soon if you can.",
  "What made you laugh today? I want that story.",
  "Let's plan something fun for this weekend together.",
  "Tell me one tiny win from your day.",
  "Say one thing you're proud of them for lately.",
  "Share a small worry you've been carrying this week.",
  "Describe what you're listening to right now.",
  "Ask what they need from you this week.",
  "Tell them what dinner you'd cook for them tonight.",
  "Make up a silly compliment and say it out loud.",
  "Promise them one tiny thing you'll do soon.",
  "Read them one line from your day, word for word.",
];

export function normalizeLangCode(code: string | undefined): LangCode {
  const norm = normalizeLang(code);
  if (norm === "zh-CN" || norm === "zh-TW") return "zh";
  if (
    norm === "en" ||
    norm === "es" ||
    norm === "fr" ||
    norm === "ko" ||
    norm === "zh" ||
    norm === "ru" ||
    norm === "ja" ||
    norm === "pt" ||
    norm === "de" ||
    norm === "it"
  ) {
    return norm;
  }
  return "en";
}

export interface CueSuggestion {
  cue: string;
  hint: string;
}

export function pickStaticPhrase(
  partnerLearning: string,
  speakerNative: string,
  tone?: CueTone,
  chineseVariant?: ChineseVariant,
): CueSuggestion {
  const cueLang = normalizeLangCode(partnerLearning);
  const hintLang = normalizeLangCode(speakerNative);
  let pool = PHRASE_POOL.filter((p) => Boolean(p[cueLang]));
  if (tone) {
    const toned = pool.filter((p) => p.tone === tone);
    if (toned.length) pool = toned;
  }
  const entry = pool.length
    ? pool[Math.floor(Math.random() * pool.length)]
    : PHRASE_POOL[Math.floor(Math.random() * PHRASE_POOL.length)];
  const rawCue = entry[cueLang] ?? entry.en ?? "How was your day? Tell me everything.";
  const variant = chineseVariant ?? "simplified";
  const cue = applyHanziForLang(rawCue, partnerLearning, variant);
  const hintRaw = entry[hintLang];
  const hint =
    hintLang === cueLang || !hintRaw
      ? ""
      : applyHanziForLang(hintRaw, speakerNative, variant);
  return { cue, hint };
}

export const LESSON_PHRASE_COUNT = 4;

export function toneLabel(tone: CueTone): string {
  if (tone === "tender") return "tender and romantic";
  if (tone === "conversational")
    return "everyday conversational between partners (check-ins, daily life, caring questions)";
  return "playful or light planning (weekend ideas, silly compliments)";
}

export function buildCueAnthropicPrompt(opts: {
  cueLang: string;
  hintLang: string;
  sameLang: boolean;
  tone: CueTone;
  topicHint?: string;
  /** When cue language is Mandarin — simplified or traditional hanzi. */
  chineseVariant?: "simplified" | "traditional";
}): string {
  const { cueLang, hintLang, sameLang, tone, topicHint, chineseVariant } = opts;
  const chineseRule =
    chineseVariant === "traditional"
      ? "- Use Traditional Chinese characters (繁體) for the cue."
      : chineseVariant === "simplified"
        ? "- Use Simplified Chinese characters (简体) for the cue."
        : "";
  const hintInstruction = sameLang
    ? `- Hint: return an empty string for "hint" — the recorder reads the cue language natively.`
    : `- Hint language: ${hintLang} (a short translation of the cue, 8-14 words). The hint MUST be written in ${hintLang} — do not return a hint in any other language.`;

  return `You are writing ONE on-screen cue for a couple's language-exchange video recording.

The speaker will say this phrase out loud, on camera, for their romantic partner. Tone for this cue: ${toneLabel(tone)}.

Mix reference (do not copy verbatim): tender ("I love you", "You make me happy"), conversational ("How was your day? I want to hear everything.", "Did you eat lunch yet? Tell me what you had.", "What are you doing right now?", "I missed you today — what kept you busy?", "Are you tired? You should rest soon.", "What made you laugh today?"), playful (weekend plans, silly compliments).

Constraints:
- Cue language: ${cueLang} (8-18 words — roughly 1.5-2 lines on a phone, complete natural sentence(s)). The cue MUST be written in ${cueLang}.
${hintInstruction}
- Wholesome couple talk — not crude.
- Avoid greetings like "Hi" or "Hello".
${chineseRule ? `${chineseRule}\n` : ""}${topicHint ? `- ${topicHint}` : ""}

Return ONLY a JSON object: { "cue": string, "hint": string }`;
}
