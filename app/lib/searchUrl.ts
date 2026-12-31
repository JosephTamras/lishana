import { COLLECTION_NAME } from "./typesense";

export const LAST_SEARCH_KEY = "lishana:lastSearchUrl";

export function buildSearchUrl(query: string): string {
  const trimmed = query.trim();
  if (!trimmed) {
    return "/";
  }
  return `/?q=${encodeURIComponent(trimmed)}`;
}

export function readQueryFromSearchParams(params: {
  get(name: string): string | null;
}): string {
  const direct = params.get("q");
  if (direct !== null) {
    return direct;
  }
  const legacyKey = `${COLLECTION_NAME}[query]`;
  return params.get(legacyKey) ?? "";
}

export function saveLastSearchUrl(url: string): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.sessionStorage.setItem(LAST_SEARCH_KEY, url || "/");
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
}

export function getLastSearchUrl(): string {
  if (typeof window === "undefined") {
    return "/";
  }
  try {
    const saved = window.sessionStorage.getItem(LAST_SEARCH_KEY);
    if (saved && saved.startsWith("/")) {
      return saved;
    }
  } catch {
    // Ignore storage access errors.
  }
  return "/";
}
