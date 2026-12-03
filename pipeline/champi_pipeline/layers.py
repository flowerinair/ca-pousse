"""Binary layout of a département habitat file (read by app/src/services/habitat.ts).

All layers are row-major (row 0 = north), width × height cells, concatenated in this order:
  forest   u8   class index into meta.classes (0 = not forest)
  rock     u8   0 unknown, 1 calcaire, 2 siliceux, 3 mixte
  altitude u16  metres, little-endian, 65535 = no data
  slope    u8   degrees (0–90), 255 = no data
  aspect   u8   degrees / 2 (0–179), 255 = flat / no data
  flags    u8   bit0 lisière, bit1 inside the département, bit2 cleared since BD Forêt
The whole buffer is gzip-compressed.
"""

from __future__ import annotations

import numpy as np

ROCK_CODES = {"calcaire": 1, "siliceux": 2, "mixte": 3}

FLAG_LISIERE = 1
FLAG_IN_DEP = 2
FLAG_CLEARED = 4


def lisiere_mask(forest: np.ndarray) -> np.ndarray:
    """Forest cells with at least one non-forest 4-neighbour (forest edge)."""
    f = forest.astype(bool)
    pad = np.pad(f, 1, constant_values=True)  # outside the grid does not count as an edge
    neighbours_open = ~pad[:-2, 1:-1] | ~pad[2:, 1:-1] | ~pad[1:-1, :-2] | ~pad[1:-1, 2:]
    return f & neighbours_open


def encode_layers(*, forest, rock, altitude, slope, aspect, lisiere, in_dep, cleared) -> bytes:
    alt = np.where(np.isfinite(altitude), np.clip(np.round(altitude), 0, 65534), 65535).astype("<u2")
    slp = np.where(np.isfinite(slope), np.clip(np.round(slope), 0, 90), 255).astype("u1")
    asp = np.where(np.isfinite(aspect), (np.round(aspect / 2) % 180), 255).astype("u1")
    flags = (lisiere.astype("u1") * FLAG_LISIERE) | (in_dep.astype("u1") * FLAG_IN_DEP) | (cleared.astype("u1") * FLAG_CLEARED)
    parts = [forest.astype("u1"), rock.astype("u1"), alt, slp, asp, flags.astype("u1")]
    shape = forest.shape
    for p in parts:
        assert p.shape == shape, (p.shape, shape)
    return b"".join(np.ascontiguousarray(p).tobytes() for p in parts)


def decode_layers(buf: bytes, width: int, height: int) -> dict[str, np.ndarray]:
    n = width * height
    o = 0

    def take(dtype, size):
        nonlocal o
        arr = np.frombuffer(buf, dtype=dtype, count=n, offset=o).reshape(height, width)
        o += n * size
        return arr

    return {
        "forest": take("u1", 1),
        "rock": take("u1", 1),
        "altitude": take("<u2", 2),
        "slope": take("u1", 1),
        "aspect": take("u1", 1),
        "flags": take("u1", 1),
    }
