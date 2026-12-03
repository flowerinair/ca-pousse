import json
from pathlib import Path

import numpy as np
import pytest

from champi_pipeline.essences import tree_shares
from champi_pipeline.terrain import rock_class, slope_aspect

SPECIES_JSON = Path(__file__).resolve().parents[2] / "app" / "src" / "data" / "species.json"


@pytest.mark.parametrize(
    "label, expected",
    [
        ("Forêt fermée de chênes décidus purs", {"chene": 1.0}),
        ("Forêt fermée de châtaignier pur", {"chataignier": 1.0}),
        ("Forêt fermée de hêtre pur", {"hetre": 1.0}),
        ("Forêt fermée de pin sylvestre pur", {"pin": 1.0}),
        ("Forêt fermée de sapin ou épicéa", {"sapin": 0.5, "epicea": 0.5}),
        ("Forêt fermée à mélange de conifères", {"coniferes_mixtes": 1.0}),
        ("Forêt fermée à mélange de feuillus", {"feuillus_mixtes": 1.0}),
        ("NC", {}),
        (None, {}),
    ],
)
def test_tree_shares(label, expected):
    assert tree_shares(label) == expected


def test_tree_codes_exist_in_species_json():
    """Every tree code produced by the pipeline must be understood by the app."""
    from champi_pipeline.essences import RULES

    species = json.loads(SPECIES_JSON.read_text(encoding="utf-8"))
    used = {code for sp in species["especes"] for code in sp["arbres"]}
    produced = {code for _, shares in RULES for code in shares}
    assert produced <= used | {"prairie"}, produced - used


def test_slope_aspect_east_facing():
    # Terrain going DOWN towards the east by 10 m every 10 m → 45° slope facing east (90°).
    dem = np.tile(np.array([30.0, 20.0, 10.0, 0.0]), (4, 1))
    slope, aspect = slope_aspect(dem, cell_size=10)
    assert slope[1, 1] == pytest.approx(45, abs=0.01)
    assert aspect[1, 1] == pytest.approx(90, abs=0.01)


def test_slope_aspect_north_facing_and_flat():
    # Row 0 is north. Terrain going DOWN towards the north → faces north (0°).
    dem = np.tile(np.array([[0.0], [5.0], [10.0], [15.0]]), (1, 4))
    slope, aspect = slope_aspect(dem, cell_size=10)
    assert aspect[1, 1] % 360 == pytest.approx(0, abs=0.01)
    flat_slope, flat_aspect = slope_aspect(np.zeros((3, 3)), 10)
    assert flat_slope.max() == 0 and np.isnan(flat_aspect).all()


@pytest.mark.parametrize(
    "label, expected",
    [
        ("Calcaires gris à silex", "calcaire"),
        ("Marnes bleues", "calcaire"),
        ("Granite porphyroïde", "siliceux"),
        ("Grès et argiles bariolées", "siliceux"),
        ("Alluvions : sables et graviers calcaires", "mixte"),
        ("Formation indifférenciée", None),
    ],
)
def test_rock_class(label, expected):
    assert rock_class(label) == expected
