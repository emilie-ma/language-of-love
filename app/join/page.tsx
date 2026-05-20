"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";

function JoinRedirect() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const code = searchParams.get("code")?.trim().toUpperCase() ?? "";

  useEffect(() => {
    if (code) {
      router.replace(`/?join=${encodeURIComponent(code)}`);
    } else {
      router.replace("/");
    }
  }, [code, router]);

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
