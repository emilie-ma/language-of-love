"use client";

import { useEffect, useState } from "react";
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
    if (data.session.members.length <= state.session.members.length) {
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

  useEffect(() => {
    if (!state || state.session.members.length >= 2) return;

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

  return { state, ready, hasCouple: Boolean(state), required };
}
