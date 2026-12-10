import path from "node:path";

// pdfjs needs the standard PDF fonts to measure text in many PDFs.
// It wants a path ending in "/" (forward slash, even on Windows).
const STANDARD_FONTS_DIR =
  path
    .join(path.dirname(require.resolve("pdfjs-dist/package.json")), "standard_fonts")
    .replaceAll("\\", "/") + "/";

// Turns a PDF file into plain text, one entry per page.
// We rebuild lines from the x/y position of each piece of text, so that
// table rows stay on one line and columns are separated by " | ".

export interface PdfPage {
  pageNumber: number; // 1-based, used in citations
  text: string;
}

interface TextPiece {
  str: string;
  x: number;
  y: number;
  width: number;
}

// Pieces whose y differs by less than this are treated as the same line
const SAME_LINE_TOLERANCE = 3;
// A horizontal gap wider than this between two pieces is treated as a column break
const COLUMN_GAP = 8;

export async function parsePdf(data: Uint8Array): Promise<PdfPage[]> {
  // pdfjs-dist is ESM-only, so it is loaded with a dynamic import
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");

  const loadingTask = pdfjs.getDocument({
    data,
    disableFontFace: true,
    useSystemFonts: false,
    standardFontDataUrl: STANDARD_FONTS_DIR,
  });
  const doc = await loadingTask.promise;

  const pages: PdfPage[] = [];
  try {
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();

      const pieces: TextPiece[] = [];
      for (const item of content.items) {
        if (!("str" in item) || item.str.trim() === "") continue;
        pieces.push({
          str: item.str,
          x: item.transform[4],
          y: item.transform[5],
          width: item.width,
        });
      }
      pages.push({ pageNumber: i, text: piecesToText(pieces) });
      page.cleanup();
    }
  } finally {
    await loadingTask.destroy();
  }
  return pages;
}

function piecesToText(pieces: TextPiece[]): string {
  // Top of the page first (PDF y grows upwards), then left to right
  pieces.sort((a, b) => b.y - a.y || a.x - b.x);

  const lines: TextPiece[][] = [];
  for (const piece of pieces) {
    const line = lines[lines.length - 1];
    if (line && Math.abs(line[0].y - piece.y) < SAME_LINE_TOLERANCE) {
      line.push(piece);
    } else {
      lines.push([piece]);
    }
  }

  return lines
    .map((line) => {
      line.sort((a, b) => a.x - b.x);
      let text = "";
      let prevEnd: number | null = null;
      for (const piece of line) {
        if (prevEnd !== null) {
          const gap = piece.x - prevEnd;
          if (gap > COLUMN_GAP) text += " | ";
          else if (gap > 1 && !text.endsWith(" ") && !piece.str.startsWith(" ")) text += " ";
        }
        text += piece.str;
        prevEnd = piece.x + piece.width;
      }
      return text.replace(/\s+/g, " ").trim();
    })
    .filter((line) => line.length > 0)
    .join("\n");
}
