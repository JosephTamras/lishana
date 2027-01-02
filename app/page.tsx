"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef } from "react";
import { useSearchParams } from "next/navigation";
import {
  Configure,
  InstantSearch,
  useInstantSearch,
  useSearchBox,
} from "react-instantsearch";
import { AttributionFooter } from "./components/AttributionFooter";
import { FilterChips } from "./components/FilterChips";
import { SavedWordsLink } from "./components/SavedWordsLink";
import { SearchBox } from "./components/SearchBox";
import { SearchResults } from "./components/SearchResults";
import {
  buildSearchUrl,
  filtersToRefinementList,
  hasActiveFilters,
  readFiltersFromSearchParams,
  readQueryFromSearchParams,
  refinementListToFilters,
  saveLastSearchUrl,
  SearchFilters,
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
  urlFilters: SearchFilters;
}

const HomeLayout: React.FC<HomeLayoutProps> = ({ urlQuery, urlFilters }) => {
  const { refine } = useSearchBox();
  const { indexUiState, setIndexUiState } = useInstantSearch();
  const activeQuery = (indexUiState.query || "").trim();
  const activeFilters = useMemo(
    () => refinementListToFilters(indexUiState.refinementList),
    [indexUiState.refinementList]
  );
  const hasQuery = activeQuery.length > 0;
  const hasFilters = hasActiveFilters(activeFilters);
  const isSearching = hasQuery || hasFilters;

  const externalUrl = buildSearchUrl(urlQuery, urlFilters);
  const currentUrl = buildSearchUrl(activeQuery, activeFilters);

  // Track the last URL written locally, last currentUrl observed, and last external URL
  // to prevent feedback loops while still honoring Back/Forward and synonym/antonym links.
  const lastWrittenUrlRef = useRef(externalUrl);
  const lastObservedExternalUrlRef = useRef(externalUrl);
  const prevCurrentUrlRef = useRef(currentUrl);

  // Save initial URL for Back to search even before any user interaction.
  useEffect(() => {
    saveLastSearchUrl(externalUrl);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync external URL changes (synonym links, Back/Forward) into InstantSearch.
  useEffect(() => {
    if (externalUrl === lastObservedExternalUrlRef.current) {
      return;
    }
    lastObservedExternalUrlRef.current = externalUrl;
    if (externalUrl === lastWrittenUrlRef.current) {
      return;
    }
    lastWrittenUrlRef.current = externalUrl;
    prevCurrentUrlRef.current = externalUrl;
    saveLastSearchUrl(externalUrl);
    const nextRefinements = filtersToRefinementList(urlFilters);
    setIndexUiState((prev) => ({
      ...prev,
      query: urlQuery,
      refinementList:
        Object.keys(nextRefinements).length > 0 ? nextRefinements : undefined,
      page: 0,
    }));
  }, [externalUrl, urlQuery, urlFilters, setIndexUiState]);

  // Sync InstantSearch query/refinement changes back to the URL so Back to search
  // and shareable links preserve active POS, topic, and category chips.
  useEffect(() => {
    if (currentUrl === prevCurrentUrlRef.current) {
      return;
    }
    prevCurrentUrlRef.current = currentUrl;
    lastWrittenUrlRef.current = currentUrl;
    saveLastSearchUrl(currentUrl);
    if (typeof window !== "undefined") {
      const current = `${window.location.pathname}${window.location.search}`;
      if (current !== currentUrl) {
        window.history.replaceState(null, "", currentUrl);
      }
    }
  }, [currentUrl]);

  const applyQuery = useCallback(
    (nextQuery: string) => {
      refine(nextQuery);
    },
    [refine]
  );

  const clearFilters = useCallback(() => {
    setIndexUiState((prev) => ({
      ...prev,
      refinementList: undefined,
      page: 0,
    }));
  }, [setIndexUiState]);

  const resetAll = useCallback(() => {
    setIndexUiState((prev) => ({
      ...prev,
      query: "",
      refinementList: undefined,
      page: 0,
    }));
  }, [setIndexUiState]);

  return (
    <div
      className={`relative min-h-dvh bg-white dark:bg-slate-950 transition-colors px-4 ${
        isSearching
          ? "flex flex-col items-center justify-start pt-4 sm:pt-6 pb-[max(2.5rem,env(safe-area-inset-bottom))]"
          : "grid grid-rows-[minmax(3.5rem,1fr)_auto_minmax(0,1fr)] justify-items-center"
      }`}
    >
      {!isSearching && (
        <div className="absolute top-[max(0.75rem,env(safe-area-inset-top))] right-4 sm:top-5 sm:right-6">
          <SavedWordsLink />
        </div>
      )}
      <main
        className={`flex flex-col w-full max-w-2xl gap-4 sm:gap-5 ${
          isSearching ? "" : "row-start-2 py-6"
        }`}
      >
        {isSearching ? (
          <header className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={resetAll}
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
              onClick={resetAll}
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

        <div className="flex flex-col gap-3">
          <SearchBox onQueryChange={applyQuery} />
          <FilterChips showTopics={isSearching} />
        </div>

        {!isSearching ? (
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
          <SearchResults
            onClearSearch={() => applyQuery("")}
            onClearFilters={clearFilters}
          />
        )}
      </main>
      <AttributionFooter
        className={`w-full max-w-2xl ${
          isSearching
            ? "mt-auto pt-8"
            : "row-start-3 self-end pt-6 pb-[max(1rem,env(safe-area-inset-bottom))]"
        }`}
      />
    </div>
  );
};

const HomeContent: React.FC = () => {
  const searchParams = useSearchParams();
  const urlQuery = readQueryFromSearchParams(searchParams);
  const urlFilters = useMemo(
    () => readFiltersFromSearchParams(searchParams),
    [searchParams]
  );

  const initialUiState = useMemo(() => {
    const refinements = filtersToRefinementList(urlFilters);
    const hasInitialFilters = Object.keys(refinements).length > 0;
    if (!urlQuery && !hasInitialFilters) {
      return undefined;
    }
    return {
      [COLLECTION_NAME]: {
        ...(urlQuery ? { query: urlQuery } : {}),
        ...(hasInitialFilters ? { refinementList: refinements } : {}),
      },
    };
    // Intentionally captured only for initial mount; subsequent URL changes are synced in HomeLayout.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <InstantSearch
      indexName={COLLECTION_NAME}
      searchClient={searchClient}
      initialUiState={initialUiState}
    >
      <Configure hitsPerPage={10} />
      <HomeLayout urlQuery={urlQuery} urlFilters={urlFilters} />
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
