"use client";

import "../language-exchange.css";
import "../couple.css";
import "../journal.css";
import "../onboarding.css";
import BottomNav from "./BottomNav";

export default function AppShell({
  children,
  hideNav = false,
}: {
  children: React.ReactNode;
  hideNav?: boolean;
}) {
  return (
    <div className="app">
      {children}
      {!hideNav && <BottomNav />}
    </div>
  );
}
