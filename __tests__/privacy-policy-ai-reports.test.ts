import fs from "fs";
import path from "path";

import policy from "@/constants/privacyPolicy.json";

// privacy-site/build.py writes both the website and constants/privacyPolicy.json.
// Reporting AI answers added a section to the policy, so its Last updated date moved too.

/** The website's policy as plain text (tags dropped, whitespace collapsed). */
const page = fs
  .readFileSync(path.join(__dirname, "..", "privacy-site", "public", "privacy", "index.html"), "utf8")
  .replace(/<[^>]+>/g, "")
  .replace(/\s+/g, " ");
const texts = policy.blocks.map(block => block.text);

describe("privacy policy: reporting AI answers", () => {
  it("is dated with the latest policy change, in the app and on the website", () => {
    expect(texts[1]).toMatch(/^Last updated: December 21, 2026\./);
    expect(page).toContain("Last updated: December 21, 2026.");
  });

  it("has the Reporting AI answers section, in the app and on the website", () => {
    const heading = texts.indexOf("Reporting AI answers");
    expect(heading).toBeGreaterThan(1);
    expect(texts[heading + 1]).toMatch(/^You can report an AI assistant answer, or what Matt said, from the app/);
    expect(page).toContain("Reporting AI answers You can report an AI assistant answer, or what Matt said");
  });
});
