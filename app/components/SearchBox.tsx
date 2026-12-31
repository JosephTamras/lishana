"use client";

import React from "react";
import { useSearchBox } from "react-instantsearch";

interface SearchBoxProps {
  onQueryChange?: (value: string) => void;
}

export const SearchBox: React.FC<SearchBoxProps> = ({ onQueryChange }) => {
  const { query, refine } = useSearchBox();
  const MAX_SEARCH_LENGTH = 100;

  const updateQuery = (value: string) => {
    if (onQueryChange) {
      onQueryChange(value);
    } else {
      refine(value);
    }
  };

  const handleClear = () => {
    updateQuery("");
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    if (value.length <= MAX_SEARCH_LENGTH) {
      updateQuery(value);
    }
  };

  return (
    <div className="w-full">
      <div className="relative flex items-center">
        <svg
          className="absolute left-3.5 w-5 h-5 text-slate-400 dark:text-slate-500 pointer-events-none flex-shrink-0"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
          />
        </svg>
        <input
          type="text"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          name="search-word"
          value={query}
          onChange={handleChange}
          maxLength={MAX_SEARCH_LENGTH}
          placeholder="Search in English, phonetic, or ܣܘܪܝܬ"
          aria-label="Search the dictionary"
          className="w-full min-h-[50px] pl-11 pr-12 py-3 text-base border border-slate-300 dark:border-slate-600 rounded-xl bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 placeholder-slate-500 dark:placeholder-slate-400 shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-shadow"
        />
        {query && (
          <button
            type="button"
            onClick={handleClear}
            className="absolute right-1.5 inline-flex items-center justify-center w-11 h-11 text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 active:bg-slate-100 dark:active:bg-slate-700 rounded-lg transition-colors touch-manipulation cursor-pointer"
            aria-label="Clear search"
            title="Clear search"
          >
            <svg
              className="w-5 h-5"
              fill="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
};
