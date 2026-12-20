/**
 * Google Play cleanup of the Android build (fix/android-manifest-cleanup). The android/ project is
 * tracked, so EAS builds use these files as they are: app.json's blockedPermissions only takes
 * effect on a future prebuild, and the tracked manifest must say the same thing.
 */
import { readFileSync } from "fs";
import { join } from "path";

const ROOT = join(__dirname, "..");
const read = (path: string) => readFileSync(join(ROOT, path), "utf8");

const BLOCKED = [
  "android.permission.ACCESS_FINE_LOCATION",
  "android.permission.ACCESS_COARSE_LOCATION",
  "android.permission.SYSTEM_ALERT_WINDOW",
  "android.permission.READ_EXTERNAL_STORAGE",
  "android.permission.WRITE_EXTERNAL_STORAGE",
];

const appJson = JSON.parse(read("app.json")).expo;
const manifest = read("android/app/src/main/AndroidManifest.xml");

/** Every <uses-permission .../> element whose android:name is the given permission. */
const permissionTags = (xml: string, permission: string) =>
  xml.match(new RegExp(`<uses-permission\\s[^>]*android:name="${permission.replace(/\./g, "\\.")}"[^>]*/>`, "g")) ?? [];

describe("Android build cleanup", () => {
  it("names the app UREC Live in app.json and on the launcher", () => {
    expect(appJson.name).toBe("UREC Live");
    expect(read("android/app/src/main/res/values/strings.xml")).toMatch(/<string name="app_name">UREC Live<\/string>/);
  });

  it("blocks location, overlay and storage permissions in app.json", () => {
    expect([...appJson.android.blockedPermissions].sort()).toEqual([...BLOCKED].sort());
  });

  it.each(BLOCKED)("removes %s from the merged manifest, and doesn't request it", (permission) => {
    const tags = permissionTags(manifest, permission);
    expect(tags).toHaveLength(1);
    expect(tags[0]).toContain('tools:node="remove"');
  });

  it("removes LiveKit's screen-share (mediaProjection) service", () => {
    expect(manifest).toMatch(
      /<service\s+android:name="com\.oney\.WebRTCModule\.MediaProjectionService"\s+tools:node="remove"\s*\/>/,
    );
    expect(manifest).not.toMatch(/mediaProjection/);
  });

  it.each(["android.permission.CAMERA", "android.permission.RECORD_AUDIO", "android.permission.INTERNET"])(
    "still requests %s",
    (permission) => {
      const tags = permissionTags(manifest, permission);
      expect(tags).toHaveLength(1);
      expect(tags[0]).not.toContain("tools:node");
    },
  );

  it("keeps Matt's foreground service for the microphone and media playback", () => {
    const matt = read("modules/matt-pocket/android/src/main/AndroidManifest.xml");
    expect(matt).toMatch(
      /<service\s+android:name="edu\.urec\.matt\.MattWorkoutService"[^>]*android:foregroundServiceType="microphone\|mediaPlayback"/,
    );
    for (const permission of [
      "android.permission.FOREGROUND_SERVICE",
      "android.permission.FOREGROUND_SERVICE_MICROPHONE",
      "android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK",
    ]) {
      expect(permissionTags(matt, permission)).toHaveLength(1);
    }
    // Nothing in the app manifest takes Matt's service or permissions away
    expect(manifest).not.toMatch(/MattWorkoutService/);
    expect(manifest).not.toMatch(/FOREGROUND_SERVICE[^"]*"[^>]*tools:node="remove"/);
  });

  it("keeps the notifications plugin, which adds POST_NOTIFICATIONS", () => {
    expect(appJson.plugins).toContain("expo-notifications");
    expect(permissionTags(manifest, "android.permission.POST_NOTIFICATIONS")).toHaveLength(0);
  });
});
