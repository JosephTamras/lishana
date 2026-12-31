"use client";

import { useMemo } from "react";
import type { IndexUiState } from "instantsearch.js";
import { history } from "instantsearch.js/es/lib/routers";
import { singleIndex } from "instantsearch.js/es/lib/stateMappings";
import { Configure, InfiniteHits, InstantSearch } from "react-instantsearch";
import { EmptyQueryBoundary } from "./components/EmptyQueryBoundary";
import { SearchBox } from "./components/SearchBox";
import { HitComponent } from "./components/HitComponent";
import { COLLECTION_NAME, searchClient } from "./lib/typesense";

export default function Home() {
  const routing = useMemo(
    () => ({
      stateMapping: singleIndex(COLLECTION_NAME),
      ...(typeof window !== "undefined"
        ? {
            router: history<IndexUiState>({
              cleanUrlOnDispose: false,
              writeDelay: 0,
            }),
          }
        : {}),
    }),
    []
  );
  return (
    <div className="flex items-center flex-col min-h-screen pt-16 sm:pt-24 pb-12 bg-white dark:bg-slate-950 transition-colors px-4">
      <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold mb-2 text-slate-900 dark:text-slate-50 text-center">
        Lishana <span dir="rtl" lang="syr" className="font-syriac font-semibold">ܠܫܢܐ</span>
      </h1>
      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mb-6 sm:mb-8 text-center italic">
        Assyrian-English dictionary — search by English, phonetic spelling, or ܣܘܪܝܬ
      </p>
      <InstantSearch
        indexName={COLLECTION_NAME}
        searchClient={searchClient}
        routing={routing}
      >
        <Configure hitsPerPage={10} />
        <div className="flex flex-col w-full max-w-2xl gap-4 sm:gap-6">
          <SearchBox />
          <EmptyQueryBoundary fallback={null}>
            <div className="bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
              <InfiniteHits
                hitComponent={HitComponent}
                showPrevious={false}
                classNames={{
                  loadMore:
                    "text-slate-900 dark:text-slate-50 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 px-4 py-3 rounded transition-colors w-full font-medium text-sm sm:text-base touch-none",
                }}
              />
            </div>
          </EmptyQueryBoundary>
        </div>
      </InstantSearch>
    </div>
  );
}
