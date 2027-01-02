"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  buildRootUrl,
  fetchEntriesByRoot,
  isRtlRoot,
  isSyriacRoot,
  normalizeRootDisplay,
  pickPrimaryRoot,
  sortEntriesByFrequency,
} from "../lib/roots";
import { getGlossList, WordEntry } from "../lib/typesense";

const MAX_PREVIEW_WORDS = 6;

interface RelatedRootWordsProps {
  roots?: string[];
  currentWordId: string;
}

export const RelatedRootWords: React.FC<RelatedRootWordsProps> = ({
  roots,
  currentWordId,
}) => {
  const primaryRoot = pickPrimaryRoot(roots);
  const [state, setState] = useState<{
    key: string;
    entries: WordEntry[];
    totalCount: number;
    error: boolean;
  } | null>(null);

  const requestKey = primaryRoot ? `${primaryRoot}::${currentWordId}` : "";

  useEffect(() => {
    if (!primaryRoot) {
      return;
    }
    let active = true;
    fetchEntriesByRoot(primaryRoot)
      .then((res) => {
        if (!active) {
          return;
        }
        const related = sortEntriesByFrequency(
          res.entries.filter((entry) => entry.id !== currentWordId)
        );
        setState({
          key: requestKey,
          entries: related.slice(0, MAX_PREVIEW_WORDS),
          totalCount: res.entries.length,
          error: false,
        });
      })
      .catch(() => {
        if (active) {
          setState({
            key: requestKey,
            entries: [],
            totalCount: 0,
            error: true,
          });
        }
      });
    return () => {
      active = false;
    };
  }, [primaryRoot, currentWordId, requestKey]);

  if (!primaryRoot) {
    return null;
  }

  const loading = state?.key !== requestKey;
  if (loading) {
    return (
      <section aria-label="Related words from this root" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
            Related words from this root
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 animate-pulse">
          <div className="h-16 rounded-lg bg-slate-200/70 dark:bg-slate-800" />
          <div className="h-16 rounded-lg bg-slate-200/70 dark:bg-slate-800" />
        </div>
      </section>
    );
  }

  if (state.error || state.entries.length === 0) {
    return null;
  }

  const displayRoot = normalizeRootDisplay(primaryRoot);
  const syriac = isSyriacRoot(primaryRoot);
  const rtl = isRtlRoot(primaryRoot);
  const rootHref = buildRootUrl(primaryRoot);

  return (
    <section aria-label="Related words from this root" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
            Related words from this root
          </h2>
          <span
            dir={rtl ? "rtl" : "ltr"}
            lang={syriac ? "syr" : undefined}
            className={`text-xs px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200 ${
              syriac ? "font-syriac" : ""
            }`}
          >
            {displayRoot}
          </span>
        </div>
        <Link
          href={rootHref}
          className="inline-flex items-center gap-1 min-h-[44px] px-2 -mr-2 rounded-lg text-sm font-medium text-blue-600 dark:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:underline transition-colors touch-manipulation"
        >
          View all ({state.totalCount})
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
              d="M9 5l7 7-7 7"
            />
          </svg>
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {state.entries.map((entry) => {
          const headword = entry.canonical_form || entry.word;
          const firstGloss = entry.senses?.[0]
            ? getGlossList(entry.senses[0]).join("; ")
            : "";
          return (
            <Link
              key={entry.id}
              href={`/word/${encodeURIComponent(entry.id)}`}
              className="flex flex-col justify-between min-h-[44px] p-3 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-700 hover:bg-blue-50/40 dark:hover:bg-slate-700/70 transition-colors touch-manipulation"
            >
              <div className="flex items-start justify-between gap-2">
                <span
                  dir="rtl"
                  lang="syr"
                  className="text-lg font-bold text-slate-900 dark:text-slate-50 font-syriac break-words"
                >
                  {headword}
                </span>
                {entry.pos && (
                  <span className="text-[11px] font-medium uppercase tracking-wide px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300 flex-shrink-0">
                    {entry.pos}
                  </span>
                )}
              </div>
              {entry.canonical_phonetic && (
                <p className="text-xs font-medium text-slate-600 dark:text-slate-400 break-words">
                  {entry.canonical_phonetic}
                </p>
              )}
              {firstGloss && (
                <p className="mt-1 text-xs sm:text-sm text-slate-700 dark:text-slate-300 line-clamp-2 break-words">
                  {firstGloss}
                </p>
              )}
            </Link>
          );
        })}
      </div>
    </section>
  );
};
