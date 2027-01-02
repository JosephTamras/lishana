"use client";

import React, { useMemo } from "react";
import { useClearRefinements, useRefinementList } from "react-instantsearch";
import {
  formatPosLabel,
  formatTopicLabel,
  isDisplayableCategory,
} from "../lib/filters";

interface FilterChipsProps {
  /** When false (empty home with no query/filters), show a minimal single POS row. */
  showTopics: boolean;
}

const MAX_TOPIC_CHIPS = 12;

export const FilterChips: React.FC<FilterChipsProps> = ({ showTopics }) => {
  const pos = useRefinementList({
    attribute: "pos",
    operator: "or",
    limit: 12,
    sortBy: ["isRefined", "count:desc", "name:asc"],
  });

  const topics = useRefinementList({
    attribute: "topics",
    operator: "or",
    limit: 15,
    sortBy: ["isRefined", "count:desc", "name:asc"],
  });

  const categories = useRefinementList({
    attribute: "categories",
    operator: "or",
    limit: 50,
    sortBy: ["isRefined", "count:desc", "name:asc"],
  });

  const { canRefine: canClearFilters, refine: clearFilters } =
    useClearRefinements({
      includedAttributes: ["pos", "topics", "categories"],
    });

  // Merge clean topics and filtered semantic categories, deduplicating case-insensitively
  // while always keeping active selections visible so users can toggle them off.
  const combinedTopicChips = useMemo(() => {
    const seenLabels = new Set<string>();
    const chips: Array<{
      key: string;
      attribute: "topics" | "categories";
      value: string;
      label: string;
      count: number;
      isRefined: boolean;
      onToggle: () => void;
    }> = [];

    for (const item of topics.items) {
      const label = formatTopicLabel(item.value);
      const norm = label.toLowerCase();
      if (!item.isRefined && seenLabels.has(norm)) {
        continue;
      }
      seenLabels.add(norm);
      chips.push({
        key: `topics:${item.value}`,
        attribute: "topics",
        value: item.value,
        label,
        count: item.count,
        isRefined: item.isRefined,
        onToggle: () => topics.refine(item.value),
      });
    }

    for (const item of categories.items) {
      if (!item.isRefined && !isDisplayableCategory(item.value)) {
        continue;
      }
      const label = formatTopicLabel(item.value);
      const norm = label.toLowerCase();
      if (!item.isRefined && seenLabels.has(norm)) {
        continue;
      }
      seenLabels.add(norm);
      chips.push({
        key: `categories:${item.value}`,
        attribute: "categories",
        value: item.value,
        label,
        count: item.count,
        isRefined: item.isRefined,
        onToggle: () => categories.refine(item.value),
      });
    }

    // Keep all refined chips visible; cap unrefined chips for a calm UI.
    const refined = chips.filter((c) => c.isRefined);
    const unrefined = chips
      .filter((c) => !c.isRefined)
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

    return [...refined, ...unrefined.slice(0, Math.max(0, MAX_TOPIC_CHIPS - refined.length))];
  }, [topics, categories]);

  const hasPosItems = pos.items.length > 0;
  const hasTopicItems = showTopics && combinedTopicChips.length > 0;

  if (!hasPosItems && !hasTopicItems && !canClearFilters) {
    return null;
  }

  const renderClearButton = () => (
    <button
      type="button"
      onClick={clearFilters}
      aria-label="Clear all filters"
      className="shrink-0 inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 rounded-full border border-transparent text-xs sm:text-sm font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 active:bg-blue-100 dark:active:bg-blue-900/50 whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 touch-manipulation cursor-pointer"
    >
      Clear filters
    </button>
  );

  return (
    <div
      className="flex flex-col gap-2 w-full"
      data-testid="filter-chips"
    >
      {hasPosItems && (
        <div
          role="group"
          aria-label="Filter by part of speech"
          className={`flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
            showTopics ? "justify-start" : "justify-start sm:justify-center"
          }`}
        >
          {pos.items.map((item) => {
            const label = formatPosLabel(item.value);
            return (
              <button
                key={item.value}
                type="button"
                aria-pressed={item.isRefined}
                onClick={() => pos.refine(item.value)}
                data-facet="pos"
                data-value={item.value}
                className={`shrink-0 inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-full border text-xs sm:text-sm font-medium whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 touch-manipulation cursor-pointer ${
                  item.isRefined
                    ? "bg-blue-600 border-blue-600 text-white dark:bg-blue-500 dark:border-blue-500"
                    : "bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 active:bg-slate-200 dark:active:bg-slate-700"
                }`}
              >
                <span>{label}</span>
                {showTopics && (
                  <span
                    className={`tabular-nums text-[11px] sm:text-xs ${
                      item.isRefined
                        ? "text-blue-100"
                        : "text-slate-400 dark:text-slate-500"
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}

          {canClearFilters && renderClearButton()}
        </div>
      )}

      {hasTopicItems && (
        <div
          role="group"
          aria-label="Filter by topic or category"
          className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <span className="shrink-0 text-[11px] font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500 pr-0.5">
            Topics
          </span>
          {combinedTopicChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              aria-pressed={chip.isRefined}
              onClick={chip.onToggle}
              data-facet={chip.attribute}
              data-value={chip.value}
              className={`shrink-0 inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1 rounded-full border text-xs font-medium whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 touch-manipulation cursor-pointer ${
                chip.isRefined
                  ? "bg-blue-600 border-blue-600 text-white dark:bg-blue-500 dark:border-blue-500"
                  : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 active:bg-slate-200 dark:active:bg-slate-700"
              }`}
            >
              <span>{chip.label}</span>
              <span
                className={`tabular-nums text-[11px] ${
                  chip.isRefined
                    ? "text-blue-100"
                    : "text-slate-400 dark:text-slate-500"
                }`}
              >
                {chip.count}
              </span>
            </button>
          ))}
          {!hasPosItems && canClearFilters && renderClearButton()}
        </div>
      )}

      {!hasPosItems && !hasTopicItems && canClearFilters && (
        <div className="flex justify-start">{renderClearButton()}</div>
      )}
    </div>
  );
};
