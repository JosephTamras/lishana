"use client";

import { BaseHit, Hit } from "instantsearch.js";
import Link from "next/link";
import React from "react";
import { Highlight } from "react-instantsearch";
import { snapshotFromHit } from "../lib/learnerStore";
import { saveLastSearchUrl } from "../lib/searchUrl";
import { WordSense } from "../lib/typesense";
import { SaveWordButton } from "./SaveWordButton";

export const HitComponent: React.FC<{ hit: Hit<BaseHit> }> = ({ hit }) => {
  const id = String(hit.id || "");
  const displayWord = String(hit.canonical_form || hit.word || "");
  const pos = hit.pos ? String(hit.pos) : null;
  const ipa = Array.isArray(hit.ipa) && hit.ipa.length > 0 ? String(hit.ipa[0]) : null;
  const roots = Array.isArray(hit.roots) ? (hit.roots as string[]) : [];
  const senses = Array.isArray(hit.senses) ? (hit.senses as WordSense[]) : [];
  const highlightAttribute = hit.canonical_form ? "canonical_form" : "word";
  const snapshot = snapshotFromHit(hit as Record<string, unknown>);

  const handleSelect = () => {
    if (typeof window !== "undefined") {
      saveLastSearchUrl(`${window.location.pathname}${window.location.search}`);
    }
  };

  return (
    <div className="relative flex items-start border-b last:border-b-0 border-slate-200 dark:border-slate-700 hover:bg-slate-100/80 dark:hover:bg-slate-800/70 active:bg-slate-100 dark:active:bg-slate-800 transition-colors">
      <Link
        href={`/word/${encodeURIComponent(id)}`}
        onClick={handleSelect}
        className="block flex-1 min-w-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 touch-manipulation"
      >
        <article className="px-4 py-4 pr-14 sm:px-5 sm:py-5 sm:pr-16">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1">
            <h2
              dir="rtl"
              lang="syr"
              className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-50 font-syriac break-words"
            >
              {displayWord ? (
                <Highlight hit={hit} attribute={highlightAttribute} />
              ) : null}
            </h2>
            <div className="flex flex-wrap items-center gap-1.5">
              {roots.length > 0 && (
                <span
                  dir="rtl"
                  lang="syr"
                  className="text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200 font-syriac"
                  title="Semitic root"
                >
                  {roots[0]}
                </span>
              )}
              {pos && (
                <span className="text-xs font-medium uppercase tracking-wide px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                  {pos}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm sm:text-base text-slate-600 dark:text-slate-400 mb-2.5">
            {hit.canonical_phonetic ? (
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                <Highlight
                  hit={hit}
                  attribute="canonical_phonetic"
                  highlightedTagName="mark"
                />
              </span>
            ) : null}
            {ipa && (
              <span className="font-mono text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                {ipa}
              </span>
            )}
          </div>

          <ul className="list-disc list-inside space-y-1 text-sm sm:text-base">
            {senses.map((_sense, index) => (
              <li
                key={index}
                className="text-slate-700 dark:text-slate-300 break-words"
              >
                <Highlight
                  hit={hit}
                  attribute={`senses.${index}.glosses`}
                  highlightedTagName="mark"
                />
              </li>
            ))}
          </ul>
        </article>
      </Link>
      {id && (
        <SaveWordButton
          variant="icon"
          snapshot={snapshot}
          className="absolute top-2.5 right-2 sm:top-3.5 sm:right-3"
        />
      )}
    </div>
  );
};
