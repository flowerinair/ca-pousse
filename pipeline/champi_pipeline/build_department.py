"""Build the habitat grid of one French département.

Usage:  python -m champi_pipeline.build_department 19 --out out/
Writes  out/habitat/D019.json (metadata) and out/habitat/D019.bin.gz (layers).

Sources (all open, no key):
- forests and dominant species: IGN BD Forêt V2 (WFS LANDCOVER.FORESTINVENTORY.V2:formation_vegetale)
- current forest extent (recent clear-cuts): IGN Masque Forêt 2021-2023 (WFS IGNF_MASQUE-FORET.2021-2023:masque_foret)
- terrain: IGN RGE ALTI (WMS-R ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES, GeoTIFF)
- rock: BRGM BD Charm-50 harmonised geological map (zip per département)
- département outline: geo.api.gouv.fr
"""

from __future__ import annotations

import argparse
import gzip
import io
import json
import sys
import tempfile
import time
import zipfile
from pathlib import Path

import numpy as np
import requests

from .essences import tree_shares
from .grid import Grid, make_grid
from .layers import ROCK_CODES, encode_layers, lisiere_mask
from .terrain import rock_class, slope_aspect

H = {"User-Agent": "ca-pousse-pipeline/0.1 (personal non-commercial project)"}
WFS = "https://data.geopf.fr/wfs/ows"
WMSR = "https://data.geopf.fr/wms-r/wms"
BD_FORET = "LANDCOVER.FORESTINVENTORY.V2:formation_vegetale"
MASQUE = "IGNF_MASQUE-FORET.2021-2023:masque_foret"
DEM_LAYER = "ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES"
BRGM_ZIP = "https://infoterre.brgm.fr/telechargements/BDCharm50/GEO050K_HARM_{dep}.zip"


def log(*a):
    print(*a, flush=True)


def get(url, **kw) -> requests.Response:
    for attempt in range(5):
        try:
            r = requests.get(url, headers=H, timeout=180, **kw)
            if r.status_code in (429, 500, 502, 503, 504):
                raise requests.HTTPError(f"HTTP {r.status_code}")
            r.raise_for_status()
            return r
        except (requests.RequestException,) as e:
            wait = 5 * (attempt + 1)
            log(f"  retry {attempt + 1} after {e} (wait {wait}s)")
            time.sleep(wait)
    raise RuntimeError(f"failed: {url}")


# --- département outline ----------------------------------------------------------------------
def departement_outline(dep: str):
    import geopandas as gpd

    r = get(f"https://geo.api.gouv.fr/departements/{dep}/communes", params={"format": "geojson", "geometry": "contour", "fields": "nom,code"})
    j = r.json()
    feats = j["features"] if isinstance(j, dict) and "features" in j else j if isinstance(j, list) else [j]
    feats = [f if f.get("type") == "Feature" else {"type": "Feature", "properties": {}, "geometry": f.get("contour")} for f in feats]
    communes = gpd.GeoDataFrame.from_features(feats, crs="EPSG:4326")
    log(f"  outline from {len(communes)} communes")
    info = get(f"https://geo.api.gouv.fr/departements/{dep}").json()
    outline = gpd.GeoDataFrame({"nom": [info.get("nom", dep)]}, geometry=[communes.union_all().buffer(0)], crs="EPSG:4326")
    return outline


# --- WFS ------------------------------------------------------------------------------------------
def wfs_features(typename: str, bounds_3857: tuple[float, float, float, float], page: int = 5000):
    """All features of a WFS layer intersecting the bbox, as a GeoDataFrame in EPSG:3857."""
    import geopandas as gpd

    w, s, e, n = bounds_3857
    frames = []
    start = 0
    while True:
        params = {
            "SERVICE": "WFS",
            "VERSION": "2.0.0",
            "REQUEST": "GetFeature",
            "TYPENAMES": typename,
            "SRSNAME": "EPSG:3857",
            "BBOX": f"{w},{s},{e},{n},EPSG:3857",
            "OUTPUTFORMAT": "application/json",
            "COUNT": page,
            "STARTINDEX": start,
        }
        j = get(WFS, params=params).json()
        feats = j.get("features", [])
        if feats:
            frames.append(gpd.GeoDataFrame.from_features(feats, crs="EPSG:3857"))
        log(f"  {typename}: +{len(feats)} (start {start})")
        if len(feats) < page:
            break
        start += page
    if not frames:
        return gpd.GeoDataFrame(geometry=[], crs="EPSG:3857")
    import pandas as pd

    return gpd.GeoDataFrame(pd.concat(frames, ignore_index=True), crs="EPSG:3857")


# --- rasterisation helpers ------------------------------------------------------------------------
def rasterize(shapes, grid: Grid, dtype="uint8", fill=0):
    from rasterio.features import rasterize as rio_rasterize

    shapes = [(g, v) for g, v in shapes if g is not None and not g.is_empty]
    if not shapes:
        return np.full((grid.height, grid.width), fill, dtype=dtype)
    return rio_rasterize(shapes, out_shape=(grid.height, grid.width), transform=grid.transform(), fill=fill, dtype=dtype)


# --- forests --------------------------------------------------------------------------------------
LABEL_FIELDS = ("essence", "tfv", "libelle", "lib_tfv", "code_tfv")


def forest_layer(grid: Grid):
    gdf = wfs_features(BD_FORET, grid.bounds_3857)
    log(f"  BD Forêt: {len(gdf)} polygons; fields: {list(gdf.columns)[:20]}")
    field = next((f for f in LABEL_FIELDS if f in gdf.columns), None)
    if field is None:
        raise RuntimeError(f"No label field in BD Forêt among {list(gdf.columns)}")
    tfv_field = "tfv" if "tfv" in gdf.columns else field

    classes: list[dict] = [{"label": "Hors forêt", "arbres": {}}]
    index: dict[str, int] = {}
    shapes = []
    for geom, label, tfv in zip(gdf.geometry, gdf[field].astype(str), gdf[tfv_field].astype(str)):
        text = label if label and label.lower() not in ("none", "nan", "nc", "") else tfv
        shares = tree_shares(text) or tree_shares(tfv)
        if not shares and not any(k in tfv.lower() for k in ("forêt", "foret", "peupleraie", "lande")):
            continue  # not a forest formation (e.g. formation herbacée)
        key = text
        if key not in index:
            if len(classes) >= 250:
                key = "Autre forêt"
                if key not in index:
                    index[key] = len(classes)
                    classes.append({"label": key, "arbres": {}})
            else:
                index[key] = len(classes)
                classes.append({"label": key, "arbres": shares})
        shapes.append((geom, index[key]))
    raster = rasterize(shapes, grid)
    return raster, classes


def masque_layer(grid: Grid):
    gdf = wfs_features(MASQUE, grid.bounds_3857)
    log(f"  Masque Forêt: {len(gdf)} polygons; fields: {list(gdf.columns)[:12]}")
    return rasterize(((g, 1) for g in gdf.geometry), grid)


# --- terrain --------------------------------------------------------------------------------------
def dem_layer(grid: Grid, chunk: int = 1000) -> np.ndarray:
    import rasterio

    out = np.full((grid.height, grid.width), np.nan, dtype="float32")
    for r0 in range(0, grid.height, chunk):
        for c0 in range(0, grid.width, chunk):
            h = min(chunk, grid.height - r0)
            w = min(chunk, grid.width - c0)
            west = grid.west + c0 * grid.cell
            north = grid.north - r0 * grid.cell
            bbox = f"{west},{north - h * grid.cell},{west + w * grid.cell},{north}"
            params = {
                "SERVICE": "WMS", "VERSION": "1.3.0", "REQUEST": "GetMap", "LAYERS": DEM_LAYER, "STYLES": "",
                "CRS": "EPSG:3857", "BBOX": bbox, "WIDTH": w, "HEIGHT": h, "FORMAT": "image/geotiff",
            }
            r = get(WMSR, params=params)
            with rasterio.MemoryFile(r.content) as mem, mem.open() as ds:
                band = ds.read(1)
                if r0 == 0 and c0 == 0:
                    log(f"  DEM dtype {band.dtype}, range {np.nanmin(band)}–{np.nanmax(band)}, nodata {ds.nodata}")
                if band.dtype == np.uint8:
                    raise RuntimeError("DEM came back as an 8-bit image, not elevations")
                band = band.astype("float32")
                if ds.nodata is not None:
                    band[band == ds.nodata] = np.nan
                band[band < -500] = np.nan
                out[r0 : r0 + h, c0 : c0 + w] = band
    return out


def geology_layer(dep: str, grid: Grid) -> np.ndarray:
    import geopandas as gpd

    url = BRGM_ZIP.format(dep=dep.zfill(3))
    try:
        r = get(url)
    except RuntimeError as e:
        log(f"  BRGM unavailable for {dep}: {e}")
        return np.zeros((grid.height, grid.width), dtype="uint8")
    with tempfile.TemporaryDirectory() as tmp:
        zipfile.ZipFile(io.BytesIO(r.content)).extractall(tmp)
        shp = [p for p in Path(tmp).rglob("*.shp") if "S_FGEOL" in p.name.upper()]
        if not shp:
            log(f"  BRGM: no S_FGEOL layer among {[p.name for p in Path(tmp).rglob('*.shp')]}")
            return np.zeros((grid.height, grid.width), dtype="uint8")
        gdf = gpd.read_file(shp[0]).to_crs("EPSG:3857")
    text_fields = [c for c in gdf.columns if c.upper() in ("DESCR", "LITHOLOGIE", "LITHO", "TYPE", "NATURE", "LEGENDE", "DESCRIPTIO")]
    log(f"  BRGM: {len(gdf)} polygons; fields used {text_fields} (all: {list(gdf.columns)[:20]})")
    shapes = []
    stats: dict[str, int] = {}
    for _, row in gdf.iterrows():
        label = " ".join(str(row[c]) for c in text_fields if row[c] is not None)
        cls = rock_class(label)
        stats[str(cls)] = stats.get(str(cls), 0) + 1
        if cls:
            shapes.append((row.geometry, ROCK_CODES[cls]))
    log(f"  BRGM classes: {stats}")
    return rasterize(shapes, grid)


# --- main -----------------------------------------------------------------------------------------
def build(dep: str, out_dir: Path, ground_cell: float = 100.0) -> dict:
    t0 = time.time()
    dep = dep.upper().zfill(2)
    log(f"== Département {dep}")
    outline = departement_outline(dep)
    lon_min, lat_min, lon_max, lat_max = outline.total_bounds
    grid = make_grid(lon_min, lat_min, lon_max, lat_max, ground_cell)
    log(f"  grid {grid.width} x {grid.height} cells of {ground_cell} m")

    in_dep = rasterize(((g, 1) for g in outline.to_crs("EPSG:3857").geometry), grid)

    forest, classes = forest_layer(grid)
    masque = masque_layer(grid)
    # Recently cleared: in BD Forêt (2007–2018) but not in the 2021–2023 forest mask.
    cleared = (forest > 0) & (masque == 0)
    # Forest in the mask but unknown to BD Forêt: keep it with unknown species.
    unknown_idx = len(classes)
    classes.append({"label": "Forêt (essence inconnue)", "arbres": {}})
    forest = np.where((forest == 0) & (masque == 1), unknown_idx, forest).astype("uint8")
    forest = np.where(cleared, 0, forest).astype("uint8")

    dem = dem_layer(grid)
    slope, aspect = slope_aspect(np.nan_to_num(dem, nan=float(np.nanmean(dem)) if np.isfinite(dem).any() else 0.0), ground_cell)
    rock = geology_layer(dep, grid)
    lis = lisiere_mask(forest > 0)

    payload = encode_layers(forest=forest, rock=rock, altitude=dem, slope=slope, aspect=aspect, lisiere=lis, in_dep=in_dep > 0, cleared=cleared)
    out = out_dir / "habitat"
    out.mkdir(parents=True, exist_ok=True)
    name = f"D{dep.zfill(3)}"
    (out / f"{name}.bin.gz").write_bytes(gzip.compress(payload, compresslevel=9))
    forest_share = float(((forest > 0) & (in_dep > 0)).sum() / max(1, (in_dep > 0).sum()))
    meta = {
        "version": 1,
        "departement": dep,
        "nom": outline.iloc[0].get("nom", dep) if "nom" in outline.columns else dep,
        "width": grid.width,
        "height": grid.height,
        "cellGround": ground_cell,
        "bounds3857": grid.bounds_3857,
        "corners": grid.corners_lonlat(),
        "layers": ["forest:u8", "rock:u8", "altitude:u16", "slope:u8", "aspect:u8", "flags:u8"],
        "rockCodes": ROCK_CODES,
        "classes": classes,
        "stats": {"forestShare": round(forest_share, 3), "clearedCells": int((cleared & (in_dep > 0)).sum())},
        "sources": ["IGN BD Forêt V2", "IGN Masque Forêt 2021-2023", "IGN RGE ALTI", "BRGM BD Charm-50"],
        "builtAt": time.strftime("%Y-%m-%d"),
    }
    (out / f"{name}.json").write_text(json.dumps(meta, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    size = (out / f"{name}.bin.gz").stat().st_size
    log(f"  done in {time.time() - t0:.0f}s: forest {forest_share:.0%}, {len(classes)} classes, {size / 1e6:.2f} MB")
    return meta


def main(argv=None) -> int:
    p = argparse.ArgumentParser()
    p.add_argument("departements", nargs="+")
    p.add_argument("--out", default="out")
    p.add_argument("--cell", type=float, default=100.0)
    a = p.parse_args(argv)
    failed = []
    for d in a.departements:
        try:
            build(d, Path(a.out), a.cell)
        except Exception as e:  # noqa: BLE001
            log(f"!! {d} failed: {type(e).__name__}: {e}")
            failed.append(d)
    if failed:
        log(f"Failed: {failed}")
    return 1 if failed and len(failed) == len(a.departements) else 0


if __name__ == "__main__":
    sys.exit(main())
