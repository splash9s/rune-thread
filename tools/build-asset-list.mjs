// Writes data/asset-list.json: the pictures and sounds the game uses, for the background download in the Android app
// (js/asset-download.js). Run again after adding or removing art, then commit the new list:
//   node tools/build-asset-list.mjs
// A file is listed when the code names it (by path or file name), or when the code builds paths in its folder
// (e.g. `assets/items/${name}.png`). Only files in git are listed (the site is deployed from git).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const git = (args) => execSync(`git ls-files ${args}`, { cwd: root }).toString().trim().split("\n").filter(Boolean);
const files = git("assets sound");
const code = git("index.html style.css game.js css js data")
  .filter((f) => /\.(html|css|js|json)$/.test(f) && f !== "data/asset-list.json")
  .map((f) => fs.readFileSync(path.join(root, f), "utf8"))
  .join("\n");

const list = [];
let bytes = 0;
for (const f of files) {
  const dir = path.posix.dirname(f);
  const used = code.includes(f) || code.includes(path.posix.basename(f))
    || code.includes(dir + "/") || code.includes(dir.replace(/^assets\//, "") + "/");
  if (!used) continue;
  list.push("/" + f);
  bytes += fs.statSync(path.join(root, f)).size;
}
const v = crypto.createHash("sha1").update(list.join("\n")).digest("hex").slice(0, 12);
fs.writeFileSync(path.join(root, "data", "asset-list.json"), JSON.stringify({ v, bytes, files: list }) + "\n");
console.log(`data/asset-list.json: ${list.length} files, ${(bytes / 1048576).toFixed(1)} MB (list ${v}).`);
