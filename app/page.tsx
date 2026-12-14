"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CHAR_LIMIT,
  CheckResult,
  HistoryItem,
  MODES,
  Mode,
  Theme,
  Variant,
} from "@/lib/types";
import { instantFixes } from "@/lib/instant";
import { diffWords, wordsChanged } from "@/lib/diff";
import { formatReadingTime, textStats } from "@/lib/stats";

type View = "write" | "history" | "settings";
type SuggestionState = "pending" | "accepted" | "dismissed";

const LS = {
  draft: "grammora:draft",
  history: "grammora:history",
  theme: "grammora:theme",
  variant: "grammora:variant",
  defaultMode: "grammora:default-mode",
};

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or unavailable; the app keeps working without it */
  }
}

function tonePosition(tone: string): number {
  const t = tone.toLowerCase();
  if (t.includes("formal") && !t.includes("informal")) return 8;
  if (t.includes("academic") || t.includes("professional")) return 16;
  if (t.includes("confident") || t.includes("neutral")) return 50;
  if (t.includes("friendly") || t.includes("warm")) return 78;
  if (t.includes("casual") || t.includes("informal")) return 90;
  return 50;
}

function ScoreRing({ score }: { score: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / 900);
      setShown(Math.round(score * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [score]);
  const r = 40;
  const circumference = 2 * Math.PI * r;
  return (
    <div className="score-ring" aria-label={`Score ${score} out of 100`}>
      <svg width="92" height="92" viewBox="0 0 92 92">
        <circle className="track" cx="46" cy="46" r={r} fill="none" strokeWidth="8" />
        <circle
          className="value"
          cx="46"
          cy="46"
          r={r}
          fill="none"
          strokeWidth="8"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - shown / 100)}
        />
      </svg>
      <div className="score-num">{shown}</div>
    </div>
  );
}

export default function Home() {
  const [view, setView] = useState<View>("write");
  const [theme, setTheme] = useState<Theme>("light");
  const [variant, setVariant] = useState<Variant>("british");
  const [defaultMode, setDefaultMode] = useState<Mode>("fix");
  const [mode, setMode] = useState<Mode>("fix");
  const [text, setText] = useState("");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CheckResult | null>(null);
  const [resultOriginal, setResultOriginal] = useState("");
  const [suggestionStates, setSuggestionStates] = useState<SuggestionState[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [search, setSearch] = useState("");
  const [toast, setToast] = useState<{ message: string; undo?: () => void } | null>(null);
  const [draftSaved, setDraftSaved] = useState(false);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hydrated = useRef(false);

  /* Restore saved state once on mount. */
  useEffect(() => {
    const savedTheme = load<Theme>(LS.theme, "light");
    setTheme(savedTheme);
    document.documentElement.dataset.theme = savedTheme;
    setVariant(load<Variant>(LS.variant, "british"));
    const dm = load<Mode>(LS.defaultMode, "fix");
    setDefaultMode(dm);
    setMode(dm);
    setText(load<string>(LS.draft, ""));
    setHistory(load<HistoryItem[]>(LS.history, []));
    hydrated.current = true;
  }, []);

  useEffect(() => {
    if (!hydrated.current) return;
    document.documentElement.dataset.theme = theme;
    save(LS.theme, theme);
  }, [theme]);

  useEffect(() => {
    if (!hydrated.current) return;
    const t = setTimeout(() => {
      save(LS.draft, text);
      setDraftSaved(text.length > 0);
    }, 400);
    return () => clearTimeout(t);
  }, [text]);

  const showToast = useCallback((message: string, undo?: () => void) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ message, undo });
    toastTimer.current = setTimeout(() => setToast(null), 6000);
  }, []);

  const stats = useMemo(() => textStats(text), [text]);
  const instant = useMemo(() => instantFixes(text), [text]);
  const overLimit = text.length > CHAR_LIMIT;
  const nearLimit = text.length > CHAR_LIMIT * 0.9;

  const segments = useMemo(
    () => (result ? diffWords(resultOriginal, result.corrected) : []),
    [result, resultOriginal],
  );
  const changedCount = useMemo(() => wordsChanged(segments), [segments]);

  const applyText = useCallback(
    (next: string, message: string) => {
      const before = text;
      setText(next);
      showToast(message, () => setText(before));
    },
    [text, showToast],
  );

  const runCheck = useCallback(async () => {
    if (checking) return;
    if (!text.trim()) {
      setError("Write or paste some text first, then tap Check writing.");
      editorRef.current?.focus();
      return;
    }
    if (overLimit) {
      setError(
        `Your text is ${text.length.toLocaleString()} characters. The limit is ${CHAR_LIMIT.toLocaleString()} — trim it a little and try again.`,
      );
      editorRef.current?.focus();
      return;
    }
    setChecking(true);
    setError(null);
    const original = text;
    try {
      const response = await fetch("/api/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: original, mode, variant }),
      });
      const data = (await response.json().catch(() => null)) as
        | (CheckResult & { error?: string })
        | null;
      if (!response.ok || !data || data.error) {
        setError(data?.error ?? "Something went wrong. Please try again.");
        return;
      }
      const checkResult: CheckResult = {
        score: data.score,
        tone: data.tone,
        corrected: data.corrected,
        suggestions: data.suggestions ?? [],
      };
      setResult(checkResult);
      setResultOriginal(original);
      setSuggestionStates(checkResult.suggestions.map(() => "pending"));
      const item: HistoryItem = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        at: Date.now(),
        mode,
        original,
        result: checkResult,
      };
      setHistory((prev) => {
        const next = [item, ...prev].slice(0, 100);
        save(LS.history, next);
        return next;
      });
      requestAnimationFrame(() => {
        resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    } catch {
      setError("Could not reach the writing service. Check your connection and try again.");
    } finally {
      setChecking(false);
    }
  }, [checking, text, mode, variant, overLimit]);

  const copyText = useCallback(
    async (value: string, message = "Copied") => {
      try {
        await navigator.clipboard.writeText(value);
        showToast(message);
      } catch {
        showToast("Copy failed — select the text and copy it manually.");
      }
    },
    [showToast],
  );

  const shareResult = useCallback(async () => {
    if (!result) return;
    if (navigator.share) {
      try {
        await navigator.share({ title: "Grammora", text: result.corrected });
        return;
      } catch {
        /* user closed the share sheet, or share is unavailable */
        return;
      }
    }
    await copyText(result.corrected, "Copied — share it anywhere");
  }, [result, copyText]);

  const downloadResult = useCallback(() => {
    if (!result) return;
    const blob = new Blob([result.corrected], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "grammora-clean-version.txt";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast("Downloaded");
  }, [result, showToast]);

  const acceptSuggestion = (index: number) => {
    if (!result) return;
    const suggestion = result.suggestions[index];
    if (!text.includes(suggestion.original)) {
      showToast("That part of the text has changed already.");
      setSuggestionStates((prev) =>
        prev.map((s, i) => (i === index ? "dismissed" : s)),
      );
      return;
    }
    applyText(
      text.replace(suggestion.original, suggestion.fixed),
      "Suggestion applied",
    );
    setSuggestionStates((prev) =>
      prev.map((s, i) => (i === index ? "accepted" : s)),
    );
  };

  const openHistoryItem = (item: HistoryItem) => {
    const before = text;
    setText(item.original);
    setMode(item.mode);
    setResult(item.result);
    setResultOriginal(item.original);
    setSuggestionStates(item.result.suggestions.map(() => "pending"));
    setError(null);
    setView("write");
    if (before && before !== item.original) {
      showToast("Opened from history", () => setText(before));
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const deleteHistoryItem = (id: string) => {
    if (!window.confirm("Delete this check from history?")) return;
    setHistory((prev) => {
      const next = prev.filter((h) => h.id !== id);
      save(LS.history, next);
      return next;
    });
  };

  const filteredHistory = history.filter((h) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      h.original.toLowerCase().includes(q) ||
      h.result.corrected.toLowerCase().includes(q) ||
      h.mode.includes(q) ||
      h.result.tone.toLowerCase().includes(q)
    );
  });

  const handledCount = suggestionStates.filter((s) => s !== "pending").length;
  const activeMode = MODES.find((m) => m.id === mode) ?? MODES[0];

  return (
    <>
      <header className="header">
        <div className="header-inner">
          <button className="logo" onClick={() => setView("write")} aria-label="Grammora home">
            <span className="logo-mark">G</span>
            Grammora
          </button>
          <div className="header-spacer" />
          <button
            className={`icon-btn ${view === "history" ? "active" : ""}`}
            onClick={() => setView(view === "history" ? "write" : "history")}
            aria-label="History"
            title="History"
          >
            ◷
          </button>
          <button
            className={`icon-btn ${view === "settings" ? "active" : ""}`}
            onClick={() => setView(view === "settings" ? "write" : "settings")}
            aria-label="Settings"
            title="Settings"
          >
            ⚙
          </button>
          <button
            className="icon-btn"
            onClick={() => setTheme(theme === "light" ? "dark" : "light")}
            aria-label={theme === "light" ? "Switch to dark theme" : "Switch to light theme"}
            title={theme === "light" ? "Dark theme" : "Light theme"}
          >
            {theme === "light" ? "☾" : "☀"}
          </button>
        </div>
      </header>

      <main className="shell">
        {view === "write" && (
          <>
            <section className="hero">
              <h1>
                Write well, <em>effortlessly.</em>
              </h1>
              <p>
                Paste your writing and Grammora checks grammar, spelling and
                clarity in seconds — or rewrites it formal, friendly, concise,
                academic, simple, or from Bangla into polished English.
              </p>
            </section>

            <nav className="mode-row" aria-label="Writing mode">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  className={`chip ${mode === m.id ? "active" : ""}`}
                  onClick={() => setMode(m.id)}
                  aria-pressed={mode === m.id}
                >
                  {m.label}
                </button>
              ))}
            </nav>
            <div className="mode-hint">{activeMode.hint}</div>

            <section className="card editor-card">
              <textarea
                ref={editorRef}
                className="editor"
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                    e.preventDefault();
                    void runCheck();
                  }
                }}
                placeholder={
                  mode === "bangla"
                    ? "Bangla ba Banglish lekha ekhane paste koro…"
                    : "Paste or type your writing here…"
                }
                aria-label="Your writing"
              />
              {(nearLimit || overLimit) && (
                <>
                  <div className={`char-bar ${overLimit ? "warn" : ""}`}>
                    <div
                      style={{
                        width: `${Math.min(100, (text.length / CHAR_LIMIT) * 100)}%`,
                      }}
                    />
                  </div>
                  <div className="char-note">
                    {overLimit
                      ? `${text.length.toLocaleString()} / ${CHAR_LIMIT.toLocaleString()} characters — over the limit.`
                      : `${text.length.toLocaleString()} / ${CHAR_LIMIT.toLocaleString()} characters.`}
                  </div>
                </>
              )}
              <div className="editor-meta">
                <span>{stats.words} {stats.words === 1 ? "word" : "words"}</span>
                <span>{stats.characters.toLocaleString()} characters</span>
                <span>{stats.sentences} {stats.sentences === 1 ? "sentence" : "sentences"}</span>
                {stats.words > 0 && <span>{formatReadingTime(stats.readingSeconds)}</span>}
                {stats.readability && <span>{stats.readability}</span>}
                {draftSaved && text && <span>Draft saved</span>}
                <span style={{ flex: 1 }} />
                {text && (
                  <>
                    <button
                      className="btn btn-ghost btn-small"
                      onClick={() => void copyText(text, "Your text copied")}
                    >
                      Copy
                    </button>
                    <button
                      className="btn btn-ghost btn-small"
                      onClick={() => applyText("", "Cleared")}
                    >
                      Clear
                    </button>
                  </>
                )}
              </div>
            </section>

            {instant.fixes.length > 0 && instant.fixed !== text && (
              <div className="instant">
                <strong>Instant fixes</strong>
                {instant.fixes.map((fix) => (
                  <span key={fix.label} className="fix-tag">
                    {fix.label}
                    {fix.count > 1 ? ` ×${fix.count}` : ""}
                  </span>
                ))}
                <span style={{ flex: 1 }} />
                <button
                  className="btn btn-small"
                  onClick={() => applyText(instant.fixed, "Instant fixes applied")}
                >
                  Fix all
                </button>
              </div>
            )}

            {checking && (
              <div className="card checking" role="status">
                <div className="spinner" />
                <div>
                  Checking your writing… usually just a few seconds.
                </div>
              </div>
            )}

            {error && !checking && (
              <div className="notice" role="alert">
                <span style={{ flex: 1 }}>{error}</span>
                <button className="btn btn-small" onClick={() => void runCheck()}>
                  Try again
                </button>
              </div>
            )}

            {result && !checking && (
              <div ref={resultsRef}>
                <section className="card results" aria-label="Check result">
                  <div className="result-head">
                    <ScoreRing score={result.score} />
                    <div className="result-summary">
                      <h2>
                        {result.score >= 85
                          ? "Great writing"
                          : result.score >= 65
                            ? "Good, with a few fixes"
                            : result.score >= 40
                              ? "Needs some work"
                              : "Let's clean this up"}
                      </h2>
                      <p>
                        {changedCount === 0
                          ? "No changes needed — your text is already clean."
                          : `${changedCount} ${changedCount === 1 ? "word" : "words"} changed in the clean version below.`}
                      </p>
                      <div className="tone-meter">
                        <div className="tone-labels">
                          <span>Formal</span>
                          <span>Casual</span>
                        </div>
                        <div className="tone-track">
                          <div
                            className="tone-dot"
                            style={{ left: `${tonePosition(result.tone)}%` }}
                          />
                        </div>
                        <div className="tone-name">
                          Tone: <strong>{result.tone}</strong>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="corrected-box">
                    <h3>Clean version</h3>
                    <div className="corrected-text">
                      {segments.map((seg, i) =>
                        seg.type === "same" ? (
                          <span key={i}>{seg.text}</span>
                        ) : (
                          <span key={i} className={seg.type}>
                            {seg.text}
                          </span>
                        ),
                      )}
                    </div>
                  </div>

                  <div className="result-actions">
                    <button
                      className="btn btn-primary"
                      onClick={() => applyText(result.corrected, "Clean version applied")}
                    >
                      Use clean version
                    </button>
                    <button
                      className="btn"
                      onClick={() => void copyText(result.corrected, "Clean version copied")}
                    >
                      Copy
                    </button>
                    <button className="btn" onClick={() => void shareResult()}>
                      Share
                    </button>
                    <button className="btn" onClick={downloadResult}>
                      Download .txt
                    </button>
                  </div>
                </section>

                {result.suggestions.length > 0 && (
                  <section className="card suggestions" aria-label="Suggestions">
                    <h3>
                      Suggestions · {handledCount} of {result.suggestions.length} handled
                    </h3>
                    {result.suggestions.map((suggestion, i) => (
                      <div
                        key={i}
                        className={`suggestion ${suggestionStates[i] !== "pending" ? "handled" : ""}`}
                      >
                        <div className="change">
                          <span className="from">{suggestion.original}</span>
                          {" → "}
                          <span className="to">{suggestion.fixed}</span>
                        </div>
                        {suggestion.why && <div className="why">{suggestion.why}</div>}
                        <div className="row">
                          {suggestionStates[i] === "pending" ? (
                            <>
                              <button
                                className="btn btn-small btn-primary"
                                onClick={() => acceptSuggestion(i)}
                              >
                                Accept
                              </button>
                              <button
                                className="btn btn-small"
                                onClick={() =>
                                  setSuggestionStates((prev) =>
                                    prev.map((s, j) => (j === i ? "dismissed" : s)),
                                  )
                                }
                              >
                                Dismiss
                              </button>
                            </>
                          ) : (
                            <span className="state">
                              {suggestionStates[i] === "accepted" ? "✓ Applied" : "Dismissed"}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                    {handledCount < result.suggestions.length && (
                      <div style={{ marginTop: 14 }}>
                        <button
                          className="btn"
                          onClick={() => {
                            applyText(result.corrected, "All suggestions applied");
                            setSuggestionStates(
                              result.suggestions.map(() => "accepted"),
                            );
                          }}
                        >
                          Accept all
                        </button>
                      </div>
                    )}
                  </section>
                )}
              </div>
            )}

            {!text && !result && (
              <section className="examples">
                <h3>Try an example</h3>
                <div className="example-grid">
                  {MODES.map((m) => (
                    <button
                      key={m.id}
                      className="example-card"
                      onClick={() => {
                        setMode(m.id);
                        setText(m.example);
                        editorRef.current?.focus();
                      }}
                    >
                      <span className="ex-mode">{m.label}</span>
                      {m.example}
                    </button>
                  ))}
                </div>
              </section>
            )}

            <footer className="footer">
              Grammora is free to use. Checks are limited per hour so the free
              service stays available for everyone. Your text is processed to
              produce the result and is not stored on the server; history and
              drafts stay in your browser.
            </footer>
          </>
        )}

        {view === "history" && (
          <>
            <h1 className="page-title">History</h1>
            <p className="page-sub">
              Your past checks, saved in this browser only.
            </p>
            <input
              className="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search your checks…"
              aria-label="Search history"
            />
            {filteredHistory.length === 0 ? (
              <div className="empty">
                {history.length === 0
                  ? "No checks yet. Your results will appear here."
                  : "Nothing matches your search."}
              </div>
            ) : (
              filteredHistory.map((item) => (
                <article key={item.id} className="card history-item">
                  <div className="score-badge">{item.result.score}</div>
                  <div className="history-main">
                    <div className="history-text">{item.original}</div>
                    <div className="history-meta">
                      {MODES.find((m) => m.id === item.mode)?.label ?? item.mode}
                      {" · "}
                      {new Date(item.at).toLocaleString()}
                      {" · tone: "}
                      {item.result.tone}
                    </div>
                    <div className="history-actions">
                      <button
                        className="btn btn-small"
                        onClick={() => openHistoryItem(item)}
                      >
                        Open
                      </button>
                      <button
                        className="btn btn-small"
                        onClick={() =>
                          void copyText(item.result.corrected, "Clean version copied")
                        }
                      >
                        Copy clean version
                      </button>
                      <button
                        className="btn btn-small"
                        onClick={() => {
                          setText(item.original);
                          setMode(item.mode);
                          setView("write");
                          setResult(null);
                          setError(null);
                        }}
                      >
                        Re-check
                      </button>
                      <button
                        className="btn btn-small btn-ghost"
                        onClick={() => deleteHistoryItem(item.id)}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </article>
              ))
            )}
          </>
        )}

        {view === "settings" && (
          <>
            <h1 className="page-title">Settings</h1>
            <p className="page-sub">Saved in this browser.</p>
            <section className="card">
              <div className="setting-row">
                <div>
                  <div className="label">Theme</div>
                  <div className="desc">Light or dark appearance.</div>
                </div>
                <div className="segmented" role="group" aria-label="Theme">
                  {(["light", "dark"] as Theme[]).map((t) => (
                    <button
                      key={t}
                      className={theme === t ? "active" : ""}
                      onClick={() => setTheme(t)}
                    >
                      {t === "light" ? "Light" : "Dark"}
                    </button>
                  ))}
                </div>
              </div>
              <div className="setting-row">
                <div>
                  <div className="label">English variant</div>
                  <div className="desc">Spelling used in corrections.</div>
                </div>
                <div className="segmented" role="group" aria-label="English variant">
                  {(["british", "american"] as Variant[]).map((v) => (
                    <button
                      key={v}
                      className={variant === v ? "active" : ""}
                      onClick={() => {
                        setVariant(v);
                        save(LS.variant, v);
                      }}
                    >
                      {v === "british" ? "British" : "American"}
                    </button>
                  ))}
                </div>
              </div>
              <div className="setting-row">
                <div>
                  <div className="label">Default mode</div>
                  <div className="desc">The mode selected when Grammora opens.</div>
                </div>
                <select
                  className="select"
                  value={defaultMode}
                  aria-label="Default mode"
                  onChange={(e) => {
                    const next = e.target.value as Mode;
                    setDefaultMode(next);
                    save(LS.defaultMode, next);
                  }}
                >
                  {MODES.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="setting-row">
                <div>
                  <div className="label">History and draft</div>
                  <div className="desc">
                    Stored only in this browser, never on the server.
                  </div>
                </div>
                <button
                  className="btn btn-small"
                  onClick={() => {
                    if (!window.confirm("Delete all history and the saved draft?")) return;
                    setHistory([]);
                    save(LS.history, []);
                    save(LS.draft, "");
                    showToast("History and draft deleted");
                  }}
                >
                  Delete all
                </button>
              </div>
            </section>
          </>
        )}
      </main>

      {view === "write" && (
        <div className="bottom-bar">
          <div className="bottom-inner">
            <button
              className="btn btn-primary"
              onClick={() => void runCheck()}
              disabled={checking}
            >
              {checking ? "Checking…" : "Check writing"}
            </button>
            {result && (
              <button
                className="btn"
                onClick={() => void copyText(result.corrected, "Clean version copied")}
              >
                Copy result
              </button>
            )}
          </div>
        </div>
      )}

      {toast && (
        <div className="toast" role="status">
          <span>{toast.message}</span>
          {toast.undo && (
            <button
              onClick={() => {
                toast.undo?.();
                setToast(null);
              }}
            >
              Undo
            </button>
          )}
        </div>
      )}
    </>
  );
}
