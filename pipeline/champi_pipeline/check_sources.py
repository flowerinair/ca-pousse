"""Make one real call to each data source and print a status table.

Usage:  python -m champi_pipeline.check_sources
No key needed. Run it on your computer or in GitHub Actions (the build sandbox may block the network).
"""

from __future__ import annotations

import sys
from dataclasses import dataclass
from typing import Callable

import requests

LAT, LON = 45.25, 1.77  # a forested point in Corrèze, used only for testing
TIMEOUT = 30
HEADERS = {"User-Agent": "ca-pousse-pipeline/0.1 (personal non-commercial project)"}


@dataclass
class Check:
    name: str
    url: str
    validate: Callable[[requests.Response], str]


def _json(r: requests.Response) -> dict:
    r.raise_for_status()
    return r.json()


def open_meteo(r: requests.Response) -> str:
    j = _json(r)
    days = j["daily"]["time"]
    soil = j.get("hourly", {}).get("soil_temperature_6cm", [])
    soil_ok = any(v is not None for v in soil)
    return f"{len(days)} jours (30 passés + prévisions), température du sol : {'oui' if soil_ok else 'NON'}"


def gbif(r: requests.Response) -> str:
    j = _json(r)
    lic = {res.get("license", "?") for res in j.get("results", [])}
    return f"{j['count']} observations de Boletus edulis en France ; licences vues : {', '.join(sorted(lic))}"


def geopf_alti(r: requests.Response) -> str:
    j = _json(r)
    return f"altitude {j['elevations'][0]['z'] if isinstance(j['elevations'][0], dict) else j['elevations'][0]} m"


def wmts_tile(r: requests.Response) -> str:
    r.raise_for_status()
    return f"tuile {r.headers.get('content-type')} ({len(r.content)} octets)"


def wfs_caps(r: requests.Response) -> str:
    r.raise_for_status()
    text = r.text
    found = [n for n in ("BDFORET_V2", "MASQUE_FORET", "FORETS.PUBLIQUES") if n.lower() in text.lower()]
    return "couches trouvées : " + (", ".join(found) if found else "aucune des couches attendues — chercher les nouveaux noms")


def soilgrids_wcs(r: requests.Response) -> str:
    r.raise_for_status()
    return "service WCS du pH joignable"


CHECKS = [
    Check(
        "Open-Meteo (30 j passés + 8 j)",
        f"https://api.open-meteo.com/v1/forecast?latitude={LAT}&longitude={LON}&daily=precipitation_sum,et0_fao_evapotranspiration"
        "&hourly=soil_temperature_6cm,soil_moisture_3_to_9cm&past_days=30&forecast_days=8&timezone=Europe/Paris",
        open_meteo,
    ),
    Check("GBIF occurrences", "https://api.gbif.org/v1/occurrence/search?scientificName=Boletus%20edulis&country=FR&limit=20", gbif),
    Check(
        "IGN altitude (Géoplateforme)",
        f"https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevation.json?lon={LON}&lat={LAT}&resource=ign_rge_alti_wld&zonly=true",
        geopf_alti,
    ),
    Check(
        "IGN Plan (fond de carte)",
        "https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&STYLE=normal"
        "&TILEMATRIXSET=PM&TILEMATRIX=12&TILEROW=1459&TILECOL=2068&FORMAT=image/png",
        wmts_tile,
    ),
    Check("IGN WFS (BD Forêt, Masque Forêt)", "https://data.geopf.fr/wfs/ows?SERVICE=WFS&REQUEST=GetCapabilities", wfs_caps),
    Check("SoilGrids WCS (pH)", "https://maps.isric.org/mapserv?map=/map/phh2o.map&SERVICE=WCS&VERSION=2.0.1&REQUEST=GetCapabilities", soilgrids_wcs),
]


def main() -> int:
    failures = 0
    for c in CHECKS:
        try:
            r = requests.get(c.url, timeout=TIMEOUT, headers=HEADERS)
            print(f"✅ {c.name} : {c.validate(r)}")
        except Exception as e:  # noqa: BLE001 — we want a readable report, not a traceback
            failures += 1
            print(f"❌ {c.name} : {type(e).__name__}: {e}")
    print(f"\n{len(CHECKS) - failures}/{len(CHECKS)} sources joignables")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
