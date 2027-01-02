"""Unit test suite for scripts/AIITranslit.py.

Documents core Eastern Syriac consonant, vowel, begadkepat, Garshuni,
diacritic, prefix, copula, and phonetic-output behavior as baseline
protection before any changes to AIITranslit.py.

Tests decorated with @unittest.expectedFailure document unambiguous bugs
surfaced by Spike S3 (docs/spikes/S3-aiitranslit-ipa-accuracy.md). When a bug
is fixed, unittest will report an "unexpected success" as a reminder to
promote the test to a normal assertion.
"""

from __future__ import annotations

from pathlib import Path
import sys
import unittest

_REPO_ROOT = Path(__file__).resolve().parent.parent
_SCRIPTS_DIR = _REPO_ROOT / "scripts"
if str(_SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(_SCRIPTS_DIR))

from AIITranslit import AIITranslit  # noqa: E402


class TestCoreConsonantsAndVowels(unittest.TestCase):
    def test_basic_word_kalba(self) -> None:
        res = AIITranslit("ܟܲܠܒܵܐ")
        self.assertEqual(res["latin"], "kalbā")
        self.assertEqual(res["phonetic"], "kalba")

    def test_basic_word_shlama(self) -> None:
        res = AIITranslit("ܫܠܵܡܵܐ")
        self.assertEqual(res["latin"], "šlāmā")
        self.assertEqual(res["phonetic"], "shlama")

    def test_rwaha_o_and_hbasa_u(self) -> None:
        self.assertEqual(AIITranslit("ܙܥܘܿܪ")["latin"], "zʿor")
        self.assertEqual(AIITranslit("ܫܘܼܩܵܐ")["latin"], "šuqā")
        self.assertEqual(AIITranslit("ܫܘܼܩܵܐ")["phonetic"], "shuqa")

    def test_yudh_hbasa_long_vs_short_i(self) -> None:
        res = AIITranslit("ܡܲܪܓܵܢܝܼܬ݂ܵܐ")
        self.assertEqual(res["latin"], "margānīṯā")
        self.assertEqual(res["phonetic"], "marganeetha")
        self.assertEqual(AIITranslit("ܟܝܼ")["latin"], "kī")
        self.assertEqual(AIITranslit("ܟܝܼ")["phonetic"], "kee")

    def test_initial_alaph_dropped_and_medial_alaph(self) -> None:
        self.assertEqual(AIITranslit("ܐܲܠܵܗܵܐ")["latin"], "allāhā")
        self.assertEqual(AIITranslit("ܐܵܐܲܪ")["latin"], "āʾar")
        self.assertEqual(AIITranslit("ܐܵܐܲܪ")["phonetic"], "a'ar")

    def test_zlama_angular_e_and_word_final_eh(self) -> None:
        res = AIITranslit("ܩܵܕ݂ܹܡ")
        self.assertEqual(res["latin"], "qāḏēm")
        self.assertEqual(res["phonetic"], "qadhem")
        # Word-final ē -> eh in phonetic mode
        self.assertEqual(AIITranslit("ܙܹܠ݇ܝ")["latin"], "zē")
        self.assertEqual(AIITranslit("ܙܹܠ݇ܝ")["phonetic"], "zeh")

    def test_pharyngeal_ayn_and_heth(self) -> None:
        res = AIITranslit("ܫܵܡܹܥ")
        self.assertEqual(res["latin"], "šāmēʿ")
        self.assertEqual(res["phonetic"], "shameh`")
        res2 = AIITranslit("ܚܲܘܒܵܐ")
        self.assertEqual(res2["latin"], "ḥawbā")
        self.assertEqual(res2["phonetic"], "khawba")

    def test_emphatic_s_mapped_in_phonetic(self) -> None:
        res = AIITranslit("ܚܒ݂ܵܨܵܐ")
        self.assertEqual(res["latin"], "ḥḇāṣā")
        self.assertEqual(res["phonetic"], "khwasa")


class TestBegadkepatAndGemination(unittest.TestCase):
    def test_soft_t_rukkakha(self) -> None:
        res = AIITranslit("ܟܲܠܒܬ݂ܵܐ")
        self.assertEqual(res["latin"], "kalbṯā")
        self.assertEqual(res["phonetic"], "kalbtha")

    def test_soft_k_and_g_rukkakha(self) -> None:
        res_k = AIITranslit("ܕܵܐܟ݂ܝܼ")
        self.assertEqual(res_k["latin"], "dāḵī")
        self.assertEqual(res_k["phonetic"], "dakhee")
        res_g = AIITranslit("ܥܵܓ݂ܸܠܬ݂ܵܐ")
        self.assertEqual(res_g["latin"], "ʿāḡilṯā")
        self.assertEqual(res_g["phonetic"], "`aghiltha")

    def test_preconsonantal_b_rukkakha_becomes_w(self) -> None:
        res = AIITranslit("ܣܲܒ݂ܪܵܐ")
        self.assertEqual(res["latin"], "sawrā")
        self.assertEqual(res["phonetic"], "sawra")

    def test_u_plus_b_rukkakha_drops_b(self) -> None:
        res = AIITranslit("ܥܪܘܼܒ݂ܬܵܐ")
        self.assertEqual(res["latin"], "ʿrutā")
        self.assertEqual(res["phonetic"], "`ruta")

    def test_intervocalic_b_rukkakha_standard_phonetic_w(self) -> None:
        # Standard Assyrian: latin preserves ḇ, phonetic emits w (consistent with L452).
        res = AIITranslit("ܟܲܠܵܒ݂ܵܐ")
        self.assertEqual(res["latin"], "kallāḇā")
        self.assertEqual(res["phonetic"], "kallawa")

    def test_qushshaya_hard_stops(self) -> None:
        # Vowel followed by QUSHSHAYA is reordered by fixes before consonant mapping.
        res = AIITranslit("ܐܲܒܘܼܒܵ݁ܐ")
        self.assertIn("b", res["latin"])

    def test_consonant_doubling_after_pthaha_and_zlama_horizontal(self) -> None:
        self.assertEqual(AIITranslit("ܐܸܡܵܐ")["latin"], "immā")
        self.assertEqual(AIITranslit("ܟܲܠܵܒ݂ܬܵܐ")["latin"], "kallāwtā")

    def test_third_person_fem_suffix_oh(self) -> None:
        res = AIITranslit("ܟܠܘܿܗ̇")
        self.assertEqual(res["latin"], "kulloh")
        self.assertEqual(res["phonetic"], "kulloh")

    def test_word_final_uh_becomes_oo_in_phonetic(self) -> None:
        res = AIITranslit("ܟܠܘܼܗܝ")
        self.assertEqual(res["latin"], "kulluh")
        self.assertEqual(res["phonetic"], "kulloo")


class TestGarshuniAndDiacritics(unittest.TestCase):
    def test_ch_j_zh_f_diacritics(self) -> None:
        self.assertEqual(AIITranslit("ܟ̰ܵܐܝ")["latin"], "čāy")
        self.assertEqual(AIITranslit("ܟ̰ܵܐܝ")["phonetic"], "chay")
        self.assertEqual(AIITranslit("ܓ̰ܵܡ")["latin"], "jām")
        self.assertEqual(AIITranslit("ܓ̰ܵܡ")["phonetic"], "jam")
        self.assertEqual(AIITranslit("ܙ̃ܵܢ")["latin"], "žān")
        self.assertEqual(AIITranslit("ܙ̃ܵܢ")["phonetic"], "zhan")
        self.assertEqual(AIITranslit("ܦ̮ܵܐ")["latin"], "fā")
        self.assertEqual(AIITranslit("ܦ̮ܵܐ")["phonetic"], "fa")

    def test_talqana_above_silences_letter(self) -> None:
        res = AIITranslit("ܩܵܕ݇ܡ")
        self.assertEqual(res["latin"], "qām")
        self.assertEqual(res["phonetic"], "qam")

    def test_tatweel_and_seyame_stripped(self) -> None:
        self.assertEqual(AIITranslit("ܟܲܠـܒܵܐ")["latin"], "kalbā")
        # Preserves geminate yy in Standard [beːθ‿majjɑː] (fixed by narrowing L463).
        self.assertEqual(AIITranslit("ܒܹܝܬ݂ ܡܲܝ̈ܵܐ")["latin"], "bēṯ mayyā")

    def test_punctuation_transposition(self) -> None:
        res = AIITranslit("ܫܠܵܡܵܐ؟")
        self.assertEqual(res["latin"], "šlāmā?")
        self.assertEqual(res["phonetic"], "shlama?")


class TestPrefixesSpecialCasesAndPhrases(unittest.TestCase):
    def test_bdul_prefixes_before_alaph(self) -> None:
        res = AIITranslit("ܒܐܲܠܵܗܵܐ")
        self.assertEqual(res["latin"], "b-allāhā")
        res2 = AIITranslit("ܘܐܸܡܵܐ")
        self.assertEqual(res2["latin"], "w-immā")
        self.assertEqual(res2["phonetic"], "oo-imma")

    def test_special_cases_dictionary(self) -> None:
        self.assertEqual(AIITranslit("ܝܼܫܘܿܥ")["latin"], "īšoʿ")
        self.assertEqual(AIITranslit("ܡ̇ܢ")["latin"], "man")
        self.assertEqual(AIITranslit("ܡ̣ܢ")["latin"], "min")
        self.assertEqual(AIITranslit("ܒܵܬܹܐ")["latin"], "bāttē")
        self.assertEqual(AIITranslit("ܟܠ")["latin"], "kul")
        self.assertEqual(AIITranslit("ܟܠܵܢܵܐܝܼܬ݂")["latin"], "kullānāʾīṯ")
        self.assertEqual(AIITranslit("ܬܵܐܝ")["latin"], "tā")

    def test_enclitic_copula_phonetic_hyphenation(self) -> None:
        res = AIITranslit("ܫܸܡܫܵܐ ܝܠܵܗ̇")
        self.assertEqual(res["phonetic"], "shimsha-lah")
        res2 = AIITranslit("ܕܵܐܟ݂ܝܼ ܝܘܸܬ ؟")
        self.assertEqual(res2["phonetic"], "dakhee-wet ?")

    def test_standalone_copula(self) -> None:
        res = AIITranslit("ܝܼܠܹܗ")
        self.assertEqual(res["latin"], "īlēh")
        self.assertEqual(res["phonetic"], "eeleh")

    def test_diphthongs_and_vowel_hiatus(self) -> None:
        self.assertEqual(AIITranslit("ܗܲܝܡܵܢܘܼܬ݂ܵܐ")["latin"], "haymānuṯā")
        self.assertEqual(AIITranslit("ܐܸܣܛܘܿܢܝܼܵܐ")["latin"], "isṭonīyā")
        self.assertEqual(AIITranslit("ܐܸܣܛܘܿܢܵܝܵܐ")["latin"], "isṭonāyā")


class TestKnownBugsFromSpikeS3(unittest.TestCase):
    """Unambiguous bugs documented in docs/spikes/S3-aiitranslit-ipa-accuracy.md."""

    def test_loanword_beth_breve_below_should_map_to_v(self) -> None:
        # U+0712 U+032E (ܒ̮) maps to loanword /v/.
        res = AIITranslit("ܡܘܿܠܕܘܿܒ̮ܵܐ")
        self.assertNotIn("\u032e", res["latin"])
        self.assertNotIn("\u032e", res["phonetic"])
        self.assertEqual(res["latin"], "moldovā")
        self.assertEqual(res["phonetic"], "moldova")

    def test_garshuni_zain_tilde_below_should_map_to_zh(self) -> None:
        # U+0719 U+0330 (ܙ̰) maps to Garshuni /ž/.
        res = AIITranslit("ܐܘܼܪܡܝܼܙ̰ܢܵܝܵܐ")
        self.assertNotIn("\u0330", res["latin"])
        self.assertIn("ž", res["latin"])
        self.assertIn("zh", res["phonetic"])

    def test_emphatic_t_should_be_mapped_in_phonetic(self) -> None:
        # 'ṭ': 't' matches 'ṣ': 's' for consistent ASCII-friendly phonetic output.
        res = AIITranslit("ܝܲܫܛܵܐ")
        self.assertNotIn("ṭ", res["phonetic"])
        self.assertEqual(res["phonetic"], "yashta")

    def test_enclitic_copula_should_not_leak_grave_i_in_latin(self) -> None:
        # Internal sentinel 'ì' is replaced with 'i' in latin and '-' in phonetic.
        res = AIITranslit("ܫܸܡܫܵܐ ܝܠܵܗ̇")
        self.assertNotIn("ì", res["latin"])
        self.assertEqual(res["latin"], "šimšā ilāh")
        self.assertEqual(res["phonetic"], "shimsha-lah")

    def test_gemination_should_not_collapse_double_shin(self) -> None:
        # L463 no longer collapses genuine geminates (šš, yy, ḥḥ, hh, čč, žž, jj).
        self.assertEqual(AIITranslit("ܚܲܫܵܐ")["latin"], "ḥaššā")
        self.assertEqual(AIITranslit("ܕܲܝܵܢܵܐ")["latin"], "dayyānā")
        self.assertEqual(AIITranslit("ܒܲܗܘܼܪܵܐ")["latin"], "bahhurā")

    def test_gemination_before_o_should_fire(self) -> None:
        # L361 now matches o/u/⚹ (replaced before L361 from WAW+RWAHA, WAW+HBASA, YUDH+HBASA).
        self.assertEqual(AIITranslit("ܣܲܠܘܿܦܝܼܬ݂ܵܐ")["latin"], "sallopīṯā")
        self.assertEqual(AIITranslit("ܦܲܛܝܼܚܵܐ")["latin"], "paṭṭīḥā")
        self.assertEqual(AIITranslit("ܚܸܛܝܼܬ݂ܵܐ")["latin"], "ḥiṭṭīṯā")

    def test_medial_alaph_after_e_should_be_preserved(self) -> None:
        # L437 now strips silent mater lectionis ʾ only after ī/ā, preserving phonemic [eːʔ].
        self.assertEqual(AIITranslit("ܚܹܐܪܘܼܬ݂ܵܐ")["latin"], "ḥēʾruṯā")
        self.assertEqual(AIITranslit("ܟܹܐܦܵܐ")["latin"], "kēʾpā")
        self.assertEqual(AIITranslit("ܕܵܐܟ݂ܝܼ")["latin"], "dāḵī")

    def test_demonstrative_aya_matches_kaikki_standard_ipa(self) -> None:
        # Audited against Kaikki: ܗ̇ܝ is [ʔajaː] / [hɑjː], ܕܗ̇ܝ is [dəajaː]
        # (romanization "d-aya"), and parallel ܗ̇ܘ is [ʔawaː] ("awa"). Changing
        # line 159 to hay/haya worsens Standard CER, so aya is kept intentionally.
        self.assertEqual(AIITranslit("ܗ̇ܝ")["latin"], "aya")
        self.assertEqual(AIITranslit("ܕܗ̇ܝ")["latin"], "d-aya")
        self.assertEqual(AIITranslit("ܗ̇ܘ")["latin"], "awa")

    def test_initial_yudh_before_consonant_preserved(self) -> None:
        # Initial ܝ before consonants is preserved (8/10 Kaikki entries are [jə...]).
        self.assertEqual(AIITranslit("ܝܗܘܼܕ݂ܵܝܵܐ")["latin"], "yhuḏāyā")
        self.assertEqual(AIITranslit("ܝܕ݂ܵܥܬܵܐ")["latin"], "yḏāʿtā")


if __name__ == "__main__":
    unittest.main()
