"""Calibration, step 1: observations (GBIF) + weather of the 30 days before each one (Open-Meteo archive).

Presences: records of each species of species.json in France, precise to 1 km, dated to the day.
Background ("target group"): records of other fungi, collected the same way. Comparing the two
cancels most of the observer bias (people record where and when they look for mushrooms).

Usage: python -m champi_pipeline.calibrate_fetch --out out/calib [--per-species 150] [--background 1500]
Writes obs.jsonl (one observation per line, with its weather) and fetch_stats.json.
Non-commercial use of Open-Meteo (CC BY 4.0); GBIF records keep their own licence (counted in the stats).
"""

from __future__ import annotations

import argparse
import json
import random
import time
from collections import Counter
from datetime import date, timedelta
from pathlib import Path

import requests

GBIF = "https://api.gbif.org/v1"
ARCHIVE = "https://archive-api.open-meteo.com/v1/archive"
HEADERS = {"User-Agent": "ca-pousse-calibration/0.1 (personal non-commercial project)"}
SPECIES_JSON = Path(__file__).resolve().parents[2] / "app" / "src" / "data" / "species.json"
YEARS = (2012, 2025)
FUNGI_KINGDOM = 5

# Names used to find each species in the GBIF backbone (species.json ids → scientific name).
GBIF_NAMES = {
    "boletus_edulis": "Boletus edulis",
    "boletus_aereus": "Boletus aereus",
    "boletus_pinophilus": "Boletus pinophilus",
    "boletus_reticulatus": "Boletus reticulatus",
    "cantharellus_cibarius": "Cantharellus cibarius",
    "craterellus_tubaeformis": "Craterellus tubaeformis",
    "craterellus_cornucopioides": "Craterellus cornucopioides",
    "hydnum_repandum": "Hydnum repandum",
    "morchella_spp": "Morchella",
    "lactarius_deliciosus": "Lactarius deliciosus",
    "lactarius_sanguifluus": "Lactarius sanguifluus",
    "macrolepiota_procera": "Macrolepiota procera",
}

session = requests.Session()
session.headers.update(HEADERS)


def get(url: str, params: dict, tries: int = 4) -> requests.Response:
    for k in range(tries):
        try:
            r = session.get(url, params=params, timeout=60)
            if r.status_code == 429 or r.status_code >= 500:
                time.sleep(5 * (k + 1))
                continue
            return r
        except requests.RequestException:
            time.sleep(5 * (k + 1))
    raise RuntimeError(f"{url} unreachable")


def taxon_key(name: str) -> int:
    r = get(f"{GBIF}/species/match", {"name": name, "kingdom": "Fungi"})
    r.raise_for_status()
    j = r.json()
    if "usageKey" not in j:
        raise RuntimeError(f"GBIF: {name} not found")
    return int(j.get("acceptedUsageKey") or j["usageKey"])


BASE_FILTER = {
    "country": "FR",
    "hasCoordinate": "true",
    "hasGeospatialIssue": "false",
    "coordinateUncertaintyInMeters": "0,1000",
    "occurrenceStatus": "PRESENT",
}


def licence(raw: str) -> str:
    r = raw.lower()
    if "publicdomain" in r or "cc0" in r:
        return "CC0"
    if "by-nc" in r or "by_nc" in r:
        return "CC BY-NC"
    if "/by/" in r or r.startswith("cc_by_"):
        return "CC BY"
    return raw or "?"


def _records(params: dict) -> list[dict]:
    r = get(f"{GBIF}/occurrence/search", params)
    r.raise_for_status()
    out = []
    for o in r.json().get("results", []):
        ev = (o.get("eventDate") or "")[:10]
        if len(ev) != 10 or not o.get("day"):
            continue
        lat, lon = o.get("decimalLatitude"), o.get("decimalLongitude")
        if lat is None or lon is None or not (41 < lat < 51.5 and -5.5 < lon < 10):
            continue  # metropolitan France only
        out.append(
            {
                "lat": round(lat, 5),
                "lon": round(lon, 5),
                "date": ev,
                "licence": licence(o.get("license") or ""),
                "dataset": o.get("datasetKey"),
                "gbifKey": o.get("key"),
                "taxon": o.get("species") or o.get("genus"),
                "speciesKey": o.get("speciesKey"),
                "genusKey": o.get("genusKey"),
            }
        )
    return out


def sample(filters: dict, n: int, rng: random.Random) -> list[dict]:
    """n records spread over years (random pages inside each year)."""
    years = list(range(YEARS[0], YEARS[1] + 1))
    counts = {}
    for y in years:
        r = get(f"{GBIF}/occurrence/search", {**BASE_FILTER, **filters, "year": y, "limit": 0})
        counts[y] = min(r.json().get("count", 0), 99_000)
    total = sum(counts.values())
    if total == 0:
        return []
    got: dict[tuple, dict] = {}
    for y in years:
        want = round(n * counts[y] / total)
        tries = 0
        while want > 0 and tries < 6:
            tries += 1
            limit = min(300, max(50, want * 2))
            offset = rng.randrange(0, max(1, counts[y] - limit + 1))
            for rec in _records({**BASE_FILTER, **filters, "year": y, "limit": limit, "offset": offset}):
                k = (round(rec["lat"], 3), round(rec["lon"], 3), rec["date"])
                if k not in got:
                    got[k] = rec
                    want -= 1
                    if want <= 0:
                        break
    recs = list(got.values())
    rng.shuffle(recs)
    return recs[:n]


DAILY = "precipitation_sum,temperature_2m_mean,temperature_2m_min,et0_fao_evapotranspiration,wind_speed_10m_max"


def weather(lat: float, lon: float, day: str, cache: dict) -> list[dict] | None:
    """31 days of DailyWeather (same fields as the app) ending on `day`."""
    lat2, lon2 = round(lat * 10) / 10, round(lon * 10) / 10  # ~10 km, like the app's weather grid
    key = f"{lat2},{lon2},{day}"
    if key in cache:
        return cache[key]
    end = date.fromisoformat(day)
    start = end - timedelta(days=30)
    params = {
        "latitude": lat2,
        "longitude": lon2,
        "start_date": start.isoformat(),
        "end_date": day,
        "daily": DAILY + ",soil_temperature_0_to_7cm_mean,soil_moisture_0_to_7cm_mean",
        "timezone": "Europe/Paris",
    }
    r = get(ARCHIVE, params)
    soil_daily = True
    if r.status_code == 400:  # daily soil aggregates not offered: use hourly values
        soil_daily = False
        params["daily"] = DAILY
        params["hourly"] = "soil_temperature_0_to_7cm,soil_moisture_0_to_7cm"
        r = get(ARCHIVE, params)
    if r.status_code == 429:
        raise RuntimeError("Open-Meteo daily limit reached")
    if not r.ok:
        cache[key] = None
        return None
    j = r.json()
    d = j["daily"]
    if soil_daily:
        st = d.get("soil_temperature_0_to_7cm_mean")
        sm = d.get("soil_moisture_0_to_7cm_mean")
    else:
        h = j["hourly"]
        st, sm = [], []
        for k in range(len(d["time"])):
            ts = [v for v in h["soil_temperature_0_to_7cm"][24 * k : 24 * k + 24] if v is not None]
            ms = [v for v in h["soil_moisture_0_to_7cm"][24 * k : 24 * k + 24] if v is not None]
            st.append(sum(ts) / len(ts) if ts else None)
            sm.append(sum(ms) / len(ms) if ms else None)
    out = [
        {
            "date": t,
            "precipMm": d["precipitation_sum"][k],
            "tMeanC": d["temperature_2m_mean"][k],
            "tMinC": d["temperature_2m_min"][k],
            "soilTempC": st[k] if st else None,
            "soilMoisture": sm[k] if sm else None,
            "et0Mm": d["et0_fao_evapotranspiration"][k],
            "windMaxKmh": d["wind_speed_10m_max"][k],
            "forecast": False,
        }
        for k, t in enumerate(d["time"])
    ]
    cache[key] = out
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="out/calib")
    ap.add_argument("--per-species", type=int, default=150)
    ap.add_argument("--background", type=int, default=1500)
    ap.add_argument("--seed", type=int, default=42)
    a = ap.parse_args()
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    rng = random.Random(a.seed)
    species_ids = [e["id"] for e in json.loads(SPECIES_JSON.read_text())["especes"]]

    keys = {sid: taxon_key(GBIF_NAMES[sid]) for sid in species_ids if sid in GBIF_NAMES}
    print("GBIF keys:", keys, flush=True)
    rows: list[dict] = []
    for sid, k in keys.items():
        recs = sample({"taxonKey": k}, a.per_species, rng)
        print(f"{sid}: {len(recs)} presences", flush=True)
        rows += [{**r, "kind": "presence", "species": sid} for r in recs]
    bg = sample({"taxonKey": FUNGI_KINGDOM}, int(a.background * 1.3), rng)
    target = set(keys.values())
    bg = [r for r in bg if r["speciesKey"] not in target and r["genusKey"] not in target][: a.background]
    print(f"background: {len(bg)} records of other fungi", flush=True)
    rows += [{**r, "kind": "background", "species": None} for r in bg]

    cache: dict = {}
    stats = Counter()
    with (out / "obs.jsonl").open("w") as f:
        for n, r in enumerate(rows):
            try:
                w = weather(r["lat"], r["lon"], r["date"], cache)
            except RuntimeError as e:
                print("STOP:", e, flush=True)
                stats["stopped_at"] = n
                break
            stats["weather_ok" if w else "weather_missing"] += 1
            if w:
                f.write(json.dumps({**r, "weather": w}) + "\n")
            if n % 200 == 0:
                print(f"weather {n}/{len(rows)}", flush=True)
            time.sleep(0.12)
    licences = Counter(r["licence"] for r in rows)
    (out / "fetch_stats.json").write_text(
        json.dumps(
            {
                "taxonKeys": keys,
                "presences": Counter(r["species"] for r in rows if r["kind"] == "presence"),
                "background": len(bg),
                "licences": licences,
                "datasets": len({r["dataset"] for r in rows}),
                "years": YEARS,
                **stats,
            },
            indent=1,
        )
    )
    print(dict(stats), dict(licences), flush=True)


if __name__ == "__main__":
    main()
