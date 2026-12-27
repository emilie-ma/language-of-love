"use client";

import { type ChangeEvent, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { AppIcon, Heart, LanguageBadge, Lock, LogOut, X } from "./AppIcons";
import {
  getMember,
  getPartner,
  logoutCouple,
  saveCoupleLocal,
} from "@/lib/couple-client";
import { apiErrorMessage, parseApiJson } from "@/lib/api-response";
import {
  SUPPORTED_LANGUAGES,
  chineseVariantFromLang,
  langName,
  normalizeLangCode,
} from "@/lib/languages";
import { setChineseVariant } from "@/lib/chinese";
import type { UserCoupleState } from "@/lib/types";
import "./profile-sheet.css";

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  const letters = parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
  return letters || "?";
}

function resizeImageToJpegDataUrl(file: File, maxSide = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read file"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image"));
      img.onload = () => {
        const side = Math.min(img.width, img.height);
        const target = Math.min(side, maxSide);
        const canvas = document.createElement("canvas");
        canvas.width = target;
        canvas.height = target;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas unavailable"));
          return;
        }
        const sx = (img.width - side) / 2;
        const sy = (img.height - side) / 2;
        ctx.drawImage(img, sx, sy, side, side, 0, 0, target, target);
        resolve(canvas.toDataURL("image/jpeg", 0.78));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export default function ProfileSheet({
  state,
  onClose,
  onSaved,
  onAvatarSaved,
}: {
  state: UserCoupleState;
  onClose: () => void;
  onSaved?: () => void;
  onAvatarSaved?: () => void;
}) {
  const router = useRouter();
  const member = getMember(state);
  const partner = getPartner(state);
  const linked = state.session.members.length >= 2;
  const [copied, setCopied] = useState(false);
  const [inviteCode, setInviteCode] = useState(
    () => state.session.inviteCode?.trim().toUpperCase() ?? "",
  );
  const [codeLoading, setCodeLoading] = useState(!state.session.inviteCode);
  const [mounted, setMounted] = useState(false);

  // Teaching-language editing. Changing it restarts lesson progress, so the
  // pick is staged in `pendingTeaching` until the user confirms.
  const [teaching, setTeaching] = useState(() =>
    normalizeLangCode(member?.speaks),
  );
  const [pendingTeaching, setPendingTeaching] = useState<string | null>(null);
  const [showTeachingPicker, setShowTeachingPicker] = useState(false);
  const [savingLang, setSavingLang] = useState(false);
  const [langError, setLangError] = useState<string | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | undefined>(
    () => member?.avatarDataUrl,
  );
  const [savingAvatar, setSavingAvatar] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const learning = normalizeLangCode(member?.learning);

  const persistAvatar = async (nextUrl: string) => {
    if (!member || savingAvatar) return;
    setSavingAvatar(true);
    setLangError(null);
    try {
      const res = await fetch("/api/couple", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "updateAvatar",
          coupleId: state.session.coupleId,
          memberId: state.memberId,
          avatarDataUrl: nextUrl,
        }),
      });
      const { ok, data } = await parseApiJson<{
        session?: UserCoupleState["session"];
        error?: string;
      }>(res);
      if (!ok || !data.session) {
        setLangError(
          apiErrorMessage(data, "Couldn't save profile photo — try again."),
        );
        return;
      }
      saveCoupleLocal({ memberId: state.memberId, session: data.session });
      setAvatarUrl(nextUrl || undefined);
      (onAvatarSaved ?? onSaved)?.();
    } catch {
      setLangError("Couldn't save profile photo — check your connection.");
    } finally {
      setSavingAvatar(false);
    }
  };

  const handleAvatarFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const dataUrl = await resizeImageToJpegDataUrl(file);
      await persistAvatar(dataUrl);
    } catch {
      setLangError("Could not process that image — pick a JPEG or PNG photo.");
    }
  };

  useEffect(() => {
    setMounted(true);
  }, []);

  const confirmTeachingChange = async () => {
    if (!pendingTeaching || !member || savingLang) return;
    setSavingLang(true);
    setLangError(null);
    try {
      const res = await fetch("/api/couple", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "updateLanguages",
          coupleId: state.session.coupleId,
          memberId: state.memberId,
          speaks: pendingTeaching,
        }),
      });
      const { ok, data } = await parseApiJson<{
        session?: UserCoupleState["session"];
        error?: string;
      }>(res);
      if (!ok || !data.session) {
        setLangError(
          apiErrorMessage(data, "Couldn't update your language — try again."),
        );
        return;
      }
      saveCoupleLocal({ memberId: state.memberId, session: data.session });
      const variant = chineseVariantFromLang(pendingTeaching);
      if (variant) setChineseVariant(variant);
      setTeaching(normalizeLangCode(pendingTeaching));
      setPendingTeaching(null);
      onSaved?.();
    } catch {
      setLangError("Couldn't update your language — check your connection.");
    } finally {
      setSavingLang(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setCodeLoading(true);
      try {
        const res = await fetch(
          `/api/couple?coupleId=${encodeURIComponent(state.session.coupleId)}`,
        );
        const { ok, data } = await parseApiJson<{
          session: UserCoupleState["session"];
        }>(res);
        if (cancelled || !ok || !data.session?.inviteCode) return;
        const code = data.session.inviteCode.trim().toUpperCase();
        setInviteCode(code);
        saveCoupleLocal({
          memberId: state.memberId,
          session: data.session,
        });
        const freshMe = data.session.members.find(
          (m) => m.id === state.memberId,
        );
        if (freshMe) setTeaching(normalizeLangCode(freshMe.speaks));
      } catch {
        // keep local fallback
      } finally {
        if (!cancelled) setCodeLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [state.memberId, state.session.coupleId]);

  const handleCopyCode = async () => {
    if (!inviteCode) return;
    try {
      await navigator.clipboard.writeText(inviteCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  const handleLogout = () => {
    logoutCouple();
    onClose();
    router.replace("/");
  };

  if (!mounted) return null;

  return createPortal(
    <div
      className="profile-sheet-overlay"
      role="dialog"
      aria-label="Profile"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="profile-sheet-card">
        <div className="profile-sheet-header">
          <h3 className="profile-sheet-title">Profile</h3>
          <button
            type="button"
            className="profile-sheet-close"
            onClick={onClose}
            aria-label="Close"
          >
            <AppIcon icon={X} size={18} className="app-icon-muted" />
          </button>
        </div>

        {member && (
          <div className="profile-sheet-user">
            <div className="profile-sheet-avatar-col">
              <button
                type="button"
                className="profile-sheet-avatar"
                onClick={() => fileInputRef.current?.click()}
                disabled={savingAvatar}
                aria-label="Change profile photo"
              >
                {avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={avatarUrl} alt={member.name} />
                ) : (
                  initials(member.name)
                )}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => void handleAvatarFile(e)}
                hidden
              />
              <button
                type="button"
                className="profile-sheet-photo-btn"
                onClick={() => fileInputRef.current?.click()}
                disabled={savingAvatar}
              >
                {savingAvatar
                  ? "Saving…"
                  : avatarUrl
                    ? "Change"
                    : "Add photo"}
              </button>
              {avatarUrl && (
                <button
                  type="button"
                  className="profile-sheet-photo-remove"
                  onClick={() => void persistAvatar("")}
                  disabled={savingAvatar}
                >
                  Remove
                </button>
              )}
            </div>
            <div className="profile-sheet-user-meta">
              {linked && partner ? (
                <div className="profile-sheet-names-row">
                  <span className="profile-sheet-name">{member.name}</span>
                  <AppIcon icon={Heart} size={14} className="profile-sheet-heart" />
                  <span className="profile-sheet-name">{partner.name}</span>
                </div>
              ) : (
                <div className="profile-sheet-name">{member.name}</div>
              )}
            </div>
          </div>
        )}

        <div className="profile-sheet-code-block">
          <div className="profile-sheet-code-label">Couple code</div>
          <div className="profile-sheet-code-value" aria-label="Couple code">
            {codeLoading && !inviteCode ? "······" : inviteCode || "······"}
          </div>
          <button
            type="button"
            className="profile-sheet-copy-inline profile-sheet-copy-block"
            onClick={() => void handleCopyCode()}
            disabled={!inviteCode}
          >
            {copied ? "Copied" : "Copy couple code"}
          </button>
          <p className="profile-sheet-code-hint">
            Copy this code to sign in and out.
          </p>
        </div>

        {member && (
          <div className="profile-sheet-langs">
            <div className="profile-sheet-lang-label">I&apos;m teaching</div>
            <button
              type="button"
              className="profile-lang-row"
              onClick={() => setShowTeachingPicker(true)}
              disabled={savingLang}
            >
              <LanguageBadge code={teaching} />
              <span className="profile-lang-row-name">{langName(teaching)}</span>
              <span className="profile-lang-row-change">Change</span>
              <span className="profile-lang-row-chevron" aria-hidden>
                ›
              </span>
            </button>
            {langError && (
              <p className="profile-sheet-lang-error">{langError}</p>
            )}

            <div className="profile-sheet-lang-label">I&apos;m learning</div>
            <div className="profile-lang-row profile-lang-row-locked">
              <LanguageBadge code={learning} />
              <span className="profile-lang-row-name">{langName(learning)}</span>
              <AppIcon icon={Lock} size={14} className="profile-lang-lock" />
            </div>
          </div>
        )}

        <button
          type="button"
          className="profile-logout-btn"
          onClick={handleLogout}
        >
          <AppIcon icon={LogOut} size={18} className="app-icon-muted" />
          Log out
        </button>
      </div>

      {showTeachingPicker && (
        <div
          className="profile-confirm-overlay"
          role="dialog"
          aria-label="Choose teaching language"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowTeachingPicker(false);
          }}
        >
          <div className="profile-lang-picker-card">
            <div className="profile-confirm-title">I&apos;m teaching</div>
            <div className="profile-lang-grid" role="radiogroup" aria-label="Language I'm teaching">
              {SUPPORTED_LANGUAGES.filter((l) => l.code !== learning).map(
                (l) => (
                  <button
                    key={l.code}
                    type="button"
                    role="radio"
                    aria-checked={teaching === l.code}
                    className={`profile-lang-btn${teaching === l.code ? " selected" : ""}`}
                    disabled={savingLang}
                    onClick={() => {
                      setLangError(null);
                      setShowTeachingPicker(false);
                      if (l.code !== teaching) setPendingTeaching(l.code);
                    }}
                  >
                    <LanguageBadge code={l.code} />
                    {l.displayName}
                  </button>
                ),
              )}
            </div>
            <button
              type="button"
              className="profile-confirm-cancel profile-lang-picker-close"
              onClick={() => setShowTeachingPicker(false)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {pendingTeaching && (
        <div
          className="profile-confirm-overlay"
          role="alertdialog"
          aria-label="Confirm teaching language change"
        >
          <div className="profile-confirm-card">
            <div className="profile-confirm-title">
              Teach {langName(pendingTeaching)} instead?
            </div>
            <p className="profile-confirm-body">
              Are you sure? Your progress will be set back to 0.
            </p>
            <div className="profile-confirm-actions">
              <button
                type="button"
                className="profile-confirm-cancel"
                onClick={() => setPendingTeaching(null)}
                disabled={savingLang}
              >
                Cancel
              </button>
              <button
                type="button"
                className="profile-confirm-accept"
                onClick={() => void confirmTeachingChange()}
                disabled={savingLang}
              >
                {savingLang ? "Changing…" : "Change language"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}
