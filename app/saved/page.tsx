"use client";

import Link from "next/link";
import React, { Suspense, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { AttributionFooter } from "../components/AttributionFooter";
import { FlashcardReview } from "../components/FlashcardReview";
import { SavedDataControls } from "../components/SavedDataControls";
import { SaveWordButton } from "../components/SaveWordButton";
import {
  clearRecentLookups,
  formatDueLabel,
  getDueSavedWords,
  getSortedSavedWords,
  isCardDue,
  removeSavedWord,
  useLearnerStore,
} from "../lib/learnerStore";
import { getLastSearchUrl } from "../lib/searchUrl";

type TabId = "saved" | "recent" | "review";

const noopSubscribe = () => () => {};

function parseTabParam(value: string | null): TabId {
  if (value === "recent" || value === "review" || value === "saved") {
    return value;
  }
  return "saved";
}

function SavedPageContent() {
  const searchParams = useSearchParams();
  const initialTab = parseTabParam(searchParams.get("tab"));
  const [activeTab, setActiveTab] = useState<TabId>(initialTab);
  const [nowMs] = useState<number>(() => Date.now());
  const { store, hydrated } = useLearnerStore();
  const backHref = useSyncExternalStore(
    noopSubscribe,
    getLastSearchUrl,
    () => "/"
  );

  const savedWords = hydrated ? getSortedSavedWords(store) : [];
  const recentLookups = hydrated ? store.recentLookups : [];
  const dueWords = hydrated ? getDueSavedWords(store, nowMs) : [];

  const tabs: Array<{ id: TabId; label: string; count: number; highlight?: boolean }> = [
    { id: "saved", label: "Saved", count: savedWords.length },
    { id: "recent", label: "Recent", count: recentLookups.length },
    {
      id: "review",
      label: "Review",
      count: dueWords.length,
      highlight: dueWords.length > 0,
    },
  ];

  return (
    <div className="min-h-dvh flex flex-col bg-white dark:bg-slate-950 pb-[max(2.5rem,env(safe-area-inset-bottom))]">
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
          <Link
            href="/"
            className="text-sm font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 inline-flex items-center gap-1 min-h-[44px] px-2 -mr-2 rounded-lg transition-colors touch-manipulation whitespace-nowrap"
            aria-label="Lishana home"
          >
            <span>Lishana</span>
            <span dir="rtl" lang="syr" className="font-syriac">
              ܠܫܢܐ
            </span>
          </Link>
        </div>
      </nav>

      <main className="max-w-2xl mx-auto px-4 pt-5 sm:pt-6 space-y-5">
        <header className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            Saved &amp; Review
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {hydrated
              ? `${savedWords.length} saved · ${dueWords.length} due for review`
              : "Loading your local study list…"}
          </p>
        </header>

        {/* Tabs */}
        <div
          role="tablist"
          aria-label="Study views"
          className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
        >
          {tabs.map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`tab-${tab.id}`}
                aria-selected={selected}
                aria-controls={`panel-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] px-2 rounded-lg text-sm font-medium transition-colors cursor-pointer touch-manipulation focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                  selected
                    ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                }`}
              >
                <span>{tab.label}</span>
                {hydrated && tab.count > 0 && (
                  <span
                    className={`inline-flex items-center justify-center min-w-[1.25rem] h-5 px-1.5 rounded-full text-xs font-semibold tabular-nums ${
                      tab.highlight
                        ? "bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200"
                        : "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {!hydrated ? (
          <div className="bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 p-6 space-y-3 animate-pulse">
            <div className="h-5 w-40 bg-slate-200 dark:bg-slate-700 rounded" />
            <div className="h-4 w-3/4 bg-slate-200 dark:bg-slate-700 rounded" />
          </div>
        ) : (
          <>
            {/* Saved Tab */}
            {activeTab === "saved" && (
              <div
                id="panel-saved"
                role="tabpanel"
                aria-labelledby="tab-saved"
                className="space-y-4"
              >
                {savedWords.length === 0 ? (
                  <div className="bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 px-6 py-12 text-center space-y-4">
                    <p className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                      No saved words yet
                    </p>
                    <p className="text-sm text-slate-600 dark:text-slate-400 max-w-sm mx-auto">
                      Tap the star on any search result or word page to save it
                      here for quick access and flashcard review.
                    </p>
                    <Link
                      href="/"
                      className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors touch-manipulation"
                    >
                      Search the dictionary
                    </Link>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                        {savedWords.length}{" "}
                        {savedWords.length === 1 ? "word" : "words"} saved
                        locally
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveTab("review")}
                        className="inline-flex items-center justify-center min-h-[44px] px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors cursor-pointer touch-manipulation"
                      >
                        {dueWords.length > 0
                          ? `Study ${dueWords.length} due`
                          : "Open review"}
                      </button>
                    </div>

                    <div className="bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden divide-y divide-slate-200 dark:divide-slate-700">
                      {savedWords.map((word) => {
                        const progress = store.reviewProgress[word.id];
                        const box = progress?.box ?? 1;
                        const due = isCardDue(store, word.id, nowMs);
                        return (
                          <div
                            key={word.id}
                            className="flex items-start justify-between gap-3 px-4 py-3.5 sm:px-5 sm:py-4"
                          >
                            <Link
                              href={`/word/${encodeURIComponent(word.id)}`}
                              className="flex-1 min-w-0 space-y-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-md"
                            >
                              <div className="flex flex-wrap items-baseline gap-2">
                                <span
                                  dir="rtl"
                                  lang="syr"
                                  className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-50 font-syriac break-words"
                                >
                                  {word.canonicalForm}
                                </span>
                                {word.phonetic && (
                                  <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                                    {word.phonetic}
                                  </span>
                                )}
                                {word.pos && (
                                  <span className="text-[11px] font-medium uppercase tracking-wide px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                                    {word.pos}
                                  </span>
                                )}
                              </div>
                              {word.primaryGloss && (
                                <p className="text-sm text-slate-600 dark:text-slate-400 break-words">
                                  {word.primaryGloss}
                                </p>
                              )}
                              <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
                                <span className="px-2 py-0.5 rounded-full bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium">
                                  Box {box}
                                </span>
                                <span
                                  className={
                                    due
                                      ? "text-amber-700 dark:text-amber-400 font-medium"
                                      : "text-slate-500 dark:text-slate-400"
                                  }
                                >
                                  {formatDueLabel(store, word.id, nowMs)}
                                </span>
                              </div>
                            </Link>
                            <button
                              type="button"
                              onClick={() => removeSavedWord(word.id)}
                              aria-label={`Remove ${word.canonicalForm} from saved words`}
                              title="Remove saved word"
                              className="inline-flex items-center justify-center w-11 h-11 min-w-[44px] min-h-[44px] rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:text-slate-500 dark:hover:text-rose-400 dark:hover:bg-rose-950/40 transition-colors cursor-pointer touch-manipulation flex-shrink-0"
                            >
                              <svg
                                className="w-5 h-5"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                                aria-hidden="true"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                                />
                              </svg>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Recent Tab */}
            {activeTab === "recent" && (
              <div
                id="panel-recent"
                role="tabpanel"
                aria-labelledby="tab-recent"
                className="space-y-4"
              >
                {recentLookups.length === 0 ? (
                  <div className="bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 px-6 py-12 text-center space-y-3">
                    <p className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                      No recent lookups yet
                    </p>
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      Words you open in the dictionary will appear here
                      automatically.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                        Last {recentLookups.length}{" "}
                        {recentLookups.length === 1 ? "word" : "words"} viewed
                      </p>
                      <button
                        type="button"
                        onClick={clearRecentLookups}
                        className="inline-flex items-center justify-center min-h-[44px] px-3 py-1.5 rounded-lg text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer touch-manipulation"
                      >
                        Clear history
                      </button>
                    </div>

                    <div className="bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden divide-y divide-slate-200 dark:divide-slate-700">
                      {recentLookups.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-start justify-between gap-2 px-4 py-3.5 sm:px-5 sm:py-4"
                        >
                          <Link
                            href={`/word/${encodeURIComponent(item.id)}`}
                            className="flex-1 min-w-0 space-y-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-md"
                          >
                            <div className="flex flex-wrap items-baseline gap-2">
                              <span
                                dir="rtl"
                                lang="syr"
                                className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-50 font-syriac break-words"
                              >
                                {item.canonicalForm}
                              </span>
                              {item.phonetic && (
                                <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                                  {item.phonetic}
                                </span>
                              )}
                              {item.pos && (
                                <span className="text-[11px] font-medium uppercase tracking-wide px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                                  {item.pos}
                                </span>
                              )}
                            </div>
                            {item.primaryGloss && (
                              <p className="text-sm text-slate-600 dark:text-slate-400 break-words">
                                {item.primaryGloss}
                              </p>
                            )}
                          </Link>
                          <SaveWordButton
                            variant="icon"
                            snapshot={{
                              id: item.id,
                              canonicalForm: item.canonicalForm,
                              primaryGloss: item.primaryGloss,
                              ...(item.phonetic ? { phonetic: item.phonetic } : {}),
                              ...(item.pos ? { pos: item.pos } : {}),
                            }}
                          />
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Review Tab */}
            {activeTab === "review" && (
              <div
                id="panel-review"
                role="tabpanel"
                aria-labelledby="tab-review"
              >
                <FlashcardReview store={store} />
              </div>
            )}

            <SavedDataControls store={store} />
          </>
        )}
      </main>
      <AttributionFooter className="w-full max-w-2xl mx-auto px-4 mt-auto pt-8" />
    </div>
  );
}

export default function SavedPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh bg-white dark:bg-slate-950 flex justify-center py-12 px-4">
          <div className="w-full max-w-2xl h-32 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
        </div>
      }
    >
      <SavedPageContent />
    </Suspense>
  );
}
