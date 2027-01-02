"use client";

import React, { useRef, useState } from "react";
import {
  exportLearnerStoreJson,
  importLearnerStoreJson,
  ImportMode,
  LearnerStoreV1,
} from "../lib/learnerStore";

interface SavedDataControlsProps {
  store: LearnerStoreV1;
}

export const SavedDataControls: React.FC<SavedDataControlsProps> = ({
  store,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importMode, setImportMode] = useState<ImportMode>("merge");
  const [status, setStatus] = useState<{
    kind: "success" | "error";
    message: string;
  } | null>(null);

  const handleExport = () => {
    try {
      const json = exportLearnerStoreJson(store);
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const dateStamp = new Date().toISOString().slice(0, 10);
      const link = document.createElement("a");
      link.href = url;
      link.download = `lishana-saved-${dateStamp}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      const savedCount = Object.keys(store.savedWords).length;
      const recentCount = store.recentLookups.length;
      setStatus({
        kind: "success",
        message: `Exported ${savedCount} saved ${savedCount === 1 ? "word" : "words"} and ${recentCount} recent ${recentCount === 1 ? "lookup" : "lookups"}.`,
      });
    } catch {
      setStatus({
        kind: "error",
        message: "Could not export data in this browser.",
      });
    }
  };

  const handleFileChange = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    // Reset input so selecting the same file again still triggers onChange.
    event.target.value = "";
    if (!file) return;

    try {
      const text = await file.text();
      const result = importLearnerStoreJson(text, importMode);
      if (!result.ok) {
        setStatus({
          kind: "error",
          message: `Import failed: ${result.error}`,
        });
        return;
      }
      const { savedCount, recentCount, mode } = result.summary;
      setStatus({
        kind: "success",
        message: `${mode === "replace" ? "Replaced" : "Merged"} data: ${savedCount} saved ${savedCount === 1 ? "word" : "words"}, ${recentCount} recent ${recentCount === 1 ? "lookup" : "lookups"}.`,
      });
    } catch {
      setStatus({
        kind: "error",
        message: "Import failed: could not read the selected file.",
      });
    }
  };

  return (
    <section
      aria-labelledby="backup-heading"
      className="bg-slate-50 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 p-4 sm:p-5 space-y-4"
    >
      <div className="space-y-1">
        <h2
          id="backup-heading"
          className="text-sm font-semibold text-slate-900 dark:text-slate-100"
        >
          Backup &amp; Portability
        </h2>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
          Your saved words, recent lookups, and review progress live only in
          this browser. Export a JSON backup anytime or import one here.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-sm font-medium text-slate-800 dark:text-slate-100 transition-colors cursor-pointer touch-manipulation"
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
              d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5m0 0l5-5m-5 5V4"
            />
          </svg>
          Export JSON
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <fieldset className="inline-flex items-center rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 p-0.5 text-xs font-medium">
            <legend className="sr-only">Import mode</legend>
            <button
              type="button"
              onClick={() => setImportMode("merge")}
              aria-pressed={importMode === "merge"}
              className={`min-h-[38px] px-2.5 rounded-md transition-colors cursor-pointer touch-manipulation ${
                importMode === "merge"
                  ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              Merge
            </button>
            <button
              type="button"
              onClick={() => setImportMode("replace")}
              aria-pressed={importMode === "replace"}
              className={`min-h-[38px] px-2.5 rounded-md transition-colors cursor-pointer touch-manipulation ${
                importMode === "replace"
                  ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              Replace
            </button>
          </fieldset>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFileChange}
            className="sr-only"
            aria-label="Import learner data JSON file"
            data-testid="import-json-input"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-sm font-medium text-slate-800 dark:text-slate-100 transition-colors cursor-pointer touch-manipulation"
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
                d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M16 9l-4-4m0 0L8 9m4-4v12"
              />
            </svg>
            Import JSON
          </button>
        </div>
      </div>

      {status && (
        <p
          role={status.kind === "error" ? "alert" : "status"}
          className={`text-xs sm:text-sm rounded-lg px-3 py-2 border ${
            status.kind === "error"
              ? "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-200"
              : "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-200"
          }`}
        >
          {status.message}
        </p>
      )}
    </section>
  );
};
