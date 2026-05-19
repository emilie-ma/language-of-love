"use client";

import { useEffect, useState } from "react";
import type { UserCoupleState } from "./types";
import { getStoredCouple } from "./couple-client";

export function useCouple(required = true) {
  const [state, setState] = useState<UserCoupleState | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setState(getStoredCouple());
    setReady(true);
  }, []);

  return { state, ready, hasCouple: Boolean(state), required };
}
