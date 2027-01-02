"use client";

import React from "react";
import {
  isWordSaved,
  toggleSavedWord,
  useLearnerStore,
  WordSnapshot,
} from "../lib/learnerStore";

interface SaveWordButtonProps {
  snapshot: WordSnapshot;
  variant?: "icon" | "pill";
  className?: string;
}

export const SaveWordButton: React.FC<SaveWordButtonProps> = ({
  snapshot,
  variant = "icon",
  className = "",
}) => {
  const { store, hydrated } = useLearnerStore();
  const saved = hydrated && isWordSaved(store, snapshot.id);
  const label = saved
    ? `Remove ${snapshot.canonicalForm || "word"} from saved words`
    : `Save ${snapshot.canonicalForm || "word"} to saved words`;

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    toggleSavedWord(snapshot);
  };

  if (variant === "pill") {
    return (
      <button
        type="button"
        onClick={handleClick}
        aria-pressed={saved}
        aria-label={label}
        title={saved ? "Saved to your list" : "Save word"}
        className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-full border text-sm font-medium transition-colors touch-manipulation cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
          saved
            ? "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-700/70 dark:bg-amber-950/50 dark:text-amber-200 dark:hover:bg-amber-900/50"
            : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        } ${className}`}
      >
        <svg
          className={`w-4 h-4 flex-shrink-0 ${
            saved
              ? "text-amber-500 fill-amber-400"
              : "text-slate-500 dark:text-slate-400 fill-none"
          }`}
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z"
          />
        </svg>
        <span>{saved ? "Saved" : "Save"}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-pressed={saved}
      aria-label={label}
      title={saved ? "Saved" : "Save word"}
      className={`inline-flex items-center justify-center w-11 h-11 min-w-[44px] min-h-[44px] rounded-lg transition-colors touch-manipulation cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
        saved
          ? "text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/40"
          : "text-slate-400 hover:text-amber-500 hover:bg-slate-200/70 dark:text-slate-500 dark:hover:text-amber-400 dark:hover:bg-slate-700/70"
      } ${className}`}
    >
      <svg
        className={`w-5 h-5 ${saved ? "fill-amber-400" : "fill-none"}`}
        stroke="currentColor"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z"
        />
      </svg>
    </button>
  );
};
