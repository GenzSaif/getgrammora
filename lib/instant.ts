/** Instant on-device fixes — no waiting, shown live while typing.
 *  Each detector is careful about false positives: abbreviations
 *  ("e.g. the"), initials ("A. B. Rahman"), legitimate repeated words
 *  ("had had"), list indentation, URLs and headings must not be
 *  "fixed" into something worse. */

export interface InstantFix {
  id: string;
  label: string;
  count: number;
  apply: (t: string) => string;
}

const LEGIT_REPEATS = new Set(["had had", "that that", "ha ha", "is is"]);
const ABBREVIATIONS = new Set([
  "e.g", "i.e", "etc", "dr", "mr", "mrs", "ms", "prof", "st", "vs",
  "approx", "fig", "no", "al", "inc", "ltd", "jr", "sr",
]);

/** Indices of letters that should start a capitalised sentence. */
function capitalIndices(text: string): number[] {
  const out: number[] = [];
  const re = /(^|[.!?]\s+|\n\s*)([a-z])/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const sep = m[1] ?? "";
    const letterAt = m.index + sep.length;
    if (/^[.!?]/.test(sep)) {
      const before = text.slice(0, m.index);
      if (before.endsWith("..")) continue; // ellipsis, not a new sentence
      const word = before
        .match(/([A-Za-z]+(?:\.[A-Za-z]+)*)$/)?.[1]
        ?.toLowerCase();
      if (word && (ABBREVIATIONS.has(word) || word.length === 1)) continue;
    } else if (sep.includes("\n")) {
      // A new line is only a new sentence after sentence punctuation or
      // a blank line — not every list item or line of a poem.
      const before = text.slice(0, m.index).trimEnd();
      const blankLine = /\n\s*\n/.test(sep);
      if (before && !blankLine && !/[.!?:]$/.test(before)) continue;
    }
    out.push(letterAt);
  }
  return out;
}

/** Positions where a space is missing after punctuation. */
function missingSpaceAt(text: string): number[] {
  const out: number[] = [];
  const re = /([,!?;:])(?=[A-Za-z])|\.(?=[A-Z])/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m[0] === ".") {
      // Initials: "A.B. Rahman" and "U.S.A" keep their tight dots.
      const prev = text[m.index - 1] ?? "";
      const prevPrev = text[m.index - 2] ?? "";
      if (/[A-Z]/.test(prev) && (m.index < 2 || /[\s.]/.test(prevPrev))) continue;
    }
    out.push(m.index + 1);
  }
  return out;
}

export function instantFixes(text: string): InstantFix[] {
  if (!text.trim()) return [];
  const fixes: InstantFix[] = [];
  const count = (re: RegExp) => text.match(re)?.length ?? 0;

  const repeatRe = /\b([A-Za-z]{2,})(\s+\1\b)+/gi;
  const repeats = [...text.matchAll(repeatRe)].filter(
    (m) =>
      !LEGIT_REPEATS.has(
        `${(m[1] ?? "").toLowerCase()} ${(m[1] ?? "").toLowerCase()}`,
      ),
  );
  if (repeats.length)
    fixes.push({
      id: "repeat",
      label: "Repeated word",
      count: repeats.length,
      apply: (t) =>
        t.replace(repeatRe, (whole, word: string) =>
          LEGIT_REPEATS.has(`${word.toLowerCase()} ${word.toLowerCase()}`)
            ? whole
            : word,
        ),
    });

  // Collapse runs of spaces inside a line only — leading indentation
  // (lists, quoted code) is left alone.
  const dbl = count(/(?<=\S)[ \t]{2,}(?=\S)/g);
  if (dbl)
    fixes.push({
      id: "spaces",
      label: "Double spaces",
      count: dbl,
      apply: (t) => t.replace(/(?<=\S)[ \t]{2,}(?=\S)/g, " "),
    });

  const before = count(/[ \t]+([,.!?;:])(?![)\]])/g);
  if (before)
    fixes.push({
      id: "before",
      label: "Space before punctuation",
      count: before,
      apply: (t) => t.replace(/[ \t]+([,.!?;:])(?![)\]])/g, "$1"),
    });

  const missing = missingSpaceAt(text);
  if (missing.length)
    fixes.push({
      id: "after",
      label: "Missing space after punctuation",
      count: missing.length,
      apply: (t) => {
        let out = t;
        for (const at of missingSpaceAt(t).reverse())
          out = out.slice(0, at) + " " + out.slice(at);
        return out;
      },
    });

  const caps = capitalIndices(text);
  if (caps.length)
    fixes.push({
      id: "caps",
      label: "Capital letter to start a sentence",
      count: caps.length,
      apply: (t) => {
        let out = t;
        for (const at of capitalIndices(t).reverse()) {
          out =
            out.slice(0, at) +
            (out[at] ?? "").toUpperCase() +
            out.slice(at + 1);
        }
        return out;
      },
    });

  // Lone "i" is the pronoun — unless it sits in code/math ("i = 0").
  const loneI = [...text.matchAll(/\bi\b/g)].filter((m) => {
    const after = text.slice(m.index + 1).match(/^\s*(.)/)?.[1] ?? "";
    const beforeCh = text.slice(0, m.index).match(/(.)\s*$/)?.[1] ?? "";
    return !/[=+\-*/<>]/.test(after) && !/[=+\-*/<>]/.test(beforeCh);
  });
  if (loneI.length)
    fixes.push({
      id: "lone-i",
      label: "\u201ci\u201d should be \u201cI\u201d",
      count: loneI.length,
      apply: (t) => t.replace(/\bi\b(?![ \t]*[=+\-*/<>])/g, "I"),
    });

  const trimmed = text.trimEnd();
  const lastLine = trimmed.split("\n").pop()?.trim() ?? "";
  const lastToken = lastLine.split(/\s+/).pop() ?? "";
  const looksLikeLink =
    /:\/\//.test(lastToken) ||
    /^www\./i.test(lastToken) ||
    lastToken.includes("@") ||
    /^[\w-]+\.[a-z]{2,}(\/\S*)?$/i.test(lastToken);
  const looksLikeHeading =
    !/[.!?]/.test(trimmed) && lastLine.split(/\s+/).length <= 4;
  const looksLikeListItem = /^[-*\u2022]|^\d+[.)]/.test(lastLine);
  if (
    trimmed.includes(" ") &&
    /[A-Za-z0-9]$/.test(trimmed) &&
    !looksLikeLink &&
    !looksLikeHeading &&
    !looksLikeListItem
  ) {
    fixes.push({
      id: "fullstop",
      label: "Full stop at the end",
      count: 1,
      apply: (t) => t.trimEnd() + ".",
    });
  }
  return fixes;
}
