"use client";

import Link from "next/link";
import React from "react";
import { useLearnerStore } from "../lib/learnerStore";

interface SavedWordsLinkProps {
  className?: string;
}

export const SavedWordsLink: React.FC<SavedWordsLinkProps> = ({
  className = "",
}) => {
  const { store, hydrated } = useLearnerStore();
  const savedCount = hydrated ? Object.keys(store.savedWords).length : 0;

  return (
    <Link
      href="/saved"
      aria-label={savedCount > 0 ? `Saved words (${savedCount})` : "Saved words"}
      className={`inline-flex items-center gap-1.5 min-h-[44px] px-3 py-2 rounded-full border border-slate-200 dark:border-slate-700 bg-white/90 dark:bg-slate-900/90 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-medium text-slate-700 dark:text-slate-200 transition-colors touch-manipulation focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 whitespace-nowrap ${className}`}
    >
      <svg
        className={`w-4 h-4 flex-shrink-0 ${
          savedCount > 0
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
      <span>Saved</span>
      {savedCount > 0 && (
        <span
          className="inline-flex items-center justify-center min-w-[1.25rem] h-5 px-1.5 rounded-full bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200 text-xs font-semibold tabular-nums"
          aria-hidden="true"
        >
          {savedCount}
        </span>
      )}
    </Link>
  );
};
