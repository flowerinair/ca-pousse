import gzip
import math

import numpy as np
import pytest

from champi_pipeline.grid import make_grid
from champi_pipeline.layers import FLAG_IN_DEP, FLAG_LISIERE, decode_layers, encode_layers, lisiere_mask


def test_grid_cells_are_about_100m_on_the_ground():
    g = make_grid(1.2, 45.0, 2.5, 45.8, 100)
    assert g.cell == pytest.approx(100 / math.cos(math.radians(45.4)))
    # ~102 km wide x ~89 km high → ~1000 x ~900 cells
    assert 950 < g.width < 1100 and 850 < g.height < 950
    tl, tr, br, bl = g.corners_lonlat()
    assert tl[0] <= 1.2 and tr[0] >= 2.5 and tl[1] >= 45.8 and bl[1] <= 45.0
    assert tl[1] == tr[1] and bl[0] == tl[0]


def test_lisiere_mask():
    f = np.zeros((5, 5), bool)
    f[1:4, 1:4] = True
    m = lisiere_mask(f)
    assert m.sum() == 8 and not m[2, 2]
    # Grid border does not create a fake edge.
    assert lisiere_mask(np.ones((3, 3), bool)).sum() == 0


def test_encode_decode_roundtrip():
    h, w = 3, 4
    forest = np.arange(12, dtype="u1").reshape(h, w)
    rock = np.full((h, w), 2, "u1")
    alt = np.full((h, w), 512.4, "float32")
    alt[0, 0] = np.nan
    slope = np.full((h, w), 12.0)
    aspect = np.full((h, w), 271.0)
    aspect[1, 1] = np.nan
    lis = np.zeros((h, w), bool)
    lis[2, 3] = True
    in_dep = np.ones((h, w), bool)
    buf = encode_layers(forest=forest, rock=rock, altitude=alt, slope=slope, aspect=aspect, lisiere=lis, in_dep=in_dep, cleared=np.zeros((h, w), bool))
    assert len(buf) == h * w * 7
    d = decode_layers(gzip.decompress(gzip.compress(buf)), w, h)
    assert d["forest"][2, 3] == 11
    assert d["altitude"][0, 0] == 65535 and d["altitude"][0, 1] == 512
    assert d["aspect"][0, 0] == 136 and d["aspect"][1, 1] == 255
    assert d["flags"][2, 3] == FLAG_LISIERE | FLAG_IN_DEP
