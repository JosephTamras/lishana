import TypesenseInstantSearchAdapter from "typesense-instantsearch-adapter";
import type { SearchClient } from "instantsearch.js";

export const TYPESENSE_URL = process.env.NEXT_PUBLIC_TYPESENSE_URL || "";
export const TYPESENSE_API_KEY = process.env.NEXT_PUBLIC_TYPESENSE_API_KEY || "";
export const COLLECTION_NAME =
  process.env.NEXT_PUBLIC_TYPESENSE_COLLECTION_NAME || "assyrian_dictionary";

export interface WordForm {
  form: string;
  form_unvocalized?: string;
  phonetic?: string;
  roman?: string;
  tags?: string[];
}

export interface WordExample {
  text?: string;
  roman?: string;
  translation?: string;
  english?: string;
  ref?: string;
}

export interface WordSense {
  id?: string;
  glosses: string[] | string;
  tags?: string[];
  qualifier?: string;
  examples?: WordExample[];
  synonyms?: string[];
  antonyms?: string[];
}

export interface WordSound {
  ipa?: string;
  tags?: string[];
  note?: string;
}

export interface WordEntry {
  id: string;
  pos?: string;
  word: string;
  canonical_form?: string;
  canonical_form_unvocalized?: string;
  canonical_phonetic?: string;
  canonical_latin?: string;
  senses: WordSense[];
  senses_count?: number;
  forms?: WordForm[];
  sounds?: WordSound[];
  ipa?: string[];
  dialect_tags?: string[];
  roots?: string[];
  etymology_text?: string;
  categories?: string[];
  topics?: string[];
  synonyms?: string[];
  antonyms?: string[];
}

export const SYRIAC_RANGE_RE = /[\u0700-\u074F]/;

export function isSyriacQuery(query: string): boolean {
  return SYRIAC_RANGE_RE.test(query);
}

/**
 * Shared Typesense InstantSearch adapter with query-aware ranking:
 * - Syriac queries prioritize exact & diacritic-insensitive matches across headwords and forms.
 * - English / Latin queries prioritize exact glosses & phonetic matches, with light hybrid recall.
 */
const baseAdapter = new TypesenseInstantSearchAdapter({
  server: {
    apiKey: TYPESENSE_API_KEY,
    nodes: [{ url: TYPESENSE_URL }],
  },
  additionalSearchParameters: {
    query_by:
      "primary_terms,canonical_phonetic,all_terms,senses.glosses,forms.phonetic,synonyms",
    query_by_weights: "12,11,9,5,4,3",
    prefix: "false,true,false,false,true,false",
    num_typos: "0,1,0,0,1,0",
    prioritize_exact_match: true,
    prioritize_token_position: true,
    prioritize_num_matching_fields: false,
    text_match_type: "max_weight",
    sort_by: "_text_match:desc,is_phrase:asc,senses_count:desc",
  },
});

const rawSearchClient = baseAdapter.searchClient as unknown as SearchClient;

const semanticAdapter = new TypesenseInstantSearchAdapter({
  server: {
    apiKey: TYPESENSE_API_KEY,
    nodes: [{ url: TYPESENSE_URL }],
  },
  additionalSearchParameters: {
    query_by: "glosses_embedding",
  },
});

const semanticSearchClient = semanticAdapter.searchClient as unknown as SearchClient;

const syriacAdapter = new TypesenseInstantSearchAdapter({
  server: {
    apiKey: TYPESENSE_API_KEY,
    nodes: [{ url: TYPESENSE_URL }],
  },
  additionalSearchParameters: {
    query_by:
      "canonical_form,canonical_form_unvocalized,word,word_unvocalized,forms.form,forms.form_unvocalized",
    query_by_weights: "10,9,8,7,4,3",
    prioritize_exact_match: true,
    prioritize_token_position: true,
    sort_by: "_text_match:desc,is_phrase:asc,senses_count:desc",
    num_typos: 1,
  },
});

const syriacSearchClient = syriacAdapter.searchClient as unknown as SearchClient;

export const searchClient: SearchClient = {
  ...rawSearchClient,
  search(requests) {
    const list = Array.isArray(requests) ? requests : [requests];
    const query = String(
      (list[0] as { params?: { query?: string } } | undefined)?.params?.query || ""
    ).trim();

    if (!query || !TYPESENSE_URL || !TYPESENSE_API_KEY) {
      return rawSearchClient.search(requests);
    }

    if (isSyriacQuery(query)) {
      return syriacSearchClient.search(requests);
    }

    // Route descriptive multi-word English queries (3+ words) directly to semantic
    // vector search so stopwords like "something" or "to" don't drown out meaning.
    if (query.split(/\s+/).length >= 3) {
      return semanticSearchClient.search(requests);
    }

    return rawSearchClient.search(requests);
  },
};

/**
 * Fetch a single dictionary entry by ID using the search endpoint so it works
 * with the frontend's search-only API key (`documents:search`).
 */
export async function fetchWordById(id: string): Promise<WordEntry | null> {
  if (!TYPESENSE_URL || !TYPESENSE_API_KEY || !id) {
    return null;
  }

  const baseUrl = TYPESENSE_URL.replace(/\/$/, "");
  const params = new URLSearchParams({
    q: "*",
    query_by: "word",
    filter_by: `id:=${id}`,
    per_page: "1",
  });

  const res = await fetch(
    `${baseUrl}/collections/${encodeURIComponent(COLLECTION_NAME)}/documents/search?${params.toString()}`,
    {
      headers: { "X-TYPESENSE-API-KEY": TYPESENSE_API_KEY },
    }
  );

  if (!res.ok) {
    return null;
  }

  const data = (await res.json()) as {
    hits?: Array<{ document: WordEntry }>;
  };

  return data.hits?.[0]?.document ?? null;
}

export function getGlossList(sense: WordSense): string[] {
  if (Array.isArray(sense.glosses)) {
    return sense.glosses;
  }
  return sense.glosses ? [sense.glosses] : [];
}
