/**
 * Shared cue/prompt content for recording — static fallbacks, scenario dice,
 * and Anthropic prompt helpers for 4-turn situational conversations.
 */

export type CueTone = "tender" | "conversational" | "playful";

import type { ConversationRole } from "./types";
import { pickStaticConversationForScenario } from "./conversation-scripts";
import { pickRandomScenario, scenarioById } from "./scenarios";
import { senderPromptsFromTurns } from "./sender-prompts";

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

export type LangCode = string;

export type PhraseEntry = Partial<Record<string, string>> & { tone?: CueTone };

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
    hi: "हम साथ रहते हैं, हर दिन मैं तुमसे और प्यार करता हूँ",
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
    hi: "तुम बस अपने जैसे होने से ही मुझे बहुत खुश कर देते हो",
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
    hi: "आज तुम्हारा दिन कैसा रहा? मैं सब कुछ सुनना चाहता हूँ",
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
    hi: "क्या तुमने दोपहर का खाना खाया? मुझे बताओ आज तुमने क्या खाया",
  },
  {
    tone: "conversational",
    en: "What are you up to right now? I am curious",
    es: "¿Qué estás haciendo ahora? Tengo curiosidad",
    fr: "Qu'est-ce que tu fais là tout de suite ? Je suis curieux",
    ko: "지금 뭐 하고 있어? 궁금해",
    zh: "你现在在做什么？我很好奇",
    ja: "今何してる？気になる",
    pt: "O que você está fazendo agora? Estou curioso",
    de: "Was machst du gerade? Ich bin neugierig",
    it: "Cosa stai facendo adesso? Sono curioso",
    ru: "Что ты сейчас делаешь? Мне интересно",
    hi: "अभी तुम क्या कर रहे हो? मुझे जानना है",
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
    hi: "आज तुम्हारी बहुत याद आई — तुम इतने व्यस्त क्यों थे?",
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
    hi: "क्या तुम थके हुए हो? अगर हो सके तो जल्दी आराम कर लो",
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
    hi: "आज तुम्हें किस बात पर हँसी आई? वो कहानी सुनाना",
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
    hi: "चलो इस वीकेंड कुछ मज़ेदार प्लान करते हैं, साथ में",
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
    tone: "conversational",
    en: "What do you want for dinner tonight? I am open to ideas",
    es: "¿Qué quieres cenar esta noche? Estoy abierto a ideas",
    fr: "Tu veux quoi pour le dîner ce soir ? Je suis ouvert aux idées",
    ko: "오늘 저녁 뭐 먹고 싶어? 뭐든 괜찮아",
    zh: "今晚晚饭想吃什么？我都可以",
    ja: "今夜の夕飯何がいい？何でもいいよ",
    pt: "O que você quer jantar hoje? Estou aberto a ideias",
    de: "Was möchtest du heute Abend essen? Ich bin offen für Ideen",
    it: "Cosa vuoi per cena stasera? Sono aperto a idee",
    ru: "Что хочешь на ужин сегодня? Я открыт к идеям",
    hi: "आज रात के खाने में क्या खाना चाहोगे? मैं किसी भी आइडिया के लिए तैयार हूँ",
  },
  {
    tone: "conversational",
    en: "How did you sleep last night? Be honest with me",
    es: "¿Cómo dormiste anoche? Sé honesto conmigo",
    fr: "Comment as-tu dormi cette nuit ? Sois honnête avec moi",
    ko: "어젯밤 잘 잤어? 솔직히 말해줘",
    zh: "昨晚睡得怎么样？老实告诉我",
    ja: "昨夜よく眠れた？正直に教えて",
    pt: "Como você dormiu ontem à noite? Seja honesto comigo",
    de: "Wie hast du letzte Nacht geschlafen? Sei ehrlich mit mir",
    it: "Come hai dormito stanotte? Sii onesto con me",
    ru: "Как ты спал прошлой ночью? Будь честен со мной",
  },
  {
    tone: "conversational",
    en: "Tell me one thing that went well for you today",
    es: "Cuéntame una cosa que te salió bien hoy",
    fr: "Dis-moi une chose qui s'est bien passée pour toi aujourd'hui",
    ko: "오늘 잘 된 일 하나만 말해줘",
    zh: "告诉我今天有一件什么事进行得很顺利",
    ja: "今日うまくいったことを一つ教えて",
    pt: "Me conta uma coisa que deu certo hoje",
    de: "Erzähl mir eine Sache, die heute gut gelaufen ist",
    it: "Dimmi una cosa che è andata bene oggi",
    ru: "Расскажи одну вещь, которая сегодня прошла хорошо",
  },
  {
    tone: "conversational",
    en: "Do you need me to pick anything up on the way home?",
    es: "¿Necesitas que recoja algo de camino a casa?",
    fr: "Tu as besoin que je prenne quelque chose en rentrant ?",
    ko: "집에 오는 길에 뭐 사올까?",
    zh: "回家路上需要我帮你带什么东西吗？",
    ja: "帰り道に何か買ってこようか？",
    pt: "Precisa que eu pegue algo a caminho de casa?",
    de: "Soll ich auf dem Heimweg etwas mitbringen?",
    it: "Devo prendere qualcosa mentre torno a casa?",
    ru: "Нужно что-нибудь захватить по дороге домой?",
  },
  {
    tone: "conversational",
    en: "What are you up to right now? Tell me everything",
    es: "¿Qué estás haciendo ahora? Cuéntame todo",
    fr: "Qu'est-ce que tu fais là ? Raconte-moi tout",
    ko: "지금 뭐 해? 다 말해줘",
    zh: "你现在在忙什么？都跟我说说",
    ja: "今何してる？全部教えて",
    pt: "O que você está fazendo agora? Me conta tudo",
    de: "Was machst du gerade? Erzähl mir alles",
    it: "Cosa stai facendo adesso? Dimmi tutto",
    ru: "Чем занят прямо сейчас? Расскажи мне всё",
  },
  {
    tone: "conversational",
    en: "Did you get a chance to take a break today at all?",
    es: "¿Tuviste chance de descansar un poco hoy?",
    fr: "Tu as eu l'occasion de faire une pause aujourd'hui ?",
    ko: "오늘 잠깐이라도 쉴 시간 있었어?",
    zh: "今天有没有机会稍微休息一下？",
    ja: "今日ちょっとでも休憩取れた？",
    pt: "Conseguiu dar uma pausa hoje?",
    de: "Hattest du heute eine Chance, eine Pause zu machen?",
    it: "Sei riuscito a fare una pausa oggi?",
    ru: "Удалось сегодня хоть немного отдохнуть?",
  },
  {
    tone: "conversational",
    en: "What's the weather like where you are right now?",
    es: "¿Qué tiempo hace donde estás ahora?",
    fr: "Il fait quel temps chez toi en ce moment ?",
    ko: "지금 거기 날씨 어때?",
    zh: "你那边现在天气怎么样？",
    ja: "今そっちの天気どう？",
    pt: "Como está o tempo aí agora?",
    de: "Wie ist das Wetter bei dir gerade?",
    it: "Che tempo fa da te adesso?",
    ru: "Какая погода у тебя сейчас?",
  },
  {
    tone: "conversational",
    en: "Tell me about the best part of your morning so far",
    es: "Cuéntame lo mejor de tu mañana hasta ahora",
    fr: "Raconte-moi le meilleur moment de ta matinée jusqu'ici",
    ko: "오늘 아침 중 제일 좋았던 순간 말해줘",
    zh: "跟我说说你今天早上最好的那一刻",
    ja: "今朝いちばんよかったことを教えて",
    pt: "Me conta a melhor parte da sua manhã até agora",
    de: "Erzähl mir vom besten Moment deines Morgens bisher",
    it: "Raccontami la parte migliore della tua mattinata finora",
    ru: "Расскажи о лучшем моменте твоего утра",
  },
  {
    tone: "conversational",
    en: "Is work stressing you out today? Talk to me about it",
    es: "¿El trabajo te estresa hoy? Háblame de eso",
    fr: "Le travail te stresse aujourd'hui ? Parle-m'en",
    ko: "오늘 일 때문에 스트레스 받아? 나한테 말해줘",
    zh: "今天工作让你压力大吗？跟我说说",
    ja: "今日仕事でストレス溜まってる？話して",
    pt: "O trabalho está te estressando hoje? Me conta",
    de: "Stresst dich die Arbeit heute? Rede mit mir darüber",
    it: "Il lavoro ti stressa oggi? Parlane con me",
    ru: "Работа сегодня тебя напрягает? Расскажи мне",
  },
  {
    tone: "conversational",
    en: "What show or video have you been watching lately?",
    es: "¿Qué serie o video has estado viendo últimamente?",
    fr: "Quelle série ou vidéo tu regardes en ce moment ?",
    ko: "요즘 무슨 드라마나 영상 봐?",
    zh: "你最近在追什么剧或看什么视频？",
    ja: "最近何の番組か動画見てる？",
    pt: "Que série ou vídeo você tem assistido ultimamente?",
    de: "Welche Serie oder welches Video schaust du gerade?",
    it: "Che serie o video stai guardando ultimamente?",
    ru: "Какой сериал или видео ты смотришь в последнее время?",
  },
  {
    tone: "tender",
    en: "You make me really happy — just so you know",
    es: "Me haces muy feliz — solo para que lo sepas",
    fr: "Tu me rends vraiment heureux — je voulais te le dire",
    ko: "너 때문에 정말 행복해 — 그냥 말해주고 싶었어",
    zh: "你让我觉得特别幸福——就是想让你知道",
    ja: "あなたのおかげで本当に幸せ — 伝えたくて",
    pt: "Você me deixa muito feliz — só queria que soubesse",
    de: "Du machst mich wirklich glücklich — wollte dir das sagen",
    it: "Mi rendi davvero felice — volevo che lo sapessi",
    ru: "Ты делаешь меня по-настоящему счастливым — просто знай это",
  },
  {
    tone: "playful",
    en: "Pick a place — anywhere — and let's go there soon",
    es: "Elige un lugar — donde sea — e iremos pronto",
    fr: "Choisis un endroit — n'importe où — on ira bientôt",
    ko: "아무 데나 골라봐 — 곧 같이 가자",
    zh: "随便选个地方——我们很快就去",
    ja: "どこでもいいから選んで — 近いうちに行こう",
    pt: "Escolhe um lugar — qualquer um — e vamos em breve",
    de: "Wähl einen Ort — irgendeinen — und wir gehen bald hin",
    it: "Scegli un posto — ovunque — e ci andiamo presto",
    ru: "Выбери место — любое — и скоро поедем туда",
  },
  {
    tone: "playful",
    en: "Rate your day from one to ten — and explain your score",
    es: "Califica tu día del uno al diez — y explica tu puntaje",
    fr: "Note ta journée de un à dix — et explique ton score",
    ko: "오늘 하루 1에서 10점으로 매겨봐 — 이유도 말해줘",
    zh: "给今天打个一到十分——说说为什么",
    ja: "今日を1から10で評価して — 理由も教えて",
    pt: "Dê uma nota de um a dez pro seu dia — e explique",
    de: "Bewerte deinen Tag von eins bis zehn — und erkläre warum",
    it: "Vota la tua giornata da uno a dieci — e spiega il voto",
    ru: "Оцени свой день от одного до десяти — и объясни почему",
  },
  {
    tone: "playful",
    en: "What's one small thing I could do for you this week?",
    es: "¿Qué pequeña cosa podría hacer por ti esta semana?",
    fr: "Quelle petite chose je pourrais faire pour toi cette semaine ?",
    ko: "이번 주 내가 해줄 수 있는 작은 일 하나 뭐야?",
    zh: "这周我能为你做的一件小事是什么？",
    ja: "今週私にできる小さなこと、何がある？",
    pt: "Qual coisinha eu poderia fazer por você esta semana?",
    de: "Was könnte ich diese Woche Kleines für dich tun?",
    it: "Cosa potrei fare di piccolo per te questa settimana?",
    ru: "Что маленькое я мог бы для тебя сделать на этой неделе?",
  },
];

/** Dice / Ideas sheet seeds — everyday couple chat, minimal romance. */
export const INSPO_SEEDS: readonly string[] = [
  "How was your day? I want to hear everything.",
  "Did you eat lunch yet? Tell me what you had.",
  "What are you up to right now?",
  "Are you tired? You should rest soon.",
  "What made you laugh today?",
  "Did anything annoying happen at work?",
  "What do you want for dinner tonight?",
  "How did you sleep last night?",
  "Tell me one thing that went well today.",
  "Do you need me to pick anything up on the way home?",
  "What's the weather like where you are?",
  "Rate your day from one to ten — explain your score.",
  "Let's plan something fun for this weekend.",
  "What show have you been watching lately?",
  "Tell me about the best part of your morning.",
  "What's one small thing I could do for you this week?",
];

export function normalizeLangCode(code: string | undefined): string {
  const norm = normalizeLang(code);
  if (norm === "zh-CN" || norm === "zh-TW") return "zh";
  return norm;
}

export interface CueSuggestion {
  cue: string;
  hint: string;
  tone?: CueTone;
  role?: ConversationRole;
  /** What the partner practices saying back. */
  partnerLine?: string;
  /** Translation of partnerLine in the hint language. */
  partnerLineHint?: string;
  promptContext?: string;
  /** Per-character toned pinyin for Mandarin cues. */
  ruby?: { char: string; py: string }[];
}

export function recordLineLabel(_role: ConversationRole | undefined): string {
  return "Your line";
}

/** @deprecated use recordLineLabel — kept for imports */
export function turnLabel(role: ConversationRole | undefined): string {
  return recordLineLabel(role);
}

/** First three words — dedupe similar lines in a batch. */
export function phraseKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .join(" ");
}

function shuffle<T>(arr: T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** ~50% conversational, ~30% warm (tender), ~20% playful — max 1 tender in 4. */
export function batchTonePlan(count: number): CueTone[] {
  const plan: CueTone[] = [];
  let tenderUsed = false;
  for (let i = 0; i < count; i++) {
    const slot = i % 5;
    if (!tenderUsed && (slot === 2 || (count <= 4 && i === count - 2))) {
      plan.push("tender");
      tenderUsed = true;
    } else if (slot === 4 || i === count - 1) {
      plan.push("playful");
    } else {
      plan.push("conversational");
    }
  }
  return shuffle(plan);
}

export function pickStaticPhrase(
  partnerLearning: string,
  speakerNative: string,
  tone?: CueTone,
  chineseVariant?: ChineseVariant,
  excludeKeys: string[] = [],
): CueSuggestion {
  const cueLang = normalizeLangCode(partnerLearning);
  const hintLang = normalizeLangCode(speakerNative);
  let pool = PHRASE_POOL.filter((p) => Boolean(p[cueLang]));
  if (!pool.length) pool = PHRASE_POOL.filter((p) => Boolean(p.en));
  if (tone) {
    const toned = pool.filter((p) => p.tone === tone);
    if (toned.length) pool = toned;
  }
  const shuffled = shuffle(pool);
  const entry =
    shuffled.find((p) => !excludeKeys.includes(phraseKey(p[cueLang] ?? p.en ?? ""))) ??
    shuffled[0] ??
    PHRASE_POOL[Math.floor(Math.random() * PHRASE_POOL.length)];
  const rawCue = entry[cueLang] ?? entry.en ?? "How was your day? Tell me everything.";
  const variant = chineseVariant ?? "simplified";
  const cue = applyHanziForLang(rawCue, partnerLearning, variant);
  const hintRaw = entry[hintLang];
  const hint =
    hintLang === cueLang || !hintRaw
      ? ""
      : applyHanziForLang(hintRaw, speakerNative, variant);
  return { cue, hint, tone: entry.tone ?? tone ?? "conversational" };
}

export function pickStaticBatch(
  partnerLearning: string,
  speakerNative: string,
  count: number,
  chineseVariant?: ChineseVariant,
): CueSuggestion[] {
  const tones = batchTonePlan(count);
  const out: CueSuggestion[] = [];
  const seenKeys: string[] = [];
  for (let i = 0; i < count; i++) {
    const one = pickStaticPhrase(
      partnerLearning,
      speakerNative,
      tones[i],
      chineseVariant,
      seenKeys,
    );
    out.push(one);
    seenKeys.push(phraseKey(one.cue));
  }
  return out;
}

export const LESSON_PHRASE_COUNT = 4;

export function toneLabel(tone: CueTone): string {
  if (tone === "tender") return "warm and affectionate (max one per session — caring, not mushy)";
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

The speaker will say this phrase out loud, on camera, for their partner. Tone for this cue: ${toneLabel(tone)}.

Most cues should sound like normal couple chat — checking in, daily life, food, plans, feelings about the day. At most ONE explicitly romantic line per session; avoid "I love you", "thinking about you", and "love this" unless tone is tender.

Everyday examples (prefer these): "How was your day? I want to hear everything.", "Did you eat lunch yet?", "What are you up to right now?", "Are you tired?", "What made you laugh today?", "What do you want for dinner tonight?"

Constraints:
- Cue language: ${cueLang} (8-18 words — roughly 1.5-2 lines on a phone, complete natural sentence(s)). The cue MUST be written in ${cueLang}.
${hintInstruction}
- Wholesome couple talk — not crude.
- Avoid greetings like "Hi" or "Hello".
${chineseRule ? `${chineseRule}\n` : ""}${topicHint ? `- ${topicHint}` : ""}

Return ONLY a JSON object: { "cue": string, "hint": string }`;
}

export function buildConversationBatchPrompt(opts: {
  cueLang: string;
  hintLang: string;
  sameLang: boolean;
  count: number;
  scenarioHint: string;
  scenarioLabel: string;
  chineseVariant?: "simplified" | "traditional";
  /** Extra constraints from entry-based progression. */
  entryModifier?: string;
  /** Phrase keys already used in prior lessons — avoid verbatim repeats. */
  usedPhraseKeys?: string[];
  /** Adaptive difficulty tier 1 (Basic words) through 4 (Real conversations). */
  difficultyLevel?: number;
  /** Important words/phrases from recent lessons to naturally recycle & reinforce. */
  reinforcePhrases?: string[];
}): string {
  const {
    cueLang,
    hintLang,
    sameLang,
    count,
    scenarioHint,
    scenarioLabel,
    chineseVariant,
    entryModifier,
    usedPhraseKeys,
    difficultyLevel,
    reinforcePhrases,
  } = opts;
  const chineseRule =
    chineseVariant === "traditional"
      ? "- Use Traditional Chinese characters (繁體) for cues."
      : chineseVariant === "simplified"
        ? "- Use Simplified Chinese characters (简体) for cues."
        : "";
  const hintInstruction = sameLang
    ? `- Hint: empty string for each item — same language as cue.`
    : `- Hint language: ${hintLang} (short translation, 5-12 words each).`;

  const levelGuidance = (() => {
    switch (difficultyLevel) {
      case 1:
        return "DIFFICULTY LEVEL 1 (Basic words): Keep every line very short (2–6 words) using only high-frequency core words and simple patterns so the learner builds an intuitive feel for the language. No complex or textbook vocabulary.";
      case 2:
        return "DIFFICULTY LEVEL 2 (Everyday life): Short, practical sentences (4–9 words) using common everyday verbs and nouns. Reuse foundational structures naturally instead of throwing in rare terms.";
      case 3:
        return "DIFFICULTY LEVEL 3 (Out & about): Natural conversational lines (6–12 words) for real-world situations. Combine familiar core words with a few useful new expressions.";
      case 4:
        return "DIFFICULTY LEVEL 4 (Real conversations): Warm, natural partner chat (8–14 words). Keep language spoken, idiomatic, and approachable — never academic or overly complex.";
      default:
        return "";
    }
  })();

  const reinforceBlock =
    reinforcePhrases && reinforcePhrases.length > 0
      ? `\nSPACED REPETITION (important — naturally weave 1–2 key words or patterns from these recent phrases into the new lines so the learner hears and practices them again in a fresh context):\n${reinforcePhrases.slice(0, 8).map((p) => `  • "${p}"`).join("\n")}\n`
      : "";

  const avoidBlock =
    usedPhraseKeys && usedPhraseKeys.length > 0
      ? `\nPRIOR LESSON OPENINGS (do not copy these verbatim, but DO reuse their high-frequency words and sentence patterns so the learner builds familiarity):\n${usedPhraseKeys.slice(0, 12).map((k) => `  • "${k}"`).join("\n")}\n`
      : "";

  return `Generate exactly ${count} SENDER prompts for a progressive partner conversation script.

Scenario: ${scenarioLabel} — ${scenarioHint}
${levelGuidance ? `\n${levelGuidance}\n` : ""}${entryModifier ? `\n${entryModifier}\n` : ""}${reinforceBlock}${avoidBlock}
The person RECORDING teaches their partner by saying ${count} lines in ${cueLang}. Their partner will practice responding separately — the recorder does NOT say the partner's lines.

Script shape (example — later cues build on earlier words):
1. cue: "Hi, how are you?" → partnerLine: "I'm good, how are you?"
2. cue: "I'm good too. What are you doing?" → partnerLine: "Just relaxing at home."
3. cue: "That sounds nice." → partnerLine: "What about you?"
4. cue: "I'm about to make dinner." → partnerLine: "What are you making?"

Each new cue is the sender's NEXT line in the conversation — NOT an answer to their own previous line. The partner's imagined reply happens off-camera between cues.

Constraints:
- "cue" MUST be in ${cueLang} — natural spoken language focused on high-frequency words learners actually use every day.
- "partnerLine" MUST be in ${cueLang} — a natural reply the partner would say to that cue.
${sameLang ? "" : `- "partnerLineHint" MUST be in ${hintLang} — brief meaning of partnerLine (3-8 words).\n`}${hintInstruction.replace(/each item/g, "each cue")}
- Progressive scaffolding: repeat and reinforce important core words across the ${count} turns so the learner absorbs sentence rhythm and builds intuition for the language instead of memorizing obscure words.
- Progressive, logical everyday chat specifically about "${scenarioLabel}" — not four unrelated greetings.
- NO romantic mush. Practical everyday partner chat.
- Do NOT alternate roles in separate array items — each object has BOTH cue and partnerLine.
${chineseRule ? `${chineseRule}\n` : ""}
Return ONLY a JSON array of ${count} objects:
[{ "cue": string, "hint": string, "partnerLine": string${sameLang ? "" : ', "partnerLineHint": string'} }, ...]`;
}

export function pickStaticConversationBatch(
  scenarioId: string,
  partnerLearning: string,
  speakerNative: string,
  chineseVariant?: ChineseVariant,
): CueSuggestion[] {
  const turns = pickStaticConversationForScenario(
    scenarioId,
    partnerLearning,
    speakerNative,
    chineseVariant,
  );
  // Collapse alternating teacher/learner turns so each teacher cue gets the
  // learner's response as partnerLine (what the receiver practices saying back).
  const senderTurns = senderPromptsFromTurns(turns);
  return senderTurns.map((t) => ({
    cue: t.cue,
    hint: t.hint,
    role: "teacher" as const,
    partnerLine: t.partnerLine,
    partnerLineHint: t.partnerLineHint,
    tone: "conversational" as CueTone,
  }));
}

export function pickScenarioForDice(excludeId?: string): string {
  return pickRandomScenario(excludeId).id;
}

export function buildCueBatchAnthropicPrompt(opts: {
  cueLang: string;
  hintLang: string;
  sameLang: boolean;
  count: number;
  chineseVariant?: "simplified" | "traditional";
}): string {
  const { cueLang, hintLang, sameLang, count, chineseVariant } = opts;
  const chineseRule =
    chineseVariant === "traditional"
      ? "- Use Traditional Chinese characters (繁體) for cues."
      : chineseVariant === "simplified"
        ? "- Use Simplified Chinese characters (简体) for cues."
        : "";
  const hintInstruction = sameLang
    ? `- Hint: empty string for each item — same language as cue.`
    : `- Hint language: ${hintLang} (short translation, 8-14 words each).`;

  return `Generate ${count} DIFFERENT conversational phrases a partner would say to their significant other in a language-exchange video.

Mix: ~50% everyday conversation (check-ins, food, work, sleep, plans), ~30% warm/caring (NOT mushy — max ONE explicitly romantic line in the whole batch), ~20% playful/planning.

At most ONE line may be explicitly romantic ("I love you" style). The rest must sound like normal couple chat. No two phrases should repeat themes or opening words. 8-18 words each.

Everyday examples: "How was your day? I want to hear everything.", "Did you eat lunch yet? Tell me what you had.", "What are you up to right now?", "Are you tired? You should rest soon.", "What made you laugh today?", "What do you want for dinner tonight?"

Avoid repeating: "I love you", "thinking about you", "love this" across the batch.

Constraints:
- Cue language: ${cueLang} for every "cue" field.
${hintInstruction}
- Wholesome — not crude. No "Hi"/"Hello" openers.
${chineseRule ? `${chineseRule}\n` : ""}
Return ONLY a JSON array of ${count} objects: [{ "cue": string, "hint": string, "tone": "conversational"|"tender"|"playful" }, ...]`;
}
