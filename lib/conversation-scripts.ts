/**
 * Static 4-prompt sender scripts (each prompt pairs with a partner response line).
 * All lines are in the partner's learning language (target language on camera).
 */

import {
  applyHanziForLang,
  convertHanzi,
  type ChineseVariant,
} from "./chinese";
import { normalizeLangCode } from "./prompts";
import { senderPromptsFromTurns, toConversationTurnInputs } from "./sender-prompts";
import type { ConversationRole, ConversationTurnInput } from "./types";
import type { ScenarioId } from "./scenarios";

type LangLines = Partial<Record<string, string>>;

interface StaticTurn {
  role: ConversationRole;
  lines: LangLines;
}

interface StaticConversation {
  scenarioId: ScenarioId;
  turns: StaticTurn[];
}

/** Progressive closing pairs appended when a scenario has fewer than 4 sender prompts. */
const UNIVERSAL_CLOSING_TURNS: StaticTurn[] = [
  {
    role: "teacher",
    lines: {
      en: "Thanks for your help.",
      zh: "谢谢你的帮助。",
      ru: "Спасибо за помощь.",
      es: "Gracias por tu ayuda.",
      fr: "Merci pour ton aide.",
      de: "Danke für deine Hilfe.",
      ja: "助けてくれてありがとう。",
      ko: "도와줘서 고마워요.",
      pt: "Obrigado pela ajuda.",
    },
  },
  {
    role: "learner",
    lines: {
      en: "Happy to help.",
      zh: "不客气，很高兴能帮到你。",
      ru: "Рад помочь.",
      es: "Con gusto.",
      fr: "Avec plaisir.",
      de: "Gern geschehen.",
      ja: "どういたしまして。",
      ko: "별말씀을요.",
      pt: "De nada.",
    },
  },
  {
    role: "teacher",
    lines: {
      en: "Talk to you soon.",
      zh: "回头聊。",
      ru: "Скоро поговорим.",
      es: "Hablamos pronto.",
      fr: "On se parle bientôt.",
      de: "Wir reden bald.",
      ja: "また話そう。",
      ko: "곧 다시 얘기해요.",
      pt: "Falamos em breve.",
    },
  },
  {
    role: "learner",
    lines: {
      en: "Talk soon!",
      zh: "好的，回头聊！",
      ru: "До скорого!",
      es: "¡Hasta pronto!",
      fr: "À bientôt !",
      de: "Bis bald!",
      ja: "またね！",
      ko: "곧 봐요!",
      pt: "Até logo!",
    },
  },
];

function turnsForConversation(conv: StaticConversation): StaticTurn[] {
  if (conv.turns.length >= 8) return conv.turns.slice(0, 8);
  const needed = 8 - conv.turns.length;
  return [...conv.turns, ...UNIVERSAL_CLOSING_TURNS.slice(0, needed)];
}

const STATIC_CONVERSATIONS: StaticConversation[] = [
  {
    scenarioId: "basics-date",
    turns: [
      {
        role: "teacher",
        lines: {
          en: "Hi, how are you?",
          zh: "你好，最近怎么样？",
          ru: "Привет, как дела?",
          es: "Hola, ¿cómo estás?",
          fr: "Salut, comment ça va ?",
          de: "Hallo, wie geht es dir?",
          ja: "こんにちは、元気？",
          ko: "안녕, 잘 지냈어?",
          pt: "Oi, como você está?",
        },
      },
      {
        role: "learner",
        lines: {
          en: "I'm good, how are you?",
          zh: "我很好，你呢？",
          ru: "Хорошо, а у тебя?",
          es: "Bien, ¿y tú?",
          fr: "Ça va, et toi ?",
          de: "Gut, und dir?",
          ja: "元気だよ、あなたは？",
          ko: "잘 지냈어, 너는?",
          pt: "Bem, e você?",
        },
      },
      {
        role: "teacher",
        lines: {
          en: "I'm good too. What are you doing?",
          zh: "我也很好。你在做什么？",
          ru: "Тоже хорошо. Чем занимаешься?",
          es: "Yo también bien. ¿Qué estás haciendo?",
          fr: "Moi aussi. Tu fais quoi ?",
          de: "Mir auch. Was machst du gerade?",
          ja: "私も元気。今何してる？",
          ko: "나도 잘 지냈어. 뭐 하고 있어?",
          pt: "Eu também. O que você está fazendo?",
        },
      },
      {
        role: "learner",
        lines: {
          en: "Just relaxing at home.",
          zh: "在家休息呢。",
          ru: "Просто отдыхаю дома.",
          es: "Solo descansando en casa.",
          fr: "Je me repose à la maison.",
          de: "Ich entspanne mich zu Hause.",
          ja: "家でゆっくりしてる。",
          ko: "집에서 쉬고 있어.",
          pt: "Só relaxando em casa.",
        },
      },
      {
        role: "teacher",
        lines: {
          en: "That sounds nice.",
          zh: "听起来不错。",
          ru: "Звучит здорово.",
          es: "Suena bien.",
          fr: "Ça a l'air bien.",
          de: "Das klingt schön.",
          ja: "いいね。",
          ko: "좋겠다.",
          pt: "Parece bom.",
        },
      },
      {
        role: "learner",
        lines: {
          en: "What about you?",
          zh: "你呢？",
          ru: "А ты?",
          es: "¿Y tú?",
          fr: "Et toi ?",
          de: "Und du?",
          ja: "あなたは？",
          ko: "너는?",
          pt: "E você?",
        },
      },
      {
        role: "teacher",
        lines: {
          en: "I'm about to make dinner.",
          zh: "我准备做晚饭了。",
          ru: "Сейчас буду готовить ужин.",
          es: "Voy a preparar la cena.",
          fr: "Je vais préparer le dîner.",
          de: "Ich mache gleich Abendessen.",
          ja: "これから夕ごはんを作る。",
          ko: "이제 저녁 만들려고.",
          pt: "Vou fazer o jantar.",
        },
      },
      {
        role: "learner",
        lines: {
          en: "What are you making?",
          zh: "你要做什么？",
          ru: "Что будешь готовить?",
          es: "¿Qué vas a hacer?",
          fr: "Tu fais quoi ?",
          de: "Was machst du?",
          ja: "何を作るの？",
          ko: "뭐 만들 거야?",
          pt: "O que você vai fazer?",
        },
      },
    ],
  },
  {
    scenarioId: "basics-hello",
    turns: [
      {
        role: "teacher",
        lines: {
          en: "Good morning.",
          zh: "早上好。",
          ru: "Доброе утро.",
          es: "Buenos días.",
          fr: "Bonjour.",
          de: "Guten Morgen.",
          ja: "おはよう。",
          ko: "좋은 아침.",
          pt: "Bom dia.",
        },
      },
      {
        role: "learner",
        lines: {
          en: "Good morning!",
          zh: "早上好！",
          ru: "Доброе утро!",
          es: "¡Buenos días!",
          fr: "Bonjour !",
          de: "Guten Morgen!",
          ja: "おはよう！",
          ko: "좋은 아침!",
          pt: "Bom dia!",
        },
      },
      {
        role: "teacher",
        lines: {
          en: "See you later.",
          zh: "待会见。",
          ru: "Увидимся позже.",
          es: "Hasta luego.",
          fr: "À plus tard.",
          de: "Bis später.",
          ja: "またね。",
          ko: "나중에 봐요.",
          pt: "Até mais.",
        },
      },
      {
        role: "learner",
        lines: {
          en: "See you!",
          zh: "再见！",
          ru: "Пока!",
          es: "¡Hasta luego!",
          fr: "À plus !",
          de: "Tschüss!",
          ja: "またね！",
          ko: "안녕!",
          pt: "Tchau!",
        },
      },
      {
        role: "teacher",
        lines: {
          en: "How are you today?",
          zh: "你今天怎么样？",
          ru: "Как у тебя дела сегодня?",
          es: "¿Cómo estás hoy?",
          fr: "Comment tu vas aujourd'hui ?",
          de: "Wie geht es dir heute?",
          ja: "今日は元気？",
          ko: "오늘 어때?",
          pt: "Como você está hoje?",
        },
      },
      {
        role: "learner",
        lines: {
          en: "I'm good, thanks!",
          zh: "我很好，谢谢！",
          ru: "Хорошо, спасибо!",
          es: "¡Bien, gracias!",
          fr: "Ça va, merci !",
          de: "Gut, danke!",
          ja: "元気だよ、ありがとう！",
          ko: "잘 지내, 고마워!",
          pt: "Estou bem, obrigado!",
        },
      },
      {
        role: "teacher",
        lines: {
          en: "Have a nice day.",
          zh: "祝你今天愉快。",
          ru: "Хорошего дня.",
          es: "Que tengas un buen día.",
          fr: "Bonne journée.",
          de: "Schönen Tag noch.",
          ja: "いい一日を。",
          ko: "좋은 하루 보내.",
          pt: "Tenha um bom dia.",
        },
      },
      {
        role: "learner",
        lines: {
          en: "You too!",
          zh: "你也是！",
          ru: "И тебе!",
          es: "¡Tú también!",
          fr: "Toi aussi !",
          de: "Dir auch!",
          ja: "あなたも！",
          ko: "너도!",
          pt: "Para você também!",
        },
      },
    ],
  },
  {
    scenarioId: "basics-polite",
    turns: [
      {
        role: "teacher",
        lines: {
          en: "Thank you.",
          zh: "谢谢。",
          ru: "Спасибо.",
          es: "Gracias.",
          fr: "Merci.",
          de: "Danke.",
          ja: "ありがとう。",
          ko: "고마워요.",
          pt: "Obrigado.",
        },
      },
      {
        role: "learner",
        lines: {
          en: "You're welcome.",
          zh: "不客气。",
          ru: "Пожалуйста.",
          es: "De nada.",
          fr: "De rien.",
          de: "Gern geschehen.",
          ja: "どういたしまして。",
          ko: "천만에요.",
          pt: "De nada.",
        },
      },
      {
        role: "teacher",
        lines: {
          en: "Please.",
          zh: "请。",
          ru: "Пожалуйста.",
          es: "Por favor.",
          fr: "S'il vous plaît.",
          de: "Bitte.",
          ja: "お願いします。",
          ko: "부탁해요.",
          pt: "Por favor.",
        },
      },
      {
        role: "learner",
        lines: {
          en: "Of course.",
          zh: "当然。",
          ru: "Конечно.",
          es: "Claro.",
          fr: "Bien sûr.",
          de: "Natürlich.",
          ja: "もちろん。",
          ko: "물론이죠.",
          pt: "Claro.",
        },
      },
    ],
  },
  {
    scenarioId: "basics-feelings",
    turns: [
      {
        role: "teacher",
        lines: {
          en: "How are you?",
          zh: "你好吗？",
          ru: "Как дела?",
          es: "¿Cómo estás?",
          fr: "Comment ça va ?",
          de: "Wie geht's?",
          ja: "元気？",
          ko: "잘 지냈어요?",
          pt: "Como você está?",
        },
      },
      {
        role: "learner",
        lines: {
          en: "I'm good, thanks.",
          zh: "我很好，谢谢。",
          ru: "Хорошо, спасибо.",
          es: "Bien, gracias.",
          fr: "Ça va, merci.",
          de: "Gut, danke.",
          ja: "元気だよ、ありがとう。",
          ko: "잘 지냈어요, 고마워요.",
          pt: "Estou bem, obrigado.",
        },
      },
      {
        role: "teacher",
        lines: {
          en: "Are you tired?",
          zh: "你累吗？",
          ru: "Ты устал?",
          es: "¿Estás cansado?",
          fr: "Tu es fatigué ?",
          de: "Bist du müde?",
          ja: "疲れた？",
          ko: "피곤해요?",
          pt: "Você está cansado?",
        },
      },
      {
        role: "learner",
        lines: {
          en: "A little tired.",
          zh: "有一点累。",
          ru: "Немного устал.",
          es: "Un poco cansado.",
          fr: "Un peu fatigué.",
          de: "Ein bisschen müde.",
          ja: "少し疲れた。",
          ko: "조금 피곤해요.",
          pt: "Um pouco cansado.",
        },
      },
    ],
  },
  {
    scenarioId: "basics-daily",
    turns: [
      {
        role: "teacher",
        lines: {
          en: "Are you hungry?",
          zh: "你饿吗？",
          ru: "Ты голоден?",
          es: "¿Tienes hambre?",
          fr: "Tu as faim ?",
          de: "Hast du Hunger?",
          ja: "お腹空いた？",
          ko: "배고파요?",
          pt: "Você está com fome?",
        },
      },
      {
        role: "learner",
        lines: {
          en: "Yes, a little.",
          zh: "是的，有一点。",
          ru: "Да, немного.",
          es: "Sí, un poco.",
          fr: "Oui, un peu.",
          de: "Ja, ein bisschen.",
          ja: "うん、少し。",
          ko: "네, 조금요.",
          pt: "Sim, um pouco.",
        },
      },
      {
        role: "teacher",
        lines: {
          en: "Do you want water?",
          zh: "你要喝水吗？",
          ru: "Хочешь воды?",
          es: "¿Quieres agua?",
          fr: "Tu veux de l'eau ?",
          de: "Willst du Wasser?",
          ja: "水飲む？",
          ko: "물 마실래요?",
          pt: "Quer água?",
        },
      },
      {
        role: "learner",
        lines: {
          en: "Yes, please.",
          zh: "好的，谢谢。",
          ru: "Да, пожалуйста.",
          es: "Sí, por favor.",
          fr: "Oui, s'il vous plaît.",
          de: "Ja, bitte.",
          ja: "うん、お願い。",
          ko: "네, 주세요.",
          pt: "Sim, por favor.",
        },
      },
    ],
  },
  {
    scenarioId: "vacation",
    turns: [
      {
        role: "teacher",
        lines: {
          en: "Excuse me, how do I get to the hotel from here?",
          zh: "打扰一下，请问从这里去酒店怎么走？",
          ru: "Извините, как добраться до отеля отсюда?",
          es: "Disculpe, ¿cómo llego al hotel desde aquí?",
          fr: "Excusez-moi, comment aller à l'hôtel d'ici ?",
          de: "Entschuldigung, wie komme ich von hier zum Hotel?",
          ja: "すみません、ここからホテルまでどう行けばいいですか？",
          ko: "실례합니다, 여기서 호텔까지 어떻게 가요?",
        },
      },
      {
        role: "learner",
        lines: {
          en: "Go straight, then turn left at the second traffic light.",
          zh: "一直往前走，在第二个红绿灯左转。",
          ru: "Идите прямо, потом поверните налево на втором светофоре.",
          es: "Siga recto y gire a la izquierda en el segundo semáforo.",
          fr: "Allez tout droit, puis tournez à gauche au deuxième feu.",
          de: "Gehen Sie geradeaus und biegen Sie an der zweiten Ampel links ab.",
          ja: "まっすぐ行って、二つ目の信号を左に曲がってください。",
          ko: "쭉 가다가 두 번째 신호등에서 왼쪽으로 가세요.",
        },
      },
      {
        role: "teacher",
        lines: {
          en: "How far is it if we walk?",
          zh: "走路的话大概有多远？",
          ru: "Если идти пешком, это далеко?",
          es: "¿Qué tan lejos está si vamos caminando?",
          fr: "C'est loin si on y va à pied ?",
          de: "Ist es weit, wenn wir zu Fuß gehen?",
          ja: "歩いたらどのくらいかかりますか？",
          ko: "걸어가면 얼마나 걸려요?",
        },
      },
      {
        role: "learner",
        lines: {
          en: "About ten minutes on foot — not too far.",
          zh: "走路大概十分钟，不算远。",
          ru: "Минут десять пешком — недалеко.",
          es: "Unos diez minutos caminando, no está lejos.",
          fr: "Environ dix minutes à pied — ce n'est pas loin.",
          de: "Etwa zehn Minuten zu Fuß — nicht weit.",
          ja: "歩いてだいたい十分くらいです。そんなに遠くないです。",
          ko: "걸어서 대략 십 분 정도예요. 그리 멀지 않아요.",
        },
      },
    ],
  },
  {
    scenarioId: "restaurant",
    turns: [
      {
        role: "teacher",
        lines: {
          en: "Hello, do you have a table for two?",
          zh: "你好，请问有两个人用的桌子吗？",
          ru: "Здравствуйте, у вас есть столик на двоих?",
          es: "Hola, ¿tienen mesa para dos?",
          fr: "Bonjour, avez-vous une table pour deux ?",
          de: "Hallo, haben Sie einen Tisch für zwei?",
          ja: "こんにちは、二人用の席はありますか？",
          ko: "안녕하세요, 두 명 자리 있나요?",
        },
      },
      {
        role: "learner",
        lines: {
          en: "Yes, please follow me — here is your table.",
          zh: "有的，请跟我来，这是您的桌子。",
          ru: "Да, пройдите за мной — вот ваш столик.",
          es: "Sí, síganme — aquí está su mesa.",
          fr: "Oui, suivez-moi — voici votre table.",
          de: "Ja, bitte folgen Sie mir — hier ist Ihr Tisch.",
          ja: "はい、こちらへどうぞ。こちらがお席です。",
          ko: "네, 이쪽으로 오세요. 여기 자리예요.",
        },
      },
      {
        role: "teacher",
        lines: {
          en: "Could we see the menu, please?",
          zh: "请问可以看一下菜单吗？",
          ru: "Можно посмотреть меню, пожалуйста?",
          es: "¿Podemos ver el menú, por favor?",
          fr: "Pourrait-on voir la carte, s'il vous plaît ?",
          de: "Könnten wir bitte die Speisekarte sehen?",
          ja: "メニューを見せていただけますか？",
          ko: "메뉴 좀 볼 수 있을까요?",
        },
      },
      {
        role: "learner",
        lines: {
          en: "Of course — here you are. I'll come back to take your order.",
          zh: "当然，给您。我等一下过来帮您点餐。",
          ru: "Конечно, вот меню. Я вернусь принять заказ.",
          es: "Claro, aquí tiene. Vuelvo para tomar su pedido.",
          fr: "Bien sûr — voici. Je reviens pour prendre votre commande.",
          de: "Natürlich — bitte schön. Ich komme gleich zur Bestellung zurück.",
          ja: "はい、どうぞ。後で注文を伺います。",
          ko: "네, 여기요. 잠시 후에 주문 받으러 올게요.",
        },
      },
    ],
  },
  {
    scenarioId: "airport",
    turns: [
      {
        role: "teacher",
        lines: {
          en: "Where is the check-in counter for this airline?",
          zh: "请问这家航空公司的值机柜台在哪里？",
          ru: "Где стойка регистрации этой авиакомпании?",
          es: "¿Dónde está el mostrador de facturación de esta aerolínea?",
          fr: "Où est le comptoir d'enregistrement de cette compagnie ?",
          de: "Wo ist der Check-in-Schalter dieser Airline?",
          ja: "この航空会社のチェックインカウンターはどこですか？",
          ko: "이 항공사 체크인 카운터가 어디예요?",
        },
      },
      {
        role: "learner",
        lines: {
          en: "Go to terminal B — it's on the left after security.",
          zh: "请去二号航站楼，安检后往左走。",
          ru: "Идите в терминал B — слева после досмотра.",
          es: "Vaya a la terminal B — a la izquierda después del control.",
          fr: "Allez au terminal B — à gauche après la sécurité.",
          de: "Gehen Sie zu Terminal B — links nach der Sicherheitskontrolle.",
          ja: "Bターミナルへ行ってください。保安検査の後、左です。",
          ko: "B 터미널로 가세요. 보안 검색 후 왼쪽이에요.",
        },
      },
      {
        role: "teacher",
        lines: {
          en: "Is my gate far from here?",
          zh: "登机口离这里远吗？",
          ru: "Мой выход далеко отсюда?",
          es: "¿Mi puerta de embarque está lejos de aquí?",
          fr: "Ma porte d'embarquement est loin d'ici ?",
          de: "Ist mein Gate weit von hier?",
          ja: "搭乗口はここから遠いですか？",
          ko: "탑승구가 여기서 멀어요?",
        },
      },
      {
        role: "learner",
        lines: {
          en: "No, it's about a five-minute walk — gate 24.",
          zh: "不远，走路大概五分钟，24号登机口。",
          ru: "Нет, минут пять пешком — выход 24.",
          es: "No, son unos cinco minutos caminando — puerta 24.",
          fr: "Non, environ cinq minutes à pied — porte 24.",
          de: "Nein, etwa fünf Minuten zu Fuß — Gate 24.",
          ja: "いいえ、歩いて五分くらいです。24番ゲートです。",
          ko: "아니요, 걸어서 오 분 정도예요. 24번 게이트요.",
        },
      },
    ],
  },
  {
    scenarioId: "shopping",
    turns: [
      {
        role: "teacher",
        lines: {
          en: "Excuse me, how much does this shirt cost?",
          zh: "请问这件衬衫多少钱？",
          ru: "Извините, сколько стоит эта рубашка?",
          es: "Disculpe, ¿cuánto cuesta esta camisa?",
          fr: "Excusez-moi, combien coûte cette chemise ?",
          de: "Entschuldigung, wie viel kostet dieses Hemd?",
          ja: "すみません、このシャツはいくらですか？",
          ko: "실례합니다, 이 셔츠 얼마예요?",
        },
      },
      {
        role: "learner",
        lines: {
          en: "It's forty-five dollars — we have a smaller size too.",
          zh: "四十五美元，我们还有小一号的。",
          ru: "Сорок пять долларов — есть размер поменьше.",
          es: "Son cuarenta y cinco dólares — también hay una talla más pequeña.",
          fr: "Quarante-cinq dollars — nous avons aussi une taille plus petite.",
          de: "Fünfundvierzig Dollar — wir haben auch eine kleinere Größe.",
          ja: "四十五ドルです。もう少し小さいサイズもあります。",
          ko: "사십오 달러예요. 더 작은 사이즈도 있어요.",
        },
      },
      {
        role: "teacher",
        lines: {
          en: "Can I try it on?",
          zh: "我可以试穿一下吗？",
          ru: "Можно примерить?",
          es: "¿Puedo probármela?",
          fr: "Je peux l'essayer ?",
          de: "Kann ich es anprobieren?",
          ja: "試着できますか？",
          ko: "입어 봐도 될까요?",
        },
      },
      {
        role: "learner",
        lines: {
          en: "Sure — the fitting rooms are at the back on the right.",
          zh: "可以的，试衣间在后面右手边。",
          ru: "Конечно — примерочные сзади справа.",
          es: "Claro — los probadores están al fondo a la derecha.",
          fr: "Bien sûr — les cabines sont au fond à droite.",
          de: "Klar — die Umkleiden sind hinten rechts.",
          ja: "はい、試着室は奥の右側です。",
          ko: "네, 탈의실은 뒤쪽 오른쪽이에요.",
        },
      },
    ],
  },
  {
    scenarioId: "taxi",
    turns: [
      {
        role: "teacher",
        lines: {
          en: "Could you take us to the train station, please?",
          zh: "请送我们去火车站，好吗？",
          ru: "Отвезите нас на вокзал, пожалуйста?",
          es: "¿Podría llevarnos a la estación de tren, por favor?",
          fr: "Pourriez-vous nous conduire à la gare, s'il vous plaît ?",
          de: "Könnten Sie uns bitte zum Bahnhof fahren?",
          ja: "駅まで連れて行っていただけますか？",
          ko: "기차역까지 데려다 주시겠어요?",
        },
      },
      {
        role: "learner",
        lines: {
          en: "Sure — get in. It should take about twenty minutes.",
          zh: "好的，请上车。大概二十分钟。",
          ru: "Конечно, садитесь. Примерно двадцать минут.",
          es: "Claro, suban. Debería tardar unos veinte minutos.",
          fr: "D'accord, montez. Environ vingt minutes.",
          de: "Klar, steigen Sie ein. Etwa zwanzig Minuten.",
          ja: "はい、どうぞ。だいたい二十分くらいです。",
          ko: "네, 타세요. 이십 분 정도 걸릴 거예요.",
        },
      },
      {
        role: "teacher",
        lines: {
          en: "How much will it cost approximately?",
          zh: "大概要多少钱？",
          ru: "Примерно сколько это будет стоить?",
          es: "¿Cuánto costará aproximadamente?",
          fr: "Combien ça coûtera environ ?",
          de: "Wie viel wird es ungefähr kosten?",
          ja: "だいたいいくらくらいですか？",
          ko: "대략 얼마 정도예요?",
        },
      },
      {
        role: "learner",
        lines: {
          en: "Around thirty — depends on traffic.",
          zh: "大概三十块，要看路况。",
          ru: "Около тридцати — зависит от пробок.",
          es: "Unos treinta — depende del tráfico.",
          fr: "Environ trente — ça dépend de la circulation.",
          de: "Etwa dreißig — kommt auf den Verkehr an.",
          ja: "三十くらいです。渋滞次第です。",
          ko: "삼십 정도예요. 교통 상황에 따라 달라요.",
        },
      },
    ],
  },
  {
    scenarioId: "hotel",
    turns: [
      {
        role: "teacher",
        lines: {
          en: "Hi, I have a reservation under the name Smith.",
          zh: "你好，我预订了房间，姓史密斯。",
          ru: "Здравствуйте, у меня бронь на имя Смит.",
          es: "Hola, tengo una reserva a nombre de Smith.",
          fr: "Bonjour, j'ai une réservation au nom de Smith.",
          de: "Hallo, ich habe eine Reservierung auf den Namen Smith.",
          ja: "こんにちは、スミスで予約しています。",
          ko: "안녕하세요, 스미스로 예약했어요.",
        },
      },
      {
        role: "learner",
        lines: {
          en: "Welcome — yes, I found your booking. One moment, please.",
          zh: "欢迎，找到了您的预订，请稍等。",
          ru: "Добро пожаловать — да, нашёл ваше бронирование. Одну минуту.",
          es: "Bienvenido — sí, encontré su reserva. Un momento, por favor.",
          fr: "Bienvenue — oui, j'ai trouvé votre réservation. Un instant.",
          de: "Willkommen — ja, ich habe Ihre Buchung. Einen Moment bitte.",
          ja: "いらっしゃいませ。予約が見つかりました。少々お待ちください。",
          ko: "환영합니다. 예약 확인됐어요. 잠시만 기다려 주세요.",
        },
      },
      {
        role: "teacher",
        lines: {
          en: "What time is breakfast tomorrow?",
          zh: "明天早餐几点开始？",
          ru: "Вo сколько завтра завтрак?",
          es: "¿A qué hora es el desayuno mañana?",
          fr: "À quelle heure est le petit-déjeuner demain ?",
          de: "Wann gibt es morgen Frühstück?",
          ja: "明日の朝食は何時からですか？",
          ko: "내일 아침 식사는 몇 시예요?",
        },
      },
      {
        role: "learner",
        lines: {
          en: "From seven to ten in the restaurant on the first floor.",
          zh: "一楼餐厅，早上七点到十点。",
          ru: "С семи до десяти в ресторане на первом этаже.",
          es: "De siete a diez en el restaurante del primer piso.",
          fr: "De sept à dix heures au restaurant au rez-de-chaussée.",
          de: "Von sieben bis zehn im Restaurant im Erdgeschoss.",
          ja: "一階のレストランで七時から十時までです。",
          ko: "일 층 레스토랑에서 일곱 시부터 열 시까지예요.",
        },
      },
    ],
  },
  {
    scenarioId: "grocery",
    turns: [
      {
        role: "teacher",
        lines: {
          en: "Excuse me, where can I find the fresh bread?",
          zh: "打扰一下，新鲜面包在哪里？",
          ru: "Извините, где найти свежий хлеб?",
          es: "Disculpe, ¿dónde puedo encontrar el pan fresco?",
          fr: "Excusez-moi, où puis-je trouver le pain frais ?",
          de: "Entschuldigung, wo finde ich frisches Brot?",
          ja: "すみません、新鮮なパンはどこにありますか？",
          ko: "실례합니다, 신선한 빵은 어디에 있나요?",
        },
      },
      {
        role: "learner",
        lines: {
          en: "Aisle three — on the left, next to the bakery section.",
          zh: "三号货架，左边，面包区旁边。",
          ru: "Третий ряд — слева, рядом с выпечкой.",
          es: "Pasillo tres — a la izquierda, junto a la panadería.",
          fr: "Allée trois — à gauche, près de la boulangerie.",
          de: "Gang drei — links, neben der Backwarenabteilung.",
          ja: "三番の通路です。左側、パン売り場の隣です。",
          ko: "삼 번 통로예요. 왼쪽, 빵 코너 옆이에요.",
        },
      },
      {
        role: "teacher",
        lines: {
          en: "Do you have any organic vegetables today?",
          zh: "今天有有机蔬菜吗？",
          ru: "У вас сегодня есть органические овощи?",
          es: "¿Tienen verduras orgánicas hoy?",
          fr: "Avez-vous des légumes bio aujourd'hui ?",
          de: "Haben Sie heute Bio-Gemüse?",
          ja: "今日はオーガニック野菜はありますか？",
          ko: "오늘 유기농 채소 있나요?",
        },
      },
      {
        role: "learner",
        lines: {
          en: "Yes — they're up front by the entrance.",
          zh: "有的，就在门口前面。",
          ru: "Да — они впереди, у входа.",
          es: "Sí — están al frente, junto a la entrada.",
          fr: "Oui — ils sont devant, près de l'entrée.",
          de: "Ja — vorne bei dem Eingang.",
          ja: "はい、入口の前にあります。",
          ko: "네, 입구 앞쪽에 있어요.",
        },
      },
    ],
  },
  {
    scenarioId: "library",
    turns: [
      {
        role: "teacher",
        lines: {
          en: "Hi, I'm looking for books on learning languages.",
          zh: "你好，我想找语言学习的书。",
          ru: "Здравствуйте, я ищу книги по изучению языков.",
          es: "Hola, busco libros para aprender idiomas.",
          fr: "Bonjour, je cherche des livres pour apprendre les langues.",
          de: "Hallo, ich suche Bücher zum Sprachenlernen.",
          ja: "こんにちは、語学の本を探しています。",
          ko: "안녕하세요, 언어 공부 책을 찾고 있어요.",
        },
      },
      {
        role: "learner",
        lines: {
          en: "Those are on the second floor — shelf B12.",
          zh: "在二楼，十二号书架。",
          ru: "Они на втором этаже — полка B12.",
          es: "Están en el segundo piso — estante B12.",
          fr: "Ils sont au deuxième étage — étagère B12.",
          de: "Die sind im zweiten Stock — Regal B12.",
          ja: "二階のB12の棚にあります。",
          ko: "이 층 B12 서가에 있어요.",
        },
      },
      {
        role: "teacher",
        lines: {
          en: "Can I borrow this with my library card?",
          zh: "我可以用借书证借这本吗？",
          ru: "Могу я взять это по читательскому билету?",
          es: "¿Puedo pedir esto prestado con mi tarjeta de la biblioteca?",
          fr: "Puis-je emprunter ceci avec ma carte de bibliothèque ?",
          de: "Kann ich das mit meiner Bibliothekskarte ausleihen?",
          ja: "図書館カードで借りられますか？",
          ko: "도서관 카드로 빌릴 수 있나요?",
        },
      },
      {
        role: "learner",
        lines: {
          en: "Yes — up to ten books for three weeks.",
          zh: "可以，最多借十本，三周还。",
          ru: "Да — до десяти книг на три недели.",
          es: "Sí — hasta diez libros por tres semanas.",
          fr: "Oui — jusqu'à dix livres pour trois semaines.",
          de: "Ja — bis zu zehn Bücher für drei Wochen.",
          ja: "はい、十冊まで三週間借りられます。",
          ko: "네, 최대 열 권까지 삼 주간 빌릴 수 있어요.",
        },
      },
    ],
  },
  {
    scenarioId: "conversation",
    turns: [
      {
        role: "teacher",
        lines: {
          en: "What's your favorite kind of cuisine?",
          zh: "你最喜欢吃什么菜？",
          ru: "Какая кухня тебе больше всего нравится?",
          es: "¿Cuál es tu tipo de comida favorita?",
          fr: "Quelle est ta cuisine préférée ?",
          de: "Was ist deine Lieblingsküche?",
          ja: "好きな料理のジャンルは何ですか？",
          ko: "가장 좋아하는 음식 종류가 뭐예요?",
        },
      },
      {
        role: "learner",
        lines: {
          en: "I love Italian food — especially fresh pasta.",
          zh: "我喜欢意大利菜，尤其是新鲜意面。",
          ru: "Обожаю итальянскую кухню — особенно свежую пасту.",
          es: "Me encanta la comida italiana — sobre todo la pasta fresca.",
          fr: "J'adore la cuisine italienne — surtout les pâtes fraîches.",
          de: "Ich liebe italienisches Essen — besonders frische Pasta.",
          ja: "イタリア料理が好きです。特に生パスタが好きです。",
          ko: "이탈리아 음식 좋아해요. 특히 생 파스타요.",
        },
      },
      {
        role: "teacher",
        lines: {
          en: "I don't really like spicy food. How about you?",
          zh: "我不太喜欢辣的食物，你呢？",
          ru: "Я не очень люблю острую еду. А ты?",
          es: "No me gusta mucho la comida picante. ¿Y a ti?",
          fr: "Je n'aime pas trop la nourriture épicée. Et toi ?",
          de: "Ich mag scharfes Essen nicht so. Und du?",
          ja: "辛い料理はあまり好きじゃないんです。あなたは？",
          ko: "저는 매운 음식을 별로 안 좋아해요. 당신은요?",
        },
      },
      {
        role: "learner",
        lines: {
          en: "Same — I prefer mild flavors, but a little heat is okay.",
          zh: "我也是，比较喜欢清淡的，一点点辣还可以。",
          ru: "Тоже — предпочитаю мягкий вкус, но немного остроты нормально.",
          es: "Igual — prefiero sabores suaves, pero un poco de picante está bien.",
          fr: "Pareil — je préfère les saveurs douces, mais un peu de piquant ça va.",
          de: "Gleich — ich mag milde Geschmäcker, aber ein bisschen Schärfe geht.",
          ja: "同じです。あっさりした味が好きですが、少し辛いのは大丈夫です。",
          ko: "저도요. 담백한 맛을 좋아하지만, 조금 매운 건 괜찮아요.",
        },
      },
    ],
  },
];

/**
 * Punctuation/whitespace-insensitive key. Chinese lines also normalize to
 * simplified so traditional lesson text matches the simplified script data.
 */
function scriptedPhraseKey(phrase: string): string {
  const hanOnly = [...phrase].filter((ch) => /\p{Script=Han}/u.test(ch)).join("");
  if (hanOnly) return convertHanzi(hanOnly, "simplified");
  return phrase
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

let scriptedTurnIndex: Map<string, StaticTurn> | null = null;

function buildScriptedTurnIndex(): Map<string, StaticTurn> {
  const index = new Map<string, StaticTurn>();
  const allTurns = [
    ...STATIC_CONVERSATIONS.flatMap((c) => c.turns),
    ...UNIVERSAL_CLOSING_TURNS,
  ];
  for (const turn of allTurns) {
    for (const line of Object.values(turn.lines)) {
      if (!line) continue;
      const key = scriptedPhraseKey(line);
      if (key && !index.has(key)) index.set(key, turn);
    }
  }
  return index;
}

/**
 * Whole-phrase translation for phrases that come from the static scripts.
 * Works for any script language (both Chinese variants included). Returns
 * undefined for unknown phrases or when the target line is the phrase itself.
 */
export function staticTranslationForPhrase(
  phrase: string,
  targetLang = "en",
): string | undefined {
  const key = scriptedPhraseKey(phrase);
  if (!key) return undefined;
  scriptedTurnIndex ??= buildScriptedTurnIndex();
  const turn = scriptedTurnIndex.get(key);
  if (!turn) return undefined;
  const line = lineForLang(turn, targetLang).trim();
  if (!line) return undefined;
  // A "translation" identical to the phrase (same-language couple) is useless.
  if (scriptedPhraseKey(line) === key) return undefined;
  return line;
}

function lineForLang(turn: StaticTurn, lang: string): string {
  const code = normalizeLangCode(lang);
  return (
    turn.lines[code] ??
    turn.lines[code.slice(0, 2)] ??
    turn.lines.en ??
    ""
  );
}

export function pickStaticConversation(
  scenarioId: string,
  targetLang: string,
  hintLang: string,
  chineseVariant?: ChineseVariant,
): ConversationTurnInput[] {
  const conv =
    STATIC_CONVERSATIONS.find((c) => c.scenarioId === scenarioId) ??
    STATIC_CONVERSATIONS[0];
  const variant = chineseVariant ?? "simplified";
  const sameLang =
    normalizeLangCode(targetLang) === normalizeLangCode(hintLang);

  const alternating = turnsForConversation(conv).map((turn) => {
    const rawCue = lineForLang(turn, targetLang);
    const rawHint = lineForLang(turn, hintLang);
    return {
      role: turn.role,
      cue: applyHanziForLang(rawCue, targetLang, variant),
      hint:
        sameLang || !rawHint
          ? ""
          : applyHanziForLang(rawHint, hintLang, variant),
    };
  });

  return toConversationTurnInputs(senderPromptsFromTurns(alternating));
}

export function pickStaticConversationForScenario(
  scenarioId: string,
  targetLang: string,
  hintLang: string,
  chineseVariant?: ChineseVariant,
): ConversationTurnInput[] {
  return pickStaticConversation(
    scenarioId,
    targetLang,
    hintLang,
    chineseVariant,
  );
}
