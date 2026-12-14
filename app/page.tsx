"use client";

/**
 * Grammora — public website. This is the same Grammora as the app:
 * same layout, colours, words and behaviour. Everything personal
 * (draft, history, settings) lives in this visitor's browser only;
 * checks go through the server route in app/api/check.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import {
  CHAR_LIMIT,
  EXAMPLES,
  MODES,
  type Check,
  type CheckResult,
  type Mode,
  type Suggestion,
  type Tab,
  type Theme,
  type Variant,
} from "@/lib/types";
import { instantFixes } from "@/lib/instant";
import { changedWords, diffTokens } from "@/lib/diff";
import {
  readabilityLabel,
  scoreLabel,
  textStats,
  tonePosition,
} from "@/lib/stats";

const MAX_CHARS = CHAR_LIMIT;

/** localStorage can throw (private mode, storage full) — never let a
 *  draft save crash the editor. */
function lsGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function lsSet(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}
function lsRemove(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* nothing to clean */
  }
}

const TYPE_STYLE: Record<
  Suggestion["type"],
  { label: string; color: string; bg: string }
> = {
  grammar: { label: "Grammar", color: "var(--type-grammar)", bg: "var(--type-grammar-bg)" },
  spelling: { label: "Spelling", color: "var(--type-spelling)", bg: "var(--type-spelling-bg)" },
  punctuation: { label: "Punctuation", color: "var(--type-punctuation)", bg: "var(--type-punctuation-bg)" },
  clarity: { label: "Clarity", color: "var(--type-clarity)", bg: "var(--type-clarity-bg)" },
  tone: { label: "Tone", color: "var(--type-tone)", bg: "var(--type-tone-bg)" },
};

function Icon({ d, size = 20 }: { d: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={d} />
    </svg>
  );
}
const I = {
  pen: "M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z",
  check: "M20 6 9 17l-5-5",
  copy: "M8 8h12v12H8z M4 4h12v12",
  trash: "M3 6h18 M8 6V4h8v2 M6 6l1 14h10l1-14",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M12 7v5l3 2",
  gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z M19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2Z",
  sun: "M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z M12 2v2 M12 20v2 M4.9 4.9l1.4 1.4 M17.7 17.7l1.4 1.4 M2 12h2 M20 12h2 M4.9 19.1l1.4-1.4 M17.7 6.3l1.4-1.4",
  moon: "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z",
  paste: "M8 2h8v4H8z M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2",
  x: "M18 6 6 18 M6 6l12 12",
  search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z M21 21l-4.3-4.3",
  spark: "M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4Z M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8Z",
  redo: "M21 12a9 9 0 1 1-2.6-6.4 M21 3v6h-6",
  download: "M12 3v12 M6 10l6 6 6-6 M4 21h16",
  share: "M12 15V3 M7 7l5-4 5 4 M5 12v8h14v-8",
  undo: "M9 14 4 9l5-5 M4 9h10a6 6 0 0 1 0 12h-3",
};

function ScoreRing({ score }: { score: number }) {
  const r = 30;
  const c = 2 * Math.PI * r;
  // The number is always the true score; only the ring sweeps in.
  const [swept, setSwept] = useState(false);
  useEffect(() => {
    setSwept(false);
    const timer = window.setTimeout(() => setSwept(true), 60);
    return () => window.clearTimeout(timer);
  }, [score]);
  const stroke =
    score >= 75 ? "url(#score-grad)" : score >= 50 ? "var(--warn)" : "var(--danger)";
  return (
    <div
      className="score-ring"
      role="img"
      aria-label={`Writing score ${score} out of 100`}
    >
      <svg width="84" height="84" viewBox="0 0 84 84">
        <defs>
          <linearGradient id="score-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="var(--accent)" />
            <stop offset="100%" stopColor="var(--accent-2)" />
          </linearGradient>
        </defs>
        <circle cx="42" cy="42" r={r} fill="none" stroke="var(--border)" strokeWidth="7" />
        <circle
          cx="42"
          cy="42"
          r={r}
          fill="none"
          stroke={stroke}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (c * (swept ? score : 0)) / 100}
          style={{ transition: "stroke-dashoffset .8s cubic-bezier(0.22, 1, 0.36, 1)" }}
        />
      </svg>
      <div className="score-ring-num">
        <span className="num">{score}</span>
        <span className="of">/ 100</span>
      </div>
    </div>
  );
}

type Handled = Record<string, "accepted" | "dismissed">;

interface Snapshot {
  text: string;
  checkId: string | null;
  mode: Mode;
  variant: Variant;
  handled: Handled;
}

function isMode(value: string | null): value is Mode {
  return MODES.some((m) => m.id === value);
}

function loadChecks(): Check[] {
  try {
    const raw = lsGet("grammora-checks");
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Check[];
    if (!Array.isArray(parsed)) return [];
    // A check left "pending" by a closed tab can never finish — show it
    // as failed so Try again is offered instead of a spinner forever.
    return parsed
      .filter((c) => c && typeof c.id === "string" && typeof c.original === "string")
      .map((c) =>
        c.status === "pending"
          ? {
              ...c,
              status: "failed" as const,
              error: "That check was interrupted. Your text is safe — try again.",
            }
          : c,
      );
  } catch {
    return [];
  }
}

export default function Home() {
  const [tab, setTab] = useState<Tab>("write");
  const [text, setText] = useState("");
  // The saved default mode and the mode in use right now are different
  // things: tapping a mode chip for one check must not rewrite the
  // default shown in Settings.
  const [defaultMode, setDefaultMode] = useState<Mode>("fix");
  const [mode, setMode] = useState<Mode>("fix");
  const modeTouched = useRef(false);
  const [variant, setVariant] = useState<Variant>("british");
  const [theme, setTheme] = useState<Theme>("light");
  const [checks, setChecks] = useState<Check[]>([]);
  const [activeCheckId, setActiveCheckId] = useState<string | null>(null);
  const [handled, setHandled] = useState<Handled>({});
  const [search, setSearch] = useState("");
  const [toast, setToast] = useState("");
  // Undo restores the whole moment — text, the check that was on
  // screen, mode and suggestion states — not just the text.
  const [toastUndo, setToastUndo] = useState<Snapshot | null>(null);
  const [showDiff, setShowDiff] = useState(true);
  const [draftSaved, setDraftSaved] = useState(true);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [checkStartedAt, setCheckStartedAt] = useState<number | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const toastTimer = useRef<number | undefined>(undefined);
  const resultsRef = useRef<HTMLElement>(null);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const modeChipsRef = useRef<HTMLDivElement>(null);
  const hydrated = useRef(false);
  const scrolledForCheck = useRef<string | null>(null);

  /* Restore this visitor's saved state once on mount. */
  useEffect(() => {
    const savedTheme: Theme = lsGet("grammora-theme") === "dark" ? "dark" : "light";
    setTheme(savedTheme);
    setVariant(lsGet("grammora-variant") === "american" ? "american" : "british");
    const savedDefault = lsGet("grammora-default-mode");
    if (isMode(savedDefault)) {
      setDefaultMode(savedDefault);
      setMode(savedDefault);
    }
    setText(lsGet("grammora-text") ?? "");
    setChecks(loadChecks());
    setActiveCheckId(lsGet("grammora-active-check"));
    try {
      const savedHandled = lsGet("grammora-handled");
      if (savedHandled) setHandled(JSON.parse(savedHandled) as Handled);
    } catch {
      /* start fresh */
    }
    hydrated.current = true;
  }, []);

  useEffect(() => {
    if (hydrated.current) setDraftSaved(lsSet("grammora-text", text));
  }, [text]);
  useEffect(() => {
    if (!hydrated.current) return;
    if (activeCheckId) lsSet("grammora-active-check", activeCheckId);
    else lsRemove("grammora-active-check");
  }, [activeCheckId]);
  useEffect(() => {
    if (hydrated.current) lsSet("grammora-checks", JSON.stringify(checks));
  }, [checks]);
  useEffect(() => {
    if (hydrated.current) lsSet("grammora-handled", JSON.stringify(handled));
  }, [handled]);

  const activeCheck = checks.find((c) => c.id === activeCheckId) ?? null;
  const activeStatus = activeCheck?.status;

  // Keep the active mode chip visible in the scrolling row on phones.
  useEffect(() => {
    if (tab !== "write") return;
    const row = modeChipsRef.current;
    const chip = row?.querySelector<HTMLElement>('[data-active="true"]');
    if (!row || !chip) return;
    row.scrollTo({
      left: chip.offsetLeft - row.clientWidth / 2 + chip.clientWidth / 2,
      behavior: "smooth",
    });
  }, [mode, tab]);

  // When the result lands, bring it into view on this same page.
  useEffect(() => {
    if (
      activeStatus === "complete" &&
      activeCheckId &&
      scrolledForCheck.current !== activeCheckId
    ) {
      scrolledForCheck.current = activeCheckId;
      resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [activeStatus, activeCheckId]);

  useEffect(() => {
    if (!checking) return;
    setNowTick(Date.now());
    const t = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [checking]);

  const stats = useMemo(() => textStats(text), [text]);
  // The server trims before measuring, so trailing spaces alone can
  // never push a check over the limit.
  const overLimit = text.trim().length > MAX_CHARS;
  const fixes = useMemo(() => instantFixes(text), [text]);
  const modeHint = MODES.find((m) => m.id === mode)?.hint ?? "";

  const elapsedSecs = checking
    ? Math.max(0, Math.round((nowTick - (checkStartedAt ?? Date.now())) / 1000))
    : 0;
  // Honest stages: based only on elapsed time, never claiming progress
  // we cannot see.
  const stage =
    elapsedSecs < 3
      ? "Sending your writing…"
      : elapsedSecs < 20
        ? "Checking grammar and clarity…"
        : elapsedSecs < 90
          ? "Still working — the free service is busy right now."
          : "Taking longer than usual — still checking, please keep this page open.";

  const resultSummary = useMemo(() => {
    if (activeCheck?.status !== "complete") return null;
    const changed = changedWords(
      diffTokens(activeCheck.original, activeCheck.corrected),
    );
    const before = textStats(activeCheck.original).words;
    const after = textStats(activeCheck.corrected).words;
    return { changed, before, after };
  }, [activeCheck]);

  const handledCount = activeCheck
    ? activeCheck.suggestions.filter((_s, i) => handled[`${activeCheck.id}:${i}`])
        .length
    : 0;

  function snapshot(): Snapshot {
    return { text, checkId: activeCheckId, mode, variant, handled };
  }

  function showToast(message: string, undo?: Snapshot) {
    setToast(message);
    setToastUndo(undo ?? null);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(
      () => {
        setToast("");
        setToastUndo(null);
      },
      undo ? 6000 : 3200,
    );
  }

  /** Replace the editor text, keeping one tap back via the toast. */
  function replaceTextWithUndo(next: string, message: string) {
    const before = snapshot();
    setText(next);
    showToast(message, before);
  }

  function clearEditor() {
    if (!text && activeCheckId === null) return;
    const before = snapshot();
    setText("");
    setActiveCheckId(null);
    showToast("Cleared.", before);
  }

  function downloadText(value: string) {
    const url = URL.createObjectURL(
      new Blob([value], { type: "text/plain;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "grammora-clean-version.txt";
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Downloaded as a text file.");
  }

  async function shareText(value: string) {
    if (navigator.share) {
      try {
        await navigator.share({ text: value });
        return;
      } catch (e) {
        // Closing the share sheet is not an error; anything else
        // falls back to copying so the text is never just lost.
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    await copyText(value, "Sharing isn't available here — copied instead, ready to paste.");
  }

  async function copyText(
    value: string,
    message = "Copied — ready to paste anywhere.",
  ) {
    try {
      await navigator.clipboard.writeText(value);
      showToast(message);
      return;
    } catch {
      /* fall through to the older copy path */
    }
    const ta = document.createElement("textarea");
    ta.value = value;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    let copied = false;
    try {
      copied = document.execCommand("copy");
    } catch {
      copied = false;
    }
    ta.remove();
    showToast(
      copied ? message : "Copy didn't work here — long-press the text to copy it.",
    );
  }

  async function pasteFromClipboard() {
    try {
      const clip = await navigator.clipboard.readText();
      if (!clip.trim()) {
        showToast("Your clipboard is empty — copy some text first.");
        return;
      }
      const before = snapshot();
      setText(clip.slice(0, MAX_CHARS));
      showToast(
        clip.length > MAX_CHARS
          ? `Pasted the first ${MAX_CHARS.toLocaleString()} characters — that's one full check.`
          : "Pasted from your clipboard.",
        before,
      );
    } catch {
      showToast("Tap and hold in the box, then choose Paste.");
      editorRef.current?.focus();
    }
  }

  function loadExample(exampleMode: Mode) {
    const before = snapshot();
    modeTouched.current = true;
    setMode(exampleMode);
    setText(EXAMPLES[exampleMode]);
    showToast("Example loaded — tap Check writing.", before);
  }

  function changeTheme(next: Theme) {
    setTheme(next);
    lsSet("grammora-theme", next);
  }
  function changeMode(next: Mode) {
    modeTouched.current = true;
    setMode(next);
  }
  function changeDefaultMode(next: Mode) {
    modeTouched.current = true;
    setDefaultMode(next);
    setMode(next);
    lsSet("grammora-default-mode", next);
  }
  function changeVariant(next: Variant) {
    setVariant(next);
    lsSet("grammora-variant", next);
  }

  function upsertCheck(check: Check) {
    setChecks((prev) => {
      const rest = prev.filter((c) => c.id !== check.id);
      return [check, ...rest].slice(0, 100);
    });
  }

  /** Run one check through the server route and record the outcome on
   *  the same check entry, so the result (or failure) replaces the
   *  checking card on this page. */
  async function runCheck(check: Check) {
    setChecking(true);
    setCheckStartedAt(Date.now());
    scrolledForCheck.current = null;
    const pending: Check = {
      ...check,
      status: "pending",
      error: "",
      updated_at: new Date().toISOString(),
    };
    upsertCheck(pending);
    setActiveCheckId(check.id);
    window.setTimeout(
      () => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
      150,
    );
    try {
      const response = await fetch("/api/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: check.original,
          mode: check.mode,
          variant: check.variant,
        }),
      });
      const data = (await response.json().catch(() => null)) as
        | (CheckResult & { error?: string })
        | null;
      if (!response.ok || !data || data.error) {
        upsertCheck({
          ...pending,
          status: "failed",
          error:
            data?.error ??
            "Something went wrong. Your text is safe — please try again.",
          updated_at: new Date().toISOString(),
        });
        return;
      }
      upsertCheck({
        ...pending,
        status: "complete",
        corrected: data.corrected,
        score: data.score,
        tone: data.tone,
        suggestions: data.suggestions ?? [],
        error: "",
        updated_at: new Date().toISOString(),
      });
    } catch {
      upsertCheck({
        ...pending,
        status: "failed",
        error:
          "Could not reach the writing service. Check your connection and try again.",
        updated_at: new Date().toISOString(),
      });
    } finally {
      setChecking(false);
      setCheckStartedAt(null);
    }
  }

  function requestCheck() {
    if (checking) return;
    if (!text.trim()) {
      showToast("Write or paste some text first — or try an example.");
      editorRef.current?.focus();
      return;
    }
    if (overLimit) {
      showToast(
        `That's over ${MAX_CHARS.toLocaleString()} characters — trim it, or check it in two parts.`,
      );
      editorRef.current?.focus();
      return;
    }
    const original = text.trim();
    // Same text, mode and variant as a finished check: show the saved
    // result instantly instead of spending another check.
    const cached = checks.find(
      (c) =>
        c.status === "complete" &&
        c.original === original &&
        c.mode === mode &&
        c.variant === variant,
    );
    if (cached) {
      scrolledForCheck.current = null;
      setActiveCheckId(cached.id);
      showToast("Same text as before — showing your saved result instantly.");
      window.setTimeout(
        () => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
        150,
      );
      return;
    }
    const now = new Date().toISOString();
    void runCheck({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      created_at: now,
      updated_at: now,
      status: "pending",
      mode,
      variant,
      original,
      corrected: "",
      score: null,
      tone: "",
      suggestions: [],
      error: "",
    });
  }

  function retryCheck(check: Check) {
    if (checking) return;
    // A re-check can return different suggestions — old Applied /
    // Dismissed labels must not carry over onto them.
    setHandled((h) => {
      const next = { ...h };
      for (const key of Object.keys(next)) {
        if (key.startsWith(`${check.id}:`)) delete next[key];
      }
      return next;
    });
    void runCheck(check);
  }

  function deleteCheck(check: Check) {
    setChecks((prev) => prev.filter((c) => c.id !== check.id));
    if (activeCheckId === check.id) setActiveCheckId(null);
    showToast("Deleted from history.");
  }

  function acceptSuggestion(check: Check, index: number, s: Suggestion) {
    const key = `${check.id}:${index}`;
    let next = "";
    const at = text.indexOf(s.original);
    if (at >= 0) {
      next = text.slice(0, at) + s.suggested + text.slice(at + s.original.length);
    } else {
      const lowerAt = text.toLowerCase().indexOf(s.original.toLowerCase());
      if (lowerAt >= 0) {
        // Keep the sentence's capital when only the case differed.
        const matched = text.slice(lowerAt, lowerAt + s.original.length);
        const replacement =
          /^[A-Z]/.test(matched) && /^[a-z]/.test(s.suggested)
            ? s.suggested.charAt(0).toUpperCase() + s.suggested.slice(1)
            : s.suggested;
        next =
          text.slice(0, lowerAt) +
          replacement +
          text.slice(lowerAt + s.original.length);
      }
    }
    if (!next) {
      showToast("That phrase is no longer in your text — it may already be changed.");
      return;
    }
    const before = snapshot();
    setText(next);
    setHandled((h) => ({ ...h, [key]: "accepted" }));
    showToast("Fix applied to your text.", before);
  }

  function openCheck(check: Check) {
    const before = snapshot();
    const replacingDraft = text.trim() !== "" && text !== check.original;
    modeTouched.current = true;
    setText(check.original);
    setMode(check.mode);
    setVariant(check.variant);
    setActiveCheckId(check.id);
    setTab("write");
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (replacingDraft)
      showToast("Opened from History — your draft was replaced.", before);
  }

  const filteredHistory = checks.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    const modeLabel = MODES.find((m) => m.id === c.mode)?.label ?? "";
    return (
      c.original.toLowerCase().includes(q) ||
      c.corrected.toLowerCase().includes(q) ||
      modeLabel.toLowerCase().includes(q) ||
      c.tone.toLowerCase().includes(q)
    );
  });

  return (
    <div data-theme={theme} className="theme-fade app-shell">
      {/* Header */}
      <header className="glass header">
        <div className="header-inner">
          <div className="brand">
            <span className="logo-mark">
              <Icon d={I.pen} size={19} />
            </span>
            <div className="brand-text">
              <p className="font-serif-d brand-name">Grammora</p>
              <p className="brand-tag">Write clearly, every time</p>
            </div>
          </div>
          <button
            type="button"
            className="btn-ghost theme-pill"
            aria-label={
              theme === "light" ? "Switch to dark theme" : "Switch to light theme"
            }
            onClick={() => changeTheme(theme === "light" ? "dark" : "light")}
          >
            <Icon d={theme === "light" ? I.moon : I.sun} size={17} />
            {theme === "light" ? "Dark" : "Light"}
          </button>
        </div>
      </header>

      <main className="main">
        {tab === "write" && (
          <div className="write-grid">
            {/* Editor column */}
            <section aria-label="Your writing" className="editor-col">
              <div
                ref={modeChipsRef}
                className="no-scrollbar mode-row"
                role="group"
                aria-label="What should Grammora do?"
              >
                {MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className="chip"
                    data-active={mode === m.id}
                    aria-pressed={mode === m.id}
                    onClick={() => changeMode(m.id)}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <p className="mode-hint">
                {modeHint} ·{" "}
                {variant === "british" ? "British English" : "American English"}
              </p>

              <div className="card editor-card">
                <label htmlFor="editor" className="sr-only">
                  Your text
                </label>
                <textarea
                  ref={editorRef}
                  id="editor"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                      e.preventDefault();
                      requestCheck();
                    }
                  }}
                  onPaste={(e) => {
                    const pasted = e.clipboardData.getData("text");
                    if (text.length + pasted.length > MAX_CHARS) {
                      showToast(
                        `One check fits ${MAX_CHARS.toLocaleString()} characters — anything past that was left out.`,
                      );
                    }
                  }}
                  placeholder={
                    mode === "bangla"
                      ? "এখানে বাংলায় লিখুন, অথবা Banglish e likhun… Grammora will turn it into polished English."
                      : "Type or paste your writing here… a message, an essay, an application — anything."
                  }
                  rows={8}
                  className="font-serif-d editor"
                />
                <div className="editor-meta">
                  <span>
                    {stats.words} word{stats.words === 1 ? "" : "s"}
                  </span>
                  <span
                    style={
                      overLimit
                        ? { color: "var(--danger)", fontWeight: 600 }
                        : undefined
                    }
                  >
                    {stats.chars.toLocaleString()} / {MAX_CHARS.toLocaleString()}{" "}
                    characters
                  </span>
                  <span>
                    {stats.sentences} sentence{stats.sentences === 1 ? "" : "s"}
                  </span>
                  {stats.words > 0 && (
                    <span>
                      {stats.readSecs < 60
                        ? `${stats.readSecs} sec`
                        : `${Math.round(stats.readSecs / 60)} min`}{" "}
                      read
                    </span>
                  )}
                  {stats.readability !== null && stats.grade !== null && (
                    <span>
                      {readabilityLabel(stats.readability)} — about grade{" "}
                      {stats.grade} level
                    </span>
                  )}
                  {text && draftSaved && (
                    <span className="draft-saved">
                      <Icon d={I.check} size={13} /> Draft saved
                    </span>
                  )}
                </div>
                {stats.chars > 0 && (
                  <div className="char-progress">
                    <div
                      className="bar-track"
                      role="progressbar"
                      aria-label="Characters used"
                      aria-valuemin={0}
                      aria-valuenow={Math.min(stats.chars, MAX_CHARS)}
                      aria-valuemax={MAX_CHARS}
                    >
                      <div
                        className="bar-fill"
                        style={{
                          width: `${Math.min(100, (stats.chars / MAX_CHARS) * 100)}%`,
                          background: overLimit
                            ? "var(--danger)"
                            : stats.chars > MAX_CHARS * 0.85
                              ? "var(--warn)"
                              : "var(--accent)",
                        }}
                      />
                    </div>
                    {!overLimit && stats.chars > MAX_CHARS * 0.85 && (
                      <p className="nearly-full">
                        Nearly full — {(MAX_CHARS - stats.chars).toLocaleString()}{" "}
                        characters left in this check.
                      </p>
                    )}
                  </div>
                )}
              </div>
              <p className="ctrl-tip">
                Tip: press Ctrl + Enter to check without reaching for the button.
              </p>

              {overLimit && (
                <div className="over-limit" role="alert">
                  <p>
                    That&apos;s a bit long for one check — please keep it under{" "}
                    {MAX_CHARS.toLocaleString()} characters, or check the rest in a
                    second go.
                  </p>
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() =>
                      replaceTextWithUndo(
                        text.trim().slice(0, MAX_CHARS),
                        `Trimmed to ${MAX_CHARS.toLocaleString()} characters.`,
                      )
                    }
                  >
                    Trim to {MAX_CHARS.toLocaleString()}
                  </button>
                </div>
              )}

              <div className="editor-actions">
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={pasteFromClipboard}
                >
                  <Icon d={I.paste} size={16} /> Paste
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => loadExample(mode)}
                >
                  <Icon d={I.spark} size={16} /> Try an example
                </button>
                {(text || activeCheckId !== null) && (
                  <button type="button" className="btn-ghost" onClick={clearEditor}>
                    <Icon d={I.x} size={16} /> Clear
                  </button>
                )}
              </div>

              {fixes.length > 0 && (
                <div className="card rise instant-card" aria-label="Instant fixes">
                  <div className="instant-head">
                    <h3 className="font-serif-d">Instant fixes</h3>
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() =>
                        replaceTextWithUndo(
                          fixes.reduce((t, f) => f.apply(t), text),
                          "Instant fixes applied.",
                        )
                      }
                    >
                      Fix all
                    </button>
                  </div>
                  <p className="instant-sub">
                    Spotted on your phone — no waiting for the full check.
                  </p>
                  <ul className="instant-list">
                    {fixes.map((f) => (
                      <li key={f.id}>
                        <span>
                          {f.label}
                          {f.count > 1 && (
                            <span className="instant-count"> × {f.count}</span>
                          )}
                        </span>
                        <button
                          type="button"
                          className="link-btn"
                          aria-label={`Fix: ${f.label}`}
                          onClick={() =>
                            replaceTextWithUndo(f.apply(text), `${f.label} fixed.`)
                          }
                        >
                          Fix
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            {/* Results column */}
            <section
              aria-label="Check results"
              ref={resultsRef}
              className="results-col"
            >
              {!activeCheck && !checking && (
                <div className="card rise state-card empty-card">
                  <span className="logo-mark empty-logo">
                    <Icon d={I.pen} size={26} />
                  </span>
                  <h2 className="font-serif-d state-title">
                    Your clean version will appear here
                  </h2>
                  <p className="state-sub">
                    Write or paste something, choose what you need, then tap Check
                    writing — usually just a few seconds.
                  </p>
                  <ul className="empty-points">
                    {[
                      "A score out of 100, with the tone of your writing",
                      "Every change highlighted, each fix explained simply",
                      "Accept fixes one by one, or take the whole clean version",
                    ].map((line) => (
                      <li key={line}>
                        <span className="point-check">
                          <Icon d={I.check} size={12} />
                        </span>
                        {line}
                      </li>
                    ))}
                  </ul>
                  <p className="empty-examples-label">
                    No text handy? Try an example:
                  </p>
                  <div className="empty-examples">
                    {MODES.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        className="chip"
                        aria-label={`Load a ${m.label} example`}
                        onClick={() => {
                          loadExample(m.id);
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {checking && (
                <div
                  className="card rise state-card checking-card"
                  role="status"
                  aria-live="polite"
                >
                  <div className="thinking-dots" aria-hidden="true">
                    {[0, 1, 2].map((n) => (
                      <span key={n} className="thinking-dot" />
                    ))}
                  </div>
                  <h2 className="font-serif-d checking-title">{stage}</h2>
                  <p className="state-sub">
                    {elapsedSecs}s so far — usually just a few seconds. Your result
                    will appear on this page as soon as it lands.
                  </p>
                  {activeCheck && text.trim() !== activeCheck.original && (
                    <p className="state-sub edited-note">
                      You&apos;ve edited the text — this result is for the earlier
                      version.
                    </p>
                  )}
                  <div className="skeleton" aria-hidden="true">
                    <div className="skeleton-line w-full" />
                    <div className="skeleton-line w-11-12" />
                    <div className="skeleton-line w-4-5" />
                    <div className="skeleton-line w-3-5" />
                  </div>
                </div>
              )}

              {!checking && activeCheck?.status === "failed" && (
                <div className="card rise state-card failed-card" role="alert">
                  <h2 className="font-serif-d failed-title">
                    That check didn&apos;t finish
                  </h2>
                  <p className="state-sub">
                    {activeCheck.error || "Something went wrong. Your text is safe."}
                  </p>
                  <p className="state-sub">
                    If the result still arrives late, it will replace this card
                    automatically.
                  </p>
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={checking}
                    onClick={() => retryCheck(activeCheck)}
                  >
                    <Icon d={I.redo} size={16} /> Try again
                  </button>
                </div>
              )}

              {!checking && activeCheck?.status === "complete" && (
                <div className="result-stack">
                  <div className="card rise score-card">
                    {activeCheck.score !== null && (
                      <ScoreRing score={activeCheck.score} />
                    )}
                    <div className="score-main">
                      <h2 className="font-serif-d score-label">
                        {activeCheck.score !== null
                          ? scoreLabel(activeCheck.score)
                          : "Your clean version is ready"}
                      </h2>
                      <div className="score-meta">
                        {activeCheck.tone && (
                          <span className="tone-pill">
                            Tone: {activeCheck.tone}
                          </span>
                        )}
                        <span>
                          {MODES.find((m) => m.id === activeCheck.mode)?.label} ·{" "}
                          {activeCheck.suggestions.length === 0
                            ? "No changes needed"
                            : `${activeCheck.suggestions.length} suggestion${activeCheck.suggestions.length === 1 ? "" : "s"}`}
                        </span>
                      </div>
                      {resultSummary && (
                        <p className="result-summary">
                          {resultSummary.changed === 0
                            ? "Your text was already clean — nothing changed."
                            : `${resultSummary.changed} word${resultSummary.changed === 1 ? "" : "s"} changed · ${resultSummary.before} → ${resultSummary.after} words`}
                        </p>
                      )}
                      {activeCheck.tone &&
                        tonePosition(activeCheck.tone) !== null && (
                          <div
                            className="tone-meter"
                            role="img"
                            aria-label={`Tone ${activeCheck.tone}, on a scale from formal to casual`}
                          >
                            <div className="tone-segments" aria-hidden="true">
                              {[0, 1, 2, 3, 4].map((n) => (
                                <span
                                  key={n}
                                  className={
                                    n === tonePosition(activeCheck.tone)
                                      ? "on"
                                      : undefined
                                  }
                                />
                              ))}
                            </div>
                            <div className="tone-ends" aria-hidden="true">
                              <span>Formal</span>
                              <span>Casual</span>
                            </div>
                          </div>
                        )}
                    </div>
                  </div>

                  <div className="card rise rise-1 clean-card">
                    <div className="clean-head">
                      <h3 className="font-serif-d">Clean version</h3>
                      <button
                        type="button"
                        className="link-btn"
                        aria-pressed={showDiff}
                        onClick={() => setShowDiff((v) => !v)}
                      >
                        {showDiff ? "Hide changes" : "Show changes"}
                      </button>
                    </div>
                    <p className="font-serif-d clean-text">
                      {showDiff
                        ? diffTokens(activeCheck.original, activeCheck.corrected).map(
                            (tok, idx) =>
                              tok.kind === "same" ? (
                                <span key={idx}>{tok.text}</span>
                              ) : tok.kind === "add" ? (
                                <span key={idx} className="diff-add">
                                  {tok.text}
                                </span>
                              ) : (
                                <span key={idx} className="diff-del">
                                  {tok.text}
                                </span>
                              ),
                          )
                        : activeCheck.corrected}
                    </p>
                    <div className="clean-actions">
                      <button
                        type="button"
                        className="btn-primary"
                        onClick={() => copyText(activeCheck.corrected)}
                      >
                        <Icon d={I.copy} size={16} /> Copy clean version
                      </button>
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => {
                          replaceTextWithUndo(
                            activeCheck.corrected,
                            "Clean version is now in the editor.",
                          );
                          setHandled((h) => {
                            const next = { ...h };
                            activeCheck.suggestions.forEach((_s, i) => {
                              next[`${activeCheck.id}:${i}`] = "accepted";
                            });
                            return next;
                          });
                          window.scrollTo({ top: 0, behavior: "smooth" });
                        }}
                      >
                        <Icon d={I.check} size={16} /> Accept all
                      </button>
                      <button
                        type="button"
                        className="btn-ghost"
                        aria-label="Share clean version"
                        onClick={() => shareText(activeCheck.corrected)}
                      >
                        <Icon d={I.share} size={16} /> Share
                      </button>
                      <button
                        type="button"
                        className="btn-ghost"
                        aria-label="Download clean version as a text file"
                        onClick={() => downloadText(activeCheck.corrected)}
                      >
                        <Icon d={I.download} size={16} /> Download
                      </button>
                    </div>
                  </div>

                  {activeCheck.suggestions.length > 0 && (
                    <div className="rise rise-2">
                      <div className="suggestions-head">
                        <h3 className="font-serif-d">Suggestions</h3>
                        <span className="suggestions-count">
                          {handledCount} of {activeCheck.suggestions.length}{" "}
                          handled
                        </span>
                      </div>
                      <div
                        className="bar-track suggestions-progress"
                        role="progressbar"
                        aria-label="Suggestions handled"
                        aria-valuemin={0}
                        aria-valuenow={handledCount}
                        aria-valuemax={activeCheck.suggestions.length}
                      >
                        <div
                          className="bar-fill"
                          style={{
                            width: `${(handledCount / activeCheck.suggestions.length) * 100}%`,
                            background: "var(--accent)",
                          }}
                        />
                      </div>
                      <ul className="suggestion-list">
                        {activeCheck.suggestions.map((s, idx) => {
                          const key = `${activeCheck.id}:${idx}`;
                          const status = handled[key];
                          const style = TYPE_STYLE[s.type] ?? TYPE_STYLE.grammar;
                          return (
                            <li
                              key={key}
                              className={`card suggestion-card${status ? " handled" : ""}`}
                            >
                              <span
                                className="type-pill"
                                style={{ background: style.bg, color: style.color }}
                              >
                                {style.label}
                              </span>
                              <p className="suggestion-change">
                                <span className="from">{s.original}</span>
                                <span aria-hidden="true" className="arrow">
                                  {" "}
                                  →{" "}
                                </span>
                                <span className="to">{s.suggested}</span>
                              </p>
                              {s.explanation.trim() && (
                                <p className="suggestion-why">{s.explanation}</p>
                              )}
                              {status ? (
                                <p className="suggestion-status">
                                  <Icon
                                    d={status === "accepted" ? I.check : I.x}
                                    size={15}
                                  />
                                  {status === "accepted" ? "Applied" : "Dismissed"}
                                </p>
                              ) : (
                                <div className="suggestion-actions">
                                  <button
                                    type="button"
                                    className="btn-primary"
                                    aria-label={`Accept fix: ${s.original} to ${s.suggested}`}
                                    onClick={() =>
                                      acceptSuggestion(activeCheck, idx, s)
                                    }
                                  >
                                    Accept
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-ghost"
                                    aria-label={`Dismiss suggestion: ${s.original}`}
                                    onClick={() => {
                                      const before = snapshot();
                                      setHandled((h) => ({
                                        ...h,
                                        [key]: "dismissed",
                                      }));
                                      showToast("Suggestion dismissed.", before);
                                    }}
                                  >
                                    Dismiss
                                  </button>
                                </div>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        )}

        {tab === "history" && (
          <section aria-label="History" className="page-col">
            <h2 className="font-serif-d page-title">History</h2>
            <p className="page-sub">
              Your past checks, saved so you can reopen them any time.
            </p>
            <div className="card search-card">
              <Icon d={I.search} size={18} />
              <label htmlFor="history-search" className="sr-only">
                Search history
              </label>
              <input
                id="history-search"
                type="search"
                autoComplete="off"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search your past checks…"
                className="search-input"
              />
              {search && (
                <button
                  type="button"
                  aria-label="Clear search"
                  className="search-clear"
                  onClick={() => setSearch("")}
                >
                  <Icon d={I.x} size={16} />
                </button>
              )}
            </div>
            {filteredHistory.length === 0 ? (
              <div className="card history-empty">
                <h3 className="font-serif-d">
                  {checks.length === 0 ? "Nothing here yet" : "No matches"}
                </h3>
                <p>
                  {checks.length === 0
                    ? "Check some writing and it will be saved here."
                    : "Try a different word from your text."}
                </p>
                {checks.length > 0 && search && (
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => setSearch("")}
                  >
                    Clear search
                  </button>
                )}
              </div>
            ) : (
              <ul className="history-list">
                {filteredHistory.map((c) => (
                  <li key={c.id} className="card history-item">
                    <div className="history-top">
                      <button
                        type="button"
                        className="history-open"
                        onClick={() => openCheck(c)}
                        aria-label={`Open check from ${new Date(c.created_at).toLocaleDateString()}`}
                      >
                        <p className="font-serif-d history-text">{c.original}</p>
                        <p className="history-meta">
                          {MODES.find((m) => m.id === c.mode)?.label} ·{" "}
                          {new Date(c.created_at).toLocaleString(undefined, {
                            day: "numeric",
                            month: "short",
                            hour: "numeric",
                            minute: "2-digit",
                          })}
                          {c.status === "complete" && c.score !== null
                            ? ` · Score ${c.score}`
                            : ""}
                          {c.status === "pending" ? " · Checking…" : ""}
                          {c.status === "failed" ? " · Didn't finish" : ""}
                        </p>
                      </button>
                      {c.status === "complete" && c.score !== null && (
                        <span
                          className="history-score"
                          style={{
                            background:
                              c.score >= 75
                                ? "var(--accent-soft)"
                                : c.score >= 50
                                  ? "var(--type-spelling-bg)"
                                  : "var(--type-grammar-bg)",
                            color:
                              c.score >= 75
                                ? "var(--accent)"
                                : c.score >= 50
                                  ? "var(--type-spelling)"
                                  : "var(--type-grammar)",
                          }}
                          role="img"
                          aria-label={`Score ${c.score} out of 100`}
                        >
                          {c.score}
                        </span>
                      )}
                    </div>
                    <div className="history-actions">
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => openCheck(c)}
                      >
                        <Icon d={I.pen} size={14} /> Open
                      </button>
                      {c.status === "complete" && c.corrected && (
                        <button
                          type="button"
                          className="btn-ghost"
                          aria-label="Copy the clean version of this check"
                          onClick={() => copyText(c.corrected)}
                        >
                          <Icon d={I.copy} size={14} /> Copy clean
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn-ghost"
                        aria-label="Check this text again"
                        disabled={checking}
                        onClick={() => {
                          setConfirmDeleteId(null);
                          openCheck(c);
                          retryCheck(c);
                        }}
                      >
                        <Icon d={I.redo} size={14} /> Re-check
                      </button>
                      <button
                        type="button"
                        className="btn-ghost history-delete"
                        aria-label={
                          confirmDeleteId === c.id
                            ? "Tap again to permanently delete this check"
                            : "Delete this check from history"
                        }
                        onClick={() => {
                          if (confirmDeleteId === c.id) {
                            setConfirmDeleteId(null);
                            deleteCheck(c);
                          } else {
                            setConfirmDeleteId(c.id);
                            showToast("Tap Delete again to remove it for good.");
                          }
                        }}
                      >
                        <Icon d={I.trash} size={14} />{" "}
                        {confirmDeleteId === c.id ? "Delete for good?" : "Delete"}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {tab === "settings" && (
          <section aria-label="Settings" className="page-col">
            <h2 className="font-serif-d page-title">Settings</h2>

            <div className="card settings-card">
              <h3>Theme</h3>
              <p className="settings-desc">
                Light is easy on the eyes in the day; dark at night.
              </p>
              <div className="settings-options" role="group" aria-label="Theme">
                {(["light", "dark"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    className="chip"
                    data-active={theme === t}
                    aria-pressed={theme === t}
                    onClick={() => changeTheme(t)}
                  >
                    <Icon d={t === "light" ? I.sun : I.moon} size={16} /> {t}
                  </button>
                ))}
              </div>
            </div>

            <div className="card settings-card">
              <h3>English variant</h3>
              <p className="settings-desc">
                Spelling used in your clean version — British: organise, colour.
                American: organize, color.
              </p>
              <div
                className="settings-options"
                role="group"
                aria-label="English variant"
              >
                {(["british", "american"] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    className="chip"
                    data-active={variant === v}
                    aria-pressed={variant === v}
                    onClick={() => changeVariant(v)}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>

            <div className="card settings-card">
              <h3>Default mode</h3>
              <p className="settings-desc">
                The mode selected when you open Grammora.
              </p>
              <div
                className="settings-options"
                role="group"
                aria-label="Default mode"
              >
                {MODES.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className="chip plain"
                    data-active={defaultMode === m.id}
                    aria-pressed={defaultMode === m.id}
                    onClick={() => {
                      changeDefaultMode(m.id);
                      showToast(`Default mode: ${m.label}.`);
                    }}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <p className="settings-note">
              Grammora checks your writing with a free AI model, usually in a few
              seconds. The free service has a generous daily limit; at very busy
              times a check may take longer or ask you to try again. Your past
              checks are saved in History.
            </p>
          </section>
        )}
      </main>

      {/* Bottom bar: check action + navigation */}
      <div className="bottom-wrap">
        {tab === "write" && (
          <div className="action-bar-outer">
            <div className="card action-bar">
              <button
                type="button"
                className="btn-ghost"
                onClick={pasteFromClipboard}
                aria-label="Paste from clipboard"
              >
                <Icon d={I.paste} size={17} />{" "}
                <span className="action-label">Paste</span>
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={checking}
                onClick={requestCheck}
              >
                <Icon d={I.spark} size={18} />
                {checking ? "Checking…" : "Check writing"}
              </button>
              {activeCheck?.status === "complete" ? (
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => copyText(activeCheck.corrected)}
                  aria-label="Copy clean version"
                >
                  <Icon d={I.copy} size={17} />{" "}
                  <span className="action-label">Copy</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-ghost"
                  disabled={!text && activeCheckId === null}
                  onClick={clearEditor}
                  aria-label="Clear text"
                >
                  <Icon d={I.x} size={17} />{" "}
                  <span className="action-label">Clear</span>
                </button>
              )}
            </div>
          </div>
        )}
        <nav aria-label="Main" className="glass bottom-nav">
          <div className="bottom-nav-inner">
            {(
              [
                { id: "write", label: "Write", icon: I.pen },
                { id: "history", label: "History", icon: I.clock },
                { id: "settings", label: "Settings", icon: I.gear },
              ] as { id: Tab; label: string; icon: string }[]
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                aria-current={tab === item.id ? "page" : undefined}
                onClick={() => {
                  setTab(item.id);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className={`nav-tab${tab === item.id ? " active" : ""}`}
              >
                <span className="nav-icon">
                  <Icon d={item.icon} size={20} />
                </span>
                {item.label}
              </button>
            ))}
          </div>
        </nav>
      </div>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`rise toast${tab === "write" ? "" : " no-action-bar"}`}
        >
          <span className="toast-msg">{toast}</span>
          {toastUndo !== null && (
            <button
              type="button"
              className="toast-undo"
              onClick={() => {
                setText(toastUndo.text);
                setActiveCheckId(toastUndo.checkId);
                setMode(toastUndo.mode);
                setVariant(toastUndo.variant);
                setHandled(toastUndo.handled);
                setToast("");
                setToastUndo(null);
                window.clearTimeout(toastTimer.current);
              }}
            >
              <Icon d={I.undo} size={15} /> Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}
