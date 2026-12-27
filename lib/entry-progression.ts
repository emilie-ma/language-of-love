/** Lessons 1–5 stay on short basics before situational themes kick in. */
export const BASIC_ENTRY_LIMIT = 5;

/** Beginner static/AI scenarios for lessons 1-5 — dice rotates through these. */
export const BEGINNER_SCENARIOS = [
  "basics-date",
  "basics-hello",
  "basics-polite",
  "basics-feelings",
  "basics-daily",
  "basics-conversation",
  "basics-clothes",
  "basics-weather",
  "basics-family",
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
 *  Lesson 2  → static "basics-conversation" (short, useful everyday questions).
 *  Lesson 3  → static "basics-clothes" (clothing items & colors).
 *  Lesson 4  → static "basics-weather" (weather & outside).
 *  Lesson 5  → static "basics-family" (family & friends).
 *  Lesson 6+ → situational themes, one per lesson.
 *  Dice (basics entries) → another basics-* scenario; dice (later) → situational.
 */
export function scenarioForEntry(
  entryNumber: number,
  shuffle?: boolean,
  excludeId?: string,
): string {
  if (entryNumber <= BASIC_ENTRY_LIMIT) {
    if (shuffle) return pickBasics([...BEGINNER_SCENARIOS], excludeId);
    if (entryNumber === 1) return "basics-date";
    if (entryNumber === 2) return "basics-conversation";
    if (entryNumber === 3) return "basics-clothes";
    if (entryNumber === 4) return "basics-weather";
    return "basics-family";
  }

  if (shuffle) return pickBasics(SITUATIONAL_POOL, excludeId);

  // Entry 6 → vacation, entry 7 → restaurant, …
  return SITUATIONAL_POOL[
    (entryNumber - BASIC_ENTRY_LIMIT - 1) % SITUATIONAL_POOL.length
  ]!;
}

function pickBasics(ids: string[], excludeId?: string): string {
  const pool = excludeId ? ids.filter((id) => id !== excludeId) : ids;
  const choices = pool.length ? pool : ids;
  return choices[Math.floor(Math.random() * choices.length)]!;
}

export function entryPromptModifier(entryNumber: number): string {
  const tier = entryTier(entryNumber);
  const scaffoldRule =
    `CURRICULUM SCAFFOLDING: This is lesson ${entryNumber}. Do NOT repeat prior ` +
    `lesson openings verbatim, but DO reuse high-frequency words and short patterns ` +
    `the learner already practiced (greetings, please/thanks, simple Q&A) and BUILD ` +
    `ON them — extend a familiar stub with new scene vocabulary (e.g. "where is…" → ` +
    `"where is the train station?", "I want…" → "I want two tickets please"). ` +
    `Within this lesson's 4 cues, each line should reuse or extend words from earlier ` +
    `cues in the same conversation so difficulty climbs gradually, not randomly.`;

  if (tier === "basics") {
    const lessonCap =
      entryNumber === 1
        ? ` LESSON 1: absolute basics — greetings only ("hi", "how are you", "nice to meet you"). 2–5 words.`
        : entryNumber === 2
          ? ` LESSON 2: short conversation starters about daily life — "what are you doing", "what did you eat", simple questions. 3–6 words max, no directions or complex requests.`
          : entryNumber === 3
            ? ` LESSON 3: simple clothes & colors — "I like your shirt", "is it new?", "red", "blue". Basic statements, 3–7 words.`
            : entryNumber === 4
              ? ` LESSON 4: basic weather — "it's hot", "it's raining", "nice day", "do you want to go outside?". 3–7 words.`
              : ` LESSON 5: family introductions — "this is my mom", "do you have a brother?", simple family terms. 3–7 words.`;
    return (
      `Entry ${entryNumber} — absolute beginner (HelloChinese / Duolingo-style patterns). ` +
      `Use short, practical sentence templates with high-frequency words. ` +
      `Each of the 4 cues must use a DIFFERENT pattern — no repeated openers. ` +
      `Cue 2–4 should lightly echo a word from cue 1 so the mini-conversation feels connected.${lessonCap}`
    );
  }
  if (tier === "everyday") {
    return (
      `Entry ${entryNumber} — early learner. Keep cues short (4–10 words). ` +
      `Use the situational context for ALL four phrases. Prefer recycling lesson-1 ` +
      `function words while introducing 1–2 NEW content words per cue tied to this scene. ` +
      `Build naturally within the scene: set up → ask → clarify → close. ` +
      scaffoldRule
    );
  }
  return (
    `Entry ${entryNumber} — situational conversation, 6–14 words per cue. ` +
    `Combine familiar patterns with richer scene vocabulary and slightly more complex ` +
    `clauses (reason, preference, comparison) while staying spoken and natural. ` +
    scaffoldRule
  );
}
