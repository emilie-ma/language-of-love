export interface Topic {
  id: string;
  label: string;
  /** Lucide icon key — rendered via TOPIC_ICON_MAP in AppIcons. */
  icon: string;
  hint: string;
  /** Optional prompt hint passed to AI script generation. */
  promptHint?: string;
}

/** Soft tint pill colors keyed by topic id — used for the lessons inbox chips. */
export interface TopicColor {
  /** Pale tint background for the pill. */
  bg: string;
  /** Foreground text color over `bg`. */
  fg: string;
}

const TOPIC_COLORS: Record<string, TopicColor> = {
  daily:    { bg: "#FFF1D2", fg: "#8A5B16" },
  day:      { bg: "#E6EEFB", fg: "#2C5DA2" },
  flirty:   { bg: "#FDE2EC", fg: "#B53C6B" },
  inside:   { bg: "#DDF1EC", fg: "#1F6B61" },
  memory:   { bg: "#ECE6F9", fg: "#5E47A6" },
  future:   { bg: "#FCE6D9", fg: "#B85C2C" },
  travel:   { bg: "#E0F0F9", fg: "#296B98" },
  food:     { bg: "#FCEAD2", fg: "#A35615" },
  feelings: { bg: "#FBE2E5", fg: "#A93F50" },
  freeform: { bg: "#EFEBE3", fg: "#5E5346" },
  starter:  { bg: "#ECE6F9", fg: "#5E47A6" },
};

export function topicColor(id: string): TopicColor {
  return TOPIC_COLORS[id] ?? TOPIC_COLORS.freeform;
}

export const TOPICS: readonly Topic[] = [
  {
    id: "daily",
    label: "Daily life",
    icon: "daily",
    hint: "Coffee, commute, the little stuff",
    promptHint: "small moments from a normal day together",
  },
  {
    id: "day",
    label: "Tell me about your day",
    icon: "day",
    hint: "Catch them up on what happened",
    promptHint: "describe what happened today, ups and downs",
  },
  {
    id: "flirty",
    label: "Flirty & affectionate",
    icon: "flirty",
    hint: "Sweet things you don't say enough",
    promptHint:
      "playful, affectionate, slightly flirty — sweet, never crude",
  },
  {
    id: "inside",
    label: "Inside jokes",
    icon: "inside",
    hint: "Reference the running bits only you two get",
    promptHint: "leans on a private inside joke; let it be a little weird",
  },
  {
    id: "memory",
    label: "Memory we share",
    icon: "memory",
    hint: "Reminisce about one specific moment",
    promptHint: "recount a specific shared memory in vivid detail",
  },
  {
    id: "future",
    label: "Future together",
    icon: "future",
    hint: "Trips, dreams, the plan",
    promptHint: "future plans you're building together",
  },
  {
    id: "travel",
    label: "Travel",
    icon: "travel",
    hint: "Somewhere you've been or want to go",
    promptHint: "a trip, real or daydreamed",
  },
  {
    id: "food",
    label: "Food",
    icon: "food",
    hint: "What you ate, what they should try",
    promptHint: "food you love, comfort dishes, cooking together",
  },
  {
    id: "feelings",
    label: "Feelings",
    icon: "feelings",
    hint: "Just say what's on your heart",
    promptHint: "tender, honest feelings",
  },
  {
    id: "freeform",
    label: "Freeform",
    icon: "freeform",
    hint: "Write your own — or just hit record",
    promptHint: "open-ended; whatever they want to say",
  },
];

export type TopicId = (typeof TOPICS)[number]["id"];

export function topicLabel(id: string): string {
  return TOPICS.find((t) => t.id === id)?.label ?? id;
}

export function topicById(id: string): Topic | undefined {
  return TOPICS.find((t) => t.id === id);
}

/** @deprecated Topics use Lucide icons in UI — type kept for imports. */
export type TopicIconName = string;
