import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "..");

function read(path: string): string {
  return readFileSync(join(root, path), "utf8");
}

/**
 * Changing the language you teach must:
 *  - persist on the server (so polling doesn't revert it),
 *  - mirror onto the partner's `learning` (cue generation reads that),
 *  - reset lesson progress to 1 for the new language only,
 *  - require a confirmation popup,
 * and the language you LEARN must not be editable (partner decides it).
 */
describe("teaching language change", () => {
  it("web ProfileSheet edits teaching via server action with confirm popup", () => {
    const source = read("app/components/ProfileSheet.tsx");

    expect(source).toContain('action: "updateLanguages"');
    expect(source).toContain(
      "Are you sure? Your progress will be set back to 0.",
    );
    // Learning is display-only — no picker buttons bound to it.
    expect(source).toContain("profile-lang-row-locked");
    expect(source).not.toMatch(/setLearning|pendingLearning/);
  });

  it("iOS ProfileSettingsSheet confirms and saves via API, learning read-only", () => {
    const source = read("native-ios/LanguageOfLove/ProfileSettingsSheet.swift");

    expect(source).toContain("Are you sure? Your progress will be set back to 0.");
    expect(source).toContain("updateTeachingLanguage");
    // The old local-only save (reverted by the next poll) must stay gone.
    expect(source).not.toContain("updateCurrentMemberLanguages");
    // Only ONE picker row — teaching. Learning has no picker.
    expect(source.match(/LanguagePickerRow\(/g)).toHaveLength(1);
    expect(source).not.toContain('LanguagePickerRow(label: "I\'m learning"');
  });

  it("web lesson progress is scoped to the current teaching language", () => {
    const client = read("lib/couple-client.ts");
    const record = read("app/record/page.tsx");
    expect(client).toContain("sentLessonCount");
    expect(client).toContain("lol_sent_count_");
    expect(record).toContain("sentLessonCount");
    expect(record).toContain("incrementSentLessonCount");
  });

  it("web passes usedPhraseKeys to cue-batch for cross-lesson dedup", () => {
    const record = read("app/record/page.tsx");
    expect(record).toContain("usedPhraseKeys");
    expect(record).toContain("usedCueKeys");
  });

  it("web sign-in uses name + couple code like iOS", () => {
    const source = read("app/page.tsx");
    expect(source).toContain("Signing back in");
    expect(source).toContain("signInByCode");
    expect(source).not.toContain("Email me a link");
  });

  it("web practice has full-screen video and draggable lesson sheet", () => {
    const drill = read("app/components/PartnerPracticeDrill.tsx");
    const css = read("app/practice/[lessonId]/practice-mobile.css");
    expect(drill).toContain("partner-practice-fullscreen");
    expect(drill).toContain("partner-practice-sheet");
    expect(drill).toContain("hidePhraseHeader");
    expect(drill).toContain('colorScheme="onDark"');
    expect(css).toContain("partner-practice-video-fill");
    expect(css).toContain("object-fit: cover");
  });

  it("iOS PracticeView uses full-screen video and draggable sheet", () => {
    const source = read("native-ios/LanguageOfLove/PracticeView.swift");
    expect(source).toContain("practiceBottomSheet");
    expect(source).toContain("practiceSheetDragGesture");
    expect(source).toContain("hidePhraseHeader: true");
    expect(source).toMatch(/ClipFillPlayerRepresentable[\s\S]*?\.ignoresSafeArea\(\)/);
  });

  it("web practice has TTS and response breakdowns like iOS", () => {
    const drill = read("app/components/PartnerPracticeDrill.tsx");
    const practice = read("app/practice/[lessonId]/page.tsx");
    expect(drill).toContain("SpeechButton");
    expect(drill).toContain("PhraseBreakdownInline");
    expect(practice).toContain("responseBreakdowns");
    expect(practice).toContain('data.source === "ai"');
  });

  it("web lessons inbox supports delete like iOS swipe-delete", () => {
    const source = read("app/lessons/page.tsx");
    expect(source).toContain("deleteLesson");
    expect(source).toContain('method: "DELETE"');
  });

  it("iOS lesson progress + cue dedupe are scoped per teaching language", () => {
    const store = read("native-ios/LanguageOfLove/SessionStore.swift");
    const model = read("native-ios/LanguageOfLove/AppViewModel.swift");

    expect(store).toContain(
      'lol_sent_count_\\(coupleId)_\\(memberId)_\\(LanguageCatalog.normalizeLangCode(language))',
    );
    expect(store).toContain(
      "func usedCueKeys(coupleId: String, memberId: String, language: String)",
    );
    expect(model).toContain("language: spokenLanguageCode()");
  });

  it("web polling propagates language changes from the server", () => {
    const source = read("lib/hooks.ts");
    expect(source).toContain("languagesChanged");
    expect(source).toMatch(/prev\.speaks !== m\.speaks/);
  });
});
