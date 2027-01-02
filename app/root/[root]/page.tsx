"use client";

import React, { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { AttributionFooter } from "../../components/AttributionFooter";
import { getLastSearchUrl } from "../../lib/searchUrl";
import {
  fetchEntriesByRoot,
  getEntrySensesCount,
  groupEntriesByPos,
  isRtlRoot,
  isSyriacRoot,
  normalizeRootDisplay,
  safeDecodeRootParam,
} from "../../lib/roots";
import { getGlossList, WordEntry } from "../../lib/typesense";

const noopSubscribe = () => () => {};

interface RootState {
  key: string;
  entries: WordEntry[];
  found: number;
  error: string | null;
}

export default function RootPage({
  params,
}: {
  params: Promise<{ root: string }>;
}) {
  const resolvedParams = React.use(params);
  const rawRoot = safeDecodeRootParam(resolvedParams.root);
  const displayRoot = normalizeRootDisplay(rawRoot) || rawRoot;
  const syriac = isSyriacRoot(displayRoot);
  const rtl = isRtlRoot(displayRoot);

  const backHref = useSyncExternalStore(
    noopSubscribe,
    getLastSearchUrl,
    () => "/"
  );

  const [retryCount, setRetryCount] = useState(0);
  const requestKey = `${rawRoot}::${retryCount}`;
  const [state, setState] = useState<RootState | null>(null);

  useEffect(() => {
    let active = true;
    fetchEntriesByRoot(rawRoot)
      .then((res) => {
        if (active) {
          setState({
            key: requestKey,
            entries: res.entries,
            found: res.found,
            error: null,
          });
        }
      })
      .catch(() => {
        if (active) {
          setState({
            key: requestKey,
            entries: [],
            found: 0,
            error: "Unable to load entries for this root right now.",
          });
        }
      });
    return () => {
      active = false;
    };
  }, [rawRoot, requestKey]);

  const handleRetry = useCallback(() => {
    setRetryCount((n) => n + 1);
  }, []);

  const loading = state?.key !== requestKey;
  const entries = useMemo(
    () => (state?.key === requestKey ? state.entries : []),
    [state, requestKey]
  );
  const error = state?.key === requestKey ? state.error : null;
  const groups = useMemo(() => groupEntriesByPos(entries), [entries]);
  const totalCount = state?.key === requestKey ? state.found : 0;

  return (
    <div className="min-h-dvh flex flex-col bg-white dark:bg-slate-950 pb-[max(2.5rem,env(safe-area-inset-bottom))]">
      <nav className="sticky top-0 z-10 bg-white/90 dark:bg-slate-950/90 backdrop-blur border-b border-slate-100 dark:border-slate-800 px-4">
        <div className="max-w-2xl mx-auto py-1.5 flex items-center justify-between">
          <Link
            href={backHref}
            className="text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1.5 text-sm sm:text-base min-h-[44px] px-2 -ml-2 active:bg-slate-100 dark:active:bg-slate-800 rounded-lg transition-colors touch-manipulation"
          >
            <svg
              className="w-4 h-4 flex-shrink-0"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15 19l-7-7 7-7"
              />
            </svg>
            Back to search
          </Link>
          <Link
            href="/"
            className="text-sm font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 inline-flex items-center gap-1 min-h-[44px] px-2 -mr-2 rounded-lg transition-colors touch-manipulation"
            aria-label="Lishana home"
          >
            <span>Lishana</span>
            <span dir="rtl" lang="syr" className="font-syriac">
              ܠܫܢܐ
            </span>
          </Link>
        </div>
      </nav>

      <main className="max-w-2xl mx-auto px-4 pt-4 sm:pt-6 space-y-6">
        <header className="bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <p className="text-xs font-medium uppercase tracking-wide text-amber-800 dark:text-amber-300">
                {syriac ? "Semitic Root" : "Root"}
              </p>
              <h1
                dir={rtl ? "rtl" : "ltr"}
                lang={syriac ? "syr" : undefined}
                className={`text-3xl sm:text-4xl font-bold text-slate-900 dark:text-slate-50 break-words ${
                  syriac ? "font-syriac tracking-wide" : ""
                }`}
              >
                {displayRoot || "Root"}
              </h1>
            </div>
            {!loading && !error && (
              <span className="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200 flex-shrink-0">
                {totalCount} {totalCount === 1 ? "entry" : "entries"}
              </span>
            )}
          </div>

          {!loading && !error && groups.length > 1 && (
            <div
              className="flex flex-wrap gap-2 pt-1"
              aria-label="Jump to part of speech"
            >
              {groups.map((group) => (
                <a
                  key={group.pos}
                  href={`#pos-${group.pos}`}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:border-blue-300 dark:hover:border-blue-600 hover:text-blue-700 dark:hover:text-blue-300 transition-colors touch-manipulation"
                >
                  <span>{group.plural}</span>
                  <span className="text-slate-400 dark:text-slate-500">
                    {group.entries.length}
                  </span>
                </a>
              ))}
            </div>
          )}
        </header>

        {loading ? (
          <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="Loading root entries">
            <div className="h-6 w-28 bg-slate-200 dark:bg-slate-800 rounded" />
            <div className="h-24 w-full bg-slate-100 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700" />
            <div className="h-24 w-full bg-slate-100 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700" />
            <div className="h-24 w-full bg-slate-100 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700" />
          </div>
        ) : error ? (
          <div className="bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 px-5 py-10 text-center space-y-3">
            <p className="text-base font-medium text-slate-900 dark:text-slate-100">
              {error}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleRetry}
                className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors touch-manipulation cursor-pointer"
              >
                Try again
              </button>
              <Link
                href={backHref}
                className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm font-medium transition-colors touch-manipulation"
              >
                Back to search
              </Link>
            </div>
          </div>
        ) : groups.length === 0 ? (
          <div className="bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 px-5 py-10 text-center space-y-3">
            <p className="text-base font-medium text-slate-900 dark:text-slate-100">
              No words found for root{" "}
              <span
                dir={rtl ? "rtl" : "ltr"}
                lang={syriac ? "syr" : undefined}
                className={syriac ? "font-syriac font-bold" : "font-bold"}
              >
                {displayRoot}
              </span>
            </p>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Try searching for the word in English, phonetic spelling, or Syriac.
            </p>
            <Link
              href={backHref}
              className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm font-medium transition-colors touch-manipulation"
            >
              Back to search
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            {groups.map((group) => (
              <section
                key={group.pos}
                id={`pos-${group.pos}`}
                className="scroll-mt-16 space-y-2.5"
                aria-labelledby={`heading-pos-${group.pos}`}
              >
                <div className="flex items-baseline justify-between px-1">
                  <h2
                    id={`heading-pos-${group.pos}`}
                    className="text-lg font-semibold text-slate-900 dark:text-slate-50"
                  >
                    {group.plural}
                  </h2>
                  <span className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    {group.entries.length}{" "}
                    {group.entries.length === 1 ? "word" : "words"}
                  </span>
                </div>

                <div className="bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden divide-y divide-slate-200 dark:divide-slate-700">
                  {group.entries.map((entry) => {
                    const headword = entry.canonical_form || entry.word;
                    const sensesCount = getEntrySensesCount(entry);
                    const glossPreview = (entry.senses ?? [])
                      .slice(0, 2)
                      .map((sense) => getGlossList(sense).join("; "))
                      .filter(Boolean);

                    return (
                      <Link
                        key={entry.id}
                        href={`/word/${encodeURIComponent(entry.id)}`}
                        className="block px-4 py-3.5 sm:px-5 sm:py-4 hover:bg-slate-100/80 dark:hover:bg-slate-800/70 active:bg-slate-100 dark:active:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 transition-colors touch-manipulation"
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <h3
                            dir="rtl"
                            lang="syr"
                            className="text-2xl font-bold text-slate-900 dark:text-slate-50 font-syriac break-words"
                          >
                            {headword}
                          </h3>
                          {sensesCount > 1 && (
                            <span className="text-xs px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              {sensesCount} senses
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-0.5 text-sm text-slate-600 dark:text-slate-400">
                          {entry.canonical_phonetic && (
                            <span className="font-semibold text-slate-700 dark:text-slate-300 break-words">
                              {entry.canonical_phonetic}
                            </span>
                          )}
                          {entry.canonical_latin &&
                            entry.canonical_latin !== entry.canonical_phonetic && (
                              <span className="text-xs italic break-words">
                                {entry.canonical_latin}
                              </span>
                            )}
                        </div>

                        {glossPreview.length > 0 && (
                          <ul className="mt-2 list-disc list-inside space-y-0.5 text-sm text-slate-700 dark:text-slate-300">
                            {glossPreview.map((gloss, idx) => (
                              <li key={idx} className="break-words">
                                {gloss}
                              </li>
                            ))}
                          </ul>
                        )}
                      </Link>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </main>
      <AttributionFooter className="w-full max-w-2xl mx-auto px-4 mt-auto pt-8" />
    </div>
  );
}
