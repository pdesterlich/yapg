"""Unit tests for the offline dictionary preparation tool (stdlib only)."""

from __future__ import annotations

import gzip
import importlib.util
import json
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MODULE_PATH = ROOT / "tools" / "dictionary" / "build_dictionaries.py"
SPEC = importlib.util.spec_from_file_location("yapg_dictionary_builder", MODULE_PATH)
assert SPEC is not None and SPEC.loader is not None
builder = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(builder)


class NormalisationTests(unittest.TestCase):
    def test_diacritics_ligatures_and_non_decomposable_letters(self) -> None:
        cases = {
            "Qualità": "qualita",
            "Étoile": "etoile",
            "Bücher": "bucher",
            "Straße": "strasse",
            "STRAẞE": "strasse",
            "Montaña": "montana",
            "Cœur": "coeur",
            "Æther": "aether",
            "Øresund": "oresund",
        }
        for raw, expected in cases.items():
            with self.subTest(raw=raw):
                self.assertEqual(builder.normalize_candidate(raw), expected)

    def test_words_are_lowercase_ascii_and_at_least_five_letters(self) -> None:
        self.assertEqual(builder.normalize_candidate("PAROLA"), "parola")
        self.assertEqual(builder.normalize_candidate("Canção"), "cancao")
        self.assertIsNone(builder.normalize_candidate("été"))
        self.assertIsNone(builder.normalize_candidate("café"))
        self.assertIsNone(builder.normalize_candidate("abc"))
        self.assertEqual(builder.normalize_candidate("a" * 500), "a" * 500)

    def test_spaces_punctuation_and_compounds_are_rejected_not_joined(self) -> None:
        for raw in [
            "deux mots",
            "l'été",
            "l’école",
            "garde-robe",
            "école.",
            "mot2",
            "mot_mot",
            "mot/mot",
            "mot\u00a0mot",
            "",
        ]:
            with self.subTest(raw=raw):
                self.assertIsNone(builder.normalize_candidate(raw))


class FrequencyTests(unittest.TestCase):
    def test_frequency_aggregates_after_normalisation_and_discards_bad_tokens(self) -> None:
        content = "\n".join([
            "Qualità 3",
            "qualita 4",
            "Bücher 5",
            "bucher 2",
            "deux mots 99",
            "l'école 99",
            "café 99",
            "Étoile 7",
        ]) + "\n"
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "sample_50k.txt"
            path.write_text(content, encoding="utf-8")
            frequencies = builder.read_frequency(path)

        self.assertEqual(frequencies["qualita"], 7)
        self.assertEqual(frequencies["bucher"], 7)
        self.assertEqual(frequencies["etoile"], 7)
        self.assertNotIn("deux mots", frequencies)
        self.assertNotIn("l'école", frequencies)
        self.assertNotIn("cafe", frequencies)

    def test_malformed_frequency_lines_fail_loudly(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "broken_50k.txt"
            path.write_text("parola senza-numero\n", encoding="utf-8")
            with self.assertRaises(ValueError):
                builder.read_frequency(path)


class SelectionTests(unittest.TestCase):
    def assess(self, word: str, pos: str, senses: list[dict], *, head_templates: list | None = None) -> dict:
        return builder.entry_assessment({
            "word": word,
            "pos": pos,
            "senses": senses,
            "head_templates": head_templates or [],
        })

    def usable(self, evidence: dict[str, list[dict]], frequencies: dict[str, int], excluded=None) -> list[str]:
        return [
            item["word"]
            for item in builder.usable_candidates(frequencies, evidence, excluded or set())
        ]

    def test_form_only_inflections_are_rejected(self) -> None:
        evidence = {
            "parole": [self.assess(
                "parole", "noun",
                [{"tags": ["form-of", "plural"], "form_of": [{"word": "parola"}], "glosses": ["plural of parola"]}],
            )],
            "parlare": [self.assess(
                "parlare", "verb",
                [{"tags": ["form-of"], "glosses": ["inflection of parlare"]}],
            )],
            "parola": [self.assess("parola", "noun", [{"glosses": ["word"]}])],
        }
        self.assertEqual(self.usable(evidence, {"parole": 99, "parlare": 50, "parola": 10}), ["parola"])

    def test_inflectional_tags_alone_make_a_sense_non_lemma(self) -> None:
        evidence = {
            "cotto": [self.assess(
                "cotto", "verb",
                [{"tags": ["participle"], "glosses": ["cooked"]}],
            )],
            "cuoco": [self.assess("cuoco", "noun", [{"glosses": ["cook"]}])],
        }
        self.assertEqual(self.usable(evidence, {"cotto": 100, "cuoco": 1}), ["cuoco"])

    def test_any_offensive_sense_and_offensive_gloss_label_disqualify_the_word(self) -> None:
        evidence = {
            "parolaccia": [self.assess(
                "parolaccia", "noun",
                [{"glosses": ["profanity"], "tags": ["vulgar"]}, {"glosses": ["neutral meaning"]}],
            )],
            "insulto": [self.assess(
                "insulto", "noun",
                [{"glosses": ["an insult (offensive) in some regions"]}],
            )],
            "normale": [self.assess("normale", "adj", [{"glosses": ["usual"]}])],
        }
        self.assertEqual(
            self.usable(evidence, {"parolaccia": 20, "insulto": 10, "normale": 1}),
            ["normale"],
        )

    def test_uncommon_usage_coexisting_with_grammar_tags_is_still_uncommon(self) -> None:
        evidence = {
            "vecchia": [self.assess(
                "vecchia", "adj",
                [{"tags": ["archaic", "feminine"], "glosses": ["old"]}],
            )],
            "nuova": [self.assess("nuova", "adj", [{"tags": ["feminine"], "glosses": ["new"]}])],
        }
        self.assertEqual(self.usable(evidence, {"vecchia": 100, "nuova": 1}), ["nuova"])

    def test_frequency_ranking_is_deterministic_and_ties_are_alphabetical(self) -> None:
        evidence = {
            "beta": [self.assess("beta", "noun", [{"glosses": ["letter"]}])],
            "alfa": [self.assess("alfa", "noun", [{"glosses": ["first"]}])],
            "gamma": [self.assess("gamma", "noun", [{"glosses": ["letter"]}])],
        }
        frequencies = {"beta": 5, "alfa": 5, "gamma": 1}
        self.assertEqual(self.usable(evidence, frequencies), ["alfa", "beta", "gamma"])

    def test_review_exclusions_are_applied_and_never_silently_padded(self) -> None:
        evidence = {
            "alfa": [self.assess("alfa", "noun", [{"glosses": ["first"]}])],
            "beta": [self.assess("beta", "noun", [{"glosses": ["letter"]}])],
        }
        frequencies = {"alfa": 5, "beta": 5}
        self.assertEqual(self.usable(evidence, frequencies, {"alfa"}), ["beta"])

    def test_capitalised_source_headwords_are_filtered_during_collection(self) -> None:
        entries = [
            {
                "word": "Proprio", "lang_code": "it", "pos": "noun",
                "senses": [{"glosses": ["ordinary meaning"]}],
            },
            {
                "word": "proprio", "lang_code": "it", "pos": "adj",
                "senses": [{"glosses": ["one's own"]}],
            },
        ]
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "sample.jsonl.gz"
            with gzip.open(path, "wt", encoding="utf-8") as handle:
                for entry in entries:
                    handle.write(json.dumps(entry) + "\n")
            evidence = builder.collect_entry_evidence(path, "it", {"proprio"})

        self.assertEqual(list(evidence), ["proprio"])
        self.assertEqual(evidence["proprio"][0]["pos"], "adj")


if __name__ == "__main__":
    unittest.main()
