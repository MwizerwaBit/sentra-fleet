// Build all Word documents: node build.js  ->  docs/word/*.docx
const path = require("path");
const fs = require("fs");
const { build } = require("./lib");
const COMMON = { version: "1.0", status: "Draft for review", date: "12 December 2026" };
(async () => {
  const only = process.argv[2];
  const files = fs.readdirSync(__dirname).filter((f) => /^\d\d-.*\.js$/.test(f) && (!only || f.startsWith(only))).sort();
  for (const f of files) {
    const { meta, content } = require(path.join(__dirname, f));
    const out = await build({ ...COMMON, ...meta }, content, path.join(__dirname, "..", "word"));
    console.log("built", path.basename(out));
  }
})().catch((e) => { console.error(e); process.exit(1); });
