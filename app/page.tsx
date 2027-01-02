"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { Configure, InstantSearch, useInstantSearch, useSearchBox } from "react-instantsearch";
import { SavedWordsLink } from "./components/SavedWordsLink";
import { SearchBox } from "./components/SearchBox";
import { SearchResults } from "./components/SearchResults";
import {
  buildSearchUrl,
  readQueryFromSearchParams,
  saveLastSearchUrl,
} from "./lib/searchUrl";
import { COLLECTION_NAME, searchClient } from "./lib/typesense";

const EXAMPLE_QUERIES = [
  { label: "peace", query: "peace", syriac: false },
  { label: "dog", query: "dog", syriac: false },
  { label: "kalba", query: "kalba", syriac: false },
  { label: "ܫܠܡܐ", query: "ܫܠܡܐ", syriac: true },
  { label: "something to drink", query: "something to drink", syriac: false },
];

interface HomeLayoutProps {
  urlQuery: string;
}

const HomeLayout: React.FC<HomeLayoutProps> = ({ urlQuery }) => {
  const { refine } = useSearchBox();
  const { indexUiState } = useInstantSearch();
  const activeQuery = (indexUiState.query || "").trim();
  const hasQuery = activeQuery.length > 0;

  // Track the last query synced with the browser URL to prevent feedback loops
  // while still honoring external URL changes (synonym links, Back button).
  const lastSyncedUrlQueryRef = useRef(urlQuery);

  useEffect(() => {
    saveLastSearchUrl(buildSearchUrl(urlQuery));
  }, [urlQuery]);

  useEffect(() => {
    if (urlQuery !== lastSyncedUrlQueryRef.current) {
      lastSyncedUrlQueryRef.current = urlQuery;
      refine(urlQuery);
    }
  }, [urlQuery, refine]);

  const applyQuery = useCallback(
    (nextQuery: string) => {
      lastSyncedUrlQueryRef.current = nextQuery;
      refine(nextQuery);
      const nextUrl = buildSearchUrl(nextQuery);
      saveLastSearchUrl(nextUrl);
      if (typeof window !== "undefined") {
        const current = `${window.location.pathname}${window.location.search}`;
        if (current !== nextUrl) {
          window.history.replaceState(null, "", nextUrl);
        }
      }
    },
    [refine]
  );

  return (
    <main
      className={`relative flex flex-col items-center min-h-dvh bg-white dark:bg-slate-950 transition-colors px-4 pb-[max(2.5rem,env(safe-area-inset-bottom))] ${
        hasQuery ? "justify-start pt-4 sm:pt-6" : "justify-center py-12"
      }`}
    >
      {!hasQuery && (
        <div className="absolute top-[max(0.75rem,env(safe-area-inset-top))] right-4 sm:top-5 sm:right-6">
          <SavedWordsLink />
        </div>
      )}
      <div className="flex flex-col w-full max-w-2xl gap-5 sm:gap-6">
        {hasQuery ? (
          <header className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => applyQuery("")}
              className="inline-flex items-baseline gap-2 text-slate-900 dark:text-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-lg px-2 -ml-2 py-1 cursor-pointer touch-manipulation"
            >
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                Lishana{" "}
                <span
                  dir="rtl"
                  lang="syr"
                  className="font-syriac font-semibold text-blue-700 dark:text-blue-400"
                >
                  ܠܫܢܐ
                </span>
              </h1>
            </button>
            <SavedWordsLink />
          </header>
        ) : (
          <header className="text-center">
            <button
              type="button"
              onClick={() => applyQuery("")}
              className="inline-flex items-baseline justify-center gap-2 text-slate-900 dark:text-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-lg px-2 py-1 cursor-pointer touch-manipulation"
            >
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight">
                Lishana{" "}
                <span
                  dir="rtl"
                  lang="syr"
                  className="font-syriac font-semibold text-blue-700 dark:text-blue-400"
                >
                  ܠܫܢܐ
                </span>
              </h1>
            </button>
            <p className="mt-1.5 text-sm sm:text-base text-slate-600 dark:text-slate-400">
              Assyrian-English dictionary — search by English, phonetic spelling, or{" "}
              <span dir="rtl" lang="syr" className="font-syriac">
                ܣܘܪܝܬ
              </span>
            </p>
          </header>
        )}

        <SearchBox onQueryChange={applyQuery} />

        {!hasQuery ? (
          <div className="text-center space-y-4 pt-1">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Start typing to search the dictionary
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {EXAMPLE_QUERIES.map((item) => (
                <button
                  key={item.query}
                  type="button"
                  onClick={() => applyQuery(item.query)}
                  dir={item.syriac ? "rtl" : undefined}
                  lang={item.syriac ? "syr" : undefined}
                  className={`inline-flex items-center justify-center min-h-[40px] px-3.5 py-1.5 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 active:bg-slate-200 dark:active:bg-slate-700 text-sm text-slate-700 dark:text-slate-200 transition-colors touch-manipulation cursor-pointer ${
                    item.syriac ? "font-syriac text-base" : ""
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <SearchResults onClearSearch={() => applyQuery("")} />
        )}
      </div>
    </main>
  );
};

const HomeContent: React.FC = () => {
  const searchParams = useSearchParams();
  const urlQuery = readQueryFromSearchParams(searchParams);

  const initialUiState = useMemo(
    () =>
      urlQuery
        ? {
            [COLLECTION_NAME]: {
              query: urlQuery,
            },
          }
        : undefined,
    // Intentionally captured only for initial mount; subsequent URL changes are synced in HomeLayout.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  return (
    <InstantSearch
      indexName={COLLECTION_NAME}
      searchClient={searchClient}
      initialUiState={initialUiState}
    >
      <Configure hitsPerPage={10} />
      <HomeLayout urlQuery={urlQuery} />
    </InstantSearch>
  );
};

const HomeFallback: React.FC = () => (
  <main className="flex flex-col items-center justify-center min-h-dvh bg-white dark:bg-slate-950 px-4 py-12">
    <div className="flex flex-col w-full max-w-2xl gap-5 sm:gap-6">
      <header className="text-center">
        <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          Lishana{" "}
          <span
            dir="rtl"
            lang="syr"
            className="font-syriac font-semibold text-blue-700 dark:text-blue-400"
          >
            ܠܫܢܐ
          </span>
        </h1>
        <p className="mt-1.5 text-sm sm:text-base text-slate-600 dark:text-slate-400">
          Assyrian-English dictionary — search by English, phonetic spelling, or{" "}
          <span dir="rtl" lang="syr" className="font-syriac">
            ܣܘܪܝܬ
          </span>
        </p>
      </header>
      <div className="h-[50px] w-full rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
    </div>
  </main>
);

export default function Home() {
  return (
    <Suspense fallback={<HomeFallback />}>
      <HomeContent />
    </Suspense>
  );
}
