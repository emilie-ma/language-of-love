import type { TopicId } from "./topics";
import { langName } from "./languages";

const TEMPLATES: Record<Exclude<TopicId, "freeform">, string[]> = {
  daily: [
    "Good morning, my love — I hope you slept well.",
    "Today I want to tell you about my favorite part of the day.",
    "After work, I like to cook something simple and call you.",
    "Thank you for learning with me — it means everything.",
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
  const base = TEMPLATES[topic];
  return base.map((line) => `${line} (${lang})`);
}
