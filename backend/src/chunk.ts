import type { PdfPage } from "./pdf";

// Splits each page into chunks. A chunk never crosses a page boundary,
// so every chunk has exactly one page number for its citation.

export interface Chunk {
  chunkIndex: number;
  pageNumber: number;
  content: string;
}

const MAX_CHARS = 1200; // roughly 250-300 tokens: small enough to be precise
const OVERLAP_CHARS = 200; // repeat the end of the previous chunk so facts aren't cut in half

export function chunkPages(pages: PdfPage[]): Chunk[] {
  const chunks: Chunk[] = [];

  for (const page of pages) {
    // Split on lines (keeps table rows whole); break very long lines into sentences
    const lines = page.text
      .split("\n")
      .flatMap((line) => (line.length > MAX_CHARS ? splitLongLine(line) : [line]));

    let current: string[] = [];
    let currentLength = 0;

    const flush = () => {
      const content = current.join("\n").trim();
      if (content) chunks.push({ chunkIndex: chunks.length, pageNumber: page.pageNumber, content });
    };

    for (const line of lines) {
      if (currentLength + line.length > MAX_CHARS && current.length > 0) {
        flush();
        // Start the next chunk with the last lines of this one (overlap)
        const overlap: string[] = [];
        let overlapLength = 0;
        for (let i = current.length - 1; i >= 0 && overlapLength + current[i].length <= OVERLAP_CHARS; i--) {
          overlap.unshift(current[i]);
          overlapLength += current[i].length + 1;
        }
        current = overlap;
        currentLength = overlapLength;
      }
      current.push(line);
      currentLength += line.length + 1;
    }
    flush();
  }
  return chunks;
}

function splitLongLine(line: string): string[] {
  const parts: string[] = [];
  let buffer = "";
  for (const sentence of line.split(/(?<=[.!?])\s+/)) {
    if (buffer && buffer.length + sentence.length + 1 > MAX_CHARS) {
      parts.push(buffer);
      buffer = "";
    }
    // A single "sentence" longer than the limit is cut hard
    let rest = sentence;
    while (rest.length > MAX_CHARS) {
      parts.push(rest.slice(0, MAX_CHARS));
      rest = rest.slice(MAX_CHARS);
    }
    buffer = buffer ? `${buffer} ${rest}` : rest;
  }
  if (buffer) parts.push(buffer);
  return parts;
}
