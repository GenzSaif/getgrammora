export interface TextStats {
  words: number;
  characters: number;
  sentences: number;
  readingSeconds: number;
  readability: string | null;
}

function countSyllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return 0;
  if (w.length <= 3) return 1;
  const groups = w
    .replace(/(?:[^laeiouy]e|ed|es)$/, "")
    .replace(/^y/, "")
    .match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

export function textStats(text: string): TextStats {
  const trimmed = text.trim();
  const words = trimmed ? trimmed.split(/\s+/).filter(Boolean) : [];
  const sentenceMatches = trimmed.match(/[^.!?]+[.!?]+/g);
  const sentences = trimmed
    ? Math.max(1, sentenceMatches ? sentenceMatches.length : 1)
    : 0;

  let readability: string | null = null;
  const hasBangla = /[\u0980-\u09FF]/.test(text);
  if (words.length >= 20 && !hasBangla) {
    const syllables = words.reduce((sum, w) => sum + countSyllables(w), 0);
    const grade =
      0.39 * (words.length / sentences) +
      11.8 * (syllables / words.length) -
      15.59;
    const g = Math.max(1, Math.round(grade));
    const label =
      g <= 6 ? "Very easy to read" :
      g <= 9 ? "Easy to read" :
      g <= 12 ? "Fairly easy to read" :
      g <= 16 ? "Fairly hard to read" :
      "Hard to read";
    readability = `${label} · grade ${g} level`;
  }

  return {
    words: words.length,
    characters: text.length,
    sentences,
    readingSeconds: Math.round((words.length / 200) * 60),
    readability,
  };
}

export function formatReadingTime(seconds: number): string {
  if (seconds < 5) return "a few seconds";
  if (seconds < 60) return `${seconds} sec read`;
  const mins = Math.round(seconds / 60);
  return `${mins} min read`;
}
