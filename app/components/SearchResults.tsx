"use client";

import React from "react";
import { useInfiniteHits, useInstantSearch } from "react-instantsearch";
import {
  hasActiveFilters,
  refinementListToFilters,
} from "../lib/searchUrl";
import { HitComponent } from "./HitComponent";

interface SearchResultsProps {
  onClearSearch: () => void;
  onClearFilters: () => void;
}

export const SearchResults: React.FC<SearchResultsProps> = ({
  onClearSearch,
  onClearFilters,
}) => {
  const { items, isLastPage, showMore, results } = useInfiniteHits();
  const { indexUiState, status } = useInstantSearch();
  const query = (indexUiState.query || "").trim();
  const hasFilters = hasActiveFilters(
    refinementListToFilters(indexUiState.refinementList)
  );
  const isBusy = status === "loading" || status === "stalled";
  const nbHits = typeof results?.nbHits === "number" ? results.nbHits : items.length;
  const remaining = Math.max(0, nbHits - items.length);

  if (!query && !hasFilters) {
    return null;
  }

  if (items.length === 0 && isBusy) {
    return (
      <div className="bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 p-4 sm:p-5 space-y-4 animate-pulse">
        <div className="h-6 w-32 bg-slate-200 dark:bg-slate-700 rounded" />
        <div className="h-4 w-24 bg-slate-200 dark:bg-slate-700 rounded" />
        <div className="h-4 w-3/4 bg-slate-200 dark:bg-slate-700 rounded" />
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 px-5 py-10 text-center space-y-3">
        <p className="text-base font-medium text-slate-900 dark:text-slate-100">
          {query && hasFilters
            ? `No entries found for “${query}” with the selected filters`
            : query
              ? `No entries found for “${query}”`
              : "No entries match the selected filters"}
        </p>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {hasFilters ? (
            "Try removing a part of speech or topic filter to see more results."
          ) : (
            <>
              Try a simpler English word, a phonetic spelling (like{" "}
              <span className="font-medium text-slate-800 dark:text-slate-200">
                shlama
              </span>
              ), or unvocalized Syriac.
            </>
          )}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          {hasFilters && (
            <button
              type="button"
              onClick={onClearFilters}
              className="inline-flex items-center justify-center px-4 py-2 min-h-[44px] rounded-lg bg-blue-600 hover:bg-blue-700 text-sm font-medium text-white transition-colors touch-manipulation cursor-pointer"
            >
              Clear filters
            </button>
          )}
          {query && (
            <button
              type="button"
              onClick={onClearSearch}
              className="inline-flex items-center justify-center px-4 py-2 min-h-[44px] rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-sm font-medium text-slate-900 dark:text-slate-100 transition-colors touch-manipulation cursor-pointer"
            >
              Clear search
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between px-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
        <span>
          {nbHits === 1
            ? "1 result"
            : items.length < nbHits
              ? `Showing ${items.length} of ${nbHits} results`
              : `${nbHits} results`}
        </span>
        {isBusy && (
          <span className="text-blue-600 dark:text-blue-400">Updating…</span>
        )}
      </div>

      <div className="bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
        <div>
          {items.map((hit) => (
            <HitComponent key={String(hit.objectID || hit.id)} hit={hit} />
          ))}
        </div>

        {!isLastPage ? (
          <div className="p-3 sm:p-4 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={showMore}
              disabled={isBusy}
              className="ais-InfiniteHits-loadMore w-full min-h-[44px] px-4 py-3 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 active:bg-slate-300 dark:active:bg-slate-600 disabled:opacity-60 disabled:cursor-not-allowed text-slate-900 dark:text-slate-50 font-medium text-sm sm:text-base transition-colors touch-manipulation cursor-pointer"
            >
              {isBusy
                ? "Loading more…"
                : remaining > 0
                  ? `Show more results (${remaining} more)`
                  : "Show more results"}
            </button>
          </div>
        ) : items.length >= 10 ? (
          <p className="px-4 py-3 text-center text-xs text-slate-500 dark:text-slate-400 border-t border-slate-200 dark:border-slate-700">
            Showing all {nbHits} results
          </p>
        ) : null}
      </div>
    </div>
  );
};
