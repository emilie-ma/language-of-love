"use client";

import { useCallback, useEffect, useState } from "react";
import type { UserCoupleState } from "./types";
import { parseApiJson } from "./api-response";
import { getStoredCouple, saveCoupleLocal } from "./couple-client";

async function refreshCoupleSession(
  state: UserCoupleState,
): Promise<UserCoupleState | null> {
  try {
    const res = await fetch(
      `/api/couple?coupleId=${encodeURIComponent(state.session.coupleId)}`,
    );
    const { ok, data } = await parseApiJson<{
      session: UserCoupleState["session"];
    }>(res);
    if (!ok) return null;

    const membersJoined =
      data.session.members.length > state.session.members.length;
    const codeChanged =
      data.session.inviteCode !== state.session.inviteCode;
    // Language edits (yours from another device, or your partner changing
    // what they teach you) must propagate, otherwise cue generation keeps
    // using stale languages from the cached session.
    const languagesChanged = data.session.members.some((m) => {
      const prev = state.session.members.find((p) => p.id === m.id);
      return prev && (prev.speaks !== m.speaks || prev.learning !== m.learning);
    });
    const avatarsChanged = data.session.members.some((m) => {
      const prev = state.session.members.find((p) => p.id === m.id);
      return (
        prev && (prev.avatarDataUrl ?? "") !== (m.avatarDataUrl ?? "")
      );
    });
    if (!membersJoined && !codeChanged && !languagesChanged && !avatarsChanged) {
      return null;
    }

    const next = { memberId: state.memberId, session: data.session };
    saveCoupleLocal(next);
    return next;
  } catch {
    return null;
  }
}

export function useCouple(required = true) {
  const [state, setState] = useState<UserCoupleState | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setState(getStoredCouple());
    setReady(true);
  }, []);

  const refresh = useCallback(() => {
    setState(getStoredCouple());
  }, []);

  useEffect(() => {
    if (!state) return;

    let cancelled = false;

    const poll = async () => {
      const refreshed = await refreshCoupleSession(state);
      if (!cancelled && refreshed) setState(refreshed);
    };

    void poll();
    const id = window.setInterval(poll, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [state]);

  return { state, ready, hasCouple: Boolean(state), required, refresh };
}
