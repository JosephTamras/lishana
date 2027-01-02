"use client";

import { useSyncExternalStore } from "react";
import { getGlossList, WordEntry, WordSense } from "./typesense";

export const LEARNER_STORE_KEY = "lishana.learner.v1";
export const LEARNER_STORE_VERSION = 1 as const;
export const MAX_RECENT_LOOKUPS = 40;
export const LEITNER_MAX_BOX = 5 as const;

export type LeitnerBox = 1 | 2 | 3 | 4 | 5;
export type ReviewRating = "again" | "got_it";
export type ImportMode = "merge" | "replace";

/**
 * Days until the next scheduled review for each Leitner box.
 * Box 1 is due immediately (0 days) so new and lapsed words can be practiced right away.
 */
export const LEITNER_INTERVAL_DAYS: Record<LeitnerBox, number> = {
  1: 0,
  2: 1,
  3: 3,
  4: 7,
  5: 14,
};

const DAY_MS = 24 * 60 * 60 * 1000;
const CHANGE_EVENT = "lishana:learner-store-change";
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}T/;
const SHORT_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface WordSnapshot {
  id: string;
  canonicalForm: string;
  phonetic?: string;
  primaryGloss: string;
  pos?: string;
}

export interface SavedWordRecord extends WordSnapshot {
  savedAt: string;
}

export interface RecentLookupRecord extends WordSnapshot {
  viewedAt: string;
}

export interface ReviewProgressRecord {
  box: LeitnerBox;
  nextReviewAt: string;
  lastReviewedAt?: string;
  reviews: number;
  lapses: number;
}

/** Reserved extension point for future S6 quiz/streak features. */
export interface LearnerStreakMeta {
  current: number;
  longest: number;
  lastActiveDate?: string;
}

export interface LearnerStoreV1 {
  version: typeof LEARNER_STORE_VERSION;
  savedWords: Record<string, SavedWordRecord>;
  recentLookups: RecentLookupRecord[];
  reviewProgress: Record<string, ReviewProgressRecord>;
  streak?: LearnerStreakMeta;
}

export type ValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export type ImportResult =
  | {
      ok: true;
      summary: {
        savedCount: number;
        recentCount: number;
        reviewCount: number;
        mode: ImportMode;
      };
    }
  | { ok: false; error: string };

export const EMPTY_LEARNER_STORE: LearnerStoreV1 = Object.freeze({
  version: LEARNER_STORE_VERSION,
  savedWords: Object.freeze({}) as Record<string, SavedWordRecord>,
  recentLookups: Object.freeze([]) as unknown as RecentLookupRecord[],
  reviewProgress: Object.freeze({}) as Record<string, ReviewProgressRecord>,
});

let cachedRaw: string | null | undefined = undefined;
let cachedStore: LearnerStoreV1 = EMPTY_LEARNER_STORE;
let memoryFallbackStore: LearnerStoreV1 | null = null;

function createEmptyMutableStore(): LearnerStoreV1 {
  return {
    version: LEARNER_STORE_VERSION,
    savedWords: {},
    recentLookups: [],
    reviewProgress: {},
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function isValidIsoTimestamp(value: unknown): value is string {
  return (
    typeof value === "string" &&
    ISO_DATE_RE.test(value) &&
    Number.isFinite(Date.parse(value))
  );
}

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function isLeitnerBox(value: unknown): value is LeitnerBox {
  return (
    value === 1 || value === 2 || value === 3 || value === 4 || value === 5
  );
}

function sanitizeText(value: string, maxLength: number): string {
  const trimmed = value.trim();
  return trimmed.length > maxLength ? `${trimmed.slice(0, maxLength - 1)}…` : trimmed;
}

export function extractPrimaryGloss(senses?: WordSense[]): string {
  if (!Array.isArray(senses)) {
    return "";
  }
  for (const sense of senses) {
    if (!sense) continue;
    const glosses = getGlossList(sense)
      .map((g) => (typeof g === "string" ? g.trim() : ""))
      .filter(Boolean);
    if (glosses.length > 0) {
      return sanitizeText(glosses.join("; "), 180);
    }
  }
  return "";
}

export function snapshotFromWordEntry(entry: WordEntry): WordSnapshot {
  const canonicalForm = sanitizeText(
    entry.canonical_form || entry.word || "",
    200
  );
  const snapshot: WordSnapshot = {
    id: String(entry.id),
    canonicalForm,
    primaryGloss: extractPrimaryGloss(entry.senses),
  };
  if (entry.canonical_phonetic?.trim()) {
    snapshot.phonetic = sanitizeText(entry.canonical_phonetic, 200);
  }
  if (entry.pos?.trim()) {
    snapshot.pos = sanitizeText(entry.pos, 64);
  }
  return snapshot;
}

export function snapshotFromHit(hit: Record<string, unknown>): WordSnapshot {
  const id = String(hit.id || "");
  const canonicalForm = sanitizeText(
    String(hit.canonical_form || hit.word || ""),
    200
  );
  const senses = Array.isArray(hit.senses) ? (hit.senses as WordSense[]) : [];
  const snapshot: WordSnapshot = {
    id,
    canonicalForm,
    primaryGloss: extractPrimaryGloss(senses),
  };
  if (typeof hit.canonical_phonetic === "string" && hit.canonical_phonetic.trim()) {
    snapshot.phonetic = sanitizeText(hit.canonical_phonetic, 200);
  }
  if (typeof hit.pos === "string" && hit.pos.trim()) {
    snapshot.pos = sanitizeText(hit.pos, 64);
  }
  return snapshot;
}

function validateSnapshotFields(
  obj: Record<string, unknown>,
  label: string
): ValidationResult<WordSnapshot> {
  if (typeof obj.id !== "string" || !obj.id.trim() || obj.id.length > 128) {
    return { ok: false, error: `${label} is missing a valid word id.` };
  }
  if (
    typeof obj.canonicalForm !== "string" ||
    !obj.canonicalForm.trim() ||
    obj.canonicalForm.length > 250
  ) {
    return { ok: false, error: `${label} is missing a valid canonicalForm.` };
  }
  if (typeof obj.primaryGloss !== "string" || obj.primaryGloss.length > 600) {
    return { ok: false, error: `${label} has an invalid primaryGloss.` };
  }
  if (
    obj.phonetic !== undefined &&
    (typeof obj.phonetic !== "string" || obj.phonetic.length > 250)
  ) {
    return { ok: false, error: `${label} has an invalid phonetic value.` };
  }
  if (
    obj.pos !== undefined &&
    (typeof obj.pos !== "string" || obj.pos.length > 80)
  ) {
    return { ok: false, error: `${label} has an invalid pos value.` };
  }

  const snapshot: WordSnapshot = {
    id: obj.id,
    canonicalForm: obj.canonicalForm,
    primaryGloss: obj.primaryGloss,
  };
  if (obj.phonetic !== undefined && obj.phonetic.trim()) {
    snapshot.phonetic = obj.phonetic;
  }
  if (obj.pos !== undefined && obj.pos.trim()) {
    snapshot.pos = obj.pos;
  }
  return { ok: true, data: snapshot };
}

export function validateLearnerStorePayload(
  input: unknown
): ValidationResult<LearnerStoreV1> {
  if (!isPlainObject(input)) {
    return { ok: false, error: "Expected a JSON object." };
  }
  if (input.version !== LEARNER_STORE_VERSION) {
    return {
      ok: false,
      error: `Unsupported schema version (expected ${LEARNER_STORE_VERSION}).`,
    };
  }
  if (!isPlainObject(input.savedWords)) {
    return { ok: false, error: "savedWords must be an object." };
  }
  if (!Array.isArray(input.recentLookups)) {
    return { ok: false, error: "recentLookups must be an array." };
  }
  if (!isPlainObject(input.reviewProgress)) {
    return { ok: false, error: "reviewProgress must be an object." };
  }

  const savedWords: Record<string, SavedWordRecord> = {};
  for (const [key, rawRecord] of Object.entries(input.savedWords)) {
    if (FORBIDDEN_KEYS.has(key)) {
      return { ok: false, error: `Invalid saved word key "${key}".` };
    }
    if (!isPlainObject(rawRecord)) {
      return { ok: false, error: `savedWords["${key}"] must be an object.` };
    }
    const snapResult = validateSnapshotFields(
      rawRecord,
      `savedWords["${key}"]`
    );
    if (!snapResult.ok) {
      return snapResult;
    }
    if (snapResult.data.id !== key) {
      return {
        ok: false,
        error: `savedWords["${key}"].id does not match its key.`,
      };
    }
    if (!isValidIsoTimestamp(rawRecord.savedAt)) {
      return {
        ok: false,
        error: `savedWords["${key}"].savedAt must be a valid ISO timestamp.`,
      };
    }
    savedWords[key] = {
      ...snapResult.data,
      savedAt: rawRecord.savedAt,
    };
  }

  const seenRecent = new Set<string>();
  const recentLookups: RecentLookupRecord[] = [];
  for (let i = 0; i < input.recentLookups.length; i++) {
    const rawItem = input.recentLookups[i];
    if (!isPlainObject(rawItem)) {
      return { ok: false, error: `recentLookups[${i}] must be an object.` };
    }
    const snapResult = validateSnapshotFields(rawItem, `recentLookups[${i}]`);
    if (!snapResult.ok) {
      return snapResult;
    }
    if (!isValidIsoTimestamp(rawItem.viewedAt)) {
      return {
        ok: false,
        error: `recentLookups[${i}].viewedAt must be a valid ISO timestamp.`,
      };
    }
    if (!seenRecent.has(snapResult.data.id)) {
      seenRecent.add(snapResult.data.id);
      recentLookups.push({
        ...snapResult.data,
        viewedAt: rawItem.viewedAt,
      });
    }
  }
  recentLookups.sort((a, b) => Date.parse(b.viewedAt) - Date.parse(a.viewedAt));
  const cappedRecent = recentLookups.slice(0, MAX_RECENT_LOOKUPS);

  const reviewProgress: Record<string, ReviewProgressRecord> = {};
  for (const [key, rawProgress] of Object.entries(input.reviewProgress)) {
    if (FORBIDDEN_KEYS.has(key)) {
      return { ok: false, error: `Invalid reviewProgress key "${key}".` };
    }
    if (!isPlainObject(rawProgress)) {
      return {
        ok: false,
        error: `reviewProgress["${key}"] must be an object.`,
      };
    }
    if (!isLeitnerBox(rawProgress.box)) {
      return {
        ok: false,
        error: `reviewProgress["${key}"].box must be an integer from 1 to ${LEITNER_MAX_BOX}.`,
      };
    }
    if (!isValidIsoTimestamp(rawProgress.nextReviewAt)) {
      return {
        ok: false,
        error: `reviewProgress["${key}"].nextReviewAt must be a valid ISO timestamp.`,
      };
    }
    if (
      rawProgress.lastReviewedAt !== undefined &&
      !isValidIsoTimestamp(rawProgress.lastReviewedAt)
    ) {
      return {
        ok: false,
        error: `reviewProgress["${key}"].lastReviewedAt must be a valid ISO timestamp.`,
      };
    }
    if (!isNonNegativeInt(rawProgress.reviews)) {
      return {
        ok: false,
        error: `reviewProgress["${key}"].reviews must be a non-negative integer.`,
      };
    }
    if (!isNonNegativeInt(rawProgress.lapses)) {
      return {
        ok: false,
        error: `reviewProgress["${key}"].lapses must be a non-negative integer.`,
      };
    }
    const progress: ReviewProgressRecord = {
      box: rawProgress.box,
      nextReviewAt: rawProgress.nextReviewAt,
      reviews: rawProgress.reviews,
      lapses: rawProgress.lapses,
    };
    if (rawProgress.lastReviewedAt !== undefined) {
      progress.lastReviewedAt = rawProgress.lastReviewedAt;
    }
    reviewProgress[key] = progress;
  }

  const normalized: LearnerStoreV1 = {
    version: LEARNER_STORE_VERSION,
    savedWords,
    recentLookups: cappedRecent,
    reviewProgress,
  };

  if (input.streak !== undefined) {
    if (!isPlainObject(input.streak)) {
      return { ok: false, error: "streak must be an object." };
    }
    if (!isNonNegativeInt(input.streak.current)) {
      return { ok: false, error: "streak.current must be a non-negative integer." };
    }
    if (!isNonNegativeInt(input.streak.longest)) {
      return { ok: false, error: "streak.longest must be a non-negative integer." };
    }
    if (
      input.streak.lastActiveDate !== undefined &&
      (typeof input.streak.lastActiveDate !== "string" ||
        !SHORT_DATE_RE.test(input.streak.lastActiveDate))
    ) {
      return {
        ok: false,
        error: "streak.lastActiveDate must be formatted as YYYY-MM-DD.",
      };
    }
    const streak: LearnerStreakMeta = {
      current: input.streak.current,
      longest: input.streak.longest,
    };
    if (input.streak.lastActiveDate !== undefined) {
      streak.lastActiveDate = input.streak.lastActiveDate;
    }
    normalized.streak = streak;
  }

  return { ok: true, data: normalized };
}

function parseRawStore(raw: string | null): LearnerStoreV1 {
  if (!raw) {
    return EMPTY_LEARNER_STORE;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    const validated = validateLearnerStorePayload(parsed);
    return validated.ok ? validated.data : EMPTY_LEARNER_STORE;
  } catch {
    return EMPTY_LEARNER_STORE;
  }
}

export function readLearnerStore(): LearnerStoreV1 {
  if (typeof window === "undefined") {
    return EMPTY_LEARNER_STORE;
  }
  try {
    const raw = window.localStorage.getItem(LEARNER_STORE_KEY);
    if (raw === cachedRaw) {
      return cachedStore;
    }
    cachedRaw = raw;
    cachedStore = parseRawStore(raw);
    memoryFallbackStore = null;
    return cachedStore;
  } catch {
    // Private browsing or blocked storage: fall back to session-local state.
    return memoryFallbackStore ?? EMPTY_LEARNER_STORE;
  }
}

function emitChange(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
  }
}

function writeLearnerStore(next: LearnerStoreV1): void {
  if (typeof window === "undefined") {
    return;
  }
  const serialized = JSON.stringify(next);
  try {
    window.localStorage.setItem(LEARNER_STORE_KEY, serialized);
    cachedRaw = serialized;
    cachedStore = next;
    memoryFallbackStore = null;
  } catch {
    // Storage quota exceeded or blocked: keep updates alive in memory.
    memoryFallbackStore = next;
  }
  emitChange();
}

export function subscribeLearnerStore(listener: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }
  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === LEARNER_STORE_KEY) {
      cachedRaw = undefined;
      listener();
    }
  };
  const handleLocalChange = () => {
    listener();
  };
  window.addEventListener("storage", handleStorage);
  window.addEventListener(CHANGE_EVENT, handleLocalChange);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(CHANGE_EVENT, handleLocalChange);
  };
}

const noopSubscribe = () => () => {};

export function useLearnerStore(): {
  store: LearnerStoreV1;
  hydrated: boolean;
} {
  const store = useSyncExternalStore(
    subscribeLearnerStore,
    readLearnerStore,
    () => EMPTY_LEARNER_STORE
  );
  const hydrated = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false
  );
  return { store, hydrated };
}

function cloneMutableStore(store: LearnerStoreV1): LearnerStoreV1 {
  return {
    version: LEARNER_STORE_VERSION,
    savedWords: { ...store.savedWords },
    recentLookups: [...store.recentLookups],
    reviewProgress: { ...store.reviewProgress },
    ...(store.streak ? { streak: { ...store.streak } } : {}),
  };
}

export function isWordSaved(store: LearnerStoreV1, id: string): boolean {
  return Object.prototype.hasOwnProperty.call(store.savedWords, id);
}

export function saveWord(snapshot: WordSnapshot): void {
  if (!snapshot.id) return;
  const next = cloneMutableStore(readLearnerStore());
  next.savedWords[snapshot.id] = {
    ...snapshot,
    savedAt: new Date().toISOString(),
  };
  writeLearnerStore(next);
}

export function removeSavedWord(id: string): void {
  if (!id) return;
  const current = readLearnerStore();
  if (!isWordSaved(current, id)) return;
  const next = cloneMutableStore(current);
  delete next.savedWords[id];
  writeLearnerStore(next);
}

export function toggleSavedWord(snapshot: WordSnapshot): boolean {
  if (!snapshot.id) return false;
  const current = readLearnerStore();
  if (isWordSaved(current, snapshot.id)) {
    removeSavedWord(snapshot.id);
    return false;
  }
  saveWord(snapshot);
  return true;
}

export function recordRecentLookup(snapshot: WordSnapshot): void {
  if (!snapshot.id || !snapshot.canonicalForm) return;
  const current = readLearnerStore();
  const next = cloneMutableStore(current);
  const filtered = next.recentLookups.filter((item) => item.id !== snapshot.id);
  next.recentLookups = [
    {
      ...snapshot,
      viewedAt: new Date().toISOString(),
    },
    ...filtered,
  ].slice(0, MAX_RECENT_LOOKUPS);
  writeLearnerStore(next);
}

export function clearRecentLookups(): void {
  const current = readLearnerStore();
  if (current.recentLookups.length === 0) return;
  const next = cloneMutableStore(current);
  next.recentLookups = [];
  writeLearnerStore(next);
}

export function getNextLeitnerState(
  current: ReviewProgressRecord | undefined,
  rating: ReviewRating,
  nowMs: number = Date.now()
): ReviewProgressRecord {
  const nowIso = new Date(nowMs).toISOString();
  const baseBox: LeitnerBox = current?.box ?? 1;
  const baseReviews = current?.reviews ?? 0;
  const baseLapses = current?.lapses ?? 0;

  if (rating === "again") {
    return {
      box: 1,
      nextReviewAt: nowIso,
      lastReviewedAt: nowIso,
      reviews: baseReviews + 1,
      lapses: baseLapses + 1,
    };
  }

  const nextBox = Math.min(LEITNER_MAX_BOX, baseBox + 1) as LeitnerBox;
  const intervalDays = LEITNER_INTERVAL_DAYS[nextBox];
  return {
    box: nextBox,
    nextReviewAt: new Date(nowMs + intervalDays * DAY_MS).toISOString(),
    lastReviewedAt: nowIso,
    reviews: baseReviews + 1,
    lapses: baseLapses,
  };
}

export function gradeReviewCard(
  id: string,
  rating: ReviewRating,
  nowMs: number = Date.now()
): ReviewProgressRecord | null {
  const current = readLearnerStore();
  if (!isWordSaved(current, id)) {
    return null;
  }
  const updated = getNextLeitnerState(current.reviewProgress[id], rating, nowMs);
  const next = cloneMutableStore(current);
  next.reviewProgress[id] = updated;
  writeLearnerStore(next);
  return updated;
}

export function isCardDue(
  store: LearnerStoreV1,
  id: string,
  nowMs: number = Date.now()
): boolean {
  const progress = store.reviewProgress[id];
  if (!progress) {
    return true;
  }
  const dueMs = Date.parse(progress.nextReviewAt);
  if (!Number.isFinite(dueMs)) {
    return true;
  }
  return dueMs <= nowMs;
}

export function getSortedSavedWords(store: LearnerStoreV1): SavedWordRecord[] {
  return Object.values(store.savedWords).sort(
    (a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt)
  );
}

export function getDueSavedWords(
  store: LearnerStoreV1,
  nowMs: number = Date.now()
): SavedWordRecord[] {
  return Object.values(store.savedWords)
    .filter((word) => isCardDue(store, word.id, nowMs))
    .sort((a, b) => {
      const boxA = store.reviewProgress[a.id]?.box ?? 1;
      const boxB = store.reviewProgress[b.id]?.box ?? 1;
      if (boxA !== boxB) return boxA - boxB;
      const nextA = store.reviewProgress[a.id]?.nextReviewAt ?? a.savedAt;
      const nextB = store.reviewProgress[b.id]?.nextReviewAt ?? b.savedAt;
      return Date.parse(nextA) - Date.parse(nextB);
    });
}

export function getNextDueTimestamp(
  store: LearnerStoreV1,
  nowMs: number = Date.now()
): number | null {
  let earliest: number | null = null;
  for (const id of Object.keys(store.savedWords)) {
    const progress = store.reviewProgress[id];
    if (!progress) return nowMs;
    const ms = Date.parse(progress.nextReviewAt);
    if (!Number.isFinite(ms)) return nowMs;
    if (earliest === null || ms < earliest) {
      earliest = ms;
    }
  }
  return earliest;
}

export function formatDueLabel(
  store: LearnerStoreV1,
  id: string,
  nowMs: number = Date.now()
): string {
  const progress = store.reviewProgress[id];
  if (!progress) return "Due now";
  const dueMs = Date.parse(progress.nextReviewAt);
  if (!Number.isFinite(dueMs) || dueMs <= nowMs) return "Due now";
  const diffHours = Math.ceil((dueMs - nowMs) / (60 * 60 * 1000));
  if (diffHours < 24) {
    return diffHours <= 1 ? "In 1 hour" : `In ${diffHours}h`;
  }
  const diffDays = Math.ceil((dueMs - nowMs) / DAY_MS);
  return diffDays === 1 ? "In 1 day" : `In ${diffDays}d`;
}

export function exportLearnerStoreJson(store?: LearnerStoreV1): string {
  const data = store ?? readLearnerStore();
  const payload: LearnerStoreV1 = {
    version: LEARNER_STORE_VERSION,
    savedWords: data.savedWords,
    recentLookups: data.recentLookups,
    reviewProgress: data.reviewProgress,
    ...(data.streak ? { streak: data.streak } : {}),
  };
  return JSON.stringify(payload, null, 2);
}

function mergeLearnerStores(
  current: LearnerStoreV1,
  incoming: LearnerStoreV1
): LearnerStoreV1 {
  const merged = createEmptyMutableStore();

  // Merge saved words (keep newest savedAt on conflict).
  for (const [id, record] of Object.entries(current.savedWords)) {
    merged.savedWords[id] = { ...record };
  }
  for (const [id, record] of Object.entries(incoming.savedWords)) {
    const existing = merged.savedWords[id];
    if (!existing || Date.parse(record.savedAt) > Date.parse(existing.savedAt)) {
      merged.savedWords[id] = { ...record };
    }
  }

  // Merge recent lookups (dedupe by id keeping newest viewedAt, cap to MAX_RECENT_LOOKUPS).
  const recentById = new Map<string, RecentLookupRecord>();
  for (const item of [...current.recentLookups, ...incoming.recentLookups]) {
    const existing = recentById.get(item.id);
    if (!existing || Date.parse(item.viewedAt) > Date.parse(existing.viewedAt)) {
      recentById.set(item.id, { ...item });
    }
  }
  merged.recentLookups = Array.from(recentById.values())
    .sort((a, b) => Date.parse(b.viewedAt) - Date.parse(a.viewedAt))
    .slice(0, MAX_RECENT_LOOKUPS);

  // Merge review progress (prefer more reviews, tie-break by newer lastReviewedAt).
  for (const [id, progress] of Object.entries(current.reviewProgress)) {
    merged.reviewProgress[id] = { ...progress };
  }
  for (const [id, progress] of Object.entries(incoming.reviewProgress)) {
    const existing = merged.reviewProgress[id];
    if (!existing) {
      merged.reviewProgress[id] = { ...progress };
      continue;
    }
    const existingTime = existing.lastReviewedAt
      ? Date.parse(existing.lastReviewedAt)
      : 0;
    const incomingTime = progress.lastReviewedAt
      ? Date.parse(progress.lastReviewedAt)
      : 0;
    if (
      progress.reviews > existing.reviews ||
      (progress.reviews === existing.reviews && incomingTime > existingTime)
    ) {
      merged.reviewProgress[id] = { ...progress };
    }
  }

  // Merge optional streak metadata cleanly.
  if (current.streak && incoming.streak) {
    const useIncoming =
      (incoming.streak.lastActiveDate || "") >
      (current.streak.lastActiveDate || "");
    merged.streak = {
      current: useIncoming ? incoming.streak.current : current.streak.current,
      longest: Math.max(current.streak.longest, incoming.streak.longest),
      ...(useIncoming
        ? incoming.streak.lastActiveDate
          ? { lastActiveDate: incoming.streak.lastActiveDate }
          : {}
        : current.streak.lastActiveDate
          ? { lastActiveDate: current.streak.lastActiveDate }
          : {}),
    };
  } else if (incoming.streak) {
    merged.streak = { ...incoming.streak };
  } else if (current.streak) {
    merged.streak = { ...current.streak };
  }

  return merged;
}

export function importLearnerStoreJson(
  rawJson: string,
  mode: ImportMode = "merge"
): ImportResult {
  if (rawJson.length > 5 * 1024 * 1024) {
    return { ok: false, error: "File is too large (max 5 MB)." };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: "File is not valid JSON." };
  }

  const validated = validateLearnerStorePayload(parsed);
  if (!validated.ok) {
    return { ok: false, error: validated.error };
  }

  const next =
    mode === "replace"
      ? validated.data
      : mergeLearnerStores(readLearnerStore(), validated.data);

  writeLearnerStore(next);

  return {
    ok: true,
    summary: {
      savedCount: Object.keys(next.savedWords).length,
      recentCount: next.recentLookups.length,
      reviewCount: Object.keys(next.reviewProgress).length,
      mode,
    },
  };
}
