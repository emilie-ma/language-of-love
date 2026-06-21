import { NextResponse } from "next/server";
import { applyHanziForLang, isChineseLang, normalizeChineseVariant } from "@/lib/chinese";
import { langName } from "@/lib/languages";
import {
  LESSON_PHRASE_COUNT,
  type CueSuggestion,
  buildConversationBatchPrompt,
  phraseKey,
  pickScenarioForDice,
  pickStaticConversationBatch,
} from "@/lib/prompts";
import { pickRandomScenario, scenarioById } from "@/lib/scenarios";
import { rubyPairsForText } from "@/lib/pinyin-ruby";
import type { ConversationRole } from "@/lib/types";

interface Body {
  partnerLearning: string;
  speakerNative: string;
  count?: number;
  chineseVariant?: "simplified" | "traditional";
  /** Situation id (vacation, restaurant, …). Omit to pick one at random. */
  scenarioId?: string;
  /** When true with no scenarioId, pick a new random scenario (dice). */
  shuffleScenario?: boolean;
}

interface RawTurn {
  cue: string;
  hint: string;
  role?: ConversationRole;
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
  const roles: ConversationRole[] = ["teacher", "learner", "teacher", "learner"];
  let teacherContext = "";
  const out: CueSuggestion[] = [];

  for (let i = 0; i < Math.min(raw.length, count); i++) {
    const item = raw[i];
    if (!item?.cue) continue;
    const role = item.role ?? roles[i] ?? "teacher";
    const cue = applyHanziForLang(item.cue, partnerLearning, variant);
    const hint = sameLang
      ? ""
      : applyHanziForLang(item.hint ?? "", speakerNative, variant);

    out.push({
      cue,
      hint,
      role,
      promptContext: role === "learner" ? teacherContext : undefined,
      tone: "conversational",
    });

    if (role === "teacher") teacherContext = cue;
  }

  return out;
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
): Promise<CueSuggestion[]> {
  const scenario = scenarioById(scenarioId) ?? pickRandomScenario();
  const cueLang = langName(partnerLearning);
  const hintLang = langName(speakerNative);
  const sameLang =
    partnerLearning.slice(0, 2).toLowerCase() ===
    speakerNative.slice(0, 2).toLowerCase();

  const prompt = buildConversationBatchPrompt({
    cueLang,
    hintLang,
    sameLang,
    count,
    scenarioHint: scenario.promptHint,
    scenarioLabel: scenario.label,
    chineseVariant,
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

  let scenarioId = body.scenarioId?.trim();
  if (!scenarioId || body.shuffleScenario) {
    scenarioId = pickScenarioForDice(body.shuffleScenario ? scenarioId : undefined);
  }
  const scenario = scenarioById(scenarioId) ?? pickRandomScenario();

  let cues: CueSuggestion[] = [];
  let source: "ai" | "static" = "static";

  try {
    if (apiKey) {
      const aiCues = await fetchConversationBatch(
        apiKey,
        partnerLearning,
        speakerNative,
        count,
        scenario.id,
        chineseVariant,
      );
      if (aiCues.length >= count) {
        cues = aiCues;
        source = "ai";
      } else {
        throw new Error("incomplete batch");
      }
    } else {
      throw new Error("no key");
    }
  } catch {
    cues = pickStaticConversationBatch(
      scenario.id,
      partnerLearning,
      speakerNative,
      chineseVariant,
    );
    source = "static";
  }

  // Ensure exactly 4 turns with valid roles.
  if (cues.length < count) {
    const staticFill = pickStaticConversationBatch(
      scenario.id,
      partnerLearning,
      speakerNative,
      chineseVariant,
    );
    const seen = new Set(cues.map((c) => phraseKey(c.cue)));
    for (const turn of staticFill) {
      if (cues.length >= count) break;
      const key = phraseKey(turn.cue);
      if (seen.has(key)) continue;
      cues.push(turn);
      seen.add(key);
    }
  }

  return NextResponse.json({
    cues: attachRubyToCues(
      cues.slice(0, count),
      partnerLearning,
      chineseVariant,
    ),
    source,
    scenarioId: scenario.id,
    scenarioLabel: scenario.label,
  });
}
