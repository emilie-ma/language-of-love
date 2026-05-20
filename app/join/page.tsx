"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";

function JoinRedirect() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const code = searchParams.get("code")?.trim().toUpperCase() ?? "";
  const token = searchParams.get("token")?.trim() ?? "";

  useEffect(() => {
    if (code) {
      const params = new URLSearchParams({ join: code });
      if (token) params.set("token", token);
      router.replace(`/?${params.toString()}`);
    } else {
      router.replace("/");
    }
  }, [code, token, router]);

  return (
    <div className="app loading-screen">
      <p>Opening invite…</p>
    </div>
  );
}

export default function JoinPage() {
  return (
    <Suspense
      fallback={
        <div className="app loading-screen">
          <p>Loading…</p>
        </div>
      }
    >
      <JoinRedirect />
    </Suspense>
  );
}
