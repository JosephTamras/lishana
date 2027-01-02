import React from "react";

export interface AttributionFooterProps {
  variant?: "default" | "compact";
  className?: string;
}

const LINK_CLASSES =
  "min-h-0 inline underline decoration-slate-300 dark:decoration-slate-600 underline-offset-2 text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 hover:decoration-blue-500 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-sm";

export const AttributionFooter: React.FC<AttributionFooterProps> = ({
  variant = "default",
  className = "",
}) => {
  const isCompact = variant === "compact";

  return (
    <footer
      aria-label="Data attribution and license"
      data-attribution-variant={variant}
      className={
        isCompact
          ? `pt-4 border-t border-slate-200 dark:border-slate-700 text-xs leading-relaxed text-slate-500 dark:text-slate-400 ${className}`.trim()
          : `text-center text-xs leading-relaxed text-slate-500 dark:text-slate-400 ${className}`.trim()
      }
    >
      <p>
        Dictionary data from{" "}
        <a
          href="https://en.wiktionary.org/"
          target="_blank"
          rel="noopener noreferrer"
          className={LINK_CLASSES}
        >
          Wiktionary contributors
        </a>{" "}
        via{" "}
        <a
          href="https://kaikki.org/"
          target="_blank"
          rel="noopener noreferrer"
          className={LINK_CLASSES}
        >
          Kaikki.org
        </a>{" "}
        (Tatu Ylönen / Wiktextract), licensed under{" "}
        <a
          href="https://creativecommons.org/licenses/by-sa/4.0/"
          target="_blank"
          rel="noopener noreferrer"
          className={LINK_CLASSES}
        >
          CC BY-SA 4.0
        </a>
        .
      </p>
      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
        Modified with rule-based transliteration (
        <code className="font-mono text-[11px]">AIITranslit.py</code>), search
        normalization, and deduplication.
      </p>
    </footer>
  );
};
