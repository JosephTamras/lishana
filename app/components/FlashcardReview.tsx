"use client";

import Link from "next/link";
import React, { useEffect, useRef, useState } from "react";
import {
  formatDueLabel,
  getDueSavedWords,
  getNextDueTimestamp,
  getSortedSavedWords,
  gradeReviewCard,
  LearnerStoreV1,
  LEITNER_INTERVAL_DAYS,
  LEITNER_MAX_BOX,
  LeitnerBox,
  ReviewProgressRecord,
  ReviewRating,
  SavedWordRecord,
} from "../lib/learnerStore";

interface FlashcardReviewProps {
  store: LearnerStoreV1;
  onBrowseSearch?: () => void;
}

function formatInterval(days: number): string {
  if (days <= 0) return "Now";
  return days === 1 ? "1 day" : `${days} days`;
}

function recordGradeNow(
  cardId: string,
  rating: ReviewRating
): { tick: number; updated: ReviewProgressRecord | null } {
  const tick = Date.now();
  const updated = gradeReviewCard(cardId, rating, tick);
  return { tick, updated };
}

function orderDueCards(
  dueCards: SavedWordRecord[],
  savedWords: Record<string, SavedWordRecord>,
  skippedQueueIds: string[]
): SavedWordRecord[] {
  if (skippedQueueIds.length === 0) return dueCards;
  const dueIds = new Set(dueCards.map((c) => c.id));
  const reorderedTail = skippedQueueIds
    .filter((id) => dueIds.has(id))
    .map((id) => savedWords[id])
    .filter((w): w is SavedWordRecord => Boolean(w));
  const tailSet = new Set(reorderedTail.map((c) => c.id));
  const head = dueCards.filter((c) => !tailSet.has(c.id));
  return [...head, ...reorderedTail];
}

export const FlashcardReview: React.FC<FlashcardReviewProps> = ({ store }) => {
  const [practiceAll, setPracticeAll] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [practiceIndex, setPracticeIndex] = useState(0);
  const [skippedQueueIds, setSkippedQueueIds] = useState<string[]>([]);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [sessionReviewed, setSessionReviewed] = useState(0);
  const againButtonRef = useRef<HTMLButtonElement>(null);
  const gotItButtonRef = useRef<HTMLButtonElement>(null);

  const allSaved = getSortedSavedWords(store);
  const dueCards = getDueSavedWords(store, nowMs);

  // Move cards graded "Again" to the back of the due queue when multiple cards are due.
  const orderedDueCards = orderDueCards(dueCards, store.savedWords, skippedQueueIds);

  const activeDeck = practiceAll ? allSaved : orderedDueCards;
  const activeCard: SavedWordRecord | undefined = practiceAll
    ? activeDeck.length > 0
      ? activeDeck[practiceIndex % activeDeck.length]
      : undefined
    : activeDeck[0];
  const activeCardId = activeCard?.id;
  const activeCardForm = activeCard?.canonicalForm ?? "";

  const activeProgress = activeCardId
    ? store.reviewProgress[activeCardId]
    : undefined;
  const currentBox: LeitnerBox = activeProgress?.box ?? 1;
  const nextGotItBox = Math.min(LEITNER_MAX_BOX, currentBox + 1) as LeitnerBox;
  const nextGotItInterval = LEITNER_INTERVAL_DAYS[nextGotItBox];

  const handleFlip = () => {
    setRevealed((prev) => !prev);
  };

  const handleGrade = (rating: ReviewRating) => {
    if (!activeCardId) return;
    const { tick, updated } = recordGradeNow(activeCardId, rating);
    setNowMs(tick);
    setRevealed(false);
    setSessionReviewed((n) => n + 1);

    if (updated) {
      if (rating === "again") {
        setFeedback(`Reset "${activeCardForm}" to Box 1 — ready to try again.`);
        if (!practiceAll) {
          setSkippedQueueIds((prev) => [
            ...prev.filter((id) => id !== activeCardId),
            activeCardId,
          ]);
        } else {
          setPracticeIndex((idx) => idx + 1);
        }
      } else {
        setFeedback(
          `Moved "${activeCardForm}" to Box ${updated.box} (next review in ${formatInterval(LEITNER_INTERVAL_DAYS[updated.box])}).`
        );
        if (!practiceAll) {
          setSkippedQueueIds((prev) => prev.filter((id) => id !== activeCardId));
        } else {
          setPracticeIndex((idx) => idx + 1);
        }
      }
    }
  };

  useEffect(() => {
    if (!activeCardId) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (
          tag === "INPUT" ||
          tag === "TEXTAREA" ||
          tag === "SELECT" ||
          target.isContentEditable
        ) {
          return;
        }
      }

      if (event.key === " " || event.key === "Enter") {
        // Avoid double-triggering if focus is directly on a button or link.
        if (
          target &&
          (target.tagName === "BUTTON" || target.tagName === "A") &&
          target.getAttribute("data-flashcard-surface") !== "true"
        ) {
          return;
        }
        event.preventDefault();
        setRevealed((prev) => !prev);
      } else if (revealed && event.key === "1") {
        event.preventDefault();
        againButtonRef.current?.click();
      } else if (revealed && event.key === "2") {
        event.preventDefault();
        gotItButtonRef.current?.click();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeCardId, revealed]);

  if (allSaved.length === 0) {
    return (
      <div className="bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 px-6 py-12 text-center space-y-4">
        <p className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          No flashcards yet
        </p>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-sm mx-auto">
          Star words from search results or entry pages to build your personal
          review deck.
        </p>
        <Link
          href="/"
          className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors touch-manipulation"
        >
          Search the dictionary
        </Link>
      </div>
    );
  }

  if (!activeCard) {
    const earliestDue = getNextDueTimestamp(store, nowMs);
    const nextDueSummary =
      earliestDue !== null
        ? (() => {
            const firstUpcoming = allSaved
              .slice()
              .sort(
                (a, b) =>
                  Date.parse(store.reviewProgress[a.id]?.nextReviewAt ?? "") -
                  Date.parse(store.reviewProgress[b.id]?.nextReviewAt ?? "")
              )[0];
            return firstUpcoming
              ? formatDueLabel(store, firstUpcoming.id, nowMs)
              : null;
          })()
        : null;

    return (
      <div className="bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 px-6 py-12 text-center space-y-4">
        <div
          className="mx-auto w-12 h-12 rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 flex items-center justify-center"
          aria-hidden="true"
        >
          <svg
            className="w-6 h-6"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M5 13l4 4L19 7"
            />
          </svg>
        </div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50">
          All caught up!
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {sessionReviewed > 0
            ? `You reviewed ${sessionReviewed} ${sessionReviewed === 1 ? "card" : "cards"} this session.`
            : "Every saved word is scheduled for later."}
          {nextDueSummary ? ` Next card due: ${nextDueSummary.toLowerCase()}.` : ""}
        </p>
        {feedback && (
          <p
            role="status"
            className="text-xs text-slate-500 dark:text-slate-400"
          >
            {feedback}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
          <button
            type="button"
            onClick={() => {
              setPracticeAll(true);
              setPracticeIndex(0);
              setRevealed(false);
              setFeedback(null);
            }}
            className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200 text-sm font-medium transition-colors touch-manipulation cursor-pointer"
          >
            Practice all saved cards ({allSaved.length})
          </button>
          <Link
            href="/"
            className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 text-sm font-medium transition-colors touch-manipulation"
          >
            Add more words
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Review header / progress */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
        <div className="flex items-center gap-2">
          <span className="font-medium text-slate-900 dark:text-slate-100">
            {practiceAll
              ? `Practice ${((practiceIndex % activeDeck.length) + 1)} of ${activeDeck.length}`
              : `${dueCards.length} due`}
          </span>
          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200 font-medium text-xs">
            Box {currentBox}/{LEITNER_MAX_BOX}
          </span>
          {activeProgress && (
            <span className="text-xs text-slate-500 dark:text-slate-400 hidden sm:inline">
              {activeProgress.reviews} reviews · {activeProgress.lapses} lapses
            </span>
          )}
        </div>
        {practiceAll && (
          <button
            type="button"
            onClick={() => {
              setPracticeAll(false);
              setRevealed(false);
              setFeedback(null);
            }}
            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline min-h-[36px] px-2 cursor-pointer touch-manipulation"
          >
            Exit practice mode
          </button>
        )}
      </div>

      {/* Flip card */}
      <div
        role="button"
        tabIndex={0}
        data-flashcard-surface="true"
        aria-label={
          revealed
            ? `Flashcard answer for ${activeCard.canonicalForm}. Press Space to hide.`
            : `Flashcard front: ${activeCard.canonicalForm}. Press Space to reveal answer.`
        }
        onClick={handleFlip}
        className="w-full min-h-[260px] sm:min-h-[300px] bg-slate-50 dark:bg-slate-900 rounded-2xl border-2 border-slate-200 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-700 p-6 sm:p-8 flex flex-col items-center justify-center text-center gap-4 shadow-sm transition-colors cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 touch-manipulation"
      >
        <p
          dir="rtl"
          lang="syr"
          className="text-4xl sm:text-5xl font-bold text-slate-900 dark:text-slate-50 font-syriac break-words"
        >
          {activeCard.canonicalForm}
        </p>

        {!revealed ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 pt-2">
            Tap card or press{" "}
            <kbd className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-xs font-mono">
              Space
            </kbd>{" "}
            to reveal
          </p>
        ) : (
          <div className="w-full max-w-md pt-4 border-t border-slate-200 dark:border-slate-700 space-y-2.5">
            <div className="flex flex-wrap items-center justify-center gap-2">
              {activeCard.phonetic && (
                <p className="text-lg sm:text-xl font-semibold text-blue-700 dark:text-blue-400">
                  {activeCard.phonetic}
                </p>
              )}
              {activeCard.pos && (
                <span className="text-xs font-medium uppercase tracking-wide px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                  {activeCard.pos}
                </span>
              )}
            </div>
            <p className="text-base sm:text-lg text-slate-800 dark:text-slate-200 break-words">
              {activeCard.primaryGloss || "No gloss saved"}
            </p>
            <div className="pt-1">
              <Link
                href={`/word/${encodeURIComponent(activeCard.id)}`}
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center justify-center min-h-[44px] px-3 py-1.5 text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                View full entry →
              </Link>
            </div>
          </div>
        )}
      </div>

      {/* Controls */}
      {!revealed ? (
        <button
          type="button"
          onClick={handleFlip}
          className="w-full min-h-[50px] px-4 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-medium text-base transition-colors cursor-pointer touch-manipulation"
        >
          Show answer
        </button>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <button
            ref={againButtonRef}
            type="button"
            onClick={() => handleGrade("again")}
            className="min-h-[56px] px-4 py-2.5 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-900 dark:text-rose-200 transition-colors cursor-pointer touch-manipulation flex flex-col items-center justify-center"
          >
            <span className="font-semibold text-base">
              Again{" "}
              <kbd className="ml-1 px-1 py-0.5 rounded bg-rose-200/70 dark:bg-rose-900/70 text-[11px] font-mono hidden sm:inline">
                1
              </kbd>
            </span>
            <span className="text-xs opacity-80">Box 1 · Now</span>
          </button>
          <button
            ref={gotItButtonRef}
            type="button"
            onClick={() => handleGrade("got_it")}
            className="min-h-[56px] px-4 py-2.5 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-900 dark:text-emerald-200 transition-colors cursor-pointer touch-manipulation flex flex-col items-center justify-center"
          >
            <span className="font-semibold text-base">
              Got it{" "}
              <kbd className="ml-1 px-1 py-0.5 rounded bg-emerald-200/70 dark:bg-emerald-900/70 text-[11px] font-mono hidden sm:inline">
                2
              </kbd>
            </span>
            <span className="text-xs opacity-80">
              Box {nextGotItBox} · {formatInterval(nextGotItInterval)}
            </span>
          </button>
        </div>
      )}

      {feedback && (
        <p
          role="status"
          aria-live="polite"
          className="text-center text-xs sm:text-sm text-slate-600 dark:text-slate-400"
        >
          {feedback}
        </p>
      )}
    </div>
  );
};
