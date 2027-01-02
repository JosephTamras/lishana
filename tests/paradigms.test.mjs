import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { parseParadigms } from "../app/lib/paradigms.ts";

const FORBIDDEN = [
  "no-table-tags",
  "table-tags",
  "inflection-template",
  "aii-conj",
  "aii-infl-noun",
  "aii-infl-prep",
  "error-unrecognized-form",
  "l-self",
];

function assertNoForbiddenStrings(value, context) {
  const serialized = JSON.stringify(value).toLowerCase();
  for (const token of FORBIDDEN) {
    assert.ok(
      !serialized.includes(token),
      `${context}: leaked forbidden token "${token}"`
    );
  }
}

const AKHEL_VERB = {
  word: "ܐܟܠ",
  pos: "verb",
  canonical_form: "ܐܵܟ݂ܹܠ",
  canonical_phonetic: "akhel",
  canonical_latin: "āḵēl",
  forms: [
    { form: "ܐܵܟ݂ܹܠ", tags: ["canonical"] },
    { form: "āḵēl", tags: ["romanization"] },
    { form: "no-table-tags", tags: ["table-tags"] },
    { form: "aii-conj", tags: ["inflection-template"] },
    { form: "ܒܹܐ݇ܟ݂ܵܠܵܐ", phonetic: "bekhala", roman: "bēḵālā", tags: ["gerund"] },
    { form: "ܐ݇ܟ݂ܵܠܵܐ", phonetic: "khala", roman: "ḵālā", tags: ["noun-from-verb"] },
    { form: "ܐ݇ܟ݂ܝܼܠܵܐ", phonetic: "khila", roman: "ḵīlā", tags: ["masculine", "participle", "passive", "singular"] },
    { form: "ܐ݇ܟ݂ܝܼܠܹ̈ܐ", phonetic: "khile", roman: "ḵīlē", tags: ["masculine", "participle", "passive", "plural"] },
    { form: "ܐ݇ܟ݂ܝܼܠܬܵܐ", phonetic: "khilta", roman: "ḵīltā", tags: ["feminine", "participle", "passive", "singular"] },
    { form: "ܐ݇ܟ݂ܝܼܠܹ̈ܐ", phonetic: "khile", roman: "ḵīlē", tags: ["feminine", "participle", "passive", "plural"] },
    { form: "ܐܵܟ݂ܘܿܠܵܐ", phonetic: "akhola", roman: "āḵōlā", tags: ["error-unrecognized-form", "masculine", "singular"] },
    { form: "ܐܵܟ݂ܘܿܠܹ̈ܐ", phonetic: "akhole", roman: "āḵōlē", tags: ["error-unrecognized-form", "masculine", "plural"] },
    { form: "ܐܵܟ݂ܘܿܠܬܵܐ", phonetic: "akholta", roman: "āḵōltā", tags: ["error-unrecognized-form", "feminine", "singular"] },
    { form: "ܐܵܟ݂ܘܿܠܝ̈ܵܬ݂ܵܐ", phonetic: "akholyatha", roman: "āḵōlyāṯā", tags: ["error-unrecognized-form", "feminine", "plural"] },
    { form: "ܐ݇ܟ݂ܵܠܬܵܐ", phonetic: "khalta", roman: "ḵāltā", tags: ["error-unrecognized-form", "singular"] },
    { form: "ܐ݇ܟ݂ܵܠܝ̈ܵܬ݂ܵܐ", phonetic: "khalyatha", roman: "ḵālyāṯā", tags: ["error-unrecognized-form", "plural"] },
    { form: "ܐ݇ܟ݂ܝܼܠ ܠܝܼ", roman: "ḵīl lī", tags: ["first-person", "masculine", "past", "singular"] },
    { form: "ܐ݇ܟ݂ܝܼܠ ܠܘܼܟ݂", roman: "ḵīl lōḵ", tags: ["masculine", "past", "second-person", "singular"] },
    { form: "ܐ݇ܟ݂ܝܼܠ ܠܹܗ", roman: "ḵīl lēh", tags: ["masculine", "past", "singular", "third-person"] },
    { form: "ܐ݇ܟ݂ܝܼܠ ܠܲܢ", roman: "ḵīl lan", tags: ["first-person", "masculine", "past", "plural"] },
    { form: "ܐ݇ܟ݂ܝܼܠ ܠܲܘܟ݂ܘܿܢ", roman: "ḵīl lawḵōn", tags: ["masculine", "past", "plural", "second-person"] },
    { form: "ܐ݇ܟ݂ܝܼܠ ܠܗܘܿܢ", roman: "ḵīl lhōn", tags: ["masculine", "past", "plural", "third-person"] },
    { form: "ܐ݇ܟ݂ܝܼܠ ܠܝܼ", roman: "ḵīl lī", tags: ["feminine", "first-person", "past", "singular"] },
    { form: "ܐ݇ܟ݂ܝܼܠ ܠܵܟ݂ܝ", roman: "ḵīl lāḵ", tags: ["feminine", "past", "second-person", "singular"] },
    { form: "ܐ݇ܟ݂ܝܼܠ ܠܵܗ̇", roman: "ḵīl lāh", tags: ["feminine", "past", "singular", "third-person"] },
    { form: "ܐ݇ܟ݂ܝܼܠ ܠܲܢ", roman: "ḵīl lan", tags: ["feminine", "first-person", "past", "plural"] },
    { form: "ܐ݇ܟ݂ܝܼܠ ܠܲܘܟ݂ܘܿܢ", roman: "ḵīl lawḵōn", tags: ["feminine", "past", "plural", "second-person"] },
    { form: "ܐ݇ܟ݂ܝܼܠ ܠܗܘܿܢ", roman: "ḵīl lhōn", tags: ["feminine", "past", "plural", "third-person"] },
    { form: "ܐܵܟ݂ܠܹܢ", phonetic: "akhlen", roman: "āḵlēn", tags: ["error-unrecognized-form", "first-person", "masculine", "singular"] },
    { form: "ܐܵܟ݂ܠܹܬ", roman: "āḵlēt", tags: ["error-unrecognized-form", "masculine", "second-person", "singular"] },
    { form: "ܐܵܟ݂ܹܠ", roman: "āḵēl", tags: ["error-unrecognized-form", "masculine", "singular", "third-person"] },
    { form: "ܐܵܟ݂ܠܲܚ", roman: "āḵlaḥ", tags: ["error-unrecognized-form", "first-person", "masculine", "plural"] },
    { form: "ܐܵܟ݂ܠܝܼܬܘܿܢ", roman: "āḵlītōn", tags: ["error-unrecognized-form", "masculine", "plural", "second-person"] },
    { form: "ܐܵܟ݂ܠܝܼ", roman: "āḵlī", tags: ["error-unrecognized-form", "masculine", "plural", "third-person"] },
    { form: "ܐܵܟ݂ܠܵܢ", roman: "āḵlān", tags: ["error-unrecognized-form", "feminine", "first-person", "singular"] },
    { form: "ܐܵܟ݂ܠܵܬܝ", roman: "āḵlāt", tags: ["error-unrecognized-form", "feminine", "second-person", "singular"] },
    { form: "ܐܵܟ݂ܠܵܐ", roman: "āḵlā", tags: ["error-unrecognized-form", "feminine", "singular", "third-person"] },
    { form: "ܐܵܟ݂ܠܲܚ", roman: "āḵlaḥ", tags: ["error-unrecognized-form", "feminine", "first-person", "plural"] },
    { form: "ܐܵܟ݂ܠܝܼܬܘܿܢ", roman: "āḵlītōn", tags: ["error-unrecognized-form", "feminine", "plural", "second-person"] },
    { form: "ܐܵܟ݂ܠܝܼ", roman: "āḵlī", tags: ["error-unrecognized-form", "feminine", "plural", "third-person"] },
    { form: "ܐ݇ܟ݂ܝܼܠܸܢ", phonetic: "khilin", roman: "ḵīlin", tags: ["error-unrecognized-form", "first-person", "masculine", "singular"] },
    { form: "ܐ݇ܟ݂ܝܼܠܸܬ", roman: "ḵīlit", tags: ["error-unrecognized-form", "masculine", "second-person", "singular"] },
    { form: "ܐ݇ܟ݂ܝܼܠ", roman: "ḵīl", tags: ["error-unrecognized-form", "masculine", "singular", "third-person"] },
    { form: "ܐ݇ܟ݂ܝܼܠܸܚ", roman: "ḵīliḥ", tags: ["error-unrecognized-form", "first-person", "masculine", "plural"] },
    { form: "ܐ݇ܟ݂ܝܼܠܝܼܬܘܿܢ", roman: "ḵīlītōn", tags: ["error-unrecognized-form", "masculine", "plural", "second-person"] },
    { form: "ܐ݇ܟ݂ܝܼܠܝܼ", roman: "ḵīlī", tags: ["error-unrecognized-form", "masculine", "plural", "third-person"] },
    { form: "ܐ݇ܟ݂ܝܼܠܲܢ", roman: "ḵīlan", tags: ["error-unrecognized-form", "feminine", "first-person", "singular"] },
    { form: "ܐ݇ܟ݂ܝܼܠܲܬܝ", roman: "ḵīlat", tags: ["error-unrecognized-form", "feminine", "second-person", "singular"] },
    { form: "ܐ݇ܟ݂ܝܼܠܵܐ", roman: "ḵīlā", tags: ["error-unrecognized-form", "feminine", "singular", "third-person"] },
    { form: "ܐ݇ܟ݂ܝܼܠܸܚ", roman: "ḵīliḥ", tags: ["error-unrecognized-form", "feminine", "first-person", "plural"] },
    { form: "ܐ݇ܟ݂ܝܼܠܝܼܬܘܿܢ", roman: "ḵīlītōn", tags: ["error-unrecognized-form", "feminine", "plural", "second-person"] },
    { form: "ܐ݇ܟ݂ܝܼܠܝܼ", roman: "ḵīlī", tags: ["error-unrecognized-form", "feminine", "plural", "third-person"] },
    { form: "ܐ݇ܟ݂ܘܿܠ", roman: "ḵōl", tags: ["imperative", "masculine", "second-person", "singular"] },
    { form: "ܐ݇ܟ݂ܘܿܠܘܼܢ", roman: "ḵōlūn", tags: ["imperative", "masculine", "plural", "second-person"] },
    { form: "ܐ݇ܟ݂ܘܿܠܝ", roman: "ḵōl", tags: ["feminine", "imperative", "second-person", "singular"] },
    { form: "ܐ݇ܟ݂ܘܿܠܘܼܢ", roman: "ḵōlūn", tags: ["feminine", "imperative", "plural", "second-person"] },
  ],
};

const HAWE_VERB = {
  word: "ܗܘܐ",
  pos: "verb",
  canonical_form: "ܗܵܘܹܐ",
  canonical_phonetic: "hawe",
  canonical_latin: "hāwē",
  forms: [
    { form: "ܗܵܘܹܐ", tags: ["canonical"] },
    { form: "hāwē", tags: ["romanization"] },
    { form: "no-table-tags", tags: ["table-tags"] },
    { form: "aii-conj", tags: ["inflection-template"] },
    { form: "ܒܹܗ݇ܘܵܝܵܐ", roman: "bēwāyā", tags: ["gerund"] },
    { form: "ܗܘܵܝܵܐ", roman: "hwāyā", tags: ["noun-from-verb"] },
    { form: "ܗܸܘܝܵܐ", roman: "hiwyā", tags: ["masculine", "participle", "passive", "singular"] },
    { form: "ܗܸ̈ܘܝܹܐ", roman: "hiwyē", tags: ["masculine", "participle", "passive", "plural"] },
    { form: "ܗܘܝܼܬ݂ܵܐ", roman: "hwīṯā", tags: ["feminine", "participle", "passive", "singular"] },
    { form: "ܗܸ̈ܘܝܹܐ", roman: "hiwyē", tags: ["feminine", "participle", "passive", "plural"] },
    { form: "ܗܵܘܘܿܝܵܐ", roman: "hāwōyā", tags: ["error-unrecognized-form", "masculine", "singular"] },
    { form: "ܗܵܘܘܿܝܹ̈ܐ", roman: "hāwōyē", tags: ["error-unrecognized-form", "masculine", "plural"] },
    { form: "ܗܵܘܘܿܝܬܵܐ", roman: "hāwōytā", tags: ["error-unrecognized-form", "feminine", "singular"] },
    { form: "ܗܵܘ̈ܘܿܝܵܬ݂ܵܐ", roman: "hāwōyāṯā", tags: ["error-unrecognized-form", "feminine", "plural"] },
    { form: "ܗܘܵܝܬܵܐ", roman: "hwāytā", tags: ["error-unrecognized-form", "singular"] },
    { form: "ܗ̈ܘܵܝܵܬ݂ܵܐ", roman: "hwāyāṯā", tags: ["error-unrecognized-form", "plural"] },
    { form: "ܗ݇ܘܹܐ ܠܝܼ", roman: "wē lī", tags: ["first-person", "masculine", "past", "singular"] },
    { form: "ܗ݇ܘܹܐ ܠܘܼܟ݂", roman: "wē lōḵ", tags: ["masculine", "past", "second-person", "singular"] },
    { form: "ܗ݇ܘܹܐ ܠܹܗ", roman: "wē lēh", tags: ["masculine", "past", "singular", "third-person"] },
    { form: "ܗ݇ܘܹܐ ܠܲܢ", roman: "wē lan", tags: ["first-person", "masculine", "past", "plural"] },
    { form: "ܗ݇ܘܹܐ ܠܲܘܟ݂ܘܿܢ", roman: "wē lawḵōn", tags: ["masculine", "past", "plural", "second-person"] },
    { form: "ܗ݇ܘܹܐ ܠܗܘܿܢ", roman: "wē lhōn", tags: ["masculine", "past", "plural", "third-person"] },
    { form: "ܗ݇ܘܹܐ ܠܝܼ", roman: "wē lī", tags: ["feminine", "first-person", "past", "singular"] },
    { form: "ܗ݇ܘܹܐ ܠܵܟ݂ܝ", roman: "wē lāḵ", tags: ["feminine", "past", "second-person", "singular"] },
    { form: "ܗ݇ܘܹܐ ܠܵܗ̇", roman: "wē lāh", tags: ["feminine", "past", "singular", "third-person"] },
    { form: "ܗ݇ܘܹܐ ܠܲܢ", roman: "wē lan", tags: ["feminine", "first-person", "past", "plural"] },
    { form: "ܗ݇ܘܹܐ ܠܲܘܟ݂ܘܿܢ", roman: "wē lawḵōn", tags: ["feminine", "past", "plural", "second-person"] },
    { form: "ܗ݇ܘܹܐ ܠܗܘܿܢ", roman: "wē lhōn", tags: ["feminine", "past", "plural", "third-person"] },
    { form: "ܝܼܘܸܢ", roman: "īwen", tags: ["first-person", "masculine", "present", "singular"] },
    { form: "ܝܼܘܸܬ", roman: "īwet", tags: ["masculine", "present", "second-person", "singular"] },
    { form: "ܝܼܠܹܗ", roman: "īlēh", tags: ["masculine", "present", "singular", "third-person"] },
    { form: "ܝܼܘܲܚ", roman: "īwaḥ", tags: ["first-person", "masculine", "plural", "present"] },
    { form: "ܝܼܬܘܿܢ", roman: "ītōn", tags: ["masculine", "plural", "present", "second-person"] },
    { form: "ܝܼܢܵܐ", roman: "īnā", tags: ["masculine", "plural", "present", "third-person"] },
    { form: "ܝܼܘܵܢ", roman: "īwān", tags: ["feminine", "first-person", "present", "singular"] },
    { form: "ܝܼܘܵܬܝ", roman: "īwāt", tags: ["feminine", "present", "second-person", "singular"] },
    { form: "ܝܼܠܵܗ̇", roman: "īlāh", tags: ["feminine", "present", "singular", "third-person"] },
    { form: "ܝܼܘܲܚ", roman: "īwaḥ", tags: ["feminine", "first-person", "plural", "present"] },
    { form: "ܝܼܬܘܿܢ", roman: "ītōn", tags: ["feminine", "plural", "present", "second-person"] },
    { form: "ܝܼܢܵܐ", roman: "īnā", tags: ["feminine", "plural", "present", "third-person"] },
    { form: "ܝܘܸܢ", roman: "ìwen", tags: ["error-unrecognized-form", "first-person", "masculine", "singular"] },
    { form: "ܝܘܸܬ", roman: "ìwet", tags: ["error-unrecognized-form", "masculine", "second-person", "singular"] },
    { form: "ܝܠܹܗ", roman: "ìlēh", tags: ["error-unrecognized-form", "masculine", "singular", "third-person"] },
    { form: "ܝܘܲܚ", roman: "ìwaḥ", tags: ["error-unrecognized-form", "first-person", "masculine", "plural"] },
    { form: "ܝܬܘܿܢ", roman: "ìtōn", tags: ["error-unrecognized-form", "masculine", "plural", "second-person"] },
    { form: "ܝܢܵܐ", roman: "ìnā", tags: ["error-unrecognized-form", "masculine", "plural", "third-person"] },
    { form: "ܝܘܵܢ", roman: "ìwān", tags: ["error-unrecognized-form", "feminine", "first-person", "singular"] },
    { form: "ܝܘܵܬܝ", roman: "ìwāt", tags: ["error-unrecognized-form", "feminine", "second-person", "singular"] },
    { form: "ܝܠܵܗ̇", roman: "ìlāh", tags: ["error-unrecognized-form", "feminine", "singular", "third-person"] },
    { form: "ܝܘܲܚ", roman: "ìwaḥ", tags: ["error-unrecognized-form", "feminine", "first-person", "plural"] },
    { form: "ܝܬܘܿܢ", roman: "ìtōn", tags: ["error-unrecognized-form", "feminine", "plural", "second-person"] },
    { form: "ܝܢܵܐ", roman: "ìnā", tags: ["error-unrecognized-form", "feminine", "plural", "third-person"] },
    { form: "ܗܵܘܹܝܢ", roman: "hāwēn", tags: ["first-person", "future", "masculine", "singular"] },
    { form: "ܗܵܘܹܝܬ", roman: "hāwēt", tags: ["future", "masculine", "second-person", "singular"] },
    { form: "ܗܵܘܹܐ", roman: "hāwē", tags: ["future", "masculine", "singular", "third-person"] },
    { form: "ܗܵܘܲܚ", roman: "hāwaḥ", tags: ["first-person", "future", "masculine", "plural"] },
    { form: "ܗܵܘܹܝܬܘܿܢ", roman: "hāwētōn", tags: ["future", "masculine", "plural", "second-person"] },
    { form: "ܗܵܘܝܼ", roman: "hāwī", tags: ["future", "masculine", "plural", "third-person"] },
    { form: "ܗܵܘܝܵܢ", roman: "hāwyān", tags: ["feminine", "first-person", "future", "singular"] },
    { form: "ܗܵܘܝܵܬܝ", roman: "hāwyāt", tags: ["feminine", "future", "second-person", "singular"] },
    { form: "ܗܵܘܝܵܐ", roman: "hāwyā", tags: ["feminine", "future", "singular", "third-person"] },
    { form: "ܗܵܘܲܚ", roman: "hāwaḥ", tags: ["feminine", "first-person", "future", "plural"] },
    { form: "ܗܵܘܹܝܬܘܿܢ", roman: "hāwētōn", tags: ["feminine", "future", "plural", "second-person"] },
    { form: "ܗܵܘܝܼ", roman: "hāwī", tags: ["feminine", "future", "plural", "third-person"] },
    { form: "ܗ݇ܘܝܼ", roman: "wī", tags: ["imperative", "masculine", "second-person", "singular"] },
    { form: "ܗ݇ܘܹܝܡܘܼܢ", roman: "wēmūn", tags: ["imperative", "masculine", "plural", "second-person"] },
    { form: "ܗ݇ܘܹܐ", roman: "wē", tags: ["feminine", "imperative", "second-person", "singular"] },
    { form: "ܗ݇ܘܹܝܡܘܼܢ", roman: "wēmūn", tags: ["feminine", "imperative", "plural", "second-person"] },
  ],
};

const KALBA_NOUN = {
  word: "ܟܠܒܐ",
  pos: "noun",
  canonical_form: "ܟܲܠܒܵܐ",
  canonical_phonetic: "kalba",
  canonical_latin: "kalbā",
  forms: [
    { form: "ܟܲܠܒܵܐ", tags: ["canonical", "masculine"] },
    { form: "kalbā", tags: ["romanization"] },
    { form: "ܟܲܠܒ݂ܹ̈ܐ", phonetic: "kalve", roman: "kalḇē", tags: ["plural"] },
    { form: "ܟܲܠܒ݂ܵܢܹ̈ܐ", phonetic: "kalvane", roman: "kalḇānē", tags: ["plural"] },
    { form: "ܟܲܠܒܬ݂ܵܐ", phonetic: "kalbtha", roman: "kalbṯā", tags: ["feminine"] },
    { form: "no-table-tags", tags: ["table-tags"] },
    { form: "aii-infl-noun/m", tags: ["inflection-template"] },
    { form: "ܟܠܲܒ݂", roman: "klaḇ", tags: ["absolute", "singular"] },
    { form: "ܟܲܠܒܝܼ", phonetic: "kalbi", roman: "kalbī", tags: ["first-person", "possessed-form", "singular"] },
    { form: "ܟܲܠܒܲܢ", roman: "kalban", tags: ["first-person", "plural", "possessed-form"] },
    { form: "ܟܠܲܒ݂", roman: "klaḇ", tags: ["construct", "singular"] },
    { form: "ܟܲܠܒܘܼܟ݂", roman: "kalbōḵ", tags: ["masculine", "possessed-form", "second-person", "singular"] },
    { form: "ܟܲܠܒܵܟ݂ܝ", roman: "kalbāḵ", tags: ["feminine", "possessed-form", "second-person", "singular"] },
    { form: "ܟܲܠܒܲܘܟ݂ܘܿܢ", roman: "kalbawḵōn", tags: ["plural", "possessed-form", "second-person"] },
    { form: "ܟܲܠܒܵܐ", roman: "kalbā", tags: ["emphatic", "singular"] },
    { form: "ܟܲܠܒܹܗ", roman: "kalbēh", tags: ["masculine", "possessed-form", "singular", "third-person"] },
    { form: "ܟܲܠܒܵܗ̇", roman: "kalbāh", tags: ["feminine", "possessed-form", "singular", "third-person"] },
    { form: "ܟܲܠܒܗܘܿܢ", roman: "kalbhōn", tags: ["plural", "possessed-form", "third-person"] },
    { form: "ܟܲܠܒ݂ܝܼ̈ܢ", roman: "kalḇīn", tags: ["absolute", "plural"] },
    { form: "ܟܲܠܒ݂ܝܼ̈", phonetic: "kalvi", roman: "kalḇī", tags: ["first-person", "possessed-form", "singular"] },
    { form: "ܟܲܠܒ݂ܲܢ̈", roman: "kalḇan", tags: ["first-person", "plural", "possessed-form"] },
    { form: "ܟܲܠܒ݂ܲܝ̈", roman: "kalḇay", tags: ["construct", "plural"] },
    { form: "ܟܲܠܒ݂ܘܼ̈ܟ݂", roman: "kalḇōḵ", tags: ["masculine", "possessed-form", "second-person", "singular"] },
    { form: "ܟܲܠܒ݂ܵܟ݂ܝ̈", roman: "kalḇāḵ", tags: ["feminine", "possessed-form", "second-person", "singular"] },
    { form: "ܟܲܠܒ݂ܲܘ̈ܟ݂ܘܿܢ", roman: "kalḇawḵōn", tags: ["plural", "possessed-form", "second-person"] },
    { form: "ܟܲܠܒ݂ܹ̈ܐ", roman: "kalḇē", tags: ["emphatic", "plural"] },
    { form: "ܟܲܠܒ݂ܘܼ̈ܗܝ", roman: "kalḇūh", tags: ["masculine", "possessed-form", "singular", "third-person"] },
    { form: "ܟܲܠܒ݂ܘܼ̈ܗ̇", roman: "kalḇōh", tags: ["feminine", "possessed-form", "singular", "third-person"] },
    { form: "ܟܲܠܒ݂ܲܝ̈ܗܘܿܢ", roman: "kalḇayhōn", tags: ["plural", "possessed-form", "third-person"] },
  ],
};

const TAVA_ADJ = {
  word: "ܛܒܐ",
  pos: "adj",
  canonical_form: "ܛܵܒ݂ܵܐ",
  canonical_phonetic: "tava",
  canonical_latin: "ṭāḇā",
  forms: [
    { form: "ܛܵܒ݂ܵܐ", tags: ["canonical"] },
    { form: "ṭāḇā", tags: ["romanization"] },
    { form: "ܛܵܒ݂ܬܵܐ", phonetic: "tavta", roman: "ṭāḇtā", tags: ["feminine"] },
    { form: "ܛܵܒ݂ܹ̈ܐ", phonetic: "tave", roman: "ṭāḇē", tags: ["plural"] },
  ],
};

test("parses standard aii-conj verb ܐܵܟ݂ܹܠ with all grouped blocks", () => {
  const parsed = parseParadigms(AKHEL_VERB);
  assertNoForbiddenStrings(parsed, "akhel");
  assert.equal(parsed.hasStructured, true);
  assert.ok(parsed.verb);
  assert.equal(parsed.extraVerbs.length, 0);
  assert.equal(parsed.fallback.length, 0);

  const ids = parsed.verb.matrices.map((m) => m.id);
  assert.deepEqual(ids, ["non-past", "past", "resultative"]);

  const nonPast = parsed.verb.matrices[0];
  assert.equal(nonPast.label, "Present / Non-past");
  assert.equal(nonPast.rows[0].masculine[0].form, "ܐܵܟ݂ܠܹܢ");
  assert.equal(nonPast.rows[0].feminine[0].form, "ܐܵܟ݂ܠܵܢ");

  const past = parsed.verb.matrices[1];
  assert.equal(past.label, "Past (Preterite)");
  assert.equal(past.rows[0].masculine[0].form, "ܐ݇ܟ݂ܝܼܠ ܠܝܼ");

  const resultative = parsed.verb.matrices[2];
  assert.equal(resultative.label, "Resultative");
  assert.equal(resultative.rows[0].masculine[0].form, "ܐ݇ܟ݂ܝܼܠܸܢ");
  assert.equal(resultative.rows[2].feminine[0].form, "ܐ݇ܟ݂ܝܼܠܵܐ");

  assert.equal(parsed.verb.imperative?.masculineSingular[0].form, "ܐ݇ܟ݂ܘܿܠ");
  assert.equal(parsed.verb.participles?.gerund[0].form, "ܒܹܐ݇ܟ݂ܵܠܵܐ");
  assert.equal(parsed.verb.participles?.verbalNoun[0].form, "ܐ݇ܟ݂ܵܠܵܐ");
  assert.equal(
    parsed.verb.participles?.activeParticiple.masculineSingular[0].form,
    "ܐܵܟ݂ܘܿܠܵܐ"
  );
  assert.equal(
    parsed.verb.participles?.passiveParticiple.masculineSingular[0].form,
    "ܐ݇ܟ݂ܝܼܠܵܐ"
  );
  assert.equal(
    parsed.verb.participles?.instanceNoun.singular[0].form,
    "ܐ݇ܟ݂ܵܠܬܵܐ"
  );
});

test("parses copula-extended verb ܗܵܘܹܐ cleanly", () => {
  const parsed = parseParadigms(HAWE_VERB);
  assertNoForbiddenStrings(parsed, "hawe");
  assert.ok(parsed.verb);
  const labels = parsed.verb.matrices.map((m) => m.label);
  assert.deepEqual(labels, [
    "Present",
    "Future / Non-past",
    "Enclitic present",
    "Past (Preterite)",
  ]);
  assert.equal(parsed.verb.matrices[0].rows[0].masculine[0].form, "ܝܼܘܸܢ");
  assert.equal(parsed.verb.matrices[1].rows[2].masculine[0].form, "ܗܵܘܹܐ");
  assert.equal(parsed.verb.matrices[2].rows[0].masculine[0].form, "ܝܘܸܢ");
  assert.equal(parsed.verb.matrices[3].rows[0].masculine[0].form, "ܗ݇ܘܹܐ ܠܝܼ");
  assert.equal(parsed.verb.imperative?.masculineSingular[0].form, "ܗ݇ܘܝܼ");
});

test("parses noun ܟܲܠܒܵܐ distinguishing singular vs plural possessed suffixes", () => {
  const parsed = parseParadigms(KALBA_NOUN);
  assertNoForbiddenStrings(parsed, "kalba");
  assert.ok(parsed.noun);
  assert.equal(parsed.noun.core.singular[0].form, "ܟܲܠܒܵܐ");
  assert.equal(parsed.noun.core.plural.length, 2);
  assert.equal(parsed.noun.core.feminine[0].form, "ܟܲܠܒܬ݂ܵܐ");

  assert.equal(parsed.noun.states?.singular.emphatic[0].form, "ܟܲܠܒܵܐ");
  assert.equal(parsed.noun.states?.singular.construct[0].form, "ܟܠܲܒ݂");
  assert.equal(parsed.noun.states?.plural.emphatic[0].form, "ܟܲܠܒ݂ܹ̈ܐ");

  const firstSg = parsed.noun.possessed.find((r) => r.key === "1s");
  assert.equal(firstSg?.singularNoun[0].form, "ܟܲܠܒܝܼ");
  assert.equal(firstSg?.pluralNoun[0].form, "ܟܲܠܒ݂ܝܼ̈");

  const thirdPl = parsed.noun.possessed.find((r) => r.key === "3p");
  assert.equal(thirdPl?.singularNoun[0].form, "ܟܲܠܒܗܘܿܢ");
  assert.equal(thirdPl?.pluralNoun[0].form, "ܟܲܠܒ݂ܲܝ̈ܗܘܿܢ");
});

test("places plural-only noun possessed suffixes in pluralNoun column", () => {
  const nishshe = {
    word: "ܢܫܐ",
    pos: "noun",
    canonical_form: "ܢܸܫܹ̈ܐ",
    forms: [
      { form: "ܢܸܫܹ̈ܐ", tags: ["canonical", "feminine", "plural"] },
      { form: "no-table-tags", tags: ["table-tags"] },
      { form: "aii-infl-noun-unc/m-p", tags: ["inflection-template"] },
      { form: "ܢܸܫܝܼ̈ܢ", roman: "nišīn", tags: ["absolute", "plural"] },
      { form: "ܢܸܫܝܼ̈", roman: "nišī", tags: ["first-person", "possessed-form", "singular"] },
      { form: "ܢܸܫܲܢ̈", roman: "niššan", tags: ["first-person", "plural", "possessed-form"] },
    ],
  };
  const parsed = parseParadigms(nishshe);
  assertNoForbiddenStrings(parsed, "nishshe");
  const firstSg = parsed.noun?.possessed.find((r) => r.key === "1s");
  assert.equal(firstSg?.singularNoun.length, 0);
  assert.equal(firstSg?.pluralNoun[0].form, "ܢܸܫܝܼ̈");
});

test("parses adjective ܛܵܒ݂ܵܐ into a 3-cell strip", () => {
  const parsed = parseParadigms(TAVA_ADJ);
  assertNoForbiddenStrings(parsed, "tava");
  assert.ok(parsed.adjective);
  assert.equal(parsed.adjective.masculine[0].form, "ܛܵܒ݂ܵܐ");
  assert.equal(parsed.adjective.feminine[0].form, "ܛܵܒ݂ܬܵܐ");
  assert.equal(parsed.adjective.plural[0].form, "ܛܵܒ݂ܹ̈ܐ");
  assert.equal(parsed.fallback.length, 0);
});

test("keeps feminine-canonical adjective under Feminine slot", () => {
  const femAdj = {
    word: "ܡܕܝܢܝܬܐ",
    pos: "adj",
    canonical_form: "ܡܕܝܼܢܵܝܬܵܐ",
    forms: [
      { form: "ܡܕܝܼܢܵܝܬܵܐ", tags: ["canonical", "feminine", "singular"] },
      { form: "ܡܕܝܼܢܵܝܵܬ݂ܵܐ", tags: ["feminine", "plural"] },
    ],
  };
  const parsed = parseParadigms(femAdj);
  assert.equal(parsed.adjective?.masculine.length, 0);
  assert.equal(parsed.adjective?.feminine[0].form, "ܡܕܝܼܢܵܝܬܵܐ");
  assert.equal(parsed.adjective?.plural[0].form, "ܡܕܝܼܢܵܝܵܬ݂ܵܐ");
});

test("deduplicates irregular fallback forms and strips meta/error tags", () => {
  const irregular = {
    word: "ܚܠܦ",
    pos: "prep",
    canonical_form: "ܚܠܵܦ",
    canonical_latin: "ḥlāp",
    forms: [
      { form: "ܚܠܵܦ", tags: ["canonical"] },
      { form: "ḥlāp", tags: ["romanization"] },
      { form: "no-table-tags", tags: ["table-tags"] },
      { form: "aii-infl-prep/2", tags: ["inflection-template"] },
      { form: "yāḇēl w-šāqēl" },
      { form: "ܚܠܵܦܝܼ", roman: "ḥlāpī", tags: ["first-person", "singular", "stem"] },
      { form: "ܚܠܵܦܝܼ", roman: "ḥlāpī", tags: ["first-person", "singular", "stem"] },
      { form: "ܚܠܵܦܲܢ", roman: "ḥlāpan", tags: ["first-person", "plural", "error-unrecognized-form"] },
    ],
  };
  const parsed = parseParadigms(irregular);
  assertNoForbiddenStrings(parsed, "irregular");
  assert.equal(parsed.hasStructured, false);
  assert.equal(parsed.fallback.length, 2);
  assert.equal(parsed.fallback[0].form, "ܚܠܵܦܝܼ");
  assert.deepEqual(parsed.fallback[0].labels, ["1st person", "sg.", "Stem"]);
  assert.deepEqual(parsed.fallback[1].labels, ["1st person", "pl."]);
});

const localJsonl = path.resolve(
  "/home/jtamras/.gemini/antigravity-cli/scratch/lishana/scripts/data/kaikki.org-dictionary-AssyrianNeoAramaic.jsonl"
);

test(
  "full Kaikki JSONL audit: zero leaked meta/error tags across all entries",
  { skip: !fs.existsSync(localJsonl) },
  () => {
    const lines = fs.readFileSync(localJsonl, "utf8").split("\n");
    let count = 0;
    let verbCount = 0;
    let nounCount = 0;
    let adjCount = 0;
    let multiVerbCount = 0;

    for (const line of lines) {
      if (!line.trim()) continue;
      const rec = JSON.parse(line);
      if (!rec.senses || rec.senses.length === 0) continue;
      const forms = rec.forms ?? [];
      const canonicalForm =
        forms.find((f) => f.tags?.includes("canonical"))?.form ?? rec.word;
      const parsed = parseParadigms({
        pos: rec.pos,
        word: rec.word,
        canonical_form: canonicalForm,
        forms,
      });
      assertNoForbiddenStrings(parsed, `${rec.pos}:${rec.word}`);
      count += 1;
      if (parsed.verb) verbCount += 1;
      if (parsed.extraVerbs.length > 0) multiVerbCount += 1;
      if (parsed.noun) nounCount += 1;
      if (parsed.adjective) adjCount += 1;
    }

    assert.ok(count > 7000, `expected >7000 entries, got ${count}`);
    assert.ok(verbCount >= 1150, `expected >=1150 verb paradigms, got ${verbCount}`);
    assert.ok(nounCount >= 2500, `expected >=2500 noun paradigms, got ${nounCount}`);
    assert.ok(adjCount >= 800, `expected >=800 adj strips, got ${adjCount}`);
    assert.equal(multiVerbCount, 1);
  }
);
