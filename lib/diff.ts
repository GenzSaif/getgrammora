export interface DiffSegment {
  text: string;
  type: "same" | "added" | "removed";
}

function tokenize(text: string): string[] {
  return text.split(/(\s+)/).filter((t) => t.length > 0);
}

/** Word-level diff via LCS. Falls back to plain text for very long inputs. */
export function diffWords(original: string, corrected: string): DiffSegment[] {
  const a = tokenize(original);
  const b = tokenize(corrected);
  if (a.length > 1200 || b.length > 1200) {
    return [{ text: corrected, type: "same" }];
  }
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0),
  );
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] =
        a[i] === b[j]
          ? dp[i + 1][j + 1] + 1
          : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const segments: DiffSegment[] = [];
  const push = (text: string, type: DiffSegment["type"]) => {
    const last = segments[segments.length - 1];
    if (last && last.type === type) last.text += text;
    else segments.push({ text, type });
  };
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      push(a[i], "same");
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      push(a[i], "removed");
      i++;
    } else {
      push(b[j], "added");
      j++;
    }
  }
  while (i < m) push(a[i++], "removed");
  while (j < n) push(b[j++], "added");
  return segments;
}

export function wordsChanged(segments: DiffSegment[]): number {
  let count = 0;
  for (const seg of segments) {
    if (seg.type === "same") continue;
    count += seg.text.split(/\s+/).filter(Boolean).length;
  }
  return count;
}
