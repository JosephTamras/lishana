import {
  COLLECTION_NAME,
  SYRIAC_RANGE_RE,
  TYPESENSE_API_KEY,
  TYPESENSE_URL,
  WordEntry,
} from "./typesense";

const ARABIC_RANGE_RE = /[\u0600-\u06FF]/;
// Matches Syriac vowel/pronunciation diacritics, superscript alaph, tatweel, and zero-width/bidi controls.
const SYRIAC_DIACRITICS_RE = /[\u0711\u0730-\u074A\u0640\u200B-\u200F\uFEFF]/g;
const COMBINING_MARKS_RE = /\p{M}+/gu;
const ROOT_SEPARATORS_RE = /[\s\-‐‑‒–—_]+/g;

export interface RootPosGroup {
  pos: string;
  label: string;
  plural: string;
  entries: WordEntry[];
}

export interface RootSearchResult {
  entries: WordEntry[];
  found: number;
}

const POS_METADATA: Array<{ pos: string; label: string; plural: string }> = [
  { pos: "verb", label: "Verb", plural: "Verbs" },
  { pos: "noun", label: "Noun", plural: "Nouns" },
  { pos: "adj", label: "Adjective", plural: "Adjectives" },
  { pos: "adv", label: "Adverb", plural: "Adverbs" },
  { pos: "pron", label: "Pronoun", plural: "Pronouns" },
  { pos: "num", label: "Numeral", plural: "Numerals" },
  { pos: "prep", label: "Preposition", plural: "Prepositions" },
  { pos: "conj", label: "Conjunction", plural: "Conjunctions" },
  { pos: "intj", label: "Interjection", plural: "Interjections" },
  { pos: "phrase", label: "Phrase", plural: "Phrases" },
  { pos: "name", label: "Proper noun", plural: "Proper nouns" },
  { pos: "det", label: "Determiner", plural: "Determiners" },
  { pos: "article", label: "Article", plural: "Articles" },
  { pos: "part", label: "Particle", plural: "Particles" },
  { pos: "proverb", label: "Proverb", plural: "Proverbs" },
];

const POS_LOOKUP = new Map(
  POS_METADATA.map((item, index) => [item.pos, { ...item, order: index }])
);

export function safeDecodeRootParam(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function isSyriacRoot(root: string): boolean {
  return SYRIAC_RANGE_RE.test(root);
}

export function isRtlRoot(root: string): boolean {
  return SYRIAC_RANGE_RE.test(root) || ARABIC_RANGE_RE.test(root);
}

export function stripRootDiacritics(text: string): string {
  if (!text) {
    return "";
  }
  return text
    .normalize("NFD")
    .replace(COMBINING_MARKS_RE, "")
    .replace(SYRIAC_DIACRITICS_RE, "")
    .normalize("NFC")
    .trim();
}

export function getRootRadicals(rawRoot: string): string[] {
  const cleaned = stripRootDiacritics(rawRoot);
  if (!cleaned) {
    return [];
  }
  if (!isRtlRoot(cleaned)) {
    return [cleaned];
  }
  const compact = cleaned.replace(ROOT_SEPARATORS_RE, "");
  return Array.from(compact).filter(Boolean);
}

/**
 * Canonical space-separated display form matching Typesense `roots` entries
 * (e.g., "ܫ ܠ ܡ"), while preserving non-RTL roots verbatim.
 */
export function normalizeRootDisplay(rawRoot: string): string {
  const cleaned = stripRootDiacritics(rawRoot);
  if (!cleaned) {
    return "";
  }
  if (!isRtlRoot(cleaned)) {
    return cleaned.replace(/\s+/g, " ").trim();
  }
  const radicals = getRootRadicals(cleaned);
  return radicals.join(" ");
}

/**
 * Canonical URL slug for `/root/[root]`. Uses hyphen-separated radicals for
 * Syriac/Arabic roots (e.g., "ܫ-ܠ-ܡ") so URLs avoid `%20` and keep letters distinct.
 */
export function normalizeRootSlug(rawRoot: string): string {
  const cleaned = stripRootDiacritics(rawRoot);
  if (!cleaned) {
    return "";
  }
  if (!isRtlRoot(cleaned)) {
    return cleaned.replace(/\s+/g, " ").trim();
  }
  const radicals = getRootRadicals(cleaned);
  return radicals.join("-");
}

export function buildRootUrl(rawRoot: string): string {
  const slug = normalizeRootSlug(rawRoot);
  return `/root/${encodeURIComponent(slug)}`;
}

/**
 * Build safe Typesense candidate values for exact `roots:=[...]` matching so
 * variants like "ܫ ܠ ܡ", "ܫܠܡ", "ܫ-ܠ-ܡ", and vocalized forms all resolve cleanly.
 */
export function getRootQueryCandidates(rawRoot: string): string[] {
  const decoded = safeDecodeRootParam(rawRoot).trim();
  if (!decoded) {
    return [];
  }

  const candidates: string[] = [];
  const seen = new Set<string>();
  const add = (value: string) => {
    const sanitized = sanitizeFilterValue(value);
    if (sanitized && !seen.has(sanitized)) {
      seen.add(sanitized);
      candidates.push(sanitized);
    }
  };

  if (isRtlRoot(decoded)) {
    const radicals = getRootRadicals(decoded);
    if (radicals.length > 0) {
      add(radicals.join(" "));
      add(radicals.join(""));
      add(radicals.join("-"));
    }
  }

  const stripped = stripRootDiacritics(decoded);
  if (stripped) {
    add(stripped.replace(/\s+/g, " "));
  }
  add(decoded.replace(/\s+/g, " "));

  return candidates;
}

export function sanitizeFilterValue(value: string): string {
  // Strip characters that can terminate or corrupt a backtick-quoted Typesense filter value.
  return value.replace(/[`\r\n\0]/g, "").trim();
}

export function buildRootFilterBy(candidates: string[]): string {
  const quoted = candidates
    .map(sanitizeFilterValue)
    .filter(Boolean)
    .map((val) => `\`${val}\``);
  return `roots:=[${quoted.join(",")}]`;
}

export function getEntrySensesCount(entry: WordEntry): number {
  if (typeof entry.senses_count === "number" && Number.isFinite(entry.senses_count)) {
    return entry.senses_count;
  }
  return Array.isArray(entry.senses) ? entry.senses.length : 0;
}

export function sortEntriesByFrequency(entries: WordEntry[]): WordEntry[] {
  return [...entries].sort((a, b) => {
    const countDiff = getEntrySensesCount(b) - getEntrySensesCount(a);
    if (countDiff !== 0) {
      return countDiff;
    }
    const labelA = (a.canonical_phonetic || a.canonical_form || a.word || "").toLowerCase();
    const labelB = (b.canonical_phonetic || b.canonical_form || b.word || "").toLowerCase();
    const labelDiff = labelA.localeCompare(labelB);
    if (labelDiff !== 0) {
      return labelDiff;
    }
    return a.id.localeCompare(b.id);
  });
}

export function formatPosLabel(pos?: string): {
  key: string;
  label: string;
  plural: string;
  order: number;
} {
  const key = (pos || "other").toLowerCase().trim() || "other";
  const known = POS_LOOKUP.get(key);
  if (known) {
    return {
      key,
      label: known.label,
      plural: known.plural,
      order: known.order,
    };
  }
  const capitalized = key.charAt(0).toUpperCase() + key.slice(1);
  return {
    key,
    label: capitalized,
    plural: capitalized,
    order: POS_METADATA.length,
  };
}

export function groupEntriesByPos(entries: WordEntry[]): RootPosGroup[] {
  const grouped = new Map<
    string,
    { label: string; plural: string; order: number; entries: WordEntry[] }
  >();

  for (const entry of entries) {
    const meta = formatPosLabel(entry.pos);
    const existing = grouped.get(meta.key);
    if (existing) {
      existing.entries.push(entry);
    } else {
      grouped.set(meta.key, {
        label: meta.label,
        plural: meta.plural,
        order: meta.order,
        entries: [entry],
      });
    }
  }

  return Array.from(grouped.entries())
    .sort(([keyA, a], [keyB, b]) => {
      if (a.order !== b.order) {
        return a.order - b.order;
      }
      return keyA.localeCompare(keyB);
    })
    .map(([pos, group]) => ({
      pos,
      label: group.label,
      plural: group.plural,
      entries: sortEntriesByFrequency(group.entries),
    }));
}

export function pickPrimaryRoot(roots?: string[]): string | null {
  if (!roots || roots.length === 0) {
    return null;
  }
  return roots.find((r) => isSyriacRoot(r)) ?? roots[0] ?? null;
}

/**
 * Fetch all dictionary entries matching a Semitic root (or variant spelling)
 * using the frontend's search-only API key (`documents:search`).
 */
export async function fetchEntriesByRoot(rawRoot: string): Promise<RootSearchResult> {
  const candidates = getRootQueryCandidates(rawRoot);
  if (!TYPESENSE_URL || !TYPESENSE_API_KEY || candidates.length === 0) {
    return { entries: [], found: 0 };
  }

  const baseUrl = TYPESENSE_URL.replace(/\/$/, "");
  const filterBy = buildRootFilterBy(candidates);
  const perPage = 250;

  const fetchPage = async (page: number) => {
    const params = new URLSearchParams({
      q: "*",
      query_by: "word",
      filter_by: filterBy,
      sort_by: "senses_count:desc",
      per_page: String(perPage),
      page: String(page),
    });

    const res = await fetch(
      `${baseUrl}/collections/${encodeURIComponent(COLLECTION_NAME)}/documents/search?${params.toString()}`,
      {
        headers: { "X-TYPESENSE-API-KEY": TYPESENSE_API_KEY },
      }
    );

    if (!res.ok) {
      throw new Error(`Typesense root search failed (${res.status})`);
    }

    return (await res.json()) as {
      found?: number;
      hits?: Array<{ document: WordEntry }>;
    };
  };

  const first = await fetchPage(1);
  const seenIds = new Set<string>();
  const entries: WordEntry[] = [];

  const appendHits = (hits?: Array<{ document: WordEntry }>) => {
    for (const hit of hits ?? []) {
      const doc = hit.document;
      if (doc && doc.id && !seenIds.has(doc.id)) {
        seenIds.add(doc.id);
        entries.push(doc);
      }
    }
  };

  appendHits(first.hits);
  const found = typeof first.found === "number" ? first.found : entries.length;

  // Guard against future very large roots exceeding a single page.
  const totalPages = Math.min(Math.ceil(found / perPage), 5);
  for (let page = 2; page <= totalPages; page++) {
    const next = await fetchPage(page);
    appendHits(next.hits);
  }

  return {
    entries: sortEntriesByFrequency(entries),
    found: Math.max(found, entries.length),
  };
}
