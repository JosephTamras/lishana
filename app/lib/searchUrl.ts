import { COLLECTION_NAME } from "./typesense";

export const LAST_SEARCH_KEY = "lishana:lastSearchUrl";

export interface SearchFilters {
  pos: string[];
  topics: string[];
  categories: string[];
}

export const EMPTY_FILTERS: SearchFilters = {
  pos: [],
  topics: [],
  categories: [],
};

function dedupeValues(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const value = raw.trim();
    if (value && !seen.has(value)) {
      seen.add(value);
      out.push(value);
    }
  }
  return out;
}

export function hasActiveFilters(filters?: Partial<SearchFilters>): boolean {
  if (!filters) {
    return false;
  }
  return Boolean(
    (filters.pos && filters.pos.length > 0) ||
      (filters.topics && filters.topics.length > 0) ||
      (filters.categories && filters.categories.length > 0)
  );
}

export function areFiltersEqual(a: SearchFilters, b: SearchFilters): boolean {
  const sameList = (x: string[], y: string[]) =>
    x.length === y.length && x.every((val, i) => val === y[i]);
  return (
    sameList(a.pos, b.pos) &&
    sameList(a.topics, b.topics) &&
    sameList(a.categories, b.categories)
  );
}

export function buildSearchUrl(
  query: string,
  filters?: Partial<SearchFilters>
): string {
  const params = new URLSearchParams();
  const trimmed = query.trim();
  if (trimmed) {
    params.set("q", trimmed);
  }
  if (filters?.pos) {
    for (const value of dedupeValues(filters.pos)) {
      params.append("pos", value);
    }
  }
  if (filters?.topics) {
    for (const value of dedupeValues(filters.topics)) {
      params.append("topic", value);
    }
  }
  if (filters?.categories) {
    for (const value of dedupeValues(filters.categories)) {
      params.append("category", value);
    }
  }
  const qs = params.toString();
  return qs ? `/?${qs}` : "/";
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

export function readFiltersFromSearchParams(params: {
  getAll(name: string): string[];
}): SearchFilters {
  return {
    pos: dedupeValues(params.getAll("pos")),
    topics: dedupeValues(params.getAll("topic")),
    categories: dedupeValues(params.getAll("category")),
  };
}

export function filtersToRefinementList(
  filters: SearchFilters
): Record<string, string[]> {
  const refinementList: Record<string, string[]> = {};
  if (filters.pos.length > 0) {
    refinementList.pos = filters.pos;
  }
  if (filters.topics.length > 0) {
    refinementList.topics = filters.topics;
  }
  if (filters.categories.length > 0) {
    refinementList.categories = filters.categories;
  }
  return refinementList;
}

export function refinementListToFilters(
  refinementList?: Record<string, string[] | undefined>
): SearchFilters {
  if (!refinementList) {
    return EMPTY_FILTERS;
  }
  return {
    pos: dedupeValues(refinementList.pos || []),
    topics: dedupeValues(refinementList.topics || []),
    categories: dedupeValues(refinementList.categories || []),
  };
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
