"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { apiErrorMessage, parseApiJson } from "@/lib/api-response";
import { saveCoupleLocal } from "@/lib/couple-client";

function AuthVerifyInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token")?.trim() ?? "";
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setError("Missing sign-in link.");
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/auth/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        });
        const { ok, data } = await parseApiJson<{
          error?: string;
          memberId: string;
          session: Parameters<typeof saveCoupleLocal>[0]["session"];
          inviteToken?: string | null;
        }>(res);
        if (cancelled) return;
        if (!ok) {
          setError(apiErrorMessage(data, "Could not sign in"));
          return;
        }
        saveCoupleLocal(
          { memberId: data.memberId, session: data.session },
          data.inviteToken,
        );
        router.replace("/record");
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Could not sign in");
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [token, router]);

  return (
    <div className="app loading-screen page-pad">
      {error ? (
        <>
          <p className="form-error">{error}</p>
          <button
            type="button"
            className="onboarding-btn"
            style={{ marginTop: 16 }}
            onClick={() => router.replace("/?signin=1")}
          >
            Request a new link
          </button>
        </>
      ) : (
        <p>Signing you in…</p>
      )}
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense
      fallback={
        <div className="app loading-screen">
          <p>Loading…</p>
        </div>
      }
    >
      <AuthVerifyInner />
    </Suspense>
  );
}
