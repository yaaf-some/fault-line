// Fails the build when the first visit gets heavier than it is allowed to be.
import { readdirSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const page = readFileSync("dist/index.html", "utf8");
const linked = [...page.matchAll(/(?:src|href)="[^"]*\/(assets\/[^"]+)"/g)].map(
  (match) => `dist/${match[1]}`,
);
const packed = (files) =>
  files.reduce((total, file) => total + gzipSync(readFileSync(file)).length, 0);

const script = packed(linked.filter((file) => file.endsWith(".js")));
const style = packed(linked.filter((file) => file.endsWith(".css")));
const fonts = readdirSync("dist/assets")
  .filter((name) => name.endsWith(".woff2"))
  .reduce((total, name) => total + readFileSync(`dist/assets/${name}`).length, 0);

const budgets = [
  ["compressed JavaScript", script, 130],
  ["fonts", fonts, 90],
  ["everything before interaction", script + style + fonts + gzipSync(page).length, 350],
];

let over = false;
for (const [name, bytes, limit] of budgets) {
  const kilobytes = bytes / 1000;
  console.log(`${name}: ${kilobytes.toFixed(1)} KB of ${limit} KB`);
  if (!bytes) {
    console.error(`${name} measured as nothing. Check what dist/index.html links to.`);
    over = true;
  }
  if (kilobytes > limit) {
    console.error(`${name} is over budget. Load it later or remove it.`);
    over = true;
  }
}
process.exit(over ? 1 : 0);
