import { NextResponse } from "next/server";
import { applyHanziForLang, isChineseLang, normalizeChineseVariant } from "@/lib/chinese";
import { langName } from "@/lib/languages";
import {
  LESSON_PHRASE_COUNT,
  type CueSuggestion,
  buildConversationBatchPrompt,
  phraseKey,
  pickStaticConversationBatch,
} from "@/lib/prompts";
import {
  BEGINNER_SCENARIOS,
  entryPromptModifier,
  isBasicEntry,
  scenarioForEntry,
} from "@/lib/entry-progression";
import { pickRandomScenario, scenarioById } from "@/lib/scenarios";
import { buildCustomTopicFallbackBatch } from "@/lib/custom-topic-fallback";
import { rubyPairsForText } from "@/lib/pinyin-ruby";
import {
  senderPromptsFromTurns,
} from "@/lib/sender-prompts";
import type { ConversationRole } from "@/lib/types";

interface Body {
  partnerLearning: string;
  speakerNative: string;
  count?: number;
  chineseVariant?: "simplified" | "traditional";
  /** Situation id (vacation, restaurant, …). Omit to pick one at random. */
  scenarioId?: string;
  /** Human-readable scenario title (used for expanded daily scenarios). */
  scenarioTitle?: string;
  /** When true with no scenarioId, pick a new random scenario (dice). */
  shuffleScenario?: boolean;
  /** 1-based lesson entry for this couple — drives phrase difficulty. */
  entryNumber?: number;
  /** Explicit adaptive difficulty tier (1–4). */
  difficultyLevel?: number;
  /** phraseKey() values of cues already used in prior lessons — avoid verbatim repeats. */
  usedPhraseKeys?: string[];
  /** Important phrases from recent lessons to naturally reinforce/repeat. */
  reinforcePhrases?: string[];
  /** Optional custom topic entered by the user ("Custom Lesson"). */
  customTopic?: string;
}

interface RawTurn {
  cue: string;
  hint: string;
  role?: ConversationRole;
  partnerLine?: string;
  partnerLineHint?: string;
}

function normalizeConversationBatch(
  raw: RawTurn[],
  partnerLearning: string,
  speakerNative: string,
  sameLang: boolean,
  chineseVariant: "simplified" | "traditional" | undefined,
  count: number,
): CueSuggestion[] {
  const variant = chineseVariant ?? "simplified";
  const prompts = senderPromptsFromTurns(raw);

  return prompts.slice(0, count).map((p) => ({
    cue: applyHanziForLang(p.cue, partnerLearning, variant),
    hint: sameLang
      ? ""
      : applyHanziForLang(p.hint, speakerNative, variant),
    role: "teacher" as const,
    partnerLine: applyHanziForLang(p.partnerLine, partnerLearning, variant),
    partnerLineHint: sameLang ? undefined : (p.partnerLineHint?.trim() || undefined),
    tone: "conversational" as const,
  }));
}

function attachRubyToCues(
  cues: CueSuggestion[],
  partnerLearning: string,
  chineseVariant: "simplified" | "traditional" | undefined,
): CueSuggestion[] {
  if (!isChineseLang(partnerLearning)) return cues;
  const variant = chineseVariant ?? "simplified";
  return cues.map((c) => ({
    ...c,
    ruby: rubyPairsForText(c.cue, variant),
  }));
}

async function fetchConversationBatch(
  apiKey: string,
  partnerLearning: string,
  speakerNative: string,
  count: number,
  scenarioId: string,
  chineseVariant?: "simplified" | "traditional",
  entryNumber?: number,
  usedPhraseKeys?: string[],
  customTopic?: string,
  scenarioTitle?: string,
  difficultyLevel?: number,
  reinforcePhrases?: string[],
): Promise<CueSuggestion[]> {
  const knownScenario = scenarioById(scenarioId);
  const scenario = knownScenario ?? pickRandomScenario();
  const cueLang = langName(partnerLearning);
  const hintLang = langName(speakerNative);
  const sameLang =
    partnerLearning.slice(0, 2).toLowerCase() ===
    speakerNative.slice(0, 2).toLowerCase();

  const effectiveLabel =
    customTopic?.trim() || scenarioTitle?.trim() || scenario.label;
  const effectiveHint = customTopic?.trim()
    ? `custom couple conversation about: ${customTopic.trim()}`
    : !knownScenario && scenarioTitle?.trim()
      ? `everyday couple conversation about: ${scenarioTitle.trim()}`
      : scenario.promptHint;

  const prompt = buildConversationBatchPrompt({
    cueLang,
    hintLang,
    sameLang,
    count,
    scenarioHint: effectiveHint,
    scenarioLabel: effectiveLabel,
    chineseVariant,
    entryModifier:
      !difficultyLevel && entryNumber ? entryPromptModifier(entryNumber) : undefined,
    usedPhraseKeys: usedPhraseKeys?.length ? usedPhraseKeys : undefined,
    difficultyLevel,
    reinforcePhrases: reinforcePhrases?.length ? reinforcePhrases : undefined,
  });

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 900,
      messages: [{ role: "user", content: prompt }],
    }),
  });
  if (!res.ok) throw new Error(`Anthropic ${res.status}`);
  const data = await res.json();
  const text = data.content?.[0]?.text ?? "";
  const match = text.match(/\[[\s\S]*\]/);
  if (!match) throw new Error("Bad batch payload");
  const parsed = JSON.parse(match[0]) as RawTurn[];
  return normalizeConversationBatch(
    parsed,
    partnerLearning,
    speakerNative,
    sameLang,
    chineseVariant,
    count,
  );
}

export async function POST(request: Request) {
  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    body = { partnerLearning: "en", speakerNative: "en" };
  }
  const partnerLearning = body.partnerLearning ?? "en";
  const speakerNative = body.speakerNative ?? "en";
  const count = Math.min(
    LESSON_PHRASE_COUNT,
    Math.max(1, body.count ?? LESSON_PHRASE_COUNT),
  );
  const apiKey = process.env.ANTHROPIC_API_KEY;
  const chineseVariant = isChineseLang(partnerLearning)
    ? normalizeChineseVariant(body.chineseVariant)
    : undefined;

  const entryNumber = Math.max(1, body.entryNumber ?? 1);
  const usedPhraseKeys = Array.isArray(body.usedPhraseKeys)
    ? (body.usedPhraseKeys as string[]).filter((k) => typeof k === "string" && k.trim())
    : [];
  const usedKeySet = new Set(usedPhraseKeys);

  const customTopic = body.customTopic?.trim().slice(0, 120) || "";
  const scenarioTitle = body.scenarioTitle?.trim().slice(0, 120) || "";
  const difficultyLevel =
    typeof body.difficultyLevel === "number" &&
    body.difficultyLevel >= 1 &&
    body.difficultyLevel <= 4
      ? Math.round(body.difficultyLevel)
      : undefined;
  const reinforcePhrases = Array.isArray(body.reinforcePhrases)
    ? body.reinforcePhrases
        .filter((p): p is string => typeof p === "string" && p.trim().length > 0)
        .map((p) => p.trim().slice(0, 120))
        .slice(0, 8)
    : [];

  let scenarioId = body.scenarioId?.trim();
  const requestedScenarioId = scenarioId;
  if (customTopic) {
    scenarioId = "conversation";
  } else if (!scenarioId || body.shuffleScenario) {
    scenarioId = scenarioForEntry(
      entryNumber,
      body.shuffleScenario,
      body.shuffleScenario ? scenarioId : undefined,
    );
  }
  const knownScenario = scenarioId ? scenarioById(scenarioId) : undefined;
  const scenario = knownScenario ?? pickRandomScenario();

  let cues: CueSuggestion[] = [];
  let source: "ai" | "static" = "static";

  const useStaticOnly =
    !customTopic &&
    !scenarioTitle &&
    !difficultyLevel &&
    isBasicEntry(entryNumber) &&
    !body.shuffleScenario;

  try {
    if (apiKey && !useStaticOnly) {
      const aiCues = await fetchConversationBatch(
        apiKey,
        partnerLearning,
        speakerNative,
        count,
        requestedScenarioId || scenario.id,
        chineseVariant,
        entryNumber,
        usedPhraseKeys.length ? usedPhraseKeys : undefined,
        customTopic || undefined,
        scenarioTitle || undefined,
        difficultyLevel,
        reinforcePhrases.length ? reinforcePhrases : undefined,
      );
      // For custom topics, keep all AI turns even if common words overlap.
      const filtered =
        !customTopic && usedKeySet.size
          ? aiCues.filter((c) => !usedKeySet.has(phraseKey(c.cue)))
          : aiCues;
      if (filtered.length >= count) {
        cues = filtered;
        source = "ai";
      } else if (aiCues.length >= count) {
        cues = aiCues;
        source = "ai";
      } else {
        throw new Error("incomplete batch");
      }
    } else {
      throw new Error("no key");
    }
  } catch {
    if (customTopic) {
      cues = buildCustomTopicFallbackBatch(
        customTopic,
        partnerLearning,
        speakerNative,
        chineseVariant,
      );
      source = "static";
    } else {
      // Static fallback — skip any phrases that were used in prior lessons.
      const staticAll = pickStaticConversationBatch(
        scenario.id,
        partnerLearning,
        speakerNative,
        chineseVariant,
      );
      cues = usedKeySet.size
        ? staticAll.filter((c) => !usedKeySet.has(phraseKey(c.cue)))
        : staticAll;
      source = "static";
    }
  }

  // Top up to exactly `count` turns without repeating used or already-selected keys.
  if (cues.length < count) {
    const seen = new Set([...usedKeySet, ...cues.map((c) => phraseKey(c.cue))]);
    const fillScenarios = isBasicEntry(entryNumber)
      ? [
          scenario.id,
          ...BEGINNER_SCENARIOS.filter((id) => id !== scenario.id),
        ]
      : [scenario.id];

    for (const fillScenario of fillScenarios) {
      const staticFill = pickStaticConversationBatch(
        fillScenario,
        partnerLearning,
        speakerNative,
        chineseVariant,
      );
      for (const turn of staticFill) {
        if (cues.length >= count) break;
        const key = phraseKey(turn.cue);
        if (seen.has(key)) continue;
        cues.push(turn);
        seen.add(key);
      }
      if (cues.length >= count) break;
    }
  }

  return NextResponse.json({
    cues: attachRubyToCues(
      cues.slice(0, count),
      partnerLearning,
      chineseVariant,
    ),
    source,
    scenarioId: customTopic ? "custom" : (requestedScenarioId || scenario.id),
    scenarioLabel: customTopic || scenarioTitle || scenario.label,
    entryNumber,
    entryTier: isBasicEntry(entryNumber) ? "basics" : "standard",
  });
}
