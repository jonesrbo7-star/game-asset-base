import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function sourceFiles(dir, found = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules") continue;
      sourceFiles(full, found);
    } else if (entry.name.endsWith(".js") || entry.name.endsWith(".mjs")) {
      found.push(full);
    }
  }
  return found;
}

test("this module does not import other gameplay modules", () => {
  const banned = [
    "modules/collision",
    "modules/numbers",
    "modules/ai",
    "modules/levels",
    "comet-guard",
    "jingyang",
    "games/comet-guard-assembly",
  ];
  const files = sourceFiles(root).filter((file) => !file.includes(`${path.sep}test${path.sep}`) && !file.includes(`${path.sep}evidence${path.sep}`));
  assert.ok(files.some((file) => file.endsWith(`${path.sep}index.js`)));
  for (const file of files) {
    const text = fs.readFileSync(file, "utf8");
    for (const token of banned) {
      assert.equal(text.includes(token), false, `${path.relative(root, file)} mentions ${token}`);
    }
    const imports = text.match(/from\s+["'][^"']+["']/g) ?? [];
    for (const line of imports) {
      assert.match(line, /from\s+["'](\.\/|node:)/, line);
    }
  }
});
