"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useCouple } from "@/lib/hooks";

export default function CoupleGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { state, ready } = useCouple();

  useEffect(() => {
    if (ready && !state) router.replace("/");
  }, [ready, state, router]);

  if (!ready || !state) {
    return (
      <div className="app loading-screen">
        <p>Loading…</p>
      </div>
    );
  }

  return <>{children}</>;
}
