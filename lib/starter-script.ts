import { langName } from "./languages";

/**
 * Bilingual welcome phrases keyed by language code. We keep this curated
 * (rather than calling AI) so the very first thing a new user sees never
 * depends on a remote key.
 */
const HELLO: Record<string, { hello: string; love: string; learn: string }> = {
  en: {
    hello: "Hi! Welcome to Language of Love",
    love: "I'm so excited to learn with you",
    learn: "Let's grow together, one phrase at a time",
  },
  es: {
    hello: "¡Hola, mi amor! Bienvenido a Language of Love",
    love: "Me hace tan feliz aprender contigo",
    learn: "Crezcamos juntos, frase a frase",
  },
  fr: {
    hello: "Coucou mon amour, bienvenue sur Language of Love",
    love: "J'ai trop hâte d'apprendre avec toi",
    learn: "Avançons ensemble, phrase après phrase",
  },
  pt: {
    hello: "Olá meu amor, bem-vindo ao Language of Love",
    love: "Estou tão feliz de aprender com você",
    learn: "Vamos crescer juntos, uma frase de cada vez",
  },
  it: {
    hello: "Ciao amore, benvenuto su Language of Love",
    love: "Sono felicissimo di imparare con te",
    learn: "Cresciamo insieme, una frase alla volta",
  },
  de: {
    hello: "Hallo Schatz, willkommen bei Language of Love",
    love: "Ich freue mich so, mit dir zu lernen",
    learn: "Lass uns zusammen wachsen, Satz für Satz",
  },
  ja: {
    hello: "やあ、Language of Love へようこそ",
    love: "あなたと一緒に学べてうれしい",
    learn: "一緒に少しずつ上達しよう",
  },
  ko: {
    hello: "안녕 자기야, Language of Love에 온 걸 환영해",
    love: "너랑 같이 배워서 정말 행복해",
    learn: "한 문장씩 같이 성장하자",
  },
  zh: {
    hello: "亲爱的，欢迎来到 Language of Love",
    love: "和你一起学习我超开心",
    learn: "我们一句一句一起进步",
  },
  ar: {
    hello: "أهلاً يا حبيبي، مرحبًا بك في Language of Love",
    love: "أنا سعيد جدًا أن أتعلّم معك",
    learn: "لننمُ معًا، جملة تلو الأخرى",
  },
  hi: {
    hello: "नमस्ते मेरे प्यार, Language of Love में स्वागत है",
    love: "तुम्हारे साथ सीखकर बहुत खुशी हो रही है",
    learn: "हम साथ-साथ एक-एक वाक्य से आगे बढ़ेंगे",
  },
  ru: {
    hello: "Привет, любимый! Добро пожаловать в Language of Love",
    love: "Так рад учиться вместе с тобой",
    learn: "Будем расти вместе, фраза за фразой",
  },
};

function pick(code: string): { hello: string; love: string; learn: string } {
  return HELLO[code] ?? HELLO.en;
}

export interface StarterScript {
  script: string[];
  phrases: string[];
  /** Language code of the spoken phrases (what the partner will learn). */
  phraseLang: string;
  /** Language code we'll translate phrases back into for the gloss screen. */
  glossLang: string;
}

/**
 * Build a starter lesson tailored to both partners' languages.
 *
 * `starterSpeaks` is what the *starter* can teach — i.e. what the partner
 * will be learning. So the spoken phrases for the welcome lesson are in
 * `starterSpeaks` and we cross-translate into `starterLearning` for the
 * partner's end-of-practice gloss.
 */
export function buildStarterLesson(opts: {
  starterName: string;
  starterSpeaks: string;
  starterLearning: string;
}): StarterScript {
  const { starterName, starterSpeaks, starterLearning } = opts;
  const teach = pick(starterSpeaks);
  const native = pick(starterLearning);

  const script = [
    `${starterName} kicked off your Language of Love space — welcome 💌`,
    `In ${langName(starterSpeaks)}: ${teach.hello}.`,
    teach.love,
    teach.learn,
    `(${langName(starterLearning)}: ${native.hello}.)`,
  ];

  const phrases = [teach.hello, teach.love, teach.learn];

  return {
    script,
    phrases,
    phraseLang: starterSpeaks,
    glossLang: starterLearning,
  };
}
