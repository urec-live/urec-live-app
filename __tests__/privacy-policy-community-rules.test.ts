import fs from "fs";
import path from "path";

import policy from "@/constants/privacyPolicy.json";

// privacy-site/build.py writes both the website and constants/privacyPolicy.json.
// The community rules added a line to the policy, so its Last updated date moved too.

/** The website's policy as plain text (tags dropped, whitespace collapsed). */
const page = fs
  .readFileSync(path.join(__dirname, "..", "privacy-site", "public", "privacy", "index.html"), "utf8")
  .replace(/<[^>]+>/g, "")
  .replace(/\s+/g, " ");
const texts = policy.blocks.map(block => block.text);

describe("privacy policy: community rules", () => {
  it("is dated with the latest policy change, in the app and on the website", () => {
    expect(texts[1]).toMatch(/^Last updated: December 21, 2026\./);
    expect(page).toContain("Last updated: December 21, 2026.");
  });

  it("says which rules version a member agreed to is stored", () => {
    const line = "We also store which version of the community rules you agreed to.";
    expect(texts.some(text => text.includes(line))).toBe(true);
    expect(page).toContain(line);
  });
});
