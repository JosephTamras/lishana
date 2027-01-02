import type { WordEntry, WordForm } from "./typesense";

export type PersonNumberKey = "1s" | "2s" | "3s" | "1p" | "2p" | "3p";
export type PossessorKey =
  | "1s"
  | "2ms"
  | "2fs"
  | "3ms"
  | "3fs"
  | "1p"
  | "2p"
  | "3p";

export interface ParadigmCell {
  form: string;
  phonetic?: string;
  roman?: string;
}

export interface ConjugationRow {
  person: PersonNumberKey;
  label: string;
  shortLabel: string;
  masculine: ParadigmCell[];
  feminine: ParadigmCell[];
}

export interface ConjugationMatrix {
  id: string;
  label: string;
  description?: string;
  rows: ConjugationRow[];
}

export interface ImperativeGrid {
  masculineSingular: ParadigmCell[];
  feminineSingular: ParadigmCell[];
  masculinePlural: ParadigmCell[];
  femininePlural: ParadigmCell[];
}

export interface VerbalNominalGroup {
  gerund: ParadigmCell[];
  verbalNoun: ParadigmCell[];
  passiveParticiple: {
    masculineSingular: ParadigmCell[];
    feminineSingular: ParadigmCell[];
    masculinePlural: ParadigmCell[];
    femininePlural: ParadigmCell[];
  };
  activeParticiple: {
    masculineSingular: ParadigmCell[];
    feminineSingular: ParadigmCell[];
    masculinePlural: ParadigmCell[];
    femininePlural: ParadigmCell[];
  };
  instanceNoun: {
    singular: ParadigmCell[];
    plural: ParadigmCell[];
  };
}

export interface VerbParadigm {
  kind: "verb";
  stemLabel?: string;
  matrices: ConjugationMatrix[];
  imperative?: ImperativeGrid;
  participles?: VerbalNominalGroup;
}

export interface NounCoreGroup {
  singular: ParadigmCell[];
  plural: ParadigmCell[];
  feminine: ParadigmCell[];
  masculine: ParadigmCell[];
}

export interface NounStatesGroup {
  singular: {
    emphatic: ParadigmCell[];
    construct: ParadigmCell[];
    absolute: ParadigmCell[];
  };
  plural: {
    emphatic: ParadigmCell[];
    construct: ParadigmCell[];
    absolute: ParadigmCell[];
  };
}

export interface PossessedRow {
  key: PossessorKey;
  label: string;
  hint: string;
  singularNoun: ParadigmCell[];
  pluralNoun: ParadigmCell[];
}

export interface NounParadigm {
  kind: "noun";
  core: NounCoreGroup;
  states?: NounStatesGroup;
  possessed: PossessedRow[];
}

export interface AdjectiveStrip {
  kind: "adjective";
  masculine: ParadigmCell[];
  feminine: ParadigmCell[];
  plural: ParadigmCell[];
}

export interface FallbackForm {
  form: string;
  phonetic?: string;
  roman?: string;
  labels: string[];
}

export interface ParsedParadigms {
  verb?: VerbParadigm;
  extraVerbs: VerbParadigm[];
  noun?: NounParadigm;
  adjective?: AdjectiveStrip;
  fallback: FallbackForm[];
  hasStructured: boolean;
}

export type ParadigmWordInput = Pick<
  WordEntry,
  | "pos"
  | "word"
  | "canonical_form"
  | "canonical_phonetic"
  | "canonical_latin"
  | "forms"
>;

const SYRIAC_RANGE_RE = /[\u0700-\u074F]/;
const SYAME_RE = /\u0308/;

const META_TAGS = new Set([
  "table-tags",
  "inflection-template",
  "canonical",
  "romanization",
]);

const FORBIDDEN_SUBSTRINGS = [
  "no-table-tags",
  "aii-conj",
  "aii-infl-noun",
  "aii-infl-prep",
  "error-unrecognized-form",
  "l-self",
];

const PERSON_ROWS: ReadonlyArray<{
  key: PersonNumberKey;
  label: string;
  shortLabel: string;
}> = [
  { key: "1s", label: "1st sg", shortLabel: "1s" },
  { key: "2s", label: "2nd sg", shortLabel: "2s" },
  { key: "3s", label: "3rd sg", shortLabel: "3s" },
  { key: "1p", label: "1st pl", shortLabel: "1p" },
  { key: "2p", label: "2nd pl", shortLabel: "2p" },
  { key: "3p", label: "3rd pl", shortLabel: "3p" },
];

const POSSESSOR_ROWS: ReadonlyArray<{
  key: PossessorKey;
  label: string;
  hint: string;
}> = [
  { key: "1s", label: "1st sg", hint: "my" },
  { key: "2ms", label: "2nd m.sg", hint: "your (m.)" },
  { key: "2fs", label: "2nd f.sg", hint: "your (f.)" },
  { key: "3ms", label: "3rd m.sg", hint: "his" },
  { key: "3fs", label: "3rd f.sg", hint: "her" },
  { key: "1p", label: "1st pl", hint: "our" },
  { key: "2p", label: "2nd pl", hint: "your (pl.)" },
  { key: "3p", label: "3rd pl", hint: "their" },
];

const READABLE_TAG_MAP: Record<string, string> = {
  "first-person": "1st person",
  "second-person": "2nd person",
  "third-person": "3rd person",
  masculine: "m.",
  feminine: "f.",
  singular: "sg.",
  plural: "pl.",
  alternative: "Alternative",
  stem: "Stem",
  emphatic: "Emphatic",
  construct: "Construct",
  absolute: "Absolute",
  "possessed-form": "Possessed",
  past: "Past",
  present: "Present",
  future: "Future",
  imperative: "Imperative",
  gerund: "Gerund",
  "noun-from-verb": "Verbal noun",
  participle: "Participle",
  passive: "Passive",
  active: "Active",
  dialectal: "Dialectal",
  colloquial: "Colloquial",
  formal: "Formal",
  literary: "Literary",
  rare: "Rare",
  archaic: "Archaic",
  obsolete: "Obsolete",
};

function isForbiddenToken(value: string): boolean {
  const lower = value.toLowerCase();
  return FORBIDDEN_SUBSTRINGS.some((token) => lower.includes(token));
}

function hasSyame(text: string): boolean {
  return SYAME_RE.test(text.normalize("NFD"));
}

function isPureLatinDuplicate(
  form: WordForm,
  word: ParadigmWordInput
): boolean {
  if (SYRIAC_RANGE_RE.test(form.form)) {
    return false;
  }
  const tags = form.tags ?? [];
  if (tags.length > 0 && !tags.includes("romanization")) {
    return false;
  }
  const normalized = form.form.trim().toLowerCase();
  const candidates = [
    word.canonical_latin,
    word.canonical_phonetic,
  ]
    .filter((v): v is string => Boolean(v))
    .map((v) => v.trim().toLowerCase());
  // Untagged non-Syriac entries right after canonical are Wiktionary romanizations
  return tags.length === 0 || candidates.includes(normalized);
}

function toCell(form: WordForm): ParadigmCell {
  const cell: ParadigmCell = { form: form.form };
  if (form.phonetic && form.phonetic.trim()) {
    cell.phonetic = form.phonetic.trim();
  }
  if (form.roman && form.roman.trim()) {
    cell.roman = form.roman.trim();
  }
  return cell;
}

function pushUniqueCell(target: ParadigmCell[], cell: ParadigmCell): void {
  const exists = target.some(
    (item) =>
      item.form === cell.form &&
      (item.roman ?? "") === (cell.roman ?? "")
  );
  if (!exists) {
    target.push(cell);
  }
}

function createEmptyRows(): ConjugationRow[] {
  return PERSON_ROWS.map((meta) => ({
    person: meta.key,
    label: meta.label,
    shortLabel: meta.shortLabel,
    masculine: [],
    feminine: [],
  }));
}

function getPersonNumber(tags: Set<string>): PersonNumberKey | null {
  const number = tags.has("plural")
    ? "p"
    : tags.has("singular")
      ? "s"
      : null;
  if (!number) {
    return null;
  }
  if (tags.has("first-person")) return `1${number}` as PersonNumberKey;
  if (tags.has("second-person")) return `2${number}` as PersonNumberKey;
  if (tags.has("third-person")) return `3${number}` as PersonNumberKey;
  return null;
}

function getPossessorKey(tags: Set<string>): PossessorKey | null {
  if (tags.has("first-person")) {
    return tags.has("plural") ? "1p" : "1s";
  }
  if (tags.has("second-person")) {
    if (tags.has("plural")) return "2p";
    if (tags.has("feminine")) return "2fs";
    return "2ms";
  }
  if (tags.has("third-person")) {
    if (tags.has("plural")) return "3p";
    if (tags.has("feminine")) return "3fs";
    return "3ms";
  }
  return null;
}

function formatFallbackLabels(tags: string[]): string[] {
  const labels: string[] = [];
  const seen = new Set<string>();
  for (const raw of tags) {
    if (META_TAGS.has(raw) || isForbiddenToken(raw)) {
      continue;
    }
    const mapped =
      READABLE_TAG_MAP[raw] ??
      raw.replace(/[-_]+/g, " ").replace(/^\w/, (ch) => ch.toUpperCase());
    if (mapped && !seen.has(mapped) && !isForbiddenToken(mapped)) {
      seen.add(mapped);
      labels.push(mapped);
    }
  }
  return labels;
}

function pushFallback(target: FallbackForm[], form: WordForm): void {
  if (!form.form || isForbiddenToken(form.form)) {
    return;
  }
  const labels = formatFallbackLabels(form.tags ?? []);
  const sig = `${form.form}||${labels.join("|")}`;
  const exists = target.some(
    (item) => `${item.form}||${item.labels.join("|")}` === sig
  );
  if (!exists) {
    const entry: FallbackForm = { form: form.form, labels };
    if (form.phonetic && form.phonetic.trim()) {
      entry.phonetic = form.phonetic.trim();
    }
    if (form.roman && form.roman.trim()) {
      entry.roman = form.roman.trim();
    }
    target.push(entry);
  }
}

interface TemplateBlock {
  template: string;
  forms: WordForm[];
}

function segmentForms(
  forms: WordForm[],
  word: ParadigmWordInput
): { headerForms: WordForm[]; blocks: TemplateBlock[] } {
  const headerForms: WordForm[] = [];
  const blocks: TemplateBlock[] = [];
  let currentBlock: TemplateBlock | null = null;

  for (const fm of forms) {
    if (!fm || !fm.form) {
      continue;
    }
    const tags = fm.tags ?? [];
    if (tags.includes("table-tags")) {
      continue;
    }
    if (tags.includes("inflection-template")) {
      currentBlock = { template: fm.form.trim(), forms: [] };
      blocks.push(currentBlock);
      continue;
    }
    if (tags.includes("canonical") || tags.includes("romanization")) {
      continue;
    }
    if (isPureLatinDuplicate(fm, word)) {
      continue;
    }
    if (isForbiddenToken(fm.form)) {
      continue;
    }
    if (currentBlock) {
      currentBlock.forms.push(fm);
    } else {
      headerForms.push(fm);
    }
  }

  return { headerForms, blocks };
}

function rowsHaveAnyCell(rows: ConjugationRow[]): boolean {
  return rows.some(
    (row) => row.masculine.length > 0 || row.feminine.length > 0
  );
}

function addConjugatedForm(
  rows: ConjugationRow[],
  person: PersonNumberKey,
  tags: Set<string>,
  cell: ParadigmCell
): void {
  const row = rows.find((r) => r.person === person);
  if (!row) return;
  if (tags.has("feminine")) {
    pushUniqueCell(row.feminine, cell);
  }
  if (tags.has("masculine") || !tags.has("feminine")) {
    pushUniqueCell(row.masculine, cell);
  }
}

function parseVerbBlock(
  forms: WordForm[],
  fallback: FallbackForm[]
): VerbParadigm | null {
  const gerund: ParadigmCell[] = [];
  const verbalNoun: ParadigmCell[] = [];
  const passiveParticiple = {
    masculineSingular: [] as ParadigmCell[],
    feminineSingular: [] as ParadigmCell[],
    masculinePlural: [] as ParadigmCell[],
    femininePlural: [] as ParadigmCell[],
  };
  const activeParticiple = {
    masculineSingular: [] as ParadigmCell[],
    feminineSingular: [] as ParadigmCell[],
    masculinePlural: [] as ParadigmCell[],
    femininePlural: [] as ParadigmCell[],
  };
  const instanceNoun = {
    singular: [] as ParadigmCell[],
    plural: [] as ParadigmCell[],
  };
  const imperative: ImperativeGrid = {
    masculineSingular: [],
    feminineSingular: [],
    masculinePlural: [],
    femininePlural: [],
  };

  const pastRows = createEmptyRows();
  const presentRows = createEmptyRows();
  const futureRows = createEmptyRows();
  const unrecognizedChunks: ConjugationRow[][] = [];
  let activeChunk: ConjugationRow[] | null = null;
  let activeChunkSlots = new Set<string>();

  for (const fm of forms) {
    const tagSet = new Set(fm.tags ?? []);
    const cell = toCell(fm);

    if (tagSet.has("alternative")) {
      pushFallback(fallback, fm);
      activeChunk = null;
      continue;
    }

    if (tagSet.has("gerund")) {
      pushUniqueCell(gerund, cell);
      activeChunk = null;
      continue;
    }

    if (tagSet.has("noun-from-verb")) {
      pushUniqueCell(verbalNoun, cell);
      activeChunk = null;
      continue;
    }

    if (tagSet.has("participle") && tagSet.has("passive")) {
      if (tagSet.has("feminine")) {
        pushUniqueCell(
          tagSet.has("plural")
            ? passiveParticiple.femininePlural
            : passiveParticiple.feminineSingular,
          cell
        );
      } else {
        pushUniqueCell(
          tagSet.has("plural")
            ? passiveParticiple.masculinePlural
            : passiveParticiple.masculineSingular,
          cell
        );
      }
      activeChunk = null;
      continue;
    }

    if (tagSet.has("imperative")) {
      if (tagSet.has("feminine")) {
        pushUniqueCell(
          tagSet.has("plural")
            ? imperative.femininePlural
            : imperative.feminineSingular,
          cell
        );
      } else {
        pushUniqueCell(
          tagSet.has("plural")
            ? imperative.masculinePlural
            : imperative.masculineSingular,
          cell
        );
      }
      activeChunk = null;
      continue;
    }

    const person = getPersonNumber(tagSet);
    const hasGender = tagSet.has("masculine") || tagSet.has("feminine");

    if (tagSet.has("past") && person) {
      addConjugatedForm(pastRows, person, tagSet, cell);
      activeChunk = null;
      continue;
    }

    if (tagSet.has("present") && person) {
      addConjugatedForm(presentRows, person, tagSet, cell);
      activeChunk = null;
      continue;
    }

    if (tagSet.has("future") && person) {
      addConjugatedForm(futureRows, person, tagSet, cell);
      activeChunk = null;
      continue;
    }

    if (tagSet.has("error-unrecognized-form")) {
      if (person && hasGender) {
        // Group consecutive 12-row positional blocks (m 1s..3p, f 1s..3p).
        // Start a new chunk whenever a (gender, person) slot repeats.
        const slotKey = `${tagSet.has("feminine") ? "f" : "m"}-${person}`;
        if (!activeChunk || activeChunkSlots.has(slotKey)) {
          activeChunk = createEmptyRows();
          activeChunkSlots = new Set<string>();
          unrecognizedChunks.push(activeChunk);
        }
        activeChunkSlots.add(slotKey);
        addConjugatedForm(activeChunk, person, tagSet, cell);
        continue;
      }

      if (!person && hasGender) {
        // 4-row active / agent noun block (e.g. ܐܵܟ݂ܘܿܠܵܐ "eater")
        if (tagSet.has("feminine")) {
          pushUniqueCell(
            tagSet.has("plural")
              ? activeParticiple.femininePlural
              : activeParticiple.feminineSingular,
            cell
          );
        } else {
          pushUniqueCell(
            tagSet.has("plural")
              ? activeParticiple.masculinePlural
              : activeParticiple.masculineSingular,
            cell
          );
        }
        activeChunk = null;
        continue;
      }

      if (!person && !hasGender && (tagSet.has("singular") || tagSet.has("plural"))) {
        // 2-row instance noun / nomen vicis block (e.g. ܐ݇ܟ݂ܵܠܬܵܐ)
        pushUniqueCell(
          tagSet.has("plural") ? instanceNoun.plural : instanceNoun.singular,
          cell
        );
        activeChunk = null;
        continue;
      }
    }

    activeChunk = null;
    pushFallback(fallback, fm);
  }

  const matrices: ConjugationMatrix[] = [];
  const hasExplicitPresent = rowsHaveAnyCell(presentRows);
  const hasExplicitFuture = rowsHaveAnyCell(futureRows);
  const hasPast = rowsHaveAnyCell(pastRows);

  // Order matrices for learners: Present/Non-past first, then Past, Resultative, etc.
  if (hasExplicitPresent) {
    matrices.push({
      id: "present",
      label: "Present",
      description: "Present copula",
      rows: presentRows,
    });
  }

  if (hasExplicitPresent || hasExplicitFuture) {
    // Copula-extended verbs (e.g., ܗܵܘܹܐ): explicit present & future + enclitic copula
    if (hasExplicitFuture) {
      matrices.push({
        id: "future",
        label: "Future / Non-past",
        description: "Subjunctive / future (qaṭel stem)",
        rows: futureRows,
      });
    }
    unrecognizedChunks.forEach((chunk, index) => {
      if (!rowsHaveAnyCell(chunk)) return;
      matrices.push({
        id: index === 0 ? "enclitic-present" : `stem-${index + 1}`,
        label: index === 0 ? "Enclitic present" : `Additional stem ${index + 1}`,
        description: index === 0 ? "Unstressed enclitic copula forms" : undefined,
        rows: chunk,
      });
    });
    if (hasPast) {
      matrices.push({
        id: "past",
        label: "Past (Preterite)",
        description: "Past tense (qṭil + l- suffix)",
        rows: pastRows,
      });
    }
  } else {
    // Standard aii-conj (1,150+ verbs, e.g., ܐܵܟ݂ܹܠ, ܫܵܡܹܥ, ܥܵܒ݂ܹܕ݂):
    // Positional error-unrecognized-form chunk 0 = Non-past (qaṭel stem)
    // Positional error-unrecognized-form chunk 1 = Resultative (qṭil stem)
    const nonPastChunk = unrecognizedChunks[0];
    if (nonPastChunk && rowsHaveAnyCell(nonPastChunk)) {
      matrices.push({
        id: "non-past",
        label: "Present / Non-past",
        description: "Present / subjunctive (qaṭel stem)",
        rows: nonPastChunk,
      });
    }
    if (hasPast) {
      matrices.push({
        id: "past",
        label: "Past (Preterite)",
        description: "Past tense (qṭil + l- suffix)",
        rows: pastRows,
      });
    }
    const resultativeChunk = unrecognizedChunks[1];
    if (resultativeChunk && rowsHaveAnyCell(resultativeChunk)) {
      matrices.push({
        id: "resultative",
        label: "Resultative",
        description: "Resultative participle (qṭil stem)",
        rows: resultativeChunk,
      });
    }
    unrecognizedChunks.slice(2).forEach((chunk, index) => {
      if (!rowsHaveAnyCell(chunk)) return;
      matrices.push({
        id: `additional-${index + 1}`,
        label: `Additional stem ${index + 1}`,
        rows: chunk,
      });
    });
  }

  const hasImperative =
    imperative.masculineSingular.length > 0 ||
    imperative.feminineSingular.length > 0 ||
    imperative.masculinePlural.length > 0 ||
    imperative.femininePlural.length > 0;

  const hasParticiples =
    gerund.length > 0 ||
    verbalNoun.length > 0 ||
    passiveParticiple.masculineSingular.length > 0 ||
    passiveParticiple.feminineSingular.length > 0 ||
    passiveParticiple.masculinePlural.length > 0 ||
    passiveParticiple.femininePlural.length > 0 ||
    activeParticiple.masculineSingular.length > 0 ||
    activeParticiple.feminineSingular.length > 0 ||
    activeParticiple.masculinePlural.length > 0 ||
    activeParticiple.femininePlural.length > 0 ||
    instanceNoun.singular.length > 0 ||
    instanceNoun.plural.length > 0;

  if (matrices.length === 0 && !hasImperative && !hasParticiples) {
    return null;
  }

  return {
    kind: "verb",
    matrices,
    ...(hasImperative ? { imperative } : {}),
    ...(hasParticiples
      ? {
          participles: {
            gerund,
            verbalNoun,
            passiveParticiple,
            activeParticiple,
            instanceNoun,
          },
        }
      : {}),
  };
}

function isNounBlock(block: TemplateBlock): boolean {
  if (block.template.startsWith("aii-infl-noun")) {
    return true;
  }
  return block.forms.some((fm) => {
    const tags = fm.tags ?? [];
    return (
      tags.includes("possessed-form") ||
      tags.includes("emphatic") ||
      tags.includes("construct") ||
      tags.includes("absolute")
    );
  });
}

function isVerbBlock(block: TemplateBlock): boolean {
  if (block.template.startsWith("aii-conj")) {
    return true;
  }
  return block.forms.some((fm) => {
    const tags = fm.tags ?? [];
    return (
      tags.includes("gerund") ||
      tags.includes("noun-from-verb") ||
      tags.includes("imperative") ||
      tags.includes("past")
    );
  });
}

function parseNounParadigm(
  headerForms: WordForm[],
  nounForms: WordForm[],
  word: ParadigmWordInput,
  fallback: FallbackForm[]
): NounParadigm | null {
  const core: NounCoreGroup = {
    singular: [],
    plural: [],
    feminine: [],
    masculine: [],
  };
  const states: NounStatesGroup = {
    singular: { emphatic: [], construct: [], absolute: [] },
    plural: { emphatic: [], construct: [], absolute: [] },
  };
  const possessedMap = new Map<PossessorKey, PossessedRow>(
    POSSESSOR_ROWS.map((meta) => [
      meta.key,
      {
        key: meta.key,
        label: meta.label,
        hint: meta.hint,
        singularNoun: [],
        pluralNoun: [],
      },
    ])
  );

  // Extract core header forms (plural, feminine, masculine, singular)
  for (const fm of headerForms) {
    const tagSet = new Set(fm.tags ?? []);
    const cell = toCell(fm);
    if (tagSet.has("alternative")) {
      pushFallback(fallback, fm);
      continue;
    }
    if (
      tagSet.has("plural") &&
      !tagSet.has("possessed-form") &&
      !tagSet.has("error-unrecognized-form")
    ) {
      pushUniqueCell(core.plural, cell);
    } else if (
      tagSet.has("feminine") &&
      !tagSet.has("possessed-form") &&
      !tagSet.has("error-unrecognized-form")
    ) {
      pushUniqueCell(core.feminine, cell);
    } else if (
      tagSet.has("masculine") &&
      !tagSet.has("possessed-form") &&
      !tagSet.has("error-unrecognized-form")
    ) {
      pushUniqueCell(core.masculine, cell);
    } else if (
      tagSet.has("singular") &&
      !tagSet.has("possessed-form") &&
      !tagSet.has("error-unrecognized-form")
    ) {
      pushUniqueCell(core.singular, cell);
    } else {
      pushFallback(fallback, fm);
    }
  }

  // Track singular vs plural noun block using the most recent state row
  // (handles plural-only nouns like ܢܸܫܹ̈ܐ as well as standard sg+pl tables).
  let currentNounNumber: "singular" | "plural" | null = null;

  for (const fm of nounForms) {
    const tagSet = new Set(fm.tags ?? []);
    const cell = toCell(fm);

    if (tagSet.has("alternative")) {
      pushFallback(fallback, fm);
      continue;
    }

    const isState =
      tagSet.has("emphatic") ||
      tagSet.has("construct") ||
      tagSet.has("absolute");

    if (isState) {
      const num: "singular" | "plural" = tagSet.has("plural")
        ? "plural"
        : "singular";
      currentNounNumber = num;
      if (tagSet.has("emphatic")) {
        pushUniqueCell(states[num].emphatic, cell);
      } else if (tagSet.has("construct")) {
        pushUniqueCell(states[num].construct, cell);
      } else if (tagSet.has("absolute")) {
        pushUniqueCell(states[num].absolute, cell);
      }
      continue;
    }

    if (tagSet.has("possessed-form")) {
      const key = getPossessorKey(tagSet);
      if (!key) {
        pushFallback(fallback, fm);
        continue;
      }
      const row = possessedMap.get(key)!;
      if (currentNounNumber === "plural") {
        pushUniqueCell(row.pluralNoun, cell);
      } else if (currentNounNumber === "singular") {
        pushUniqueCell(row.singularNoun, cell);
      } else if (hasSyame(fm.form) || row.singularNoun.length > 0) {
        pushUniqueCell(row.pluralNoun, cell);
      } else {
        pushUniqueCell(row.singularNoun, cell);
      }
      continue;
    }

    pushFallback(fallback, fm);
  }

  const hasStates =
    states.singular.emphatic.length > 0 ||
    states.singular.construct.length > 0 ||
    states.singular.absolute.length > 0 ||
    states.plural.emphatic.length > 0 ||
    states.plural.construct.length > 0 ||
    states.plural.absolute.length > 0;

  const possessed = POSSESSOR_ROWS.map((meta) => possessedMap.get(meta.key)!);
  const hasPossessed = possessed.some(
    (row) => row.singularNoun.length > 0 || row.pluralNoun.length > 0
  );

  // Add canonical singular form to core only when there's a noun table or plural/fem forms
  // so learners can read Singular alongside Plural / Feminine.
  const hasCore =
    core.singular.length > 0 ||
    core.plural.length > 0 ||
    core.feminine.length > 0 ||
    core.masculine.length > 0;

  if (!hasCore && !hasStates && !hasPossessed) {
    return null;
  }

  // Fill core.singular from canonical when we have other core forms or a plural/possessed block
  // and canonical isn't purely a plural-only noun.
  const canonicalIsPluralOnly = (word.forms ?? []).some(
    (fm) =>
      fm.tags?.includes("canonical") &&
      fm.tags?.includes("plural") &&
      !fm.tags?.includes("singular")
  );
  if (
    core.singular.length === 0 &&
    !canonicalIsPluralOnly &&
    word.canonical_form &&
    (hasCore || hasStates || hasPossessed)
  ) {
    core.singular.push({
      form: word.canonical_form,
      phonetic: word.canonical_phonetic,
      roman: word.canonical_latin,
    });
  }

  return {
    kind: "noun",
    core,
    ...(hasStates ? { states } : {}),
    possessed: hasPossessed ? possessed : [],
  };
}

function parseAdjectiveStrip(
  forms: WordForm[],
  headerForms: WordForm[],
  word: ParadigmWordInput,
  fallback: FallbackForm[]
): AdjectiveStrip | null {
  const masculine: ParadigmCell[] = [];
  const feminine: ParadigmCell[] = [];
  const plural: ParadigmCell[] = [];

  const canonicalRows = forms.filter((fm) => fm.tags?.includes("canonical"));
  const canonicalIsFeminine =
    canonicalRows.length > 0 &&
    canonicalRows.every((fm) => fm.tags?.includes("feminine"));

  if (canonicalIsFeminine) {
    for (const fm of canonicalRows) {
      pushUniqueCell(feminine, {
        form: fm.form,
        phonetic: fm.phonetic ?? word.canonical_phonetic,
        roman: fm.roman ?? word.canonical_latin,
      });
    }
  } else if (word.canonical_form) {
    pushUniqueCell(masculine, {
      form: word.canonical_form,
      phonetic: word.canonical_phonetic,
      roman: word.canonical_latin,
    });
  }

  for (const fm of headerForms) {
    const tagSet = new Set(fm.tags ?? []);
    const cell = toCell(fm);
    if (tagSet.has("alternative")) {
      pushFallback(fallback, fm);
      continue;
    }
    if (tagSet.has("plural")) {
      pushUniqueCell(plural, cell);
    } else if (tagSet.has("feminine")) {
      pushUniqueCell(feminine, cell);
    } else if (tagSet.has("masculine")) {
      pushUniqueCell(masculine, cell);
    } else {
      pushFallback(fallback, fm);
    }
  }

  if (masculine.length === 0 && feminine.length === 0 && plural.length === 0) {
    return null;
  }

  // Only show the 3-cell strip if at least feminine or plural exists
  if (feminine.length === 0 && plural.length === 0) {
    return null;
  }

  return {
    kind: "adjective",
    masculine,
    feminine,
    plural,
  };
}

/**
 * Parse raw Kaikki/Typesense `forms` into structured verb conjugation matrices,
 * noun state/possessed tables, adjective strips, and a clean deduplicated fallback list.
 *
 * Strictly strips `table-tags`, `inflection-template`, `canonical`, duplicate
 * `romanization` rows, and raw `error-unrecognized-form` labels.
 */
export function parseParadigms(word: ParadigmWordInput): ParsedParadigms {
  const forms = word.forms ?? [];
  if (forms.length === 0) {
    return { extraVerbs: [], fallback: [], hasStructured: false };
  }

  const { headerForms, blocks } = segmentForms(forms, word);
  const fallback: FallbackForm[] = [];

  const verbParadigms: VerbParadigm[] = [];
  const nounBlockForms: WordForm[] = [];

  for (const block of blocks) {
    if (isVerbBlock(block)) {
      const parsed = parseVerbBlock(block.forms, fallback);
      if (parsed) {
        verbParadigms.push(parsed);
      }
    } else if (isNounBlock(block)) {
      nounBlockForms.push(...block.forms);
    } else {
      for (const fm of block.forms) {
        pushFallback(fallback, fm);
      }
    }
  }

  let verb: VerbParadigm | undefined;
  let extraVerbs: VerbParadigm[] = [];
  if (verbParadigms.length > 0) {
    if (verbParadigms.length > 1) {
      verbParadigms.forEach((vp, idx) => {
        vp.stemLabel = `Part ${idx + 1}`;
      });
    }
    verb = verbParadigms[0];
    extraVerbs = verbParadigms.slice(1);
  }

  let noun: NounParadigm | undefined;
  let adjective: AdjectiveStrip | undefined;

  if (word.pos === "adj" && nounBlockForms.length === 0 && !verb) {
    adjective =
      parseAdjectiveStrip(forms, headerForms, word, fallback) ?? undefined;
  } else if (word.pos === "adj" && nounBlockForms.length > 0) {
    adjective =
      parseAdjectiveStrip(forms, headerForms, word, fallback) ?? undefined;
    noun = parseNounParadigm([], nounBlockForms, word, fallback) ?? undefined;
  } else if (nounBlockForms.length > 0) {
    noun =
      parseNounParadigm(headerForms, nounBlockForms, word, fallback) ??
      undefined;
  } else if (!verb && word.pos === "noun") {
    noun = parseNounParadigm(headerForms, [], word, fallback) ?? undefined;
  } else {
    for (const fm of headerForms) {
      pushFallback(fallback, fm);
    }
  }

  const hasStructured = Boolean(verb || noun || adjective);
  return {
    ...(verb ? { verb } : {}),
    extraVerbs,
    ...(noun ? { noun } : {}),
    ...(adjective ? { adjective } : {}),
    fallback,
    hasStructured,
  };
}
