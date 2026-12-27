"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";
import "../language-exchange.css";
import "../couple.css";
import "../journal.css";
import "../onboarding.css";
import BottomNav from "./BottomNav";
import ProfileSheet from "./ProfileSheet";
import { AppIcon, UserRound } from "./AppIcons";
import { useCouple } from "@/lib/hooks";
import "./profile-sheet.css";

function profileFabVisible(pathname: string): boolean {
  if (pathname === "/" || pathname.startsWith("/join") || pathname === "/auth") {
    return false;
  }
  if (pathname === "/record" || pathname.startsWith("/record/")) {
    return false;
  }
  if (pathname.startsWith("/practice/")) {
    return false;
  }
  return true;
}

export default function AppShell({
  children,
  hideNav = false,
}: {
  children: React.ReactNode;
  hideNav?: boolean;
}) {
  const pathname = usePathname();
  const { state, refresh } = useCouple(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const showProfileFab = Boolean(state) && profileFabVisible(pathname);
  const practiceImmersive = pathname.startsWith("/practice/");
  const recordImmersive =
    pathname === "/record" || pathname.startsWith("/record/");
  const immersiveClass = practiceImmersive
    ? " app-practice-immersive"
    : recordImmersive
      ? " app-record-immersive"
      : "";

  return (
    <div className={`app${immersiveClass}`}>
      {showProfileFab && (
        <button
          type="button"
          className="app-profile-fab"
          aria-label="Profile"
          onClick={() => setProfileOpen(true)}
        >
          <AppIcon icon={UserRound} size={20} className="app-icon" />
        </button>
      )}
      {children}
      {!hideNav && <BottomNav />}
      {profileOpen && state && (
        <ProfileSheet
          state={state}
          onClose={() => setProfileOpen(false)}
          onSaved={() => {
            refresh();
          }}
        />
      )}
    </div>
  );
}
