"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { COLLECTION_NAME, fetchWordById, getGlossList, WordEntry } from "../../lib/typesense";

export default function WordPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const resolvedParams = React.use(params);
  const id = decodeURIComponent(resolvedParams.id);

  const [result, setResult] = useState<{
    id: string;
    word: WordEntry | null;
  } | null>(null);

  useEffect(() => {
    let active = true;
    fetchWordById(id)
      .then((entry) => {
        if (active) {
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
      <div className="flex justify-center items-start min-h-screen py-8 px-4 bg-white dark:bg-slate-950">
        <div className="w-full max-w-2xl bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700 p-6 animate-pulse space-y-4">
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
      <div className="flex justify-center items-center min-h-screen py-12 px-4 bg-white dark:bg-slate-950 text-center">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-50 mb-4">
            Word not found
          </h2>
          <Link
            href="/"
            className="text-blue-600 dark:text-blue-400 hover:underline"
          >
            Back to search
          </Link>
        </div>
      </div>
    );
  }

  const headword = word.canonical_form || word.word;

  return (
    <div className="min-h-screen py-6 sm:py-8 px-4 bg-white dark:bg-slate-950">
      <div className="max-w-2xl mx-auto">
        <div className="mb-4 sm:mb-6">
          <Link
            href="/"
            className="text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-2 text-sm sm:text-base py-2 px-2 -ml-2 active:bg-slate-100 dark:active:bg-slate-800 rounded transition-colors"
          >
            <svg
              className="w-4 h-4 flex-shrink-0"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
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
        </div>

        <article className="bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700 p-5 sm:p-6 space-y-6">
          {/* Header */}
          <header>
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
              <h1
                dir="rtl"
                lang="syr"
                className="text-3xl sm:text-4xl font-bold text-slate-900 dark:text-slate-50 font-syriac break-words"
              >
                {headword}
              </h1>
              <div className="flex items-center gap-2">
                {word.roots?.map((root) => (
                  <span
                    key={root}
                    dir="rtl"
                    lang="syr"
                    className="text-xs px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200 font-syriac"
                    title="Semitic root"
                  >
                    Root: {root}
                  </span>
                ))}
                {word.pos && (
                  <span className="text-xs font-medium uppercase tracking-wide px-2.5 py-1 rounded-full bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                    {word.pos}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-600 dark:text-slate-400">
              {word.canonical_phonetic && (
                <p className="text-lg font-medium">{word.canonical_phonetic}</p>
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
                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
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
                      <div className="mt-2 ml-5 space-y-2 border-l-2 border-slate-300 dark:border-slate-600 pl-3">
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
                        href={`/?${encodeURIComponent(COLLECTION_NAME)}%5Bquery%5D=${encodeURIComponent(syn)}`}
                        dir="rtl"
                        lang="syr"
                        className="px-2.5 py-1 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-syriac text-sm text-blue-700 dark:text-blue-300 hover:underline"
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
                        href={`/?${encodeURIComponent(COLLECTION_NAME)}%5Bquery%5D=${encodeURIComponent(ant)}`}
                        dir="rtl"
                        lang="syr"
                        className="px-2.5 py-1 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-syriac text-sm text-rose-700 dark:text-rose-300 hover:underline"
                      >
                        {ant}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </section>
          ) : null}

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
                    className="p-3 bg-white dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700"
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
            <summary className="cursor-pointer text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 py-2">
              More Information
            </summary>
            <pre className="mt-3 p-3 bg-white dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700 overflow-auto text-xs max-w-full">
              {JSON.stringify(word, null, 2)}
            </pre>
          </details>
        </article>
      </div>
    </div>
  );
}
