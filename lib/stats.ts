export interface TextStats {
  words: number;
  chars: number;
  sentences: number;
  readability: number | null;
  grade: number | null;
  readSecs: number;
}

export function textStats(text: string): TextStats {
  const trimmed = text.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  // Abbreviations ("Dr.", "e.g.") and decimals are not sentence ends.
  const forSentences = trimmed
    .replace(/\b(?:e\.g|i\.e|etc|dr|mr|mrs|ms|prof|st|vs|approx|fig|no)\./gi, "x")
    .replace(/\b[A-Z]\./g, "x")
    .replace(/(\d)\.(\d)/g, "$1x$2");
  const sentences = trimmed
    ? (forSentences.match(/[.!?]+(?=\s|$)/g) ?? []).length || 1
    : 0;
  const syllables = trimmed
    ? trimmed
        .toLowerCase()
        .split(/\s+/)
        .reduce((n, w) => {
          const letters = w.replace(/[^a-z]/g, "");
          const groups = letters.match(/[aeiouy]+/g);
          let count = groups ? groups.length : 1;
          // Silent final "e" ("make", "please") is not a syllable.
          if (
            count > 1 &&
            /[^aeiouy]e$/.test(letters) &&
            !/[^aeiouy]le$/.test(letters)
          )
            count -= 1;
          return n + Math.max(1, count);
        }, 0)
    : 0;
  let readability: number | null = null;
  let grade: number | null = null;
  // Flesch scores only mean anything for Latin-script English — showing a
  // "grade level" for Bangla text would be invented nonsense.
  const latinLetters = (trimmed.match(/[A-Za-z]/g) ?? []).length;
  const allLetters = (trimmed.match(/\p{L}/gu) ?? []).length;
  const mostlyLatin = allLetters > 0 && latinLetters / allLetters > 0.8;
  if (words >= 10 && sentences > 0 && mostlyLatin) {
    const ease =
      206.835 - 1.015 * (words / sentences) - 84.6 * (syllables / words);
    readability = Math.max(0, Math.min(100, Math.round(ease)));
    const fk = 0.39 * (words / sentences) + 11.8 * (syllables / words) - 15.59;
    grade = Math.max(1, Math.min(16, Math.round(fk)));
  }
  const readSecs = words > 0 ? Math.max(1, Math.round((words / 200) * 60)) : 0;
  return { words, chars: text.length, sentences, readability, grade, readSecs };
}

export function readabilityLabel(score: number): string {
  if (score >= 80) return "Very easy to read";
  if (score >= 60) return "Easy to read";
  if (score >= 45) return "Fairly clear";
  if (score >= 30) return "A bit hard to read";
  return "Hard to read";
}

export function scoreLabel(score: number): string {
  if (score >= 90) return "Excellent writing";
  if (score >= 75) return "Good — a few small fixes";
  if (score >= 55) return "Understandable, needs work";
  if (score >= 35) return "Many mistakes to fix";
  return "Hard to understand — let's clean it up";
}

/** Where the detected tone sits on a formal→casual scale (0–4), from the
 *  model's own tone words. Null when the tone doesn't map clearly —
 *  then no meter is shown rather than inventing a position. */
export function tonePosition(tone: string): number | null {
  const t = tone.toLowerCase();
  // "informal" contains "formal" — check the casual end first and use
  // word boundaries so the meter never points the wrong way.
  if (/\bcasual\b|\binformal\b|playful|relaxed|conversational/.test(t)) return 4;
  if (/\bformal\b|professional|official|academic/.test(t)) return 0;
  if (/polite|respectful|courteous|serious/.test(t)) return 1;
  if (/neutral|clear|informative|direct|balanced/.test(t)) return 2;
  if (/friendly|warm|kind|gentle/.test(t)) return 3;
  return null;
}
