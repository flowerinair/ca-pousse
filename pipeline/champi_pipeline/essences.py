"""Map BD Forêt (IGN) species labels to the app's tree codes.

BD Forêt V2 describes each stand with a label such as « Forêt fermée de chênes
décidus purs » or « Forêt fermée à mélange de conifères ». We map labels with
keyword rules so the same code works for V2 and the upcoming V3 (35 classes).
The tree codes must match the keys used in app/src/data/species.json.
"""

from __future__ import annotations

import unicodedata

# Ordered: the first matching rule wins. Keywords are accent-free and lower-case.
RULES: list[tuple[tuple[str, ...], dict[str, float]]] = [
    (("chataignier",), {"chataignier": 1.0}),
    (("chene", "chenes"), {"chene": 1.0}),
    (("hetre",), {"hetre": 1.0}),
    (("robinier",), {"feuillus_mixtes": 1.0}),
    (("peuplier", "peupleraie"), {"peuplier": 1.0}),
    (("frene",), {"frene": 1.0}),
    (("charme",), {"charme": 1.0}),
    (("bouleau",), {"bouleau": 1.0}),
    (("douglas",), {"douglas": 1.0}),
    (("sapin", "epicea"), {"sapin": 0.5, "epicea": 0.5}),
    (("meleze",), {"coniferes_mixtes": 1.0}),
    (("pin ", "pins", "pin)", "pin,"), {"pin": 1.0}),
    (("melange de feuillus et coniferes", "melange de coniferes et feuillus", "mixte"), {"feuillus_mixtes": 0.5, "coniferes_mixtes": 0.5}),
    (("conifere",), {"coniferes_mixtes": 1.0}),
    (("feuillu",), {"feuillus_mixtes": 1.0}),
    (("lande",), {"prairie": 1.0}),
]


def _normalise(label: str) -> str:
    text = unicodedata.normalize("NFKD", label).encode("ascii", "ignore").decode()
    return f" {text.lower()} "


def tree_shares(label: str | None) -> dict[str, float]:
    """Return {tree_code: share} for a BD Forêt label; {} when unknown (e.g. « NC », empty)."""
    if not label:
        return {}
    text = _normalise(label)
    for keywords, shares in RULES:
        if any(k in text for k in keywords):
            return dict(shares)
    return {}
