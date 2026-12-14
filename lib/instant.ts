/**
 * Instant on-device fixes. Deliberately conservative: anything that might be
 * intentional (abbreviations like "e.g.", initials like "A.B. Rahman",
 * "had had", URLs, headings, code like "i = 0") is left alone.
 */

export interface InstantFix {
  label: string;
  count: number;
}

export interface InstantResult {
  fixed: string;
  fixes: InstantFix[];
}

const URL_RE = /(https?:\/\/[^\s]+|www\.[^\s]+|[^\s@]+@[^\s@]+\.[^\s@]+)/gi;
const ABBREVIATIONS = new Set([
  "e.g", "i.e", "etc", "mr", "mrs", "ms", "dr", "prof", "sr", "jr", "vs",
  "approx", "fig", "no", "st", "ave", "dept", "est", "inc", "ltd", "co",
]);
const REPEAT_OK = new Set(["had", "that", "can", "is", "ha", "very"]);

function isHeadingLine(line: string): boolean {
  return /^\s{0,3}#{1,6}\s/.test(line);
}

function fixSegment(segment: string, counts: Map<string, number>): string {
  let out = segment;
  const bump = (label: string, n: number) => {
    if (n > 0) counts.set(label, (counts.get(label) ?? 0) + n);
  };

  // Repeated words ("the the" -> "the"), sparing legitimate pairs.
  out = out.replace(/\b([A-Za-z]+)(\s+)\1\b/gi, (m, word: string) => {
    if (REPEAT_OK.has(word.toLowerCase())) return m;
    bump("Repeated word removed", 1);
    return word;
  });

  // Double spaces (not line-leading indentation).
  out = out.replace(/([^\s]) {2,}/g, (_m, before: string) => {
    bump("Extra spaces removed", 1);
    return `${before} `;
  });

  // Space before punctuation.
  out = out.replace(/\s+([,.!?;:])/g, (_m, p: string) => {
    bump("Space before punctuation removed", 1);
    return p;
  });

  // Lone "i" -> "I", but not code like "i = 0" or "i++".
  out = out.replace(
    /(^|[\s("'])i(?=$|[\s,.!?;:'")])/g,
    (m, before: string, offset: number, whole: string) => {
      const after = whole.slice(offset + m.length).trimStart();
      if (/^[=+<>*/%-]/.test(after)) return m; // code, e.g. "i = 0"
      bump('“i” capitalised', 1);
      return `${before}I`;
    },
  );

  // Sentence capitalisation, skipping abbreviations and initials.
  out = out.replace(
    /(^|[.!?]\s+)([a-z])/g,
    (m, before: string, letter: string, offset: number, whole: string) => {
      // Code like "i = 0" at a sentence start is not a sentence.
      const after = whole.slice(offset + m.length).trimStart();
      if (/^[=+<>*/%-]/.test(after)) return m;
      if (before.trim() !== "") {
        // Look back at the token before the full stop.
        const upto = whole.slice(0, offset);
        const tokenMatch = upto.match(/([A-Za-z]+(?:\.[A-Za-z]+)*)$/);
        const token = tokenMatch ? tokenMatch[1].toLowerCase() : "";
        if (ABBREVIATIONS.has(token)) return m;
        // Initials: "A. rahman" style single capital letter before the stop.
        if (/^[A-Z]$/.test(tokenMatch?.[1] ?? "")) return m;
        // Decimal-ish or version strings handled by \s+ requirement already.
      }
      bump("Sentence capitalised", 1);
      return before + letter.toUpperCase();
    },
  );

  return out;
}

export function instantFixes(text: string): InstantResult {
  if (!text.trim()) return { fixed: text, fixes: [] };
  const counts = new Map<string, number>();

  const lines = text.split("\n");
  const fixedLines = lines.map((line) => {
    if (isHeadingLine(line)) return line;
    // Protect URLs and emails from every fix.
    const parts = line.split(URL_RE);
    return parts
      .map((part, i) => (i % 2 === 1 ? part : fixSegment(part, counts)))
      .join("");
  });

  let fixed = fixedLines.join("\n");

  // Final full stop for a sentence-like ending.
  const trimmed = fixed.trimEnd();
  const lastLine = trimmed.split("\n").pop() ?? "";
  if (
    trimmed.length >= 20 &&
    /\s/.test(lastLine) &&
    /[A-Za-z0-9]$/.test(trimmed) &&
    !isHeadingLine(lastLine) &&
    !/(https?:\/\/|www\.)/.test(lastLine.split(/\s+/).pop() ?? "")
  ) {
    fixed = `${trimmed}.`;
    counts.set("Full stop added", (counts.get("Full stop added") ?? 0) + 1);
  }

  const fixes = [...counts.entries()].map(([label, count]) => ({ label, count }));
  return { fixed, fixes };
}
