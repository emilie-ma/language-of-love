import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "..");

describe("profile couple code visibility", () => {
  it("iOS ProfileSettingsSheet shows couple code (no Starter label)", () => {
    const source = readFileSync(
      join(root, "native-ios/LanguageOfLove/ProfileSettingsSheet.swift"),
      "utf8",
    );

    // "Starter" label was intentionally removed per user request.
    expect(source).not.toContain('"Starter"');
    expect(source).toContain("Couple code");
    expect(source).toContain("profile-couple-code");
    expect(source).toContain("displayInviteCode");
    expect(source).toContain("refreshInviteCode");
    expect(source).toContain("UIPasteboard.general.string");
    expect(source).toContain("Copy this code to sign in and out.");
    expect(source).not.toContain("coupleCodeSection");
  });

  it("iOS profile is reachable from Record and Lessons tabs", () => {
    const mainTab = readFileSync(
      join(root, "native-ios/LanguageOfLove/MainTabView.swift"),
      "utf8",
    );
    const lessons = readFileSync(
      join(root, "native-ios/LanguageOfLove/LessonsView.swift"),
      "utf8",
    );
    const access = readFileSync(
      join(root, "native-ios/LanguageOfLove/ProfileAccess.swift"),
      "utf8",
    );

    expect(mainTab).toContain("ProfileSettingsSheet");
    expect(mainTab).toContain("showProfile");
    expect(lessons).toContain("ProfileToolbarButton");
    expect(access).toContain("Profile and couple code");
  });

  it("iOS RecordView does not show couple code banner", () => {
    const record = readFileSync(
      join(root, "native-ios/LanguageOfLove/RecordView.swift"),
      "utf8",
    );

    expect(record).not.toContain("CoupleCodeBanner");
  });

  it("web ProfileSheet shows couple code section with heart names and locked learning", () => {
    const source = readFileSync(
      join(root, "app/components/ProfileSheet.tsx"),
      "utf8",
    );

    expect(source).toContain("profile-sheet-code-block");
    expect(source).toContain('aria-label="Couple code"');
    expect(source).toContain("/api/couple?coupleId=");
    expect(source).toContain("profile-sheet-names-row");
    expect(source).toContain("profile-lang-row-locked");
    expect(source).not.toContain('"Starter"');
    expect(source).not.toContain("Update your languages");
    expect(source).not.toContain("profile-sheet-hint");
  });

  it("web Record page only shows invite chip before partner joins", () => {
    const source = readFileSync(
      join(root, "app/record/page.tsx"),
      "utf8",
    );

    expect(source).toContain("{inviteCode && !partner && !denied &&");
    expect(source).not.toContain("cam-couple-code-label");
  });

  it("web lessons page does not surface couple code", () => {
    const source = readFileSync(
      join(root, "app/lessons/page.tsx"),
      "utf8",
    );

    expect(source).not.toMatch(/inviteCode|couple.?code|profile-sheet-code/i);
  });
});

describe("ProfileSettingsSheetPreviewSupport", () => {
  it("formats empty invite code as placeholder dots", () => {
    expect(formatDisplayInviteCode("")).toBe("······");
    expect(formatDisplayInviteCode("  ")).toBe("······");
  });

  it("formats invite code uppercase", () => {
    expect(formatDisplayInviteCode("abc123")).toBe("ABC123");
    expect(formatDisplayInviteCode(" xy9z01 ")).toBe("XY9Z01");
  });
});

/** Mirror of iOS ProfileSettingsSheetPreviewSupport.displayInviteCode */
function formatDisplayInviteCode(raw: string): string {
  const trimmed = raw.trim().toUpperCase();
  return trimmed.length === 0 ? "······" : trimmed;
}
