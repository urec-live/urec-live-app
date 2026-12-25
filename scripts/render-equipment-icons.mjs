// Draws the map's round equipment badges (GLYPHS in constants/equipmentDrawings.ts, in the colors of
// utils/equipmentKind.ts) as bitmaps in assets/equipment/. Run it after changing an icon or a color:
//   node scripts/render-equipment-icons.mjs
// Needs Node 22.18+ (it imports the .ts files) and Chrome; set CHROME to its path if it isn't found.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const root = join(import.meta.dirname, "..");
const load = (file) => import(pathToFileURL(join(root, file)).href);
const { GLYPHS, wrapBadge } = await load("constants/equipmentDrawings.ts");
const { kindColor } = await load("utils/equipmentKind.ts");
// Read as text: that file imports React Native code, which Node can't load.
const outOfOrder = readFileSync(join(root, "constants/machineStatus.ts"), "utf8").match(/OUT_OF_ORDER_COLOR = "(#\w+)"/)[1];
const chrome = [
  process.env.CHROME,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
].find((path) => path && existsSync(path));
if (!chrome) throw new Error("Chrome not found: set CHROME to its path");

const DP = 40;
// Phones use @3x; the plain size is there because Jest only finds an image that has one.
const FILES = [
  ["", DP],
  ["@3x", DP * 3],
];
const badges = Object.entries(GLYPHS).flatMap(([name, glyph]) =>
  FILES.map(([suffix, size]) => ({
    file: `${name}${suffix}.png`,
    size,
    svg: wrapBadge(glyph, name === "wrench" ? outOfOrder : kindColor(name)).replace("<svg", `<svg width="${size}" height="${size}"`),
  })),
);
const page = `<body><script>
Promise.all(${JSON.stringify(badges)}.map(async ({ file, size, svg }) => {
  const image = new Image(size, size);
  image.src = "data:image/svg+xml," + encodeURIComponent(svg);
  await image.decode();
  const canvas = Object.assign(document.createElement("canvas"), { width: size, height: size });
  canvas.getContext("2d").drawImage(image, 0, 0, size, size);
  return "[" + file + "=" + canvas.toDataURL("image/png").split(",")[1] + "]";
})).then((icons) => { document.body.textContent = icons.join(""); });
</script></body>`;

const temp = mkdtempSync(join(tmpdir(), "equipment-icons-"));
try {
  writeFileSync(join(temp, "icons.html"), page);
  const dom = execFileSync(
    chrome,
    ["--headless", "--disable-gpu", `--user-data-dir=${join(temp, "profile")}`, "--virtual-time-budget=5000", "--dump-dom", pathToFileURL(join(temp, "icons.html")).href],
    { encoding: "utf8", maxBuffer: 1 << 26, stdio: ["ignore", "pipe", "ignore"] },
  );
  const icons = [...dom.matchAll(/\[([a-z@\d.]+)=([A-Za-z0-9+/=]+)\]/g)];
  if (icons.length !== badges.length) throw new Error(`Chrome drew ${icons.length} of ${badges.length} icons`);
  const out = join(root, "assets/equipment");
  mkdirSync(out, { recursive: true });
  for (const [, file, png] of icons) writeFileSync(join(out, file), Buffer.from(png, "base64"));
  console.log(`Wrote ${icons.length} files to assets/equipment`);
} finally {
  rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
