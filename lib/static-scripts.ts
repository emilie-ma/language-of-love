import type { TopicId } from "./topics";
import { langName } from "./languages";

const TEMPLATES: Record<string, string[]> = {
  daily: [
    "Good morning, my love — I hope you slept well.",
    "Today I want to tell you about my favorite part of the day.",
    "After work, I like to cook something simple and call you.",
    "Thank you for learning with me — it means everything.",
  ],
  day: [
    "Hi love — let me tell you about my day.",
    "The morning started slow, with too much coffee.",
    "Around lunch I thought about you and smiled.",
    "Tonight I want to hear every detail of your day too.",
  ],
  flirty: [
    "Just so you know, I miss your face right now.",
    "I keep thinking about the way you laugh.",
    "Hurry home — I saved a kiss for you.",
    "You make me ridiculously happy.",
  ],
  inside: [
    "Okay, you know how we always say 'remember that one time'?",
    "I just thought of it again and laughed out loud in public.",
    "Only you would get why this is so funny.",
    "We are absolutely insufferable and I love us.",
  ],
  memory: [
    "I keep going back to that one afternoon we shared.",
    "I can still picture exactly where we were standing.",
    "You said something small that I never forgot.",
    "I want to make a hundred more memories like that with you.",
  ],
  travel: [
    "One day, let's take a train somewhere we've never been.",
    "I packed my bag and thought of the words I want to say to you.",
    "At the station, I practiced asking for directions in your language.",
    "Wherever we go, I want to explore it together.",
  ],
  food: [
    "Tonight I'm making your favorite dish — wish you were here.",
    "The kitchen smells amazing, and I saved you a plate.",
    "Tell me what comfort food reminds you of home.",
    "Let's cook together on video call soon.",
  ],
  feelings: [
    "I feel grateful when I hear your voice.",
    "Sometimes I miss you, even when we're texting all day.",
    "You make me brave enough to try new words.",
    "I love how patient you are when I make mistakes.",
  ],
  future: [
    "Next month, I want us to practice for ten minutes every day.",
    "I'm dreaming about a trip where we only speak your language.",
    "Someday I hope we can laugh about how hard this used to be.",
    "Whatever we build together, I want to learn it with you.",
  ],
};

export function staticScript(
  topic: TopicId,
  targetLanguage: string,
  partnerName: string,
): string[] {
  const lang = langName(targetLanguage);
  if (topic === "freeform") {
    return [
      `Hi ${partnerName} — I recorded this little lesson just for you.`,
      `I picked my own words today, in ${lang}.`,
      `Listen carefully, then try the practice exercises.`,
      `I can't wait to learn from your recording too.`,
    ];
  }
  const base = TEMPLATES[topic] ?? TEMPLATES.daily;
  return base.map((line) => `${line} (${lang})`);
}
