"use client";

import React, { useId, useRef, useState } from "react";
import {
  AdjectiveStrip,
  ConjugationMatrix,
  FallbackForm,
  ImperativeGrid,
  NounParadigm,
  ParadigmCell,
  ParadigmWordInput,
  parseParadigms,
  VerbParadigm,
  VerbalNominalGroup,
} from "../lib/paradigms";

interface ParadigmTablesProps {
  word: ParadigmWordInput;
}

const CellContent: React.FC<{ cells: ParadigmCell[]; compact?: boolean }> = ({
  cells,
  compact = false,
}) => {
  if (cells.length === 0) {
    return (
      <span className="text-slate-400 dark:text-slate-500 text-sm">—</span>
    );
  }
  return (
    <div className={compact ? "space-y-1" : "space-y-1.5"}>
      {cells.map((cell, idx) => (
        <div key={`${cell.form}-${cell.roman ?? ""}-${idx}`}>
          <p
            dir="rtl"
            lang="syr"
            className="font-syriac font-semibold text-base sm:text-lg text-slate-900 dark:text-slate-50 leading-snug break-words"
          >
            {cell.form}
          </p>
          {cell.phonetic && (
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 break-words leading-snug">
              {cell.phonetic}
            </p>
          )}
          {cell.roman && cell.roman !== cell.phonetic && (
            <p className="text-[11px] sm:text-xs italic text-slate-500 dark:text-slate-400 break-words leading-snug">
              {cell.roman}
            </p>
          )}
        </div>
      ))}
    </div>
  );
};

const ConjugationTableView: React.FC<{ matrix: ConjugationMatrix }> = ({
  matrix,
}) => (
  <div className="space-y-2">
    {matrix.description && (
      <p className="text-xs text-slate-500 dark:text-slate-400">
        {matrix.description}
      </p>
    )}
    <div className="overflow-x-auto -mx-1 px-1">
      <table className="w-full min-w-[290px] border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-slate-200 dark:border-slate-700 text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
            <th scope="col" className="py-2 pr-2 sm:pr-3 font-medium w-[4.5rem] sm:w-24">
              Person
            </th>
            <th scope="col" className="py-2 px-2 sm:px-3 font-medium">
              Masculine
            </th>
            <th scope="col" className="py-2 pl-2 sm:pl-3 font-medium">
              Feminine
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200/80 dark:divide-slate-700/80">
          {matrix.rows.map((row) => (
            <tr key={row.person} className="align-top">
              <th
                scope="row"
                className="py-2.5 pr-2 sm:pr-3 font-medium text-xs sm:text-sm text-slate-600 dark:text-slate-400 whitespace-nowrap"
              >
                <span className="sm:hidden">{row.shortLabel}</span>
                <span className="hidden sm:inline">{row.label}</span>
              </th>
              <td className="py-2.5 px-2 sm:px-3">
                <CellContent cells={row.masculine} compact />
              </td>
              <td className="py-2.5 pl-2 sm:pl-3">
                <CellContent cells={row.feminine} compact />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
);

const ImperativeTableView: React.FC<{ imperative: ImperativeGrid }> = ({
  imperative,
}) => (
  <div className="overflow-x-auto -mx-1 px-1">
    <table className="w-full min-w-[290px] border-collapse text-left text-sm">
      <thead>
        <tr className="border-b border-slate-200 dark:border-slate-700 text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
          <th scope="col" className="py-2 pr-2 sm:pr-3 font-medium w-[4.5rem] sm:w-24">
            Number
          </th>
          <th scope="col" className="py-2 px-2 sm:px-3 font-medium">
            Masculine
          </th>
          <th scope="col" className="py-2 pl-2 sm:pl-3 font-medium">
            Feminine
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-200/80 dark:divide-slate-700/80">
        <tr className="align-top">
          <th
            scope="row"
            className="py-2.5 pr-2 sm:pr-3 font-medium text-xs sm:text-sm text-slate-600 dark:text-slate-400 whitespace-nowrap"
          >
            Singular
          </th>
          <td className="py-2.5 px-2 sm:px-3">
            <CellContent cells={imperative.masculineSingular} compact />
          </td>
          <td className="py-2.5 pl-2 sm:pl-3">
            <CellContent cells={imperative.feminineSingular} compact />
          </td>
        </tr>
        <tr className="align-top">
          <th
            scope="row"
            className="py-2.5 pr-2 sm:pr-3 font-medium text-xs sm:text-sm text-slate-600 dark:text-slate-400 whitespace-nowrap"
          >
            Plural
          </th>
          <td className="py-2.5 px-2 sm:px-3">
            <CellContent cells={imperative.masculinePlural} compact />
          </td>
          <td className="py-2.5 pl-2 sm:pl-3">
            <CellContent cells={imperative.femininePlural} compact />
          </td>
        </tr>
      </tbody>
    </table>
  </div>
);

const ParticiplesView: React.FC<{ participles: VerbalNominalGroup }> = ({
  participles,
}) => {
  const hasPassive =
    participles.passiveParticiple.masculineSingular.length > 0 ||
    participles.passiveParticiple.feminineSingular.length > 0 ||
    participles.passiveParticiple.masculinePlural.length > 0 ||
    participles.passiveParticiple.femininePlural.length > 0;

  const hasActive =
    participles.activeParticiple.masculineSingular.length > 0 ||
    participles.activeParticiple.feminineSingular.length > 0 ||
    participles.activeParticiple.masculinePlural.length > 0 ||
    participles.activeParticiple.femininePlural.length > 0;

  const hasInstance =
    participles.instanceNoun.singular.length > 0 ||
    participles.instanceNoun.plural.length > 0;

  return (
    <div className="space-y-4">
      {(participles.gerund.length > 0 || participles.verbalNoun.length > 0) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {participles.gerund.length > 0 && (
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">
                Gerund
              </p>
              <CellContent cells={participles.gerund} compact />
            </div>
          )}
          {participles.verbalNoun.length > 0 && (
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">
                Verbal noun
              </p>
              <CellContent cells={participles.verbalNoun} compact />
            </div>
          )}
        </div>
      )}

      {hasActive && (
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-2">
            Active / Agent noun
          </h4>
          <ImperativeTableView imperative={participles.activeParticiple} />
        </div>
      )}

      {hasPassive && (
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-2">
            Passive participle
          </h4>
          <ImperativeTableView imperative={participles.passiveParticiple} />
        </div>
      )}

      {hasInstance && (
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-2">
            Instance noun
          </h4>
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Singular
              </p>
              <CellContent cells={participles.instanceNoun.singular} compact />
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Plural
              </p>
              <CellContent cells={participles.instanceNoun.plural} compact />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface VerbTab {
  id: string;
  label: string;
  content: React.ReactNode;
}

const VerbParadigmCard: React.FC<{ paradigm: VerbParadigm }> = ({
  paradigm,
}) => {
  const baseId = useId();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const tabs: VerbTab[] = [
    ...paradigm.matrices.map((matrix) => ({
      id: matrix.id,
      label: matrix.label,
      content: <ConjugationTableView matrix={matrix} />,
    })),
    ...(paradigm.imperative
      ? [
          {
            id: "imperative",
            label: "Imperative",
            content: <ImperativeTableView imperative={paradigm.imperative} />,
          },
        ]
      : []),
    ...(paradigm.participles
      ? [
          {
            id: "participles",
            label: "Participles & Verbal Nouns",
            content: <ParticiplesView participles={paradigm.participles} />,
          },
        ]
      : []),
  ];

  const [activeIndex, setActiveIndex] = useState(0);
  const safeIndex = activeIndex < tabs.length ? activeIndex : 0;
  const activeTab = tabs[safeIndex];

  if (!activeTab) {
    return null;
  }

  const handleKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number
  ) => {
    let next = index;
    if (event.key === "ArrowRight") {
      next = (index + 1) % tabs.length;
    } else if (event.key === "ArrowLeft") {
      next = (index - 1 + tabs.length) % tabs.length;
    } else if (event.key === "Home") {
      next = 0;
    } else if (event.key === "End") {
      next = tabs.length - 1;
    } else {
      return;
    }
    event.preventDefault();
    setActiveIndex(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <div className="space-y-3">
      {paradigm.stemLabel && (
        <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">
          {paradigm.stemLabel}
        </h3>
      )}

      <div className="bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
        <div
          role="tablist"
          aria-label="Verb conjugation tenses"
          className="flex overflow-x-auto border-b border-slate-200 dark:border-slate-700 bg-slate-100/70 dark:bg-slate-900/50"
        >
          {tabs.map((tab, index) => {
            const isActive = index === safeIndex;
            const tabId = `${baseId}-tab-${tab.id}`;
            const panelId = `${baseId}-panel-${tab.id}`;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[index] = el;
                }}
                id={tabId}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls={panelId}
                tabIndex={isActive ? 0 : -1}
                onClick={() => setActiveIndex(index)}
                onKeyDown={(e) => handleKeyDown(e, index)}
                className={`min-h-[44px] px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium whitespace-nowrap border-b-2 transition-colors touch-manipulation focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 ${
                  isActive
                    ? "border-blue-600 text-blue-700 dark:border-blue-400 dark:text-blue-300 bg-white dark:bg-slate-800"
                    : "border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-slate-800/50"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div
          id={`${baseId}-panel-${activeTab.id}`}
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-${activeTab.id}`}
          className="p-3 sm:p-4"
        >
          {activeTab.content}
        </div>
      </div>

      <p className="text-xs text-slate-500 dark:text-slate-400">
        Tense labels follow Eastern Suret stems (<span className="italic">qaṭel</span> / <span className="italic">qṭil</span>).
      </p>
    </div>
  );
};

const NounParadigmView: React.FC<{ noun: NounParadigm }> = ({ noun }) => {
  const coreItems: Array<{ label: string; cells: ParadigmCell[] }> = [
    { label: "Singular", cells: noun.core.singular },
    { label: "Plural", cells: noun.core.plural },
    { label: "Feminine", cells: noun.core.feminine },
    { label: "Masculine", cells: noun.core.masculine },
  ].filter((item) => item.cells.length > 0);

  const hasSingularPoss = noun.possessed.some(
    (row) => row.singularNoun.length > 0
  );
  const hasPluralPoss = noun.possessed.some((row) => row.pluralNoun.length > 0);

  const hasSingularStates = noun.states
    ? noun.states.singular.emphatic.length > 0 ||
      noun.states.singular.construct.length > 0 ||
      noun.states.singular.absolute.length > 0
    : false;
  const hasPluralStates = noun.states
    ? noun.states.plural.emphatic.length > 0 ||
      noun.states.plural.construct.length > 0 ||
      noun.states.plural.absolute.length > 0
    : false;

  return (
    <div className="space-y-4">
      {coreItems.length > 0 && (
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-2">
            Core forms
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {coreItems.map((item) => (
              <div
                key={item.label}
                className="p-3 bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700"
              >
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  {item.label}
                </p>
                <CellContent cells={item.cells} compact />
              </div>
            ))}
          </div>
        </div>
      )}

      {noun.states && (hasSingularStates || hasPluralStates) && (
        <details
          open
          className="bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden"
        >
          <summary className="cursor-pointer px-3 sm:px-4 py-2 min-h-[44px] flex items-center justify-between text-sm font-semibold text-slate-900 dark:text-slate-100 bg-slate-100/70 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-700 select-none">
            <span>States (Emphatic / Construct / Absolute)</span>
          </summary>
          <div className="p-3 sm:p-4 overflow-x-auto">
            <table className="w-full min-w-[260px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  <th scope="col" className="py-2 pr-2 sm:pr-3 font-medium w-24">
                    State
                  </th>
                  {hasSingularStates && (
                    <th scope="col" className="py-2 px-2 sm:px-3 font-medium">
                      Singular
                    </th>
                  )}
                  {hasPluralStates && (
                    <th scope="col" className="py-2 pl-2 sm:pl-3 font-medium">
                      Plural
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-700/80">
                {(["emphatic", "construct", "absolute"] as const).map(
                  (stateKey) => (
                    <tr key={stateKey} className="align-top">
                      <th
                        scope="row"
                        className="py-2.5 pr-2 sm:pr-3 font-medium text-xs sm:text-sm text-slate-600 dark:text-slate-400 capitalize whitespace-nowrap"
                      >
                        {stateKey}
                      </th>
                      {hasSingularStates && (
                        <td className="py-2.5 px-2 sm:px-3">
                          <CellContent
                            cells={noun.states!.singular[stateKey]}
                            compact
                          />
                        </td>
                      )}
                      {hasPluralStates && (
                        <td className="py-2.5 pl-2 sm:pl-3">
                          <CellContent
                            cells={noun.states!.plural[stateKey]}
                            compact
                          />
                        </td>
                      )}
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>
        </details>
      )}

      {noun.possessed.length > 0 && (hasSingularPoss || hasPluralPoss) && (
        <details
          open
          className="bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden"
        >
          <summary className="cursor-pointer px-3 sm:px-4 py-2 min-h-[44px] flex items-center justify-between text-sm font-semibold text-slate-900 dark:text-slate-100 bg-slate-100/70 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-700 select-none">
            <span>Possessed suffixes</span>
          </summary>
          <div className="p-3 sm:p-4 overflow-x-auto">
            <table className="w-full min-w-[290px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  <th scope="col" className="py-2 pr-2 sm:pr-3 font-medium w-24 sm:w-28">
                    Possessor
                  </th>
                  {hasSingularPoss && (
                    <th scope="col" className="py-2 px-2 sm:px-3 font-medium">
                      Singular noun
                    </th>
                  )}
                  {hasPluralPoss && (
                    <th scope="col" className="py-2 pl-2 sm:pl-3 font-medium">
                      Plural nouns
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-700/80">
                {noun.possessed.map((row) => (
                  <tr key={row.key} className="align-top">
                    <th
                      scope="row"
                      className="py-2.5 pr-2 sm:pr-3 font-medium text-xs sm:text-sm text-slate-600 dark:text-slate-400 whitespace-nowrap"
                    >
                      <span className="block">{row.hint}</span>
                      <span className="text-[11px] font-normal text-slate-500 dark:text-slate-500">
                        {row.label}
                      </span>
                    </th>
                    {hasSingularPoss && (
                      <td className="py-2.5 px-2 sm:px-3">
                        <CellContent cells={row.singularNoun} compact />
                      </td>
                    )}
                    {hasPluralPoss && (
                      <td className="py-2.5 pl-2 sm:pl-3">
                        <CellContent cells={row.pluralNoun} compact />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </div>
  );
};

const AdjectiveStripView: React.FC<{ adjective: AdjectiveStrip }> = ({
  adjective,
}) => (
  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
    <div className="p-3 bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
      <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
        Masculine
      </p>
      <CellContent cells={adjective.masculine} compact />
    </div>
    <div className="p-3 bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
      <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
        Feminine
      </p>
      <CellContent cells={adjective.feminine} compact />
    </div>
    <div className="p-3 bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
      <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
        Plural
      </p>
      <CellContent cells={adjective.plural} compact />
    </div>
  </div>
);

const FallbackFormsGrid: React.FC<{
  forms: FallbackForm[];
  heading?: string;
}> = ({ forms, heading }) => (
  <div className="space-y-2">
    {heading && (
      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        {heading}
      </h3>
    )}
    <div className="flex flex-wrap gap-2">
      {forms.map((form, index) => (
        <div
          key={`${form.form}-${form.labels.join("|")}-${index}`}
          className="px-3 py-2 bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 max-w-full"
        >
          <p
            dir="rtl"
            lang="syr"
            className="font-syriac font-semibold text-base sm:text-lg text-slate-900 dark:text-slate-50 leading-snug break-words"
          >
            {form.form}
          </p>
          {form.phonetic && (
            <p className="text-xs text-slate-600 dark:text-slate-400 break-words">
              {form.phonetic}
            </p>
          )}
          {form.roman && form.roman !== form.phonetic && (
            <p className="text-[11px] italic text-slate-500 dark:text-slate-400 break-words">
              {form.roman}
            </p>
          )}
          {form.labels.length > 0 && (
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              {form.labels.join(" · ")}
            </p>
          )}
        </div>
      ))}
    </div>
  </div>
);

export const ParadigmTables: React.FC<ParadigmTablesProps> = ({ word }) => {
  const parsed = parseParadigms(word);

  if (!parsed.hasStructured && parsed.fallback.length === 0) {
    return null;
  }

  const heading = parsed.verb
    ? "Conjugation"
    : parsed.noun || parsed.adjective
      ? "Inflection"
      : "Other Forms";

  return (
    <section aria-label={heading} className="space-y-4">
      <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
        {heading}
      </h2>

      {parsed.verb && <VerbParadigmCard paradigm={parsed.verb} />}

      {parsed.extraVerbs.map((extra, idx) => (
        <VerbParadigmCard key={`extra-verb-${idx}`} paradigm={extra} />
      ))}

      {parsed.adjective && <AdjectiveStripView adjective={parsed.adjective} />}

      {parsed.noun && <NounParadigmView noun={parsed.noun} />}

      {parsed.fallback.length > 0 && (
        <FallbackFormsGrid
          forms={parsed.fallback}
          heading={parsed.hasStructured ? "Other forms" : undefined}
        />
      )}
    </section>
  );
};
