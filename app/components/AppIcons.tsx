"use client";

import type { LucideIcon } from "lucide-react";
import {
  Bell,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Dices,
  FileText,
  Film,
  Flame,
  Globe,
  Handshake,
  Heart,
  HelpCircle,
  Languages,
  Link2,
  Lock,
  LogOut,
  Mail,
  MapPin,
  MessageCircle,
  Plane,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Sprout,
  Sun,
  Sunrise,
  Trash2,
  UserRound,
  Users,
  UtensilsCrossed,
  Volume2,
  X,
} from "lucide-react";
import { langAbbrev } from "@/lib/languages";

export const ICON_SIZE_SM = 14;
export const ICON_SIZE = 16;
export const ICON_SIZE_MD = 18;
export const ICON_SIZE_LG = 22;
export const ICON_STROKE = 2;

export function AppIcon({
  icon: Icon,
  size = ICON_SIZE,
  className = "app-icon",
  label,
}: {
  icon: LucideIcon;
  size?: number;
  className?: string;
  /** When set, icon is not aria-hidden (decorative otherwise). */
  label?: string;
}) {
  return (
    <Icon
      size={size}
      strokeWidth={ICON_STROKE}
      className={className}
      aria-hidden={label ? undefined : true}
      aria-label={label}
    />
  );
}

export const TOPIC_ICON_MAP: Record<string, LucideIcon> = {
  daily: Sun,
  day: FileText,
  flirty: Heart,
  inside: Handshake,
  memory: Film,
  future: Sunrise,
  travel: Plane,
  food: UtensilsCrossed,
  feelings: Heart,
  freeform: Sparkles,
  starter: Sparkles,
};

export function TopicIcon({
  topicId,
  size = ICON_SIZE_LG,
  className = "app-icon app-icon-muted",
}: {
  topicId: string;
  size?: number;
  className?: string;
}) {
  const Icon = TOPIC_ICON_MAP[topicId] ?? Sparkles;
  return <Icon size={size} strokeWidth={ICON_STROKE} className={className} aria-hidden />;
}

export function LanguageBadge({
  code,
  className = "lang-badge",
}: {
  code: string;
  className?: string;
}) {
  return (
    <span className={className} aria-hidden>
      {langAbbrev(code)}
    </span>
  );
}

export {
  Bell,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Dices,
  Flame,
  Globe,
  Heart,
  HelpCircle,
  Languages,
  Link2,
  Lock,
  LogOut,
  Mail,
  MapPin,
  MessageCircle,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Sprout,
  Trash2,
  UserRound,
  Users,
  Volume2,
  X,
};
