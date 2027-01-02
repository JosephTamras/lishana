const POS_LABELS: Record<string, string> = {
  noun: "Noun",
  verb: "Verb",
  adj: "Adjective",
  name: "Proper noun",
  adv: "Adverb",
  intj: "Interjection",
  root: "Root",
  phrase: "Phrase",
  num: "Number",
  prep: "Preposition",
  pron: "Pronoun",
  particle: "Particle",
  conj: "Conjunction",
  det: "Determiner",
  suffix: "Suffix",
  prefix: "Prefix",
  article: "Article",
  character: "Character",
  proverb: "Proverb",
};

const HIDDEN_CATEGORY_PATTERNS = [
  "entries with",
  "entries referencing",
  "entries needing",
  "pages with",
  "pages using",
  "terms with",
  "terms suffixed",
  "terms prefixed",
  "terms derived",
  "terms borrowed",
  "terms inherited",
  "terms coined",
  "terms modeled",
  "terms calqued",
  "terms spelled",
  "terms transliterated",
  "terms in",
  "nouns with",
  "verbs with",
  "adjectives with",
  "adverbs with",
  "lemmas",
  "non-lemma",
  "links with",
  "language header",
  "transliterat",
  "other-gender",
  "irregular gender",
  "inflection",
  "templates",
  "red links",
  "requests for",
  "rhymes",
  "ipa pronunciation",
  "given names",
  "surnames",
  "assyrian neo-aramaic ",
  "classical syriac ",
  "aramaic ",
  "syriac ",
  "uncategorized",
  "undetermined",
  "etymology",
  "etymon",
  "cognate",
  "doublets",
  "roots",
  "agents",
  "abstract nouns",
  "diminutive",
  "verbal nouns",
  "participles",
  "pluralia tantum",
  "singularia tantum",
  "masculine",
  "feminine",
  "uncountable",
  "countable",
  "all topics",
  "basic vocabulary",
  "list of ",
];

export function formatPosLabel(pos: string): string {
  const key = pos.trim().toLowerCase();
  if (POS_LABELS[key]) {
    return POS_LABELS[key];
  }
  const cleaned = pos.replace(/[-_]+/g, " ").trim();
  if (!cleaned) {
    return pos;
  }
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

export function formatTopicLabel(value: string): string {
  const cleaned = value.replace(/[-_]+/g, " ").trim();
  if (!cleaned) {
    return value;
  }
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

export function isDisplayableCategory(name: string): boolean {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 36) {
    return false;
  }
  // Hide Wiktionary language/maintenance namespaces (e.g. "aii:Food", "en:Colors")
  if (/^[a-z]{2,3}:/i.test(trimmed)) {
    return false;
  }
  const lower = trimmed.toLowerCase();
  return !HIDDEN_CATEGORY_PATTERNS.some((pattern) => lower.includes(pattern));
}
