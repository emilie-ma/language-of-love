import { applyHanziForLang, type ChineseVariant } from "./chinese";
import { normalizeLangCode } from "./languages";
import {
  pickStaticConversationBatch,
  type CueSuggestion,
} from "./prompts";

interface TopicMatcher {
  keywords: RegExp;
  scenarioId?: string;
  customTurns?: Record<string, Array<{
    cue: string;
    hint: string;
    partnerLine: string;
    partnerLineHint: string;
  }>>;
}

const TOPIC_MATCHERS: TopicMatcher[] = [
  {
    keywords: /\b(drink|drinks|boba|bubble tea|milk tea|coffee|cafe|latte|tea|matcha|bar|cocktail|juice|smoothie)\b/i,
    customTurns: {
      zh: [
        {
          cue: "你今天想喝什么饮料？",
          hint: "What drink do you feel like having today?",
          partnerLine: "我想喝一杯冰奶茶。",
          partnerLineHint: "I want an iced milk tea.",
        },
        {
          cue: "你要少冰还是正常冰？",
          hint: "Do you want less ice or regular ice?",
          partnerLine: "少冰，半糖就好。",
          partnerLineHint: "Less ice and half sugar, please.",
        },
        {
          cue: "要不要加珍珠或者椰果？",
          hint: "Do you want to add boba or coconut jelly?",
          partnerLine: "加珍珠吧，我最喜欢珍珠。",
          partnerLineHint: "Let's add boba, it's my favorite.",
        },
        {
          cue: "好，我去点单，你先坐一下。",
          hint: "Okay, I'll go order — you grab a seat.",
          partnerLine: "好呀，谢谢你！",
          partnerLineHint: "Sounds good, thank you!",
        },
      ],
      es: [
        {
          cue: "¿Qué te gustaría tomar hoy?",
          hint: "What would you like to drink today?",
          partnerLine: "Quiero un café frío, por favor.",
          partnerLineHint: "I'd like an iced coffee, please.",
        },
        {
          cue: "¿Lo prefieres con leche o solo?",
          hint: "Do you prefer it with milk or black?",
          partnerLine: "Con leche de avena y poco azúcar.",
          partnerLineHint: "With oat milk and a little sugar.",
        },
        {
          cue: "¿Quieres algo dulce para acompañar?",
          hint: "Do you want something sweet to go with it?",
          partnerLine: "Sí, compartamos un croissant.",
          partnerLineHint: "Yes, let's share a croissant.",
        },
        {
          cue: "Perfecto, yo pido las bebidas ahora.",
          hint: "Perfect, I'll order the drinks right now.",
          partnerLine: "¡Gracias! Busco una mesa.",
          partnerLineHint: "Thanks! I'll find a table.",
        },
      ],
      fr: [
        {
          cue: "Qu'est-ce que tu veux boire aujourd'hui ?",
          hint: "What do you want to drink today?",
          partnerLine: "Je voudrais un café glacé, s'il te plaît.",
          partnerLineHint: "I'd like an iced coffee, please.",
        },
        {
          cue: "Avec du lait ou sans lait ?",
          hint: "With milk or without milk?",
          partnerLine: "Avec un peu de lait et peu de sucre.",
          partnerLineHint: "With a little milk and less sugar.",
        },
        {
          cue: "Tu veux quelque chose à manger avec ?",
          hint: "Do you want something to eat with it?",
          partnerLine: "Oui, partageons un croissant.",
          partnerLineHint: "Yes, let's share a croissant.",
        },
        {
          cue: "Super, je vais commander maintenant.",
          hint: "Great, I'll go order now.",
          partnerLine: "Merci ! Je trouve une table.",
          partnerLineHint: "Thanks! I'll grab a table.",
        },
      ],
      ko: [
        {
          cue: "오늘 뭐 마시고 싶어?",
          hint: "What do you want to drink today?",
          partnerLine: "아이스 라떼 마시고 싶어.",
          partnerLineHint: "I want an iced latte.",
        },
        {
          cue: "얼음 적게 할까, 보통으로 할까?",
          hint: "Less ice or regular ice?",
          partnerLine: "얼음 적게, 덜 달게 해줘.",
          partnerLineHint: "Less ice and less sweet, please.",
        },
        {
          cue: "디저트도 같이 시킬까?",
          hint: "Should we order a dessert too?",
          partnerLine: "응, 케이크 하나 나눠 먹자.",
          partnerLineHint: "Yes, let's share a slice of cake.",
        },
        {
          cue: "알겠어, 내가 지금 주문할게.",
          hint: "Got it, I'll order right now.",
          partnerLine: "고마워! 자리 잡고 있을게.",
          partnerLineHint: "Thanks! I'll save us a seat.",
        },
      ],
      ja: [
        {
          cue: "今日は何を飲みたい？",
          hint: "What do you want to drink today?",
          partnerLine: "アイスラテが飲みたいよ。",
          partnerLineHint: "I want an iced latte.",
        },
        {
          cue: "氷は少なめにする？",
          hint: "Do you want less ice?",
          partnerLine: "うん、氷少なめで甘さ控えめがいい。",
          partnerLineHint: "Yes, less ice and less sweet.",
        },
        {
          cue: "甘いものも一緒に頼む？",
          hint: "Should we order something sweet too?",
          partnerLine: "いいね、ケーキを半分こしよう。",
          partnerLineHint: "Nice, let's split a cake.",
        },
        {
          cue: "わかった、今から注文してくるね。",
          hint: "Okay, I'll go order now.",
          partnerLine: "ありがとう！席を取っておくね。",
          partnerLineHint: "Thanks! I'll hold a table.",
        },
      ],
      en: [
        {
          cue: "What do you feel like drinking today?",
          hint: "",
          partnerLine: "I'd love an iced latte or milk tea.",
          partnerLineHint: "",
        },
        {
          cue: "Do you want less ice or regular ice?",
          hint: "",
          partnerLine: "Less ice and half sweet, please.",
          partnerLineHint: "",
        },
        {
          cue: "Should we grab a pastry to share too?",
          hint: "",
          partnerLine: "Yes, let's split a croissant.",
          partnerLineHint: "",
        },
        {
          cue: "Sounds good, I'll go order for us.",
          hint: "",
          partnerLine: "Thank you! I'll find us a table.",
          partnerLineHint: "",
        },
      ],
    },
  },
  {
    keywords: /\b(weekend|plan|plans|saturday|sunday|hangout|date|movie|film|park|walk|picnic|fun)\b/i,
    customTurns: {
      zh: [
        {
          cue: "这个周末你想做什么？",
          hint: "What do you want to do this weekend?",
          partnerLine: "我想出去走走，顺便吃顿好吃的。",
          partnerLineHint: "I want to go out for a walk and eat good food.",
        },
        {
          cue: "我们周六下午去看电影怎么样？",
          hint: "How about seeing a movie Saturday afternoon?",
          partnerLine: "好呀，你想看什么电影？",
          partnerLineHint: "Sounds great, what movie do you want to see?",
        },
        {
          cue: "看完电影我们可以去吃晚饭。",
          hint: "After the movie we can grab dinner.",
          partnerLine: "太好了，我想吃火锅。",
          partnerLineHint: "Awesome, I'm craving hot pot.",
        },
        {
          cue: "那我们周六两点出发吧！",
          hint: "Then let's head out at 2pm on Saturday!",
          partnerLine: "一言为定，我很期待。",
          partnerLineHint: "It's a deal, I'm excited.",
        },
      ],
      es: [
        {
          cue: "¿Qué te gustaría hacer este fin de semana?",
          hint: "What would you like to do this weekend?",
          partnerLine: "Quiero salir a caminar y comer algo rico.",
          partnerLineHint: "I want to go for a walk and eat something good.",
        },
        {
          cue: "¿Vamos al cine el sábado por la tarde?",
          hint: "Should we go to the movies Saturday afternoon?",
          partnerLine: "¡Sí! ¿Qué película quieres ver?",
          partnerLineHint: "Yes! What movie do you want to watch?",
        },
        {
          cue: "Después podemos cenar en nuestro lugar favorito.",
          hint: "Afterward we can have dinner at our favorite spot.",
          partnerLine: "Me encanta la idea.",
          partnerLineHint: "I love that idea.",
        },
        {
          cue: "Entonces salimos el sábado a las dos.",
          hint: "Then let's leave Saturday at two.",
          partnerLine: "Perfecto, ¡qué ganas!",
          partnerLineHint: "Perfect, I can't wait!",
        },
      ],
      en: [
        {
          cue: "What do you want to do this weekend?",
          hint: "",
          partnerLine: "Let's go for a walk and grab good food.",
          partnerLineHint: "",
        },
        {
          cue: "How about catching a movie Saturday afternoon?",
          hint: "",
          partnerLine: "Sounds fun! What should we watch?",
          partnerLineHint: "",
        },
        {
          cue: "We can get dinner right after the movie.",
          hint: "",
          partnerLine: "Yes, let's go to our favorite spot.",
          partnerLineHint: "",
        },
        {
          cue: "Let's head out around two on Saturday!",
          hint: "",
          partnerLine: "Deal — I'm looking forward to it.",
          partnerLineHint: "",
        },
      ],
    },
  },
  {
    keywords: /\b(restaurant|dinner|lunch|breakfast|food|eat|hungry|cooking|cook|kitchen|meal|ramen|sushi|pizza|noodles|hotpot)\b/i,
    scenarioId: "restaurant",
  },
  {
    keywords: /\b(grocery|supermarket|market|fruit|vegetables|ingredients)\b/i,
    scenarioId: "grocery",
  },
  {
    keywords: /\b(airport|flight|plane|boarding|luggage|passport)\b/i,
    scenarioId: "airport",
  },
  {
    keywords: /\b(hotel|check in|room|stay|resort)\b/i,
    scenarioId: "hotel",
  },
  {
    keywords: /\b(taxi|uber|train|bus|subway|directions|ride|drive)\b/i,
    scenarioId: "taxi",
  },
  {
    keywords: /\b(travel|trip|vacation|holiday|beach|city|sightseeing)\b/i,
    scenarioId: "vacation",
  },
  {
    keywords: /\b(shop|shopping|store|mall|clothes|gift|buy)\b/i,
    scenarioId: "shopping",
  },
  {
    keywords: /\b(book|library|study|read|homework|school|class)\b/i,
    scenarioId: "library",
  },
];

function buildGenericTopicTurns(
  topic: string,
  lang: string,
  sameLang: boolean,
): CueSuggestion[] {
  const cleanTopic = topic.trim();

  if (lang === "zh") {
    return [
      {
        cue: `我们今天聊聊「${cleanTopic}」吧！`,
        hint: sameLang ? "" : `Let's talk about "${cleanTopic}" today!`,
        role: "teacher",
        partnerLine: "好呀，你先说说你的想法。",
        partnerLineHint: sameLang ? undefined : "Sure, tell me what you think first.",
        tone: "conversational",
      },
      {
        cue: `你对「${cleanTopic}」最喜欢什么？`,
        hint: sameLang ? "" : `What do you like most about "${cleanTopic}"?`,
        role: "teacher",
        partnerLine: "我觉得很有意思，而且很轻松。",
        partnerLineHint: sameLang ? undefined : "I think it's really fun and relaxing.",
        tone: "conversational",
      },
      {
        cue: "我也是！下次我们一起试试吧。",
        hint: sameLang ? "" : "Me too! Let's try it together next time.",
        role: "teacher",
        partnerLine: "太好了，什么时候方便？",
        partnerLineHint: sameLang ? undefined : "Awesome, when works for you?",
        tone: "conversational",
      },
      {
        cue: "这周有空的时候就去，一言为定！",
        hint: sameLang ? "" : "Whenever we're free this week — it's a deal!",
        role: "teacher",
        partnerLine: "好，我很期待！",
        partnerLineHint: sameLang ? undefined : "Sounds good, I'm excited!",
        tone: "conversational",
      },
    ];
  }

  if (lang === "es") {
    return [
      {
        cue: `Hablemos un poco sobre "${cleanTopic}".`,
        hint: sameLang ? "" : `Let's talk a bit about "${cleanTopic}".`,
        role: "teacher",
        partnerLine: "¡Claro! ¿Qué piensas tú?",
        partnerLineHint: sameLang ? undefined : "Sure! What do you think?",
        tone: "conversational",
      },
      {
        cue: `¿Qué es lo que más te gusta de "${cleanTopic}"?`,
        hint: sameLang ? "" : `What do you like most about "${cleanTopic}"?`,
        role: "teacher",
        partnerLine: "Me gusta porque es divertido y relajante.",
        partnerLineHint: sameLang ? undefined : "I like it because it's fun and relaxing.",
        tone: "conversational",
      },
      {
        cue: "¡A mí también! Deberíamos hacerlo juntos pronto.",
        hint: sameLang ? "" : "Me too! We should do it together soon.",
        role: "teacher",
        partnerLine: "¡Sí! ¿Cuándo te viene bien?",
        partnerLineHint: sameLang ? undefined : "Yes! When works well for you?",
        tone: "conversational",
      },
      {
        cue: "Cuando tengamos tiempo esta semana, ¡trato hecho!",
        hint: sameLang ? "" : "Whenever we have time this week — deal!",
        role: "teacher",
        partnerLine: "¡Perfecto, qué emoción!",
        partnerLineHint: sameLang ? undefined : "Perfect, I'm excited!",
        tone: "conversational",
      },
    ];
  }

  if (lang === "fr") {
    return [
      {
        cue: `Parlons un peu de « ${cleanTopic} » aujourd'hui.`,
        hint: sameLang ? "" : `Let's talk about "${cleanTopic}" today.`,
        role: "teacher",
        partnerLine: "Oui ! Qu'est-ce que tu en penses ?",
        partnerLineHint: sameLang ? undefined : "Yes! What do you think about it?",
        tone: "conversational",
      },
      {
        cue: `Qu'est-ce que tu préfères dans « ${cleanTopic} » ?`,
        hint: sameLang ? "" : `What do you like best about "${cleanTopic}"?`,
        role: "teacher",
        partnerLine: "J'aime beaucoup, c'est vraiment sympa.",
        partnerLineHint: sameLang ? undefined : "I really like it, it's super nice.",
        tone: "conversational",
      },
      {
        cue: "Moi aussi ! On devrait le faire ensemble bientôt.",
        hint: sameLang ? "" : "Me too! We should do it together soon.",
        role: "teacher",
        partnerLine: "Super idée ! Quand es-tu libre ?",
        partnerLineHint: sameLang ? undefined : "Great idea! When are you free?",
        tone: "conversational",
      },
      {
        cue: "Dès qu'on a un moment cette semaine, c'est promis !",
        hint: sameLang ? "" : "As soon as we have time this week, it's a promise!",
        role: "teacher",
        partnerLine: "Parfait, j'ai hâte !",
        partnerLineHint: sameLang ? undefined : "Perfect, I can't wait!",
        tone: "conversational",
      },
    ];
  }

  if (lang === "ko") {
    return [
      {
        cue: `오늘은 "${cleanTopic}" 이야기 해볼까?`,
        hint: sameLang ? "" : `Want to talk about "${cleanTopic}" today?`,
        role: "teacher",
        partnerLine: "좋아! 너는 어떻게 생각해?",
        partnerLineHint: sameLang ? undefined : "Sure! What do you think?",
        tone: "conversational",
      },
      {
        cue: `"${cleanTopic}" 중에서 뭐가 제일 좋아?`,
        hint: sameLang ? "" : `What do you like most about "${cleanTopic}"?`,
        role: "teacher",
        partnerLine: "재미있고 편해서 좋아해.",
        partnerLineHint: sameLang ? undefined : "I like it because it's fun and relaxing.",
        tone: "conversational",
      },
      {
        cue: "나도 그래! 다음에 같이 해보자.",
        hint: sameLang ? "" : "Me too! Let's try it together next time.",
        role: "teacher",
        partnerLine: "응, 언제 시간 괜찮아?",
        partnerLineHint: sameLang ? undefined : "Yes, when are you free?",
        tone: "conversational",
      },
      {
        cue: "이번 주에 시간 될 때 꼭 같이 하자!",
        hint: sameLang ? "" : "Let's definitely do it when we're free this week!",
        role: "teacher",
        partnerLine: "좋아, 기대된다!",
        partnerLineHint: sameLang ? undefined : "Sounds good, I'm excited!",
        tone: "conversational",
      },
    ];
  }

  if (lang === "ja") {
    return [
      {
        cue: `今日は「${cleanTopic}」について話そう！`,
        hint: sameLang ? "" : `Let's talk about "${cleanTopic}" today!`,
        role: "teacher",
        partnerLine: "いいね！どう思う？",
        partnerLineHint: sameLang ? undefined : "Nice! What do you think?",
        tone: "conversational",
      },
      {
        cue: `「${cleanTopic}」のどんなところが好き？`,
        hint: sameLang ? "" : `What do you like about "${cleanTopic}"?`,
        role: "teacher",
        partnerLine: "楽しくてリラックスできるところが好き。",
        partnerLineHint: sameLang ? undefined : "I like that it's fun and relaxing.",
        tone: "conversational",
      },
      {
        cue: "私も！今度一緒にやってみよう。",
        hint: sameLang ? "" : "Me too! Let's try it together next time.",
        role: "teacher",
        partnerLine: "うん、いつが空いてる？",
        partnerLineHint: sameLang ? undefined : "Yes, when are you free?",
        tone: "conversational",
      },
      {
        cue: "今週時間がある時に行こうね！",
        hint: sameLang ? "" : "Let's go whenever we have time this week!",
        role: "teacher",
        partnerLine: "楽しみにしてるね！",
        partnerLineHint: sameLang ? undefined : "I'm looking forward to it!",
        tone: "conversational",
      },
    ];
  }

  return [
    {
      cue: `Let's talk about ${cleanTopic} today!`,
      hint: "",
      role: "teacher",
      partnerLine: "Sounds great — what's on your mind?",
      partnerLineHint: "",
      tone: "conversational",
    },
    {
      cue: `What do you like most about ${cleanTopic}?`,
      hint: "",
      role: "teacher",
      partnerLine: "I love how fun and easygoing it is.",
      partnerLineHint: "",
      tone: "conversational",
    },
    {
      cue: "Same here! We should do that together soon.",
      hint: "",
      role: "teacher",
      partnerLine: "Definitely — when are you free?",
      partnerLineHint: "",
      tone: "conversational",
    },
    {
      cue: "Let's make time for it this week!",
      hint: "",
      role: "teacher",
      partnerLine: "It's a plan, I'm excited!",
      partnerLineHint: "",
      tone: "conversational",
    },
  ];
}

export function buildCustomTopicFallbackBatch(
  customTopic: string,
  partnerLearning: string,
  speakerNative: string,
  chineseVariant?: ChineseVariant,
): CueSuggestion[] {
  const lang = normalizeLangCode(partnerLearning);
  const sameLang =
    normalizeLangCode(partnerLearning) === normalizeLangCode(speakerNative);
  const variant = chineseVariant ?? "simplified";

  for (const matcher of TOPIC_MATCHERS) {
    if (!matcher.keywords.test(customTopic)) continue;

    if (matcher.customTurns) {
      const turns = matcher.customTurns[lang];
      if (turns && turns.length >= 4) {
        return turns.map((t) => ({
          cue: applyHanziForLang(t.cue, partnerLearning, variant),
          hint: sameLang ? "" : t.hint,
          role: "teacher" as const,
          partnerLine: applyHanziForLang(t.partnerLine, partnerLearning, variant),
          partnerLineHint: sameLang ? undefined : t.partnerLineHint,
          tone: "conversational" as const,
        }));
      }
    }

    if (matcher.scenarioId) {
      return pickStaticConversationBatch(
        matcher.scenarioId,
        partnerLearning,
        speakerNative,
        chineseVariant,
      );
    }
  }

  return buildGenericTopicTurns(customTopic, lang, sameLang).map((t) => ({
    ...t,
    cue: applyHanziForLang(t.cue, partnerLearning, variant),
    partnerLine: t.partnerLine
      ? applyHanziForLang(t.partnerLine, partnerLearning, variant)
      : undefined,
  }));
}
