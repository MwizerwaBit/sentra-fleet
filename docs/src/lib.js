/**
 * Sentra Fleet document kit: one look for every Word document (maroon, A4, cover, revision table, contents).
 * A document is a list of blocks:
 *   ["h1", text] ["h2", text] ["h3", text] ["p", text] ["bullets", [..]] ["numbers", [..]]
 *   ["table", [headers], [[row], ...], [widths in %]?] ["note", text] ["warn", text] ["code", text] ["break"]
 * Inline: **bold**, `code`.
 */
const fs = require("fs");
const path = require("path");
const {
  AlignmentType, BorderStyle, Document, Footer, Header, HeadingLevel, LevelFormat, Packer, PageBreak, PageNumber,
  Paragraph, ShadingType, Table, TableCell, TableOfContents, TableRow, TabStopType, TextRun, WidthType,
} = require("docx");

const MAROON = "800000";
const MAROON_LIGHT = "F6EAEA";
const GREY = "595959";
const FONT = "Calibri";
const PAGE_W = 11906, MARGIN = 1134;                   // A4, 2 cm margins
const CONTENT_W = PAGE_W - 2 * MARGIN;                 // 9638 DXA

function runs(text, base = {}) {
  const out = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(new TextRun({ text: text.slice(last, m.index), ...base }));
    const t = m[0];
    if (t.startsWith("**")) out.push(new TextRun({ text: t.slice(2, -2), bold: true, ...base }));
    else out.push(new TextRun({ text: t.slice(1, -1), font: "Consolas", size: 19, color: "5C0000", ...base }));
    last = m.index + t.length;
  }
  if (last < text.length) out.push(new TextRun({ text: text.slice(last), ...base }));
  return out;
}

const border = { style: BorderStyle.SINGLE, size: 4, color: "D9C2C2" };
const borders = { top: border, bottom: border, left: border, right: border };

function table(headers, rows, pct) {
  const n = headers.length;
  const widths = (pct || headers.map(() => 100 / n)).map((p) => Math.round((CONTENT_W * p) / 100));
  widths[n - 1] += CONTENT_W - widths.reduce((a, b) => a + b, 0);
  const cell = (text, i, head, zebra) => new TableCell({
    width: { size: widths[i], type: WidthType.DXA },
    borders,
    shading: head ? { fill: MAROON, type: ShadingType.CLEAR, color: "auto" } : zebra ? { fill: "FBF5F5", type: ShadingType.CLEAR, color: "auto" } : undefined,
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    children: String(text).split("\n").map((line) => new Paragraph({
      spacing: { before: 0, after: 0 },
      children: runs(line, head ? { bold: true, color: "FFFFFF", size: 19 } : { size: 19 }),
    })),
  });
  return new Table({
    width: { size: CONTENT_W, type: WidthType.DXA },
    columnWidths: widths,
    rows: [
      new TableRow({ tableHeader: true, children: headers.map((h, i) => cell(h, i, true)) }),
      ...rows.map((r, ri) => new TableRow({ cantSplit: true, children: r.map((c, i) => cell(c, i, false, ri % 2 === 1)) })),
    ],
  });
}

function callout(text, kind) {
  const color = kind === "warn" ? "B3261E" : MAROON;
  const fill = kind === "warn" ? "FDECEA" : MAROON_LIGHT;
  const label = kind === "warn" ? "Caution: " : "Note: ";
  return new Paragraph({
    spacing: { before: 120, after: 160 },
    shading: { fill, type: ShadingType.CLEAR, color: "auto" },
    border: { left: { style: BorderStyle.SINGLE, size: 24, color, space: 8 } },
    indent: { left: 160, right: 160 },
    children: [new TextRun({ text: label, bold: true, color }), ...runs(text)],
  });
}

function blocks(list) {
  const out = [];
  for (const b of list) {
    const [kind, a, c, d] = b;
    if (kind === "h1") out.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(a)] }));
    else if (kind === "h2") out.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(a)] }));
    else if (kind === "h3") out.push(new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun(a)] }));
    else if (kind === "p") out.push(new Paragraph({ children: runs(a) }));
    else if (kind === "bullets") a.forEach((t) => out.push(new Paragraph({ numbering: { reference: "bullets", level: 0 }, children: runs(t) })));
    else if (kind === "numbers") {
      const ref = `num${out.length}`;
      numberingRefs.push(ref);
      a.forEach((t) => out.push(new Paragraph({ numbering: { reference: ref, level: 0 }, children: runs(t) })));
    } else if (kind === "table") { out.push(table(a, c, d)); out.push(new Paragraph({ spacing: { after: 80 }, children: [] })); }
    else if (kind === "note" || kind === "warn") out.push(callout(a, kind));
    else if (kind === "code") {
      a.split("\n").forEach((line, i, arr) => out.push(new Paragraph({
        shading: { fill: "F4F2F1", type: ShadingType.CLEAR, color: "auto" },
        spacing: { before: i === 0 ? 80 : 0, after: i === arr.length - 1 ? 160 : 0, line: 240 },
        indent: { left: 160 },
        children: [new TextRun({ text: line || " ", font: "Consolas", size: 17 })],
      })));
    } else if (kind === "break") out.push(new Paragraph({ children: [new PageBreak()] }));
    else throw new Error(`unknown block ${kind}`);
  }
  return out;
}

let numberingRefs = [];

function cover(meta) {
  const line = (label, value) => new Paragraph({
    spacing: { after: 60 },
    tabStops: [{ type: TabStopType.LEFT, position: 2600 }],
    children: [new TextRun({ text: label, color: GREY }), new TextRun({ text: `\t${value}` })],
  });
  return [
    new Paragraph({ spacing: { before: 2200, after: 0 }, children: [new TextRun({ text: "SENTRA FLEET", bold: true, color: MAROON, size: 28, characterSpacing: 60 })] }),
    new Paragraph({ spacing: { after: 400 }, border: { bottom: { style: BorderStyle.SINGLE, size: 18, color: MAROON, space: 6 } }, children: [new TextRun({ text: "Vehicle fuel, location and ignition monitoring", color: GREY, size: 22 })] }),
    new Paragraph({ spacing: { after: 200 }, children: [new TextRun({ text: meta.title, bold: true, size: 56, color: "1F1A1A" })] }),
    new Paragraph({ spacing: { after: 900 }, children: [new TextRun({ text: meta.subtitle, size: 26, color: GREY })] }),
    line("Document", `${meta.id} · Document ${meta.number} of the documentation set`),
    line("Version", `${meta.version} (${meta.status})`),
    line("Date", meta.date),
    line("Audience", meta.audience),
    line("Source of truth", "github.com/MwizerwaBit/sentra-fleet (branch feature/foundation)"),
    new Paragraph({ spacing: { before: 1600 }, children: [new TextRun({ text: "Confidential — internal engineering document.", italics: true, color: GREY, size: 18 })] }),
    new Paragraph({ children: [new PageBreak()] }),
    new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun("Document control")] }),
    table(["Version", "Date", "Change", "Author"], meta.revisions || [[meta.version, meta.date, "First issue, written from the code in the repository", "Sentra engineering"]], [12, 18, 50, 20]),
    new Paragraph({ spacing: { before: 240 }, children: runs("**Related documents:** " + (meta.related || "see the documentation index (Document 0).")) }),
    new Paragraph({ spacing: { before: 360 }, heading: HeadingLevel.HEADING_1, children: [new TextRun("Contents")] }),
    new TableOfContents("Contents", { hyperlink: true, headingStyleRange: "1-2" }),
    new Paragraph({ children: [new PageBreak()] }),
  ];
}

async function build(meta, content, outDir) {
  numberingRefs = [];
  const body = blocks(content);
  const numbering = {
    config: [
      { reference: "bullets", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 270 } } } }] },
      ...numberingRefs.map((ref) => ({ reference: ref, levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 300 } } } }] })),
    ],
  };
  const heading = (size, before, after, color = MAROON) => ({ run: { font: FONT, size, bold: true, color }, paragraph: { spacing: { before, after }, keepNext: true, keepLines: true } });
  const doc = new Document({
    creator: "Sentra Fleet",
    title: `${meta.title} — ${meta.id}`,
    description: meta.subtitle,
    features: { updateFields: true },
    styles: {
      default: { document: { run: { font: FONT, size: 22 }, paragraph: { spacing: { after: 120, line: 276 } } } },
      paragraphStyles: [
        { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true, ...heading(32, 360, 160), paragraph: { ...heading(32, 360, 160).paragraph, outlineLevel: 0 } },
        { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true, ...heading(26, 240, 100), paragraph: { ...heading(26, 240, 100).paragraph, outlineLevel: 1 } },
        { id: "Heading3", name: "Heading 3", basedOn: "Normal", next: "Normal", quickFormat: true, ...heading(23, 180, 80, "5C0000"), paragraph: { ...heading(23, 180, 80).paragraph, outlineLevel: 2 } },
      ],
    },
    numbering,
    sections: [{
      properties: { page: { size: { width: PAGE_W, height: 16838 }, margin: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN } }, titlePage: true },
      headers: {
        default: new Header({ children: [new Paragraph({
          border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: MAROON, space: 4 } },
          tabStops: [{ type: TabStopType.RIGHT, position: CONTENT_W }],
          children: [new TextRun({ text: "SENTRA FLEET", bold: true, color: MAROON, size: 16 }), new TextRun({ text: `\t${meta.title} · ${meta.id} v${meta.version}`, color: GREY, size: 16 })],
        })] }),
        first: new Header({ children: [new Paragraph({ children: [] })] }),
      },
      footers: {
        default: new Footer({ children: [new Paragraph({
          tabStops: [{ type: TabStopType.RIGHT, position: CONTENT_W }],
          children: [new TextRun({ text: "Confidential", color: GREY, size: 16 }), new TextRun({ children: ["\tPage ", PageNumber.CURRENT, " of ", PageNumber.TOTAL_PAGES], color: GREY, size: 16 })],
        })] }),
        first: new Footer({ children: [new Paragraph({ children: [] })] }),
      },
      children: [...cover(meta), ...body],
    }],
  });
  const file = path.join(outDir, `${meta.id} ${meta.title.replace(/[\/:*?"<>|,]+/g, " ").replace(/\s+/g, " ").trim()}.docx`);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(file, await Packer.toBuffer(doc));
  return file;
}

module.exports = { build };
