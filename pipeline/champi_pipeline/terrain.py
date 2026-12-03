"""Terrain helpers: slope and aspect from a digital terrain model (RGE ALTI), rock type from BRGM labels."""

from __future__ import annotations

import unicodedata

import numpy as np


def slope_aspect(dem: np.ndarray, cell_size: float) -> tuple[np.ndarray, np.ndarray]:
    """Slope (degrees) and aspect (degrees, 0 = north, 90 = east) of a DEM grid.

    `dem` rows go from north (row 0) to south, columns from west to east.
    Edge cells use one-sided differences (numpy.gradient).
    """
    dz_dy, dz_dx = np.gradient(dem.astype(float), cell_size)
    # Row index increases southwards, so the northward gradient is -dz_dy.
    dz_north = -dz_dy
    slope = np.degrees(np.arctan(np.hypot(dz_dx, dz_north)))
    # Aspect = direction the slope faces (downhill), measured clockwise from north.
    aspect = (np.degrees(np.arctan2(-dz_dx, -dz_north)) + 360.0) % 360.0
    aspect = np.where(slope < 1e-6, np.nan, aspect)
    return slope, aspect


CALCAIRE = ("calcaire", "craie", "marne", "dolomie", "calcschiste", "tuf", "travertin", "gypse")
SILICEUX = ("granite", "granit", "gneiss", "schiste", "gres", "sable", "quartz", "micaschiste", "rhyolite", "basalte", "argile a silex", "arene", "volcan", "migmatite", "diorite", "phyllade")


def rock_class(label: str | None) -> str | None:
    """Classify a BRGM lithology label as 'calcaire', 'siliceux', 'mixte' or None (unknown).

    Rules are deliberately simple and live here so they can be reviewed; e.g.
    « Marnes et calcaires argileux » → calcaire, « Grès et argiles » → siliceux,
    « Alluvions (sables, graviers calcaires) » → mixte.
    """
    if not label:
        return None
    text = unicodedata.normalize("NFKD", label).encode("ascii", "ignore").decode().lower()
    has_cal = any(k in text for k in CALCAIRE)
    has_sil = any(k in text for k in SILICEUX)
    if has_cal and has_sil:
        return "mixte"
    if has_cal:
        return "calcaire"
    if has_sil:
        return "siliceux"
    return None
