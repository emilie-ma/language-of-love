"use client";

import { useEffect, useState } from "react";
import { AppIcon, Volume2 } from "./AppIcons";
import { isSpeaking, onSpeechStateChange, speakPhrase, stopSpeech } from "@/lib/speech";

type ColorScheme = "onLight" | "onDark";

export default function SpeechButton({
  phrase,
  langCode,
  size = 36,
  colorScheme = "onLight",
}: {
  phrase: string;
  langCode: string;
  size?: number;
  colorScheme?: ColorScheme;
}) {
  const [active, setActive] = useState(isSpeaking);

  useEffect(() => onSpeechStateChange(setActive), []);

  const handleClick = () => {
    if (active) {
      stopSpeech();
    } else {
      speakPhrase(phrase, langCode);
    }
  };

  const isDark = colorScheme === "onDark";

  return (
    <button
      type="button"
      className={`speech-btn${active ? " speech-btn-active" : ""}${isDark ? " speech-btn-dark" : ""}`}
      style={{ width: size, height: size }}
      onClick={handleClick}
      aria-label={active ? "Stop" : "Hear pronunciation"}
    >
      <AppIcon
        icon={Volume2}
        size={size * 0.48}
        className={isDark ? "app-icon" : active ? "app-icon-accent" : "app-icon"}
      />
    </button>
  );
}
