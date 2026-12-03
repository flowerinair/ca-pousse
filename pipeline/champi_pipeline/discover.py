"""Print the real layer names / URLs available for the data sources (run in GitHub Actions)."""
import re
import requests

H = {"User-Agent": "ca-pousse-pipeline/0.1"}

def grep(url, pattern, label, limit=60):
    try:
        r = requests.get(url, headers=H, timeout=90)
        print(f"\n### {label} — HTTP {r.status_code}, {len(r.text)} chars")
        names = sorted(set(re.findall(pattern, r.text)))
        for n in names[:limit]:
            print("  ", n)
    except Exception as e:
        print(f"\n### {label} — ERROR {e}")

grep("https://data.geopf.fr/wfs/ows?SERVICE=WFS&REQUEST=GetCapabilities", r"<Name>([^<]*(?i:FOREST|FORET|forêt|foret|PARC|PROTEG|ZNIEFF|ONF)[^<]*)</Name>", "WFS forest-related layers")
grep("https://data.geopf.fr/wms-r/wms?SERVICE=WMS&REQUEST=GetCapabilities", r"<Name>([^<]*(?i:ELEVATION|ALTI|FOREST|FORET)[^<]*)</Name>", "WMS-R elevation/forest layers")
grep("https://data.geopf.fr/wms-r/wms?SERVICE=WMS&REQUEST=GetCapabilities", r"<Format>([^<]*)</Format>", "WMS-R formats", 30)
for u in ["https://infoterre.brgm.fr/telechargements/BDCharm50/GEO050K_HARM_019.zip",
          "http://infoterre.brgm.fr/telechargements/BDCharm50/GEO050K_HARM_019.zip"]:
    try:
        r = requests.head(u, headers=H, timeout=60, allow_redirects=True)
        print(f"\n### BRGM {u} — HTTP {r.status_code} {r.headers.get('content-type')} {r.headers.get('content-length')}")
    except Exception as e:
        print(f"\n### BRGM {u} — ERROR {e}")
grep("https://geoservices.brgm.fr/geologie?SERVICE=WFS&REQUEST=GetCapabilities", r"<Name>([^<]*)</Name>", "BRGM WFS")
r = requests.get("https://api.gbif.org/v1/occurrence/search?scientificName=Boletus%20edulis&country=FR&limit=0", headers=H, timeout=60)
print("\n### GBIF Boletus edulis FR count:", r.json().get("count"))
r = requests.get("https://api.gbif.org/v1/occurrence/search?country=FR&taxonKey=5&limit=0&hasCoordinate=true", headers=H, timeout=60)
print("### GBIF all Fungi FR count:", r.json().get("count"))
