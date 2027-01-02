import React from "react";
import {
  GENERAL_DIALECT_LABEL,
  groupSoundsByDialect,
  type PronunciationItem,
} from "../lib/dialects";
import type { WordSound } from "../lib/typesense";

interface DialectPronunciationProps {
  sounds?: WordSound[];
}

function getCoverageNote(
  groupsCount: number,
  isStandardOnly: boolean,
  singleDialect: string | null,
  namedDialectCount: number
): string | null {
  if (groupsCount === 0) {
    return null;
  }
  if (isStandardOnly) {
    return "Only Standard IPA is available for this entry.";
  }
  if (singleDialect === GENERAL_DIALECT_LABEL) {
    return "No regional dialect label is available for this entry.";
  }
  if (singleDialect) {
    return `Only ${singleDialect} IPA is available for this entry.`;
  }
  if (namedDialectCount >= 2) {
    return `Showing pronunciation across ${namedDialectCount} dialects.`;
  }
  return null;
}

/**
 * Renders a single IPA value and its grammatical/contextual qualifiers in a
 * flex row designed so future copy (#7) and TTS audio (#18) buttons slot in cleanly.
 */
function PronunciationEntryRow({ item }: { item: PronunciationItem }) {
  return (
    <div
      data-pronunciation-item=""
      className="flex items-center justify-between gap-2 min-w-0"
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
        <span className="font-mono text-sm sm:text-base text-slate-900 dark:text-slate-100 break-words">
          {item.ipa}
        </span>
        {item.qualifiers.length > 0 && (
          <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-700/80 text-[11px] font-medium text-slate-600 dark:text-slate-300 leading-tight">
            {item.qualifierLabel}
          </span>
        )}
      </div>
      {/* Trailing slot reserved for future copy (#7) and TTS audio (#18) controls */}
    </div>
  );
}

export function DialectPronunciation({ sounds }: DialectPronunciationProps) {
  const grouped = groupSoundsByDialect(sounds);

  if (grouped.groups.length === 0) {
    return null;
  }

  const singleDialect =
    grouped.groups.length === 1 ? grouped.groups[0].dialect : null;
  const coverageNote = getCoverageNote(
    grouped.groups.length,
    grouped.isStandardOnly,
    singleDialect,
    grouped.namedDialectCount
  );

  return (
    <section aria-label="Pronunciation">
      <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50 mb-2">
        Pronunciation
      </h2>

      {grouped.isCompact ? (
        <div
          data-pronunciation-layout="compact"
          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 space-y-1.5"
        >
          {grouped.groups[0].dialect !== GENERAL_DIALECT_LABEL && (
            <span className="inline-block text-xs font-medium text-slate-500 dark:text-slate-400">
              {grouped.groups[0].dialect}
            </span>
          )}
          <ul className="space-y-1.5">
            {grouped.groups[0].items.map((item, index) => (
              <li key={`${item.ipa}-${item.qualifierLabel}-${index}`}>
                <PronunciationEntryRow item={item} />
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div
          data-pronunciation-layout="table"
          className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
        >
          <table className="w-full table-fixed border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80">
                <th
                  scope="col"
                  className="w-[36%] sm:w-40 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"
                >
                  Dialect
                </th>
                <th
                  scope="col"
                  className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"
                >
                  IPA
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
              {grouped.groups.map((group) => (
                <tr
                  key={group.dialect}
                  data-dialect-row={group.dialect}
                  className="align-top"
                >
                  <th
                    scope="row"
                    className="px-3 py-2.5 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300 break-words"
                  >
                    {group.dialect}
                  </th>
                  <td className="px-3 py-2.5 min-w-0">
                    <ul className="space-y-1.5">
                      {group.items.map((item, index) => (
                        <li key={`${item.ipa}-${item.qualifierLabel}-${index}`}>
                          <PronunciationEntryRow item={item} />
                        </li>
                      ))}
                    </ul>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {coverageNote && (
        <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
          {coverageNote}
        </p>
      )}
    </section>
  );
}
