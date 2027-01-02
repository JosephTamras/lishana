"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { RelatedRootWords } from "../../components/RelatedRootWords";
import { SavedWordsLink } from "../../components/SavedWordsLink";
import { SaveWordButton } from "../../components/SaveWordButton";
import {
  recordRecentLookup,
  snapshotFromWordEntry,
} from "../../lib/learnerStore";
import {
  buildRootUrl,
  isRtlRoot,
  isSyriacRoot,
  normalizeRootDisplay,
} from "../../lib/roots";
import { buildSearchUrl, getLastSearchUrl } from "../../lib/searchUrl";
import { fetchWordById, getGlossList, WordEntry } from "../../lib/typesense";

const noopSubscribe = () => () => {};

export default function WordPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const resolvedParams = React.use(params);
  const id = decodeURIComponent(resolvedParams.id);
  const backHref = useSyncExternalStore(
    noopSubscribe,
    getLastSearchUrl,
    () => "/"
  );

  const [result, setResult] = useState<{
    id: string;
    word: WordEntry | null;
  } | null>(null);

  useEffect(() => {
    let active = true;
    fetchWordById(id)
      .then((entry) => {
        if (active) {
          if (entry) {
            recordRecentLookup(snapshotFromWordEntry(entry));
          }
          setResult({ id, word: entry });
        }
      })
      .catch(() => {
        if (active) {
          setResult({ id, word: null });
        }
      });
    return () => {
      active = false;
    };
  }, [id]);

  const loading = result?.id !== id;
  const word = result?.id === id ? result.word : null;

  if (loading) {
    return (
      <div className="flex justify-center items-start min-h-dvh py-8 px-4 bg-white dark:bg-slate-950">
        <div className="w-full max-w-2xl bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 p-6 animate-pulse space-y-4">
          <div className="h-10 w-40 bg-slate-200 dark:bg-slate-700 rounded" />
          <div className="h-5 w-28 bg-slate-200 dark:bg-slate-700 rounded" />
          <div className="h-4 w-full bg-slate-200 dark:bg-slate-700 rounded" />
          <div className="h-4 w-4/5 bg-slate-200 dark:bg-slate-700 rounded" />
        </div>
      </div>
    );
  }

  if (!word) {
    return (
      <div className="flex justify-center items-center min-h-dvh py-12 px-4 bg-white dark:bg-slate-950 text-center">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-50 mb-4">
            Word not found
          </h2>
          <Link
            href={backHref}
            className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-lg text-blue-600 dark:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:underline transition-colors touch-manipulation"
          >
            Back to search
          </Link>
        </div>
      </div>
    );
  }

  const headword = word.canonical_form || word.word;

  return (
    <div className="min-h-dvh bg-white dark:bg-slate-950 pb-[max(2.5rem,env(safe-area-inset-bottom))]">
      <nav className="sticky top-0 z-10 bg-white/90 dark:bg-slate-950/90 backdrop-blur border-b border-slate-100 dark:border-slate-800 px-4">
        <div className="max-w-2xl mx-auto py-1.5 flex items-center justify-between gap-2">
          <Link
            href={backHref}
            className="text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1.5 text-sm sm:text-base min-h-[44px] px-2 -ml-2 active:bg-slate-100 dark:active:bg-slate-800 rounded-lg transition-colors touch-manipulation whitespace-nowrap"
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
          <div className="flex items-center gap-1 sm:gap-2">
            <SavedWordsLink className="border-transparent bg-transparent dark:bg-transparent px-2.5" />
            <Link
              href="/"
              className="text-sm font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 inline-flex items-center gap-1 min-h-[44px] px-2 -mr-2 rounded-lg transition-colors touch-manipulation whitespace-nowrap"
              aria-label="Lishana home"
            >
              <span className="hidden sm:inline">Lishana</span>
              <span dir="rtl" lang="syr" className="font-syriac">
                ܠܫܢܐ
              </span>
            </Link>
          </div>
        </div>
      </nav>

      <div className="max-w-2xl mx-auto px-4 pt-4 sm:pt-6">
        <article className="bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 p-5 sm:p-6 space-y-6">
          {/* Header */}
          <header>
            <div className="flex flex-wrap items-start justify-between gap-3 mb-2">
              <h1
                dir="rtl"
                lang="syr"
                className="text-3xl sm:text-4xl font-bold text-slate-900 dark:text-slate-50 font-syriac break-words"
              >
                {headword}
              </h1>
              <div className="flex flex-wrap items-center gap-1.5">
                <SaveWordButton
                  variant="pill"
                  snapshot={snapshotFromWordEntry(word)}
                />
                {word.roots?.map((root) => {
                  const syriac = isSyriacRoot(root);
                  const rtl = isRtlRoot(root);
                  const displayRoot = normalizeRootDisplay(root) || root;
                  return (
                    <Link
                      key={root}
                      href={buildRootUrl(root)}
                      dir={rtl ? "rtl" : "ltr"}
                      lang={syriac ? "syr" : undefined}
                      className={`inline-flex items-center min-h-[32px] text-xs px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200 hover:bg-amber-200 dark:hover:bg-amber-900/70 active:bg-amber-300 dark:active:bg-amber-800/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 transition-colors touch-manipulation ${
                        syriac ? "font-syriac" : ""
                      }`}
                      title={`Explore words from root ${displayRoot}`}
                    >
                      Root: {displayRoot}
                    </Link>
                  );
                })}
                {word.pos && (
                  <span className="text-xs font-medium uppercase tracking-wide px-2.5 py-1 rounded-full bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                    {word.pos}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-600 dark:text-slate-400">
              {word.canonical_phonetic && (
                <p className="text-lg font-medium text-slate-800 dark:text-slate-200">
                  {word.canonical_phonetic}
                </p>
              )}
              {word.canonical_latin &&
                word.canonical_latin !== word.canonical_phonetic && (
                  <p className="text-sm italic">{word.canonical_latin}</p>
                )}
            </div>
          </header>

          {/* Pronunciation / IPA */}
          {word.sounds && word.sounds.some((s) => s.ipa) && (
            <section>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50 mb-2">
                Pronunciation
              </h2>
              <div className="flex flex-wrap gap-2">
                {word.sounds
                  .filter((s) => s.ipa)
                  .map((sound, index) => {
                    const label = [
                      ...(sound.tags || []),
                      ...(sound.note ? [sound.note] : []),
                    ].join(", ");
                    return (
                      <div
                        key={index}
                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                      >
                        {label && (
                          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            {label}
                          </span>
                        )}
                        <span className="font-mono text-slate-900 dark:text-slate-100">
                          {sound.ipa}
                        </span>
                      </div>
                    );
                  })}
              </div>
            </section>
          )}

          {/* Definitions & Examples */}
          <section>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50 mb-3">
              Definitions
            </h2>
            <ol className="list-decimal list-inside space-y-4 text-sm sm:text-base">
              {word.senses?.map((sense, index) => {
                const glosses = getGlossList(sense);
                return (
                  <li
                    key={sense.id || index}
                    className="text-slate-800 dark:text-slate-200 break-words"
                  >
                    <span>{glosses.join("; ")}</span>
                    {sense.qualifier && (
                      <span className="ml-2 text-xs italic text-slate-500 dark:text-slate-400">
                        ({sense.qualifier})
                      </span>
                    )}
                    {sense.examples && sense.examples.length > 0 && (
                      <div className="mt-2 ml-4 sm:ml-5 space-y-2 border-l-2 border-slate-300 dark:border-slate-600 pl-3">
                        {sense.examples.map((ex, exIdx) => (
                          <div key={exIdx} className="text-sm space-y-0.5">
                            {ex.text && (
                              <p
                                dir="rtl"
                                lang="syr"
                                className="font-syriac text-base text-slate-900 dark:text-slate-100"
                              >
                                {ex.text}
                              </p>
                            )}
                            {ex.roman && (
                              <p className="italic text-slate-600 dark:text-slate-400">
                                {ex.roman}
                              </p>
                            )}
                            {(ex.english || ex.translation) && (
                              <p className="text-slate-700 dark:text-slate-300">
                                {ex.english || ex.translation}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>

          {/* Synonyms / Antonyms */}
          {(word.synonyms?.length || word.antonyms?.length) ? (
            <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {word.synonyms && word.synonyms.length > 0 && (
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50 mb-2">
                    Synonyms
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    {word.synonyms.map((syn) => (
                      <Link
                        key={syn}
                        href={buildSearchUrl(syn)}
                        dir="rtl"
                        lang="syr"
                        className="inline-flex items-center justify-center min-h-[44px] px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-blue-50 dark:hover:bg-slate-700 active:bg-blue-100 dark:active:bg-slate-600 font-syriac text-base text-blue-700 dark:text-blue-300 hover:underline transition-colors touch-manipulation"
                      >
                        {syn}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
              {word.antonyms && word.antonyms.length > 0 && (
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50 mb-2">
                    Antonyms
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    {word.antonyms.map((ant) => (
                      <Link
                        key={ant}
                        href={buildSearchUrl(ant)}
                        dir="rtl"
                        lang="syr"
                        className="inline-flex items-center justify-center min-h-[44px] px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-rose-50 dark:hover:bg-slate-700 active:bg-rose-100 dark:active:bg-slate-600 font-syriac text-base text-rose-700 dark:text-rose-300 hover:underline transition-colors touch-manipulation"
                      >
                        {ant}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </section>
          ) : null}

          {/* Related words sharing the same root */}
          <RelatedRootWords roots={word.roots} currentWordId={word.id} />

          {/* Etymology */}
          {word.etymology_text && (
            <section>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50 mb-2">
                Etymology
              </h2>
              <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 leading-relaxed">
                {word.etymology_text}
              </p>
            </section>
          )}

          {/* Related Forms */}
          {word.forms && word.forms.length > 0 && (
            <section>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50 mb-3">
                Related Forms
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm sm:text-base">
                {word.forms.map((form, index) => (
                  <div
                    key={index}
                    className="p-3 bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700"
                  >
                    <p
                      dir="rtl"
                      lang="syr"
                      className="font-semibold text-lg text-slate-900 dark:text-slate-50 font-syriac break-words"
                    >
                      {form.form}
                    </p>
                    {form.phonetic && (
                      <p className="text-sm text-slate-600 dark:text-slate-400 break-words">
                        {form.phonetic}
                      </p>
                    )}
                    {form.roman && form.roman !== form.phonetic && (
                      <p className="text-xs italic text-slate-500 dark:text-slate-400 break-words">
                        {form.roman}
                      </p>
                    )}
                    {form.tags && form.tags.length > 0 && (
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {form.tags.join(", ")}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Raw Data */}
          <details className="text-xs sm:text-sm">
            <summary className="cursor-pointer text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 py-2 min-h-[44px] flex items-center">
              More Information
            </summary>
            <pre className="mt-2 p-3 bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 overflow-auto text-xs max-w-full">
              {JSON.stringify(word, null, 2)}
            </pre>
          </details>
        </article>
      </div>
    </div>
  );
}
