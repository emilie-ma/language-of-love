"use client";

import { langAbbrev, langName } from "@/lib/languages";
import type { UserCoupleState } from "@/lib/types";
import { getMember, getPartner } from "@/lib/couple-client";

export default function RoleBanner({ state }: { state: UserCoupleState }) {
  const me = getMember(state);
  const partner = getPartner(state);
  if (!me) return null;

  const teaching = partner
    ? `You're teaching ${partner.name} · ${langAbbrev(me.speaks)} ${langName(me.speaks)}`
    : `Invite your partner to start learning together`;

  const learning = partner
    ? `You're learning from ${partner.name} · ${langAbbrev(me.learning)} ${langName(me.learning)}`
    : `You'll learn ${langAbbrev(me.learning)} ${langName(me.learning)} together`;

  return (
    <div className="role-banner">
      <div className="role-line teaching">{teaching}</div>
      <div className="role-line learning">{learning}</div>
    </div>
  );
}
