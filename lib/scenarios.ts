/** Practical situational scenarios — dice picks one, then a 4-turn Q/A conversation loads. */

export interface Scenario {
  id: string;
  label: string;
  /** Short label on the record screen. */
  chip: string;
  /** Passed to AI when generating a conversation script. */
  promptHint: string;
}

export const SCENARIOS: readonly Scenario[] = [
  {
    id: "basics-date",
    label: "First words",
    chip: "First words",
    promptHint:
      "very first lesson — hello, nice to meet you, simple date-style greetings only, 2–5 words per line",
  },
  {
    id: "basics-hello",
    label: "Hello & goodbye",
    chip: "Hello",
    promptHint: "basic greetings — hi, goodbye, see you, 2–5 words per line",
  },
  {
    id: "basics-polite",
    label: "Please & thank you",
    chip: "Polite",
    promptHint: "please, thank you, sorry, yes, no — 2–6 words per line",
  },
  {
    id: "basics-feelings",
    label: "How are you?",
    chip: "Feelings",
    promptHint:
      "simple feelings — good, tired, happy, hungry — short check-ins, 3–7 words",
  },
  {
    id: "basics-daily",
    label: "Daily basics",
    chip: "Daily",
    promptHint:
      "water, food, sleep, today — one simple idea per line, 3–8 words, no long food lists",
  },
  {
    id: "basics-conversation",
    label: "Everyday conversation",
    chip: "Conversation",
    promptHint:
      "lesson 2 — short, natural conversation starters only: what someone is doing, what they ate, one simple question, or one compliment; one idea per line",
  },
  {
    id: "basics-clothes",
    label: "Clothes & colors",
    chip: "Clothes",
    promptHint:
      "lesson 3 — simple clothing items and colors: shirt, pants, shoes, red, blue; basic 'I like...' or 'Do you have...' questions, 3–7 words per line",
  },
  {
    id: "basics-weather",
    label: "Weather & outside",
    chip: "Weather",
    promptHint:
      "lesson 4 — weather basics: hot, cold, sunny, rainy; simple 'it's...' statements and 'do you want to...' questions, 3–7 words per line",
  },
  {
    id: "basics-family",
    label: "Family & friends",
    chip: "Family",
    promptHint:
      "lesson 5 — family members: mom, dad, brother, sister, friend; 'this is my...' introductions and simple questions, 3–7 words per line",
  },
  {
    id: "vacation",
    label: "Vacation & travel",
    chip: "Vacation",
    promptHint:
      "traveling together — directions, hotel, getting around a new city",
  },
  {
    id: "restaurant",
    label: "Restaurant",
    chip: "Restaurant",
    promptHint: "dining out — getting a table, ordering food, asking for the bill",
  },
  {
    id: "airport",
    label: "Airport",
    chip: "Airport",
    promptHint: "at the airport — check-in, gate, luggage, boarding",
  },
  {
    id: "shopping",
    label: "Shopping",
    chip: "Shopping",
    promptHint: "buying something — sizes, prices, trying things on, paying",
  },
  {
    id: "taxi",
    label: "Taxi & transport",
    chip: "Transport",
    promptHint: "getting a ride — taxi, metro, telling the driver where to go",
  },
  {
    id: "hotel",
    label: "Hotel",
    chip: "Hotel",
    promptHint: "hotel stay — check-in, room key, breakfast, checkout",
  },
  {
    id: "grocery",
    label: "At the grocery store",
    chip: "Grocery",
    promptHint:
      "grocery shopping — finding items, asking about produce, checkout",
  },
  {
    id: "library",
    label: "At the library",
    chip: "Library",
    promptHint:
      "at the library — finding books, borrowing, library card, quiet rules",
  },
  {
    id: "conversation",
    label: "Getting to know each other",
    chip: "Conversation",
    promptHint:
      "casual couple chat — food preferences, hobbies, likes and dislikes",
  },
] as const;

export type ScenarioId = (typeof SCENARIOS)[number]["id"];

export function scenarioById(id: string): Scenario | undefined {
  return SCENARIOS.find((s) => s.id === id);
}

export function scenarioLabel(id: string): string {
  return scenarioById(id)?.label ?? id;
}

export function pickRandomScenario(excludeId?: string): Scenario {
  const pool = excludeId
    ? SCENARIOS.filter((s) => s.id !== excludeId)
    : [...SCENARIOS];
  return pool[Math.floor(Math.random() * pool.length)] ?? SCENARIOS[0];
}
