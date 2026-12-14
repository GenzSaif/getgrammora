export interface DiffToken {
  text: string;
  kind: "same" | "add" | "del";
}

/** Word-level diff (LCS) for the corrected view. Common prefix/suffix
 *  are trimmed first, then a flat typed-array DP handles the rest, so
 *  even a full 6,000-character check (~2,400 tokens) diffs correctly
 *  instead of silently showing no highlights. */
export function diffTokens(a: string, b: string): DiffToken[] {
  const ta = a.split(/(\s+)/).filter((t) => t.length > 0);
  const tb = b.split(/(\s+)/).filter((t) => t.length > 0);
  let start = 0;
  while (start < ta.length && start < tb.length && ta[start] === tb[start])
    start += 1;
  let endA = ta.length;
  let endB = tb.length;
  while (endA > start && endB > start && ta[endA - 1] === tb[endB - 1]) {
    endA -= 1;
    endB -= 1;
  }
  const midA = ta.slice(start, endA);
  const midB = tb.slice(start, endB);
  const out: DiffToken[] = [];
  for (let k = 0; k < start; k++) out.push({ text: ta[k] ?? "", kind: "same" });
  if (midA.length === 0 || midB.length === 0) {
    for (const t of midA) out.push({ text: t, kind: "del" });
    for (const t of midB) out.push({ text: t, kind: "add" });
  } else if (midA.length * midB.length > 9_000_000) {
    // Pathological rewrite of a huge text: show the clean version plain
    // rather than freeze the phone. The summary counts this honestly
    // via the word totals, not as "nothing changed".
    for (const t of midA) out.push({ text: t, kind: "del" });
    for (const t of midB) out.push({ text: t, kind: "add" });
  } else {
    const n = midA.length;
    const m = midB.length;
    const width = m + 1;
    const dp = new Uint32Array((n + 1) * width);
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        dp[i * width + j] =
          midA[i] === midB[j]
            ? (dp[(i + 1) * width + j + 1] ?? 0) + 1
            : Math.max(dp[(i + 1) * width + j] ?? 0, dp[i * width + j + 1] ?? 0);
      }
    }
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (midA[i] === midB[j]) {
        out.push({ text: midA[i] ?? "", kind: "same" });
        i++;
        j++;
      } else if ((dp[(i + 1) * width + j] ?? 0) >= (dp[i * width + j + 1] ?? 0)) {
        out.push({ text: midA[i] ?? "", kind: "del" });
        i++;
      } else {
        out.push({ text: midB[j] ?? "", kind: "add" });
        j++;
      }
    }
    while (i < n) out.push({ text: midA[i++] ?? "", kind: "del" });
    while (j < m) out.push({ text: midB[j++] ?? "", kind: "add" });
  }
  for (let k = endA; k < ta.length; k++)
    out.push({ text: ta[k] ?? "", kind: "same" });
  return out;
}

/** Changed-word count for the result summary: within a run of changed
 *  tokens, each replacement counts once — max(words removed, added). */
export function changedWords(tokens: DiffToken[]): number {
  let changed = 0;
  let removed = 0;
  let added = 0;
  const flush = () => {
    changed += Math.max(removed, added);
    removed = 0;
    added = 0;
  };
  for (const t of tokens) {
    if (t.kind === "same") {
      if (t.text.trim()) flush();
      continue;
    }
    if (!t.text.trim()) continue;
    if (t.kind === "del") removed += 1;
    else added += 1;
  }
  flush();
  return changed;
}
