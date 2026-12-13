// Build the narrow user leaflets: node build-leaflets.js -> docs/word/SF-QG-*.docx
const path = require("path");
const { buildLeaflet } = require("./leaflet");
const COMMON = { version: "1.0", date: "December 2026" };
(async () => {
  for (const f of ["qg-01-user-guide.js", "qg-02-troubleshooting.js"]) {
    const { meta, content } = require(path.join(__dirname, f));
    console.log("built", path.basename(await buildLeaflet({ ...COMMON, ...meta }, content, path.join(__dirname, "..", "word"))));
  }
})().catch((e) => { console.error(e); process.exit(1); });
