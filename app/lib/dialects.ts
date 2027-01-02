import type { WordSound } from "./typesense";

/**
 * Canonical display order for major Assyrian Neo-Aramaic dialect groups.
 * Any other named regional dialects sort alphabetically after these,
 * and untagged entries ("General") always appear last.
 */
export const CANONICAL_DIALECT_ORDER = [
  "Standard",
  "Urmia",
  "Nineveh Plains",
  "Tyari",
  "Barwari",
] as const;

export const GENERAL_DIALECT_LABEL = "General";

/**
 * Variant spellings and adjectives mapped to canonical regional dialect names.
 */
const DIALECT_ALIASES: Record<string, string> = {
  standard: "Standard",
  urmia: "Urmia",
  urmian: "Urmia",
  "nineveh plains": "Nineveh Plains",
  tyari: "Tyari",
  tyare: "Tyari",
  barwari: "Barwari",
  barwar: "Barwari",
  bakhdede: "Bakhdede",
  baghdede: "Bakhdede",
  bakhdida: "Bakhdede",
  aradhin: "Aradhin",
  aradin: "Aradhin",
  telkepe: "Tel Kepe",
  "tel kepe": "Tel Kepe",
  bartilla: "Bartilla",
  baritle: "Bartilla",
};

/**
 * Lowercased tokens that describe grammar, register, or usage context
 * rather than a regional dialect name.
 */
const NON_DIALECT_QUALIFIERS = new Set([
  "singular",
  "plural",
  "masculine",
  "feminine",
  "colloquial",
  "formal",
  "literary",
  "letter",
  "name",
  "sound",
  "archaic",
  "obsolete",
  "rare",
  "dated",
  "dialectal",
]);

/**
 * Patterns matching positional/contextual usage notes in Kaikki `sounds.note`
 * (e.g., "preceding two consonants", "fossilized in certain phrases").
 */
const CONTEXTUAL_NOTE_RE = /^(preceding|before|after|following|fossilized|when|used|in certain)\b/i;

export interface PronunciationItem {
  ipa: string;
  qualifiers: string[];
  qualifierLabel: string;
}

export interface DialectPronunciationGroup {
  dialect: string;
  items: PronunciationItem[];
}

export interface GroupedPronunciations {
  groups: DialectPronunciationGroup[];
  /** True when only a single dialect group exists (no multi-dialect table needed). */
  isCompact: boolean;
  /** True when Standard is the only dialect group present. */
  isStandardOnly: boolean;
  /** True when two or more distinct dialect groups are present. */
  hasMultipleDialects: boolean;
  /** Number of named dialect groups (excluding "General"). */
  namedDialectCount: number;
  /** Total number of deduplicated pronunciation items across all groups. */
  totalEntries: number;
}

function isContextualOrQualifierToken(token: string): boolean {
  const lower = token.toLowerCase();
  return NON_DIALECT_QUALIFIERS.has(lower) || CONTEXTUAL_NOTE_RE.test(token);
}

/**
 * Normalize a raw dialect label to its canonical regional display name.
 * Preserves unknown regional names (e.g., "Diyana-Zariwaw", "Chamba d-Mallik").
 */
export function normalizeDialectName(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    return "";
  }
  const alias = DIALECT_ALIASES[trimmed.toLowerCase()];
  if (alias) {
    return alias;
  }
  return trimmed;
}

interface ParsedSoundClassification {
  dialects: string[];
  qualifiers: string[];
}

/**
 * Extract normalized dialect names and separate grammatical/register/sub-region
 * qualifiers from a single Kaikki `WordSound` entry.
 *
 * In Kaikki's Assyrian dataset, "Standard" is stored in `sounds.tags`, whereas
 * regional dialects ("Urmia", "Nineveh Plains", "Tyari", "Barwari", etc.) live
 * in `sounds.note`. Semicolon-separated notes denote a primary dialect followed
 * by a sub-region or usage context (e.g., "Nineveh Plains; Tesqopa",
 * "Tyari; Upper Tyari", "Nineveh Plains; preceding two consonants").
 */
export function classifySound(sound: WordSound): ParsedSoundClassification {
  const dialects: string[] = [];
  const qualifiers: string[] = [];
  const seenDialects = new Set<string>();
  const seenQualifiers = new Set<string>();

  const addDialect = (raw: string) => {
    const normalized = normalizeDialectName(raw);
    if (normalized && !seenDialects.has(normalized)) {
      seenDialects.add(normalized);
      dialects.push(normalized);
    }
  };

  const addQualifier = (raw: string) => {
    const trimmed = raw.trim();
    const key = trimmed.toLowerCase();
    if (trimmed && !seenQualifiers.has(key)) {
      seenQualifiers.add(key);
      qualifiers.push(trimmed);
    }
  };

  // 1. Inspect tags ("Standard" vs grammatical/register tags)
  for (const rawTag of sound.tags ?? []) {
    const tag = rawTag.trim();
    if (!tag) continue;
    if (tag.toLowerCase() === "standard") {
      addDialect("Standard");
    } else {
      addQualifier(tag);
    }
  }

  // 2. Inspect note (regional dialects, sub-regions after ';', contextual notes)
  const rawNote = sound.note?.trim();
  if (rawNote) {
    const semicolonParts = rawNote
      .split(";")
      .map((part) => part.trim())
      .filter(Boolean);

    const primarySegment = semicolonParts[0] ?? "";
    const secondarySegments = semicolonParts.slice(1);

    // Comma-separated tokens in the primary segment may contain dialects,
    // register qualifiers (e.g., "Urmia, colloquial"), or contextual notes.
    const primaryTokens = primarySegment
      .split(",")
      .map((token) => token.trim())
      .filter(Boolean);

    for (const token of primaryTokens) {
      if (isContextualOrQualifierToken(token)) {
        addQualifier(token);
      } else {
        addDialect(token);
      }
    }

    // Anything after ';' is kept as a clean qualifier / sub-region label
    // so e.g. "Nineveh Plains; Tesqopa" stays grouped under Nineveh Plains.
    for (const segment of secondarySegments) {
      addQualifier(segment);
    }
  }

  if (dialects.length === 0) {
    dialects.push(GENERAL_DIALECT_LABEL);
  }

  return { dialects, qualifiers };
}

function getDialectSortRank(dialect: string): number {
  const idx = CANONICAL_DIALECT_ORDER.indexOf(
    dialect as (typeof CANONICAL_DIALECT_ORDER)[number]
  );
  if (idx !== -1) {
    return idx;
  }
  if (dialect === GENERAL_DIALECT_LABEL) {
    return CANONICAL_DIALECT_ORDER.length + 2;
  }
  return CANONICAL_DIALECT_ORDER.length + 1;
}

export function compareDialects(a: string, b: string): number {
  const rankDiff = getDialectSortRank(a) - getDialectSortRank(b);
  if (rankDiff !== 0) {
    return rankDiff;
  }
  return a.localeCompare(b, "en", { sensitivity: "base" });
}

/**
 * Group an entry's `sounds` array into canonically ordered, deduplicated
 * regional dialect pronunciation groups.
 */
export function groupSoundsByDialect(
  sounds?: WordSound[]
): GroupedPronunciations {
  const groupMap = new Map<string, PronunciationItem[]>();
  const dedupeSet = new Set<string>();
  let totalEntries = 0;

  for (const sound of sounds ?? []) {
    const ipa = sound.ipa?.trim();
    if (!ipa) continue;

    const { dialects, qualifiers } = classifySound(sound);
    const qualifierLabel = qualifiers.join(", ");

    for (const dialect of dialects) {
      const dedupeKey = `${dialect}\0${qualifierLabel.toLowerCase()}\0${ipa}`;
      if (dedupeSet.has(dedupeKey)) {
        continue;
      }
      dedupeSet.add(dedupeKey);

      let items = groupMap.get(dialect);
      if (!items) {
        items = [];
        groupMap.set(dialect, items);
      }
      items.push({ ipa, qualifiers, qualifierLabel });
      totalEntries += 1;
    }
  }

  const groups: DialectPronunciationGroup[] = Array.from(groupMap.entries())
    .sort(([dialectA], [dialectB]) => compareDialects(dialectA, dialectB))
    .map(([dialect, items]) => ({ dialect, items }));

  const namedDialectCount = groups.filter(
    (g) => g.dialect !== GENERAL_DIALECT_LABEL
  ).length;
  const isCompact = groups.length <= 1;
  const isStandardOnly =
    groups.length === 1 && groups[0].dialect === "Standard";
  const hasMultipleDialects = groups.length >= 2;

  return {
    groups,
    isCompact,
    isStandardOnly,
    hasMultipleDialects,
    namedDialectCount,
    totalEntries,
  };
}
