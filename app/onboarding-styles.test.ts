import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const appDir = join(process.cwd(), "app");

function readCss(name: string): string {
  return readFileSync(join(appDir, name), "utf8");
}

describe("onboarding step heading styles", () => {
  it("uses onboarding-step-heading class, not legacy onboarding-title", () => {
    const page = readFileSync(join(appDir, "page.tsx"), "utf8");
    expect(page).not.toMatch(/onboarding-title/);
    expect(page).toMatch(/onboarding-step-heading/);
  });

  it("forces normal weight and style on onboarding step headings", () => {
    const onboarding = readCss("onboarding.css");
    expect(onboarding).toMatch(/h1\.onboarding-step-heading/);
    expect(onboarding).toMatch(/font-weight:\s*400\s*!important/);
    expect(onboarding).toMatch(/font-style:\s*normal\s*!important/);
    expect(onboarding).not.toMatch(/onboarding-title/);
  });

  it("does not define bold or italic onboarding h1 rules in language-exchange.css", () => {
    const exchange = readCss("language-exchange.css");
    expect(exchange).not.toMatch(/\.onboarding h1/);
    expect(exchange).not.toMatch(/onboarding-title/);
  });
});
