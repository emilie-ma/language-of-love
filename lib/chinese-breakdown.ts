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
  { simplified: "在家休息", traditional: "在家休息", pinyin: "zài jiā xiū xi", gloss: "resting at home" },
  { simplified: "在家", traditional: "在家", pinyin: "zài jiā", gloss: "at home" },
  { simplified: "休息", traditional: "休息", pinyin: "xiū xi", gloss: "rest / relax" },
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
  { simplified: "不客气", traditional: "不客氣", pinyin: "bù kè qì", gloss: "you're welcome" },
  { simplified: "不用谢", traditional: "不用謝", pinyin: "bù yòng xiè", gloss: "no need to thank" },
  { simplified: "没问题", traditional: "沒問題", pinyin: "méi wèn tí", gloss: "no problem" },
  { simplified: "客气", traditional: "客氣", pinyin: "kè qi", gloss: "polite / formal" },
  { simplified: "好的", traditional: "好的", pinyin: "hǎo de", gloss: "okay / alright" },
  { simplified: "是的", traditional: "是的", pinyin: "shì de", gloss: "yes / that's right" },
  { simplified: "好啊", traditional: "好啊", pinyin: "hǎo a", gloss: "great / sure" },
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
  { simplified: "帮到", traditional: "幫到", pinyin: "bāng dào", gloss: "manage to help" },
  { simplified: "帮", traditional: "幫", pinyin: "bāng", gloss: "help" },
  { simplified: "记得", traditional: "記得", pinyin: "jì de", gloss: "remember" },
  { simplified: "忘记", traditional: "忘記", pinyin: "wàng jì", gloss: "forget" },
  // Common single-character words that appear standalone
  { simplified: "不", traditional: "不", pinyin: "bù", gloss: "not / no" },
  { simplified: "没", traditional: "沒", pinyin: "méi", gloss: "not have / haven't" },
  { simplified: "好", traditional: "好", pinyin: "hǎo", gloss: "good / well" },
  { simplified: "行", traditional: "行", pinyin: "xíng", gloss: "okay / alright" },
  { simplified: "能", traditional: "能", pinyin: "néng", gloss: "can / able" },
  { simplified: "到", traditional: "到", pinyin: "dào", gloss: "arrive / reach" },
  { simplified: "了", traditional: "了", pinyin: "le", gloss: "(completed action)" },
  { simplified: "的", traditional: "的", pinyin: "de", gloss: "(possessive)" },
  { simplified: "在", traditional: "在", pinyin: "zài", gloss: "at / in" },
  { simplified: "和", traditional: "和", pinyin: "hé", gloss: "and / with" },
  { simplified: "他", traditional: "他", pinyin: "tā", gloss: "he / him" },
  { simplified: "她", traditional: "她", pinyin: "tā", gloss: "she / her" },
  { simplified: "我", traditional: "我", pinyin: "wǒ", gloss: "I / me" },
  { simplified: "你", traditional: "你", pinyin: "nǐ", gloss: "you" },
  { simplified: "们", traditional: "們", pinyin: "men", gloss: "(plural)" },
  { simplified: "吗", traditional: "嗎", pinyin: "ma", gloss: "(question)" },
  { simplified: "呢", traditional: "呢", pinyin: "ne", gloss: "(particle)" },
  { simplified: "吧", traditional: "吧", pinyin: "ba", gloss: "(suggestion)" },
  { simplified: "啊", traditional: "啊", pinyin: "a", gloss: "(emphasis)" },
  { simplified: "哦", traditional: "哦", pinyin: "ō", gloss: "(acknowledgement)" },
  // Common conversational phrases
  { simplified: "回头聊", traditional: "回頭聊", pinyin: "huí tóu liáo", gloss: "talk later" },
  { simplified: "回头见", traditional: "回頭見", pinyin: "huí tóu jiàn", gloss: "see you later" },
  { simplified: "待会儿", traditional: "待會兒", pinyin: "dāi huìr", gloss: "in a little while" },
  { simplified: "没事", traditional: "沒事", pinyin: "méi shì", gloss: "it's nothing / never mind" },
  { simplified: "小心", traditional: "小心", pinyin: "xiǎo xīn", gloss: "be careful" },
  { simplified: "加油", traditional: "加油", pinyin: "jiā yóu", gloss: "keep it up / go!" },
  { simplified: "随便", traditional: "隨便", pinyin: "suí biàn", gloss: "whatever / up to you" },
  { simplified: "没错", traditional: "沒錯", pinyin: "méi cuò", gloss: "that's right / correct" },
  { simplified: "明白", traditional: "明白", pinyin: "míng bái", gloss: "understand" },
  { simplified: "不知道", traditional: "不知道", pinyin: "bù zhī dào", gloss: "don't know" },
  { simplified: "怎么了", traditional: "怎麼了", pinyin: "zěn me le", gloss: "what happened?" },
  { simplified: "没什么", traditional: "沒什麼", pinyin: "méi shén me", gloss: "nothing much" },
  { simplified: "真的吗", traditional: "真的嗎", pinyin: "zhēn de ma", gloss: "really?" },
  { simplified: "哦", traditional: "哦", pinyin: "ō", gloss: "(acknowledgement)" },
  { simplified: "啊", traditional: "啊", pinyin: "a", gloss: "(emphasis particle)" },
  { simplified: "哈哈", traditional: "哈哈", pinyin: "hā hā", gloss: "haha" },
  // Greetings & small talk
  { simplified: "早上好", traditional: "早上好", pinyin: "zǎo shang hǎo", gloss: "good morning" },
  { simplified: "待会见", traditional: "待會見", pinyin: "dāi huì jiàn", gloss: "see you in a bit" },
  { simplified: "再见", traditional: "再見", pinyin: "zài jiàn", gloss: "goodbye" },
  { simplified: "你好吗", traditional: "你好嗎", pinyin: "nǐ hǎo ma", gloss: "how are you?" },
  { simplified: "好吗", traditional: "好嗎", pinyin: "hǎo ma", gloss: "okay?" },
  { simplified: "祝", traditional: "祝", pinyin: "zhù", gloss: "wish (you)" },
  { simplified: "愉快", traditional: "愉快", pinyin: "yú kuài", gloss: "pleasant / happy" },
  { simplified: "最近", traditional: "最近", pinyin: "zuì jìn", gloss: "lately" },
  { simplified: "听起来", traditional: "聽起來", pinyin: "tīng qǐ lái", gloss: "sounds" },
  { simplified: "不错", traditional: "不錯", pinyin: "bú cuò", gloss: "nice / not bad" },
  { simplified: "晚饭", traditional: "晚飯", pinyin: "wǎn fàn", gloss: "dinner" },
  { simplified: "饿", traditional: "餓", pinyin: "è", gloss: "hungry" },
  { simplified: "水", traditional: "水", pinyin: "shuǐ", gloss: "water" },
  // Getting around — taxi, directions, airport
  { simplified: "送", traditional: "送", pinyin: "sòng", gloss: "take / drive (someone)" },
  { simplified: "火车站", traditional: "火車站", pinyin: "huǒ chē zhàn", gloss: "train station" },
  { simplified: "上车", traditional: "上車", pinyin: "shàng chē", gloss: "get in (the car)" },
  { simplified: "大概", traditional: "大概", pinyin: "dà gài", gloss: "about / roughly" },
  { simplified: "分钟", traditional: "分鐘", pinyin: "fēn zhōng", gloss: "minute(s)" },
  { simplified: "块", traditional: "塊", pinyin: "kuài", gloss: "(yuan / bucks)" },
  { simplified: "路况", traditional: "路況", pinyin: "lù kuàng", gloss: "traffic (conditions)" },
  { simplified: "要看", traditional: "要看", pinyin: "yào kàn", gloss: "depends on" },
  { simplified: "多少钱", traditional: "多少錢", pinyin: "duō shao qián", gloss: "how much (money)" },
  { simplified: "多少", traditional: "多少", pinyin: "duō shao", gloss: "how much / how many" },
  { simplified: "钱", traditional: "錢", pinyin: "qián", gloss: "money" },
  { simplified: "打扰一下", traditional: "打擾一下", pinyin: "dǎ rǎo yí xià", gloss: "excuse me" },
  { simplified: "从", traditional: "從", pinyin: "cóng", gloss: "from" },
  { simplified: "这里", traditional: "這裡", pinyin: "zhè lǐ", gloss: "here" },
  { simplified: "酒店", traditional: "酒店", pinyin: "jiǔ diàn", gloss: "hotel" },
  { simplified: "怎么走", traditional: "怎麼走", pinyin: "zěn me zǒu", gloss: "how do I get (there)" },
  { simplified: "一直", traditional: "一直", pinyin: "yì zhí", gloss: "straight / keep going" },
  { simplified: "往前走", traditional: "往前走", pinyin: "wǎng qián zǒu", gloss: "go straight ahead" },
  { simplified: "第二", traditional: "第二", pinyin: "dì èr", gloss: "second" },
  { simplified: "个", traditional: "個", pinyin: "gè", gloss: "(measure word)" },
  { simplified: "红绿灯", traditional: "紅綠燈", pinyin: "hóng lǜ dēng", gloss: "traffic light" },
  { simplified: "左转", traditional: "左轉", pinyin: "zuǒ zhuǎn", gloss: "turn left" },
  { simplified: "走路", traditional: "走路", pinyin: "zǒu lù", gloss: "on foot / walking" },
  { simplified: "的话", traditional: "的話", pinyin: "de huà", gloss: "if / in that case" },
  { simplified: "有多远", traditional: "有多遠", pinyin: "yǒu duō yuǎn", gloss: "how far is it" },
  { simplified: "多远", traditional: "多遠", pinyin: "duō yuǎn", gloss: "how far" },
  { simplified: "不算", traditional: "不算", pinyin: "bú suàn", gloss: "not that / not really" },
  { simplified: "远", traditional: "遠", pinyin: "yuǎn", gloss: "far" },
  { simplified: "登机口", traditional: "登機口", pinyin: "dēng jī kǒu", gloss: "boarding gate" },
  { simplified: "离", traditional: "離", pinyin: "lí", gloss: "away from" },
  { simplified: "安检", traditional: "安檢", pinyin: "ān jiǎn", gloss: "security check" },
  { simplified: "后", traditional: "後", pinyin: "hòu", gloss: "after" },
  { simplified: "往", traditional: "往", pinyin: "wǎng", gloss: "toward" },
  { simplified: "左", traditional: "左", pinyin: "zuǒ", gloss: "left" },
  { simplified: "右", traditional: "右", pinyin: "yòu", gloss: "right" },
  { simplified: "走", traditional: "走", pinyin: "zǒu", gloss: "walk / go" },
  { simplified: "号", traditional: "號", pinyin: "hào", gloss: "number" },
  { simplified: "航空公司", traditional: "航空公司", pinyin: "háng kōng gōng sī", gloss: "airline" },
  { simplified: "值机柜台", traditional: "值機櫃檯", pinyin: "zhí jī guì tái", gloss: "check-in counter" },
  { simplified: "航站楼", traditional: "航站樓", pinyin: "háng zhàn lóu", gloss: "terminal" },
  { simplified: "这家", traditional: "這家", pinyin: "zhè jiā", gloss: "this (one)" },
  { simplified: "哪里", traditional: "哪裡", pinyin: "nǎ lǐ", gloss: "where" },
  // Numbers
  { simplified: "四十五", traditional: "四十五", pinyin: "sì shí wǔ", gloss: "forty-five" },
  { simplified: "十二", traditional: "十二", pinyin: "shí èr", gloss: "twelve" },
  { simplified: "二十", traditional: "二十", pinyin: "èr shí", gloss: "twenty" },
  { simplified: "三十", traditional: "三十", pinyin: "sān shí", gloss: "thirty" },
  { simplified: "一", traditional: "一", pinyin: "yī", gloss: "one" },
  { simplified: "二", traditional: "二", pinyin: "èr", gloss: "two" },
  { simplified: "三", traditional: "三", pinyin: "sān", gloss: "three" },
  { simplified: "五", traditional: "五", pinyin: "wǔ", gloss: "five" },
  { simplified: "七", traditional: "七", pinyin: "qī", gloss: "seven" },
  { simplified: "十", traditional: "十", pinyin: "shí", gloss: "ten" },
  // Restaurant / hotel / shopping
  { simplified: "有的", traditional: "有的", pinyin: "yǒu de", gloss: "yes, we do" },
  { simplified: "这是", traditional: "這是", pinyin: "zhè shì", gloss: "this is" },
  { simplified: "这", traditional: "這", pinyin: "zhè", gloss: "this" },
  { simplified: "您", traditional: "您", pinyin: "nín", gloss: "you (polite)" },
  { simplified: "一下", traditional: "一下", pinyin: "yí xià", gloss: "(for a moment)" },
  { simplified: "菜单", traditional: "菜單", pinyin: "cài dān", gloss: "menu" },
  { simplified: "过来", traditional: "過來", pinyin: "guò lái", gloss: "come over" },
  { simplified: "点餐", traditional: "點餐", pinyin: "diǎn cān", gloss: "take your order" },
  { simplified: "预订", traditional: "預訂", pinyin: "yù dìng", gloss: "reservation / booked" },
  { simplified: "房间", traditional: "房間", pinyin: "fáng jiān", gloss: "room" },
  { simplified: "姓", traditional: "姓", pinyin: "xìng", gloss: "surname is" },
  { simplified: "史密斯", traditional: "史密斯", pinyin: "shǐ mì sī", gloss: "Smith" },
  { simplified: "欢迎", traditional: "歡迎", pinyin: "huān yíng", gloss: "welcome" },
  { simplified: "找到", traditional: "找到", pinyin: "zhǎo dào", gloss: "found" },
  { simplified: "稍等", traditional: "稍等", pinyin: "shāo děng", gloss: "wait a moment" },
  { simplified: "早餐", traditional: "早餐", pinyin: "zǎo cān", gloss: "breakfast" },
  { simplified: "几点", traditional: "幾點", pinyin: "jǐ diǎn", gloss: "what time" },
  { simplified: "开始", traditional: "開始", pinyin: "kāi shǐ", gloss: "start" },
  { simplified: "一楼", traditional: "一樓", pinyin: "yī lóu", gloss: "first floor" },
  { simplified: "二楼", traditional: "二樓", pinyin: "èr lóu", gloss: "second floor" },
  { simplified: "楼", traditional: "樓", pinyin: "lóu", gloss: "floor" },
  { simplified: "餐厅", traditional: "餐廳", pinyin: "cān tīng", gloss: "restaurant" },
  { simplified: "早上", traditional: "早上", pinyin: "zǎo shang", gloss: "morning" },
  { simplified: "点", traditional: "點", pinyin: "diǎn", gloss: "o'clock" },
  { simplified: "件", traditional: "件", pinyin: "jiàn", gloss: "(measure for clothing)" },
  { simplified: "衬衫", traditional: "襯衫", pinyin: "chèn shān", gloss: "shirt" },
  { simplified: "美元", traditional: "美元", pinyin: "měi yuán", gloss: "dollars" },
  { simplified: "还有", traditional: "還有", pinyin: "hái yǒu", gloss: "also have" },
  { simplified: "小一号", traditional: "小一號", pinyin: "xiǎo yī hào", gloss: "one size smaller" },
  { simplified: "小", traditional: "小", pinyin: "xiǎo", gloss: "small" },
  { simplified: "试穿", traditional: "試穿", pinyin: "shì chuān", gloss: "try (it) on" },
  { simplified: "试衣间", traditional: "試衣間", pinyin: "shì yī jiān", gloss: "fitting room" },
  { simplified: "后面", traditional: "後面", pinyin: "hòu miàn", gloss: "at the back" },
  { simplified: "右手边", traditional: "右手邊", pinyin: "yòu shǒu biān", gloss: "on the right-hand side" },
  // Grocery / library
  { simplified: "新鲜", traditional: "新鮮", pinyin: "xīn xiān", gloss: "fresh" },
  { simplified: "面包", traditional: "麵包", pinyin: "miàn bāo", gloss: "bread" },
  { simplified: "货架", traditional: "貨架", pinyin: "huò jià", gloss: "shelf / rack" },
  { simplified: "左边", traditional: "左邊", pinyin: "zuǒ biān", gloss: "left side" },
  { simplified: "右边", traditional: "右邊", pinyin: "yòu biān", gloss: "right side" },
  { simplified: "区", traditional: "區", pinyin: "qū", gloss: "section / area" },
  { simplified: "旁边", traditional: "旁邊", pinyin: "páng biān", gloss: "next to" },
  { simplified: "有机", traditional: "有機", pinyin: "yǒu jī", gloss: "organic" },
  { simplified: "蔬菜", traditional: "蔬菜", pinyin: "shū cài", gloss: "vegetables" },
  { simplified: "门口", traditional: "門口", pinyin: "mén kǒu", gloss: "entrance" },
  { simplified: "前面", traditional: "前面", pinyin: "qián miàn", gloss: "at the front" },
  { simplified: "找", traditional: "找", pinyin: "zhǎo", gloss: "look for" },
  { simplified: "语言", traditional: "語言", pinyin: "yǔ yán", gloss: "language" },
  { simplified: "书架", traditional: "書架", pinyin: "shū jià", gloss: "bookshelf" },
  { simplified: "借书证", traditional: "借書證", pinyin: "jiè shū zhèng", gloss: "library card" },
  { simplified: "书", traditional: "書", pinyin: "shū", gloss: "book(s)" },
  { simplified: "借", traditional: "借", pinyin: "jiè", gloss: "borrow" },
  { simplified: "本", traditional: "本", pinyin: "běn", gloss: "(measure for books)" },
  { simplified: "最多", traditional: "最多", pinyin: "zuì duō", gloss: "at most" },
  { simplified: "周", traditional: "週", pinyin: "zhōu", gloss: "week(s)" },
  // Food & preferences
  { simplified: "意大利", traditional: "義大利", pinyin: "yì dà lì", gloss: "Italian" },
  { simplified: "意面", traditional: "意麵", pinyin: "yì miàn", gloss: "pasta" },
  { simplified: "菜", traditional: "菜", pinyin: "cài", gloss: "food / dish" },
  { simplified: "尤其", traditional: "尤其", pinyin: "yóu qí", gloss: "especially" },
  { simplified: "不太", traditional: "不太", pinyin: "bú tài", gloss: "not very" },
  { simplified: "辣", traditional: "辣", pinyin: "là", gloss: "spicy" },
  { simplified: "食物", traditional: "食物", pinyin: "shí wù", gloss: "food" },
  { simplified: "比较", traditional: "比較", pinyin: "bǐ jiào", gloss: "rather / prefer" },
  { simplified: "清淡", traditional: "清淡", pinyin: "qīng dàn", gloss: "mild / light" },
  { simplified: "一点点", traditional: "一點點", pinyin: "yì diǎn diǎn", gloss: "a little bit" },
  { simplified: "还可以", traditional: "還可以", pinyin: "hái kě yǐ", gloss: "is still fine" },
];

interface RuntimeDictEntry extends DictEntry {
  /** Traditional form produced by the same converter used for lesson text. */
  runtimeTraditional: string;
}

/**
 * Longest-first dictionary. Each entry also carries the traditional form the
 * app's own converter produces, so traditional lesson text always matches even
 * when a hand-written `traditional` field differs from OpenCC's output.
 */
const SORTED_DICT: RuntimeDictEntry[] = [...WORD_DICT]
  .map((entry) => ({
    ...entry,
    runtimeTraditional: convertHanzi(entry.simplified, "traditional"),
  }))
  .sort((a, b) => b.simplified.length - a.simplified.length);

function matchedPrefixLength(slice: string, entry: RuntimeDictEntry): number {
  if (slice.startsWith(entry.simplified)) return entry.simplified.length;
  if (slice.startsWith(entry.traditional)) return entry.traditional.length;
  if (slice.startsWith(entry.runtimeTraditional)) {
    return entry.runtimeTraditional.length;
  }
  return 0;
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
    const slice = normalized.slice(pos);
    let matchedLen = 0;
    let matched: RuntimeDictEntry | null = null;
    for (const entry of SORTED_DICT) {
      const len = matchedPrefixLength(slice, entry);
      if (len > 0) {
        matched = entry;
        matchedLen = len;
        break;
      }
    }
    if (matched) {
      words.push({
        gloss: matched.gloss,
        // Use the phrase's own characters so display always matches the lesson.
        hanzi: normalized.slice(pos, pos + matchedLen),
        pinyin: matched.pinyin,
        startChar: pos,
        endChar: pos + matchedLen,
      });
      pos += matchedLen;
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

Return ONLY JSON: { "overallTranslation": string, "words": [ { "gloss": string, "hanzi": string, "pinyin": string, "startChar": number, "endChar": number } ] }
- overallTranslation: a natural, idiomatic ${langName(learnerNative)} translation of the ENTIRE phrase (required — like Duolingo's sentence meaning above the breakdown).
- startChar/endChar are character indices in the original phrase string (0-based).
- Cover the full phrase without gaps or overlaps.
- Split into intuitive learner chunks (e.g. 你好, 请问, 有, 两个, 人, 用的, 桌子, 吗) — NOT one character per word unless unavoidable.
- Every CJK chunk MUST include tone-marked pinyin (never empty) — one syllable per character, space-separated for multi-character chunks.
- gloss: short meaning in ${langName(learnerNative)} IN CONTEXT (e.g. "hi/hello", "may I ask", "have"). Every gloss must convey the chunk's meaning in this sentence — never copy the hanzi itself.`;
}

export interface ChineseBreakdownResult {
  words: WordBreakdown[];
  /** Whole-phrase translation in the learner's language (AI path only). */
  translation?: string;
  /** True when the words actually came from the AI (not the static dictionary). */
  fromAI: boolean;
}

export async function breakdownPhrase(
  phrase: string,
  spokenLang: string,
  learnerNative: string,
  variant: ChineseVariant,
  apiKey?: string,
): Promise<ChineseBreakdownResult> {
  if (!isChineseLang(spokenLang)) return { words: [], fromAI: false };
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
        const parsed = JSON.parse(match[0]) as {
          overallTranslation?: string;
          words?: WordBreakdown[];
        };
        if (Array.isArray(parsed.words) && parsed.words.length > 0) {
          return {
            words: parsed.words.map((w) => ({
              gloss: w.gloss ?? "",
              hanzi: convertHanzi(w.hanzi ?? "", variant),
              pinyin: w.pinyin ?? "",
              startChar: w.startChar,
              endChar: w.endChar,
            })),
            translation: parsed.overallTranslation?.trim() || undefined,
            fromAI: true,
          };
        }
      }
    } catch {
      // fall through to static
    }
  }
  return { words: staticPhraseBreakdown(phrase, variant), fromAI: false };
}
