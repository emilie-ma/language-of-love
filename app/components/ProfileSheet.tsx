"use client";

import { useRouter } from "next/navigation";
import { AppIcon, LogOut, X } from "./AppIcons";
import { getMember, logoutCouple } from "@/lib/couple-client";
import type { UserCoupleState } from "@/lib/types";

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  const letters = parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
  return letters || "?";
}

export default function ProfileSheet({
  state,
  onClose,
}: {
  state: UserCoupleState;
  onClose: () => void;
}) {
  const router = useRouter();
  const member = getMember(state);

  const handleLogout = () => {
    logoutCouple();
    onClose();
    router.replace("/");
  };

  return (
    <div
      className="cam-sheet"
      role="dialog"
      aria-label="Profile"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="cam-sheet-card profile-sheet-card">
        <div className="cam-sheet-header">
          <h3 className="cam-sheet-title">Profile</h3>
          <button
            type="button"
            className="cam-sheet-close"
            onClick={onClose}
            aria-label="Close"
          >
            <AppIcon icon={X} size={18} className="app-icon-muted" />
          </button>
        </div>

        {member && (
          <div className="profile-sheet-user">
            <div className="profile-sheet-avatar" aria-hidden>
              {initials(member.name)}
            </div>
            <div>
              <div className="profile-sheet-name">{member.name}</div>
              <div className="profile-sheet-role">
                {member.role === "starter" ? "Starter" : "Partner"}
              </div>
            </div>
          </div>
        )}

        <p className="profile-sheet-hint">
          Log out to go through onboarding again and create a fresh account.
        </p>

        <button
          type="button"
          className="profile-logout-btn"
          onClick={handleLogout}
        >
          <AppIcon icon={LogOut} size={18} className="app-icon-muted" />
          Log out
        </button>
      </div>
    </div>
  );
}
