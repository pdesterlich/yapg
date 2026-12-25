#!/usr/bin/env python3
"""Build yapg's five word lists from pinned FrequencyWords and Kaikki data.

Development-only tool. It is never loaded or executed by the website.
Requires Python 3.10+ and no third-party packages.

Usage:
    python3 tools/dictionary/build_dictionaries.py --sources-dir /path/to/sources
    python3 tools/dictionary/build_dictionaries.py --sources-dir /path/to/sources --download

The optional --download flag fetches the snapshots named in sources.json into
the supplied directory and verifies their SHA-256 digests. Normal builds are
fully offline. All decisions that are not mechanical live in exclusions/*.txt.
"""

from __future__ import annotations

import argparse
import collections
import gzip
import hashlib
import json
import re
import sys
import unicodedata
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MANIFEST_PATH = Path(__file__).with_name("sources.json")
EXCLUSIONS_DIR = Path(__file__).with_name("exclusions")
DICTIONARIES_DIR = ROOT / "dictionaries"
REPORT_PATH = Path(__file__).with_name("build-report.json")

LANG_NAMES = {
    "it": "Italiano",
    "en": "English",
    "fr": "Français",
    "de": "Deutsch",
    "es": "Español",
}
TARGET_WORDS = 3000
MINIMUM_WORDS = 2000
MAXIMUM_WORDS = 4000
ALLOWED_POS = {"noun", "verb", "adj", "adv"}
FORM_TAGS = {"form-of", "alt-of", "abbreviation", "contraction", "compound-of"}
# Some Kaikki senses describe an inflected form without the generic "form-of"
# tag. Do not let an inflectional participle/comparative become a dictionary
# headword merely because its gloss lacks the usual "of <lemma>" wording.
INFLECTION_TAGS = {
    "participle", "gerund", "infinitive", "comparative", "superlative",
    "indicative", "subjunctive", "imperative", "conditional",
    "first-person", "second-person", "third-person", "preterite",
}
OFFENSIVE_TAGS = {
    "vulgar", "offensive", "derogatory", "slur", "obscene", "profanity",
    "swear", "vulgarism",
}
UNCOMMON_TAGS = {
    "obsolete", "archaic", "rare", "dated", "dialectal", "nonstandard",
    "misspelling", "poetic", "literary",
}
TRANS = str.maketrans({
    "ß": "ss", "ẞ": "ss",
    "œ": "oe", "Œ": "oe",
    "æ": "ae", "Æ": "ae",
    "ø": "o", "Ø": "o",
    "ł": "l", "Ł": "l",
    "đ": "d", "Đ": "d",
    "ð": "d", "Ð": "d",
    "þ": "th", "Þ": "th",
    "ı": "i", "ħ": "h", "ŋ": "ng",
})
FORM_GLOSS = re.compile(
    r"^(?:first|second|third)[- ]person\b"
    r"|^(?:past|present|future|imperfect|preterite|subjunctive|indicative|"
    r"conditional|imperative|gerund|participle|infinitive|plural|singular|"
    r"feminine|masculine|neuter|comparative|superlative)\b.{0,50}\bof\b"
    r"|^(?:inflection|conjugation|declension|form) of\b"
    r"|^(?:alternative|apocopic|syncopic|contraction) (?:form |spelling )?of\b"
    r"|^short for\b|\bform of\b",
    re.IGNORECASE,
)
FORM_HEAD_TEMPLATE = re.compile(
    r"\b(?:verb|noun|adj|adjective|adverb|pronoun|participle|gerund|"
    r"non-lemma|nonlemma|inflection) form\b",
    re.IGNORECASE,
)
# Wiktionary sometimes puts usage labels in the gloss text as inline
# parentheticals instead of (or in addition to) sense tags.
OFFENSIVE_GLOSS = re.compile(
    r"\((?:[^()]{0,60}\b)?(?:vulgar|offensive|derogatory|obscene|"
    r"profanity|slur)(?:\b[^()]{0,60})?\)",
    re.IGNORECASE,
)


def normalize_candidate(raw: str) -> str | None:
    """Normalize one lexical token, rejecting anything that is not a word.

    Whitespace and punctuation are rejected before normalization; parts of a
    compound are never joined. Diacritics are removed and the explicitly
    listed non-decomposable letters and ligatures are expanded. The result
    must consist solely of five or more lowercase ASCII letters.
    """
    decomposed = unicodedata.normalize("NFD", raw)
    if any(not (char.isalpha() or unicodedata.category(char) == "Mn") for char in decomposed):
        return None
    stripped = "".join(
        char for char in decomposed if unicodedata.category(char) != "Mn"
    )
    ascii_form = stripped.translate(TRANS).lower()
    if re.fullmatch(r"[a-z]{5,}", ascii_form) is None:
        return None
    return ascii_form


def read_frequency(path: Path) -> dict[str, int]:
    frequencies: dict[str, int] = collections.defaultdict(int)
    with path.open(encoding="utf-8") as handle:
        for line_number, line in enumerate(handle, 1):
            if not line.strip():
                continue
            try:
                raw_word, raw_count = line.rstrip("\n").rsplit(" ", 1)
                count = int(raw_count)
            except ValueError as error:
                raise ValueError(f"{path.name}:{line_number}: malformed frequency line") from error
            normalized = normalize_candidate(raw_word)
            if normalized is not None and count > 0:
                frequencies[normalized] += count
    return dict(frequencies)


def entry_assessment(entry: dict) -> dict:
    """Extract only the evidence needed to decide whether a headword is usable."""
    senses = []
    for sense in entry.get("senses", []):
        tags = set(sense.get("tags", []))
        glosses = " ".join(sense.get("glosses", []))
        is_form = (
            bool(tags & (FORM_TAGS | INFLECTION_TAGS))
            or bool(sense.get("form_of"))
            or bool(sense.get("alt_of"))
            or bool(FORM_GLOSS.search(glosses))
        )
        is_offensive = (
            any(
                any(marker in tag.lower() for marker in OFFENSIVE_TAGS)
                for tag in tags
            )
            or bool(OFFENSIVE_GLOSS.search(glosses))
        )
        # Usage labels such as archaic/rare normally coexist with grammatical
        # tags (feminine, transitive, etc.), so check membership, not subsets.
        is_uncommon = bool(tags & UNCOMMON_TAGS)
        senses.append({
            "is_form": is_form,
            "is_offensive": is_offensive,
            "is_uncommon": is_uncommon,
            "gloss": glosses,
        })

    templates = entry.get("head_templates", [])
    template_text = " ".join(
        f"{template.get('args', {})} {template.get('expansion', '')}"
        for template in templates
    )
    template_is_form = bool(FORM_HEAD_TEMPLATE.search(template_text))
    etymology_is_form = "lemma form" in (entry.get("etymology_text") or "").lower()

    return {
        "word": entry.get("word", ""),
        "pos": entry.get("pos", ""),
        "senses": senses,
        "is_form_headword": template_is_form or etymology_is_form,
    }


def collect_entry_evidence(
    gzip_path: Path,
    language_code: str,
    candidates: set[str],
) -> dict[str, list[dict]]:
    evidence: dict[str, list[dict]] = collections.defaultdict(list)
    with gzip.open(gzip_path, "rt", encoding="utf-8") as handle:
        for line_number, line in enumerate(handle, 1):
            try:
                entry = json.loads(line)
            except json.JSONDecodeError as error:
                raise ValueError(f"{gzip_path.name}:{line_number}: invalid JSON") from error
            if entry.get("lang_code") != language_code:
                continue
            if entry.get("pos") not in ALLOWED_POS:
                continue

            raw_word = entry.get("word", "")
            # Wiktionary uses initial capitals for proper names, demonyms and
            # acronyms. English Wiktionary writes ordinary common nouns in
            # lowercase for all these languages except German, where nouns
            # are title-case. Excluding capitals also removes proper names
            # that happen to have an unrelated common-noun sense (e.g. a fly
            # pattern or a demonym). German all-caps abbreviations are still
            # excluded; a German noun must be ordinary title-case.
            if language_code == "de":
                if raw_word[:1].isupper():
                    if entry.get("pos") != "noun":
                        continue
                    if raw_word[1:] != raw_word[1:].lower():
                        continue
                elif raw_word != raw_word.lower():
                    continue
            elif raw_word != raw_word.lower():
                continue

            normalized = normalize_candidate(raw_word)
            if normalized is None or normalized not in candidates:
                continue
            evidence[normalized].append(entry_assessment(entry))
    return dict(evidence)


def usable_candidates(
    frequencies: dict[str, int],
    evidence: dict[str, list[dict]],
    excluded: set[str],
) -> list[dict]:
    usable = []
    for word, entries in evidence.items():
        if word in excluded:
            continue

        has_offensive_sense = False
        valuable_senses = []
        for entry in entries:
            if entry["is_form_headword"]:
                continue
            for sense in entry["senses"]:
                if sense["is_offensive"]:
                    has_offensive_sense = True
                if not sense["is_form"] and not sense["is_offensive"]:
                    valuable_senses.append(sense)

        # Any labelled offensive sense disqualifies the whole word. Requiring a
        # valuable sense that is not marked uncommon excludes form-only and
        # exclusively archaic/rare material.
        if has_offensive_sense or not valuable_senses:
            continue
        if not any(not sense["is_uncommon"] for sense in valuable_senses):
            continue

        valuable_senses.sort(key=lambda sense: sense["is_uncommon"])
        usable.append({
            "word": word,
            "frequency": frequencies[word],
            "gloss": valuable_senses[0]["gloss"],
        })

    usable.sort(key=lambda item: (-item["frequency"], item["word"]))
    return usable


def read_exclusions(language_code: str) -> tuple[set[str], list[dict]]:
    path = EXCLUSIONS_DIR / f"{language_code}.txt"
    excluded: set[str] = set()
    records: list[dict] = []
    if not path.exists():
        return excluded, records
    for line_number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        if not line.strip() or line.startswith("#"):
            continue
        parts = line.split("\t")
        word = parts[0].strip()
        reason = parts[1].strip() if len(parts) > 1 else "review"
        normalized = normalize_candidate(word)
        if normalized is None or normalized != word:
            raise ValueError(f"{path}:{line_number}: exclusion must be a normalised word")
        if word in excluded:
            raise ValueError(f"{path}:{line_number}: duplicate exclusion {word}")
        excluded.add(word)
        records.append({"word": word, "reason": reason})
    return excluded, records


def module_text(language_code: str, words: list[str]) -> str:
    name = LANG_NAMES[language_code]
    body = ",\n".join(f"  {json.dumps(word, ensure_ascii=True)}" for word in words)
    return (
        "/**\n"
        f" * yapg data module — {name} ({language_code})\n"
        " *\n"
        f" * {len(words)} normalised canonical words. The app validates this list\n"
        " * before use. Data licence: CC BY-SA 4.0.\n"
        " * Sources: FrequencyWords (OpenSubtitles 2018), Wiktionary via Kaikki.\n"
        " * See THIRD_PARTY_NOTICES.md and tools/dictionary/sources.json.\n"
        " */\n"
        f"export default Object.freeze([\n{body}\n]);\n"
    )


def file_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for block in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def load_manifest() -> dict:
    return json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))


def source_path(sources_dir: Path, filename: str) -> Path:
    return sources_dir / filename


def verify_sources(manifest: dict, sources_dir: Path) -> dict[str, Path]:
    resolved: dict[str, Path] = {}
    for group in ("frequencyWords", "wiktionary"):
        for language_code, file_info in manifest[group]["files"].items():
            key = f"{group}:{language_code}"
            path = source_path(sources_dir, file_info["filename"])
            if not path.exists():
                raise FileNotFoundError(
                    f"Missing {path}. Run with --download or fetch it from {file_info['url']}"
                )
            digest = file_sha256(path)
            if digest != file_info["sha256"]:
                raise ValueError(f"SHA-256 mismatch for {path}")
            resolved[key] = path
    return resolved


def download_sources(manifest: dict, sources_dir: Path) -> None:
    sources_dir.mkdir(parents=True, exist_ok=True)
    for group in ("frequencyWords", "wiktionary"):
        for language_code, file_info in manifest[group]["files"].items():
            destination = source_path(sources_dir, file_info["filename"])
            if destination.exists() and file_sha256(destination) == file_info["sha256"]:
                print(f"already present: {destination.name}")
                continue
            print(f"downloading: {file_info['url']}")
            with urllib.request.urlopen(file_info["url"], timeout=120) as response:
                with destination.open("wb") as output:
                    while True:
                        block = response.read(1024 * 1024)
                        if not block:
                            break
                        output.write(block)
            digest = file_sha256(destination)
            if digest != file_info["sha256"]:
                destination.unlink()
                raise ValueError(f"SHA-256 mismatch after download: {file_info['url']}")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sources-dir", type=Path, required=True)
    parser.add_argument("--download", action="store_true")
    parser.add_argument(
        "--review-dir", type=Path,
        help="optional directory for TSV review exports of the next 500 candidates",
    )
    args = parser.parse_args()

    manifest = load_manifest()
    if args.download:
        download_sources(manifest, args.sources_dir)
    paths = verify_sources(manifest, args.sources_dir)
    report = {"languages": {}}

    for language_code in LANG_NAMES:
        frequency_path = paths[f"frequencyWords:{language_code}"]
        wiktionary_path = paths[f"wiktionary:{language_code}"]
        frequencies = read_frequency(frequency_path)
        raw_evidence = collect_entry_evidence(
            wiktionary_path, language_code, set(frequencies),
        )
        excluded, exclusion_records = read_exclusions(language_code)
        usable = usable_candidates(frequencies, raw_evidence, excluded)
        selected = usable[:TARGET_WORDS]

        if args.review_dir is not None:
            args.review_dir.mkdir(parents=True, exist_ok=True)
            with (args.review_dir / f"{language_code}.tsv").open("w", encoding="utf-8") as handle:
                handle.write("word\tfrequency\tgloss\n")
                for item in usable[: TARGET_WORDS + 500]:
                    gloss = item["gloss"].replace("\t", " ").replace("\n", " ")
                    handle.write(f"{item['word']}\t{item['frequency']}\t{gloss}\n")

        if len(selected) < MINIMUM_WORDS:
            print(
                f"{language_code}: only {len(selected)} valid words; refusing to pad",
                file=sys.stderr,
            )
            return 1
        if len(selected) > MAXIMUM_WORDS:
            raise AssertionError("selected words exceed the hard maximum")

        words = sorted(item["word"] for item in selected)
        if len(set(words)) != len(words):
            raise AssertionError("selected words are not unique")
        DICTIONARIES_DIR.mkdir(parents=True, exist_ok=True)
        (DICTIONARIES_DIR / f"{language_code}.js").write_text(
            module_text(language_code, words), encoding="utf-8",
        )
        report["languages"][language_code] = {
            "words": len(words),
            "target": TARGET_WORDS,
            "minimum": MINIMUM_WORDS,
            "maximum": MAXIMUM_WORDS,
            "normalized_frequency_forms": len(frequencies),
            "candidate_evidence": len(raw_evidence),
            "usable_before_exclusions": len(usable) + sum(
                1 for record in exclusion_records
            ),
            "review_exclusions": len(exclusion_records),
            "frequency_source": frequency_path.name,
            "wiktionary_source": wiktionary_path.name,
        }
        print(
            f"{language_code}: {len(words)} words "
            f"({len(exclusion_records)} review exclusions, {len(usable)} usable before cut)"
        )

    report["sources"] = {
        "frequencyWords": {
            "repository": manifest["frequencyWords"]["repository"],
            "commit": manifest["frequencyWords"]["commit"],
            "license": manifest["frequencyWords"]["license"],
        },
        "wiktionary": {
            "edition": manifest["wiktionary"]["edition"],
            "dump_date": manifest["wiktionary"]["dump_date"],
            "extract_date": manifest["wiktionary"]["extract_date"],
            "license": manifest["wiktionary"]["license"],
            "extractor_commit": manifest["wiktionary"]["extractor_commit"],
        },
        "rules": "See build_dictionaries.py and exclusions/*.txt",
    }
    REPORT_PATH.write_text(
        json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8",
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
