import fs from "fs";
import path from "path";

import policy from "@/constants/privacyPolicy.json";

// privacy-site/build.py writes both the website and constants/privacyPolicy.json.
// These tests catch a hand edit to one of them, and check the disclosures Play review needs.

const site = path.join(__dirname, "..", "privacy-site");
const config = JSON.parse(fs.readFileSync(path.join(site, "config.json"), "utf8")) as { contactEmail: string };
const page = (file: string) => fs.readFileSync(path.join(site, "public", file), "utf8");

const decode = (text: string) =>
  text
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .trim();

/** The same blocks build.py's PolicyText parser extracts: h2, p, dt and dd inside <main>, after the h1. */
function blocksOf(html: string) {
  const main = html.slice(html.indexOf("</h1>"), html.indexOf("</main>"));
  return [...main.matchAll(/<(h2|p|dt|dd)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/g)].map(([, kind, inner]) => ({
    kind,
    text: decode(inner),
  }));
}

const blocks = policy.blocks;
const all = blocks.map(block => block.text).join("\n");
const definition = (term: string) => {
  const index = blocks.findIndex(block => block.kind === "dt" && block.text === term);
  expect(index).toBeGreaterThanOrEqual(0);
  expect(blocks[index + 1].kind).toBe("dd");
  return blocks[index + 1].text;
};

describe("generated privacy policy", () => {
  it("matches the published website block for block", () => {
    expect(blocksOf(page("privacy/index.html"))).toEqual(blocks);
  });

  it("keeps the privacy contact from config.json", () => {
    expect(config.contactEmail).toBe("Rubyrumbleter@proton.me");
    expect(policy.supportEmail).toBe(config.contactEmail);
    expect(blocks[1].text).toContain("Contact: Rubyrumbleter@proton.me.");
  });

  it("has the new Last updated date", () => {
    expect(blocks[1].text).toMatch(/^Last updated: December 18, 2026\./);
    expect(page("privacy/index.html")).toContain("Last updated: December 18, 2026.");
  });

  it("says body measurements are saved privately on the server and deleted with the account", () => {
    const text = definition("Body measurements");
    expect(text).toContain("on our servers");
    expect(text).toContain("They are private");
    expect(text).toContain("deleted when you delete your account");
    expect(all).not.toContain("stay on this device");
  });

  it("describes guest mode: local workouts, the secure guest token, and how long preview usage is kept", () => {
    const text = definition("Guest mode");
    expect(text).toContain("stored only on your device");
    expect(text).toContain("secure storage");
    expect(text).toContain("one-way hash of that token");
    expect(text).toContain("without an expiry date");
    expect(text).toContain("about one hour");
  });

  it("names the push services and what a nudge carries", () => {
    const text = definition("Notifications");
    expect(text).toContain("Expo push service");
    expect(text).toContain("Firebase Cloud Messaging");
    expect(text).toContain("Apple Push Notification service");
    expect(text).toContain("your username and the sender’s username");
  });

  it("lists measurements and push tokens in what account deletion covers", () => {
    const retention = blocks.find(block => block.text.startsWith("Deletion covers"))!.text;
    expect(retention).toContain("body measurements and weigh-in history");
    expect(retention).toContain("push notification tokens");
    expect(all).toContain("Guest mode data is not linked to an account");
  });

  it("no longer describes the member QR scanner, which the app no longer has", () => {
    expect(all).not.toMatch(/QR/);
    expect(page("privacy/index.html")).not.toMatch(/QR scanner/);
  });
});

describe("account deletion page", () => {
  const html = page("delete-account/index.html");

  it("lists body measurements in the data covered", () => {
    expect(html).toContain("body measurements and weigh-in history");
  });

  it("sends deletion requests to the privacy contact", () => {
    expect(html).toContain("mailto:Rubyrumbleter@proton.me");
  });
});
