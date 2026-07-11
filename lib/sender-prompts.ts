import type { ConversationRole, ConversationTurnInput } from "./types";

/** Recorder speaks all 4 lines; partner practices the paired response separately. */
export interface SenderPromptTurn {
  role: "teacher";
  cue: string;
  hint: string;
  partnerLine: string;
  partnerLineHint?: string;
  promptContext?: undefined;
}

interface RawTurn {
  cue: string;
  hint?: string;
  role?: ConversationRole;
  partnerLine?: string;
  partnerLineHint?: string;
}

/**
 * Collapse alternating teacher/learner scripts into 4 sender prompts.
 * Each prompt is what the recorder says; partnerLine is what the partner practices.
 */
export function senderPromptsFromTurns(raw: RawTurn[]): SenderPromptTurn[] {
  const out: SenderPromptTurn[] = [];

  // Already sender-only batch (AI or static v2).
  if (
    raw.length > 0 &&
    raw.every((t) => t.role !== "learner") &&
    raw.some((t) => t.partnerLine?.trim())
  ) {
    for (const t of raw) {
      if (!t.cue?.trim()) continue;
      out.push({
        role: "teacher",
        cue: t.cue.trim(),
        hint: t.hint?.trim() ?? "",
        partnerLine: t.partnerLine?.trim() ?? "",
        partnerLineHint: t.partnerLineHint?.trim() || undefined,
      });
      if (out.length >= 4) break;
    }
    return out;
  }

  for (let i = 0; i < raw.length && out.length < 4; i++) {
    const turn = raw[i];
    if (!turn?.cue?.trim()) continue;

    if (turn.role === "learner") continue;

    const next = raw[i + 1];
    const partnerLine =
      turn.partnerLine?.trim() ??
      (next?.role === "learner" ? next.cue?.trim() : "") ??
      "";
    // The learner turn's hint is the translation of the line the partner
    // will practice — carry it along as the response hint.
    const partnerLineHint =
      turn.partnerLineHint?.trim() ||
      (next?.role === "learner" ? next.hint?.trim() : "") ||
      undefined;

    out.push({
      role: "teacher",
      cue: turn.cue.trim(),
      hint: turn.hint?.trim() ?? "",
      partnerLine,
      partnerLineHint,
    });

    if (next?.role === "learner") i++;
  }

  return out;
}

export function toConversationTurnInputs(
  prompts: SenderPromptTurn[],
): ConversationTurnInput[] {
  return prompts.map((p) => ({
    role: "teacher" as const,
    cue: p.cue,
    hint: p.hint,
    partnerLine: p.partnerLine,
    partnerLineHint: p.partnerLineHint,
  }));
}
