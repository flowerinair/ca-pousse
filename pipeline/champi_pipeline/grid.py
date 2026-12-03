"""The habitat grid: ~100 m ground cells laid out in Web Mercator (EPSG:3857).

Using Web Mercator means the app can draw the grid as a plain image on the map
without any reprojection. Mercator stretches distances by 1/cos(latitude), so
the cell size in Mercator metres is 100 / cos(lat_centre).
"""

from __future__ import annotations

import math
from dataclasses import dataclass

from pyproj import Transformer

TO_3857 = Transformer.from_crs("EPSG:4326", "EPSG:3857", always_xy=True)
TO_4326 = Transformer.from_crs("EPSG:3857", "EPSG:4326", always_xy=True)


@dataclass(frozen=True)
class Grid:
    west: float  # EPSG:3857 metres
    north: float
    cell: float  # cell size in EPSG:3857 metres
    width: int
    height: int
    ground_cell: float  # approximate cell size on the ground, metres

    @property
    def east(self) -> float:
        return self.west + self.width * self.cell

    @property
    def south(self) -> float:
        return self.north - self.height * self.cell

    @property
    def bounds_3857(self) -> tuple[float, float, float, float]:
        return (self.west, self.south, self.east, self.north)

    def corners_lonlat(self) -> list[list[float]]:
        """Top-left, top-right, bottom-right, bottom-left (MapLibre image source order)."""
        pts = [(self.west, self.north), (self.east, self.north), (self.east, self.south), (self.west, self.south)]
        return [[round(c, 6) for c in TO_4326.transform(x, y)] for x, y in pts]

    def transform(self):
        from rasterio.transform import from_origin

        return from_origin(self.west, self.north, self.cell, self.cell)


def make_grid(lon_min: float, lat_min: float, lon_max: float, lat_max: float, ground_cell: float = 100.0) -> Grid:
    lat_c = (lat_min + lat_max) / 2
    cell = ground_cell / math.cos(math.radians(lat_c))
    x0, y0 = TO_3857.transform(lon_min, lat_min)
    x1, y1 = TO_3857.transform(lon_max, lat_max)
    west = math.floor(x0 / cell) * cell
    north = math.ceil(y1 / cell) * cell
    width = math.ceil((x1 - west) / cell)
    height = math.ceil((north - y0) / cell)
    return Grid(west=west, north=north, cell=cell, width=width, height=height, ground_cell=ground_cell)
