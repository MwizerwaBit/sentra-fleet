/**
 * Narrow leaflet layout (DL 99 x 210 mm), like the paper guides packed with appliances.
 * Blocks: ["band", text] ["h", text] ["p", text] ["steps", [..]] ["bullets", [..]] ["table", [h], [[r]], [%]]
 *         ["warn", text] ["tip", text] ["leds", [[colour, pattern, meaning], ...]] ["space"] ["break"] ["fill", label]
 */
const fs = require("fs");
const path = require("path");
const {
  AlignmentType, BorderStyle, Document, Footer, LevelFormat, Packer, PageBreak, PageNumber, Paragraph,
  ShadingType, Table, TableCell, TableRow, TabStopType, TextRun, WidthType, VerticalAlign,
} = require("docx");

const MAROON = "800000", GREY = "595959", FONT = "Arial";
const PAGE_W = 5613, PAGE_H = 11906, M = 454;          // DL, 8 mm margins
const W = PAGE_W - 2 * M;
const LED_COLOURS = { Red: "C62828", Blue: "1565C0", Green: "2E7D32", All: "800000" };

const runs = (text, base = {}) => text.split(/(\*\*[^*]+\*\*)/).filter(Boolean).map((t) =>
  t.startsWith("**") ? new TextRun({ text: t.slice(2, -2), bold: true, ...base }) : new TextRun({ text: t, ...base }));

const thin = { style: BorderStyle.SINGLE, size: 4, color: "D9C2C2" };
const none = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };

function cell(children, width, opts = {}) {
  return new TableCell({
    width: { size: width, type: WidthType.DXA },
    borders: opts.borders || { top: thin, bottom: thin, left: thin, right: thin },
    shading: opts.fill ? { fill: opts.fill, type: ShadingType.CLEAR, color: "auto" } : undefined,
    margins: { top: 40, bottom: 40, left: 70, right: 70 },
    verticalAlign: opts.vcenter ? VerticalAlign.CENTER : undefined,
    children,
  });
}

function table(headers, rows, pct) {
  const widths = pct.map((p) => Math.round((W * p) / 100));
  widths[widths.length - 1] += W - widths.reduce((a, b) => a + b, 0);
  const para = (t, head) => String(t).split("\n").map((line) => new Paragraph({ spacing: { after: 0, line: 228 }, children: runs(line, head ? { bold: true, color: "FFFFFF", size: 16 } : { size: 16 }) }));
  return new Table({
    width: { size: W, type: WidthType.DXA }, columnWidths: widths,
    rows: [
      ...(headers ? [new TableRow({ tableHeader: true, children: headers.map((h, i) => cell(para(h, true), widths[i], { fill: MAROON })) })] : []),
      ...rows.map((r, ri) => new TableRow({ cantSplit: true, children: r.map((c, i) => cell(para(c), widths[i], { fill: ri % 2 ? "FBF5F5" : undefined })) })),
    ],
  });
}

function ledTable(rows) {
  const widths = [1150, 1250, W - 2400];
  const dot = (colour) => new Paragraph({ spacing: { after: 0 }, children: [
    new TextRun({ text: "● ", color: LED_COLOURS[colour] || MAROON, size: 22 }), new TextRun({ text: colour, bold: true, size: 16 })] });
  return new Table({
    width: { size: W, type: WidthType.DXA }, columnWidths: widths,
    rows: rows.map((r, ri) => new TableRow({ cantSplit: true, children: [
      cell([dot(r[0])], widths[0], { fill: ri % 2 ? "FBF5F5" : undefined, vcenter: true }),
      cell([new Paragraph({ spacing: { after: 0 }, children: runs(r[1], { size: 16, bold: true }) })], widths[1], { fill: ri % 2 ? "FBF5F5" : undefined, vcenter: true }),
      cell([new Paragraph({ spacing: { after: 0, line: 228 }, children: runs(r[2], { size: 16 }) })], widths[2], { fill: ri % 2 ? "FBF5F5" : undefined, vcenter: true }),
    ] })),
  });
}

function box(text, kind) {
  const color = kind === "warn" ? "B3261E" : MAROON;
  const fill = kind === "warn" ? "FDECEA" : "F6EAEA";
  const label = kind === "warn" ? "⚠ WARNING  " : "✓ TIP  ";
  return new Paragraph({
    spacing: { before: 80, after: 120, line: 240 },
    shading: { fill, type: ShadingType.CLEAR, color: "auto" },
    border: { left: { style: BorderStyle.SINGLE, size: 24, color, space: 6 } },
    indent: { left: 120, right: 60 },
    children: [new TextRun({ text: label, bold: true, color, size: 16 }), ...runs(text, { size: 17 })],
  });
}

let numRefs = [];
function blocks(list) {
  const out = [];
  for (const [k, a, b, c] of list) {
    if (k === "band") out.push(new Paragraph({
      spacing: { before: 200, after: 100 }, shading: { fill: MAROON, type: ShadingType.CLEAR, color: "auto" }, keepNext: true,
      indent: { left: 0, right: 0 }, children: [new TextRun({ text: ` ${a.toUpperCase()}`, bold: true, color: "FFFFFF", size: 20, characterSpacing: 20 })],
    }));
    else if (k === "h") out.push(new Paragraph({ spacing: { before: 120, after: 40 }, keepNext: true, children: [new TextRun({ text: a, bold: true, color: MAROON, size: 19 })] }));
    else if (k === "p") out.push(new Paragraph({ spacing: { after: 80, line: 250 }, children: runs(a, { size: 17 }) }));
    else if (k === "bullets") a.forEach((t) => out.push(new Paragraph({ numbering: { reference: "dots", level: 0 }, spacing: { after: 30, line: 240 }, children: runs(t, { size: 17 }) })));
    else if (k === "steps") {
      const ref = `steps${numRefs.length}`; numRefs.push(ref);
      a.forEach((t) => out.push(new Paragraph({ numbering: { reference: ref, level: 0 }, spacing: { after: 40, line: 240 }, children: runs(t, { size: 17 }) })));
    } else if (k === "table") { out.push(table(a, b, c)); out.push(new Paragraph({ spacing: { after: 60 }, children: [] })); }
    else if (k === "leds") { out.push(ledTable(a)); out.push(new Paragraph({ spacing: { after: 60 }, children: [] })); }
    else if (k === "warn" || k === "tip") out.push(box(a, k));
    else if (k === "space") out.push(new Paragraph({ spacing: { after: a || 120 }, children: [] }));
    else if (k === "break") out.push(new Paragraph({ children: [new PageBreak()] }));
    else if (k === "fill") out.push(new Paragraph({
      spacing: { before: 140, after: 0 }, tabStops: [{ type: TabStopType.RIGHT, position: W, leader: "underscore" }],
      children: [new TextRun({ text: a, size: 17 }), new TextRun({ text: "\t", size: 17 })],
    }));
    else throw new Error(`unknown block ${k}`);
  }
  return out;
}

function cover(meta) {
  return [
    new Paragraph({ spacing: { before: 600, after: 0 }, children: [new TextRun({ text: "SENTRA", bold: true, color: MAROON, size: 56, characterSpacing: 80 })] }),
    new Paragraph({ spacing: { after: 60 }, border: { bottom: { style: BorderStyle.SINGLE, size: 18, color: MAROON, space: 4 } }, children: [new TextRun({ text: "BOX", bold: true, color: GREY, size: 28, characterSpacing: 200 })] }),
    new Paragraph({ spacing: { before: 120, after: 0 }, children: [new TextRun({ text: "Vehicle fuel · location · ignition monitor", color: GREY, size: 16 })] }),
    new Paragraph({ spacing: { before: 900, after: 60 }, children: [new TextRun({ text: meta.title, bold: true, size: 40 })] }),
    new Paragraph({ spacing: { after: 500 }, children: [new TextRun({ text: meta.subtitle, color: GREY, size: 20 })] }),
    ...blocks(meta.coverBlocks || []),
    new Paragraph({ spacing: { before: 700, after: 0 }, children: [new TextRun({ text: "Read this guide before use and keep it in the vehicle.", italics: true, size: 15, color: GREY })] }),
    new Paragraph({ children: [new TextRun({ text: `${meta.id} · Version ${meta.version} · ${meta.date}`, size: 14, color: GREY })] }),
    new Paragraph({ children: [new PageBreak()] }),
  ];
}

async function buildLeaflet(meta, content, outDir) {
  numRefs = [];
  const front = cover(meta);          // build the cover first: it may register numbered lists too
  const body = blocks(content);
  const doc = new Document({
    creator: "Sentra Fleet", title: `${meta.title} — ${meta.id}`,
    styles: { default: { document: { run: { font: FONT, size: 17 }, paragraph: { spacing: { after: 80 } } } } },
    numbering: { config: [
      { reference: "dots", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 300, hanging: 200 } } } }] },
      ...numRefs.map((ref) => ({ reference: ref, levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1", alignment: AlignmentType.LEFT, style: { run: { bold: true, color: MAROON }, paragraph: { indent: { left: 300, hanging: 240 } } } }] })),
    ] },
    sections: [{
      properties: { page: { size: { width: PAGE_W, height: PAGE_H }, margin: { top: M, bottom: M + 120, left: M, right: M, footer: 200 } }, titlePage: true },
      footers: {
        default: new Footer({ children: [new Paragraph({
          tabStops: [{ type: TabStopType.RIGHT, position: W }],
          children: [new TextRun({ text: `SENTRA BOX · ${meta.short}`, bold: true, color: MAROON, size: 13 }),
            new TextRun({ children: ["\t", PageNumber.CURRENT], color: GREY, size: 13 })],
        })] }),
        first: new Footer({ children: [new Paragraph({ children: [] })] }),
      },
      children: [...front, ...body],
    }],
  });
  fs.mkdirSync(outDir, { recursive: true });
  const file = path.join(outDir, `${meta.id} ${meta.title}.docx`);
  fs.writeFileSync(file, await Packer.toBuffer(doc));
  return file;
}

module.exports = { buildLeaflet };
