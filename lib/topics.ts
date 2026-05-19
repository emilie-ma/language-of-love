export const TOPICS = [
  { id: "daily", label: "Daily life", emoji: "☀️" },
  { id: "travel", label: "Travel", emoji: "✈️" },
  { id: "food", label: "Food", emoji: "🍜" },
  { id: "feelings", label: "Feelings", emoji: "💕" },
  { id: "future", label: "Future plans", emoji: "🌅" },
  { id: "freeform", label: "Freeform", emoji: "✨" },
] as const;

export type TopicId = (typeof TOPICS)[number]["id"];

export function topicLabel(id: string): string {
  return TOPICS.find((t) => t.id === id)?.label ?? id;
}
