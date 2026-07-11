import { getSpeechRecognitionLang } from "./languages";

let speaking = false;
let currentUtterance: SpeechSynthesisUtterance | null = null;

const listeners = new Set<(active: boolean) => void>();

function notify(active: boolean) {
  speaking = active;
  for (const fn of listeners) fn(active);
}

/** Subscribe to global speaking state (mirrors iOS SpeechPlayer.isSpeaking). */
export function onSpeechStateChange(fn: (active: boolean) => void): () => void {
  listeners.add(fn);
  fn(speaking);
  return () => listeners.delete(fn);
}

export function isSpeaking(): boolean {
  return speaking;
}

/** BCP-47 locale for speechSynthesis — mirrors iOS SpeechPlayer.bcp47 map. */
export function speechLocale(langCode: string): string {
  return getSpeechRecognitionLang(langCode);
}

export function speakPhrase(text: string, langCode: string): void {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  const trimmed = text.trim();
  if (!trimmed) return;

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(trimmed);
  utterance.lang = speechLocale(langCode);
  // Slightly slower than default — easier to follow while learning (iOS rate 0.42).
  utterance.rate = 0.85;
  utterance.onstart = () => notify(true);
  utterance.onend = () => {
    currentUtterance = null;
    notify(false);
  };
  utterance.onerror = () => {
    currentUtterance = null;
    notify(false);
  };
  currentUtterance = utterance;
  window.speechSynthesis.speak(utterance);
}

export function stopSpeech(): void {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  currentUtterance = null;
  notify(false);
}
