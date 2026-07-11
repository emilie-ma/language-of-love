/** Only the very first lesson uses static phrases; all subsequent ones are AI-generated. */
export const BASIC_ENTRY_LIMIT = 1;

/** Beginner static/AI scenarios for lesson 1 — dice rotates through these. */
export const BEGINNER_SCENARIOS = [
  "basics-date",
  "basics-hello",
  "basics-polite",
  "basics-feelings",
  "basics-daily",
] as const;

export type EntryTier = "basics" | "everyday" | "situational";

/** 1-based index for the lesson about to be recorded. */
export function nextEntryNumber(existingVideoLessonCount: number): number {
  return Math.max(1, existingVideoLessonCount + 1);
}

export function entryTier(entryNumber: number): EntryTier {
  if (entryNumber <= BASIC_ENTRY_LIMIT) return "basics";
  if (entryNumber <= 8) return "everyday";
  return "situational";
}

export function isBasicEntry(entryNumber: number): boolean {
  return entryNumber <= BASIC_ENTRY_LIMIT;
}

const SITUATIONAL_POOL = [
  "vacation",
  "restaurant",
  "airport",
  "shopping",
  "taxi",
  "hotel",
  "grocery",
  "library",
  "conversation",
];

/** Scenario id for this entry — basics first, then practical situations.
 *
 *  Lesson 1  → static "basics-date" phrases (greetings scaffold).
 *  Lesson 2+ → one distinct situational theme per lesson, cycling through the
 *              9-scenario pool so each lesson always has a fresh context and the
 *              AI never defaults back to "thank you / please" polite basics.
 *  Dice      → always picks a DIFFERENT situational theme from the current one.
 */
export function scenarioForEntry(
  entryNumber: number,
  shuffle?: boolean,
  excludeId?: string,
): string {
  if (entryNumber === 1) {
    if (shuffle) return pickBasics([...BEGINNER_SCENARIOS], excludeId);
    return "basics-date";
  }

  // Dice: pick any situational theme that isn't the one we just showed.
  if (shuffle) return pickBasics(SITUATIONAL_POOL, excludeId);

  // Non-shuffle: cycle deterministically so each lesson gets a unique theme.
  // Entry 2 → index 0 (vacation), entry 3 → index 1 (restaurant), …
  return SITUATIONAL_POOL[(entryNumber - 2) % SITUATIONAL_POOL.length]!;
}

function pickBasics(ids: string[], excludeId?: string): string {
  const pool = excludeId ? ids.filter((id) => id !== excludeId) : ids;
  const choices = pool.length ? pool : ids;
  return choices[Math.floor(Math.random() * choices.length)]!;
}

export function entryPromptModifier(entryNumber: number): string {
  const tier = entryTier(entryNumber);
  const uniquenessRule =
    `UNIQUENESS: This is lesson ${entryNumber}. Every phrase must be COMPLETELY DIFFERENT ` +
    `from anything a beginner would say in lesson 1 or any other grocery/shopping/travel ` +
    `scene — use a specific vocabulary set that belongs ONLY to this exact scene, ` +
    `scenario, and lesson number. The opening phrase must immediately name a specific ` +
    `object, product, or action from this scenario (not a generic opener).`;

  if (tier === "basics") {
    return (
      `Entry ${entryNumber} — absolute beginner (HelloChinese-style patterns). ` +
      `Use short, practical sentence templates: self-introduction, simple Q&A, ` +
      `"what is this?", "how are you?", "nice to meet you", "thank you / please". ` +
      `2–6 words per cue. Each of the ${4} cues must use a DIFFERENT pattern — ` +
      `no repeated openers. Keep vocabulary high-frequency but vary the structure ` +
      `within the scene so dice rerolls feel fresh.`
    );
  }
  if (tier === "everyday") {
    return (
      `Entry ${entryNumber} — early learner. Keep cues short (4–10 words). ` +
      `Use the situational context to drive ALL four phrases — do NOT fall back to ` +
      `generic "thank you", "please", "hello", "you're welcome", or any phrase ` +
      `that could appear in a lesson 1 introductory lesson. ` +
      `Every cue must be FRESH vocabulary that a beginner would encounter in ` +
      `this specific situation for the first time. ` +
      `Build naturally within the scene: set up a situation, ask/answer questions ` +
      `relevant to the setting, keep sentences short but contextually meaningful. ` +
      uniquenessRule
    );
  }
  return (
    `Entry ${entryNumber} — situational conversation, 6–14 words per cue. ` +
    `Introduce new vocabulary and more complex ideas relevant to the scene. ` +
    `Never repeat phrases from basic greeting or polite expression lessons. ` +
    uniquenessRule
  );
}
