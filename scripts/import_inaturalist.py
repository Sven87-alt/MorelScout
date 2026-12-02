#!/usr/bin/env python3
"""Stage iNaturalist Morchella observations for MorelScout, without publishing them.

Usage: python scripts/import_inaturalist.py --pages 5 --output historical-data/inaturalist_candidates.csv
Requires Python 3 standard library only. Rate-limited to <= 1 request/second.
"""
import argparse
import csv
import json
import pathlib
import time
import urllib.parse
import urllib.request

API = "https://api.inaturalist.org/v1/observations"
FIELDS = ["source", "source_id", "scientific_name", "country", "latitude", "longitude",
          "uncertainty_m", "event_date", "license", "rights_holder", "citation",
          "generalization", "issues", "source_url"]
# Geographic country boundaries are deliberately NOT inferred from coordinates.
COUNTRIES = {"DE": "Germany", "AT": "Austria", "CH": "Switzerland"}
ALLOWED = {"cc0": "CC0 1.0", "cc-by": "CC BY 4.0"}


def get(url):
    request = urllib.request.Request(url, headers={"User-Agent": "MorelScout-research/0.1 (open observation metadata; source attribution preserved)", "Accept": "application/json"})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(request, timeout=35) as response:
                return json.load(response)
        except Exception:
            if attempt == 2:
                raise
            time.sleep(3 * (attempt + 1))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--pages", type=int, default=5, help="Maximum 200-record pages per country, max 20")
    parser.add_argument("--output", default="historical-data/inaturalist_candidates.csv")
    args = parser.parse_args()
    if not 1 <= args.pages <= 20:
        parser.error("--pages must be 1..20")
    records, seen = [], set()
    for country, name in COUNTRIES.items():
        # Bounding boxes restrict API volume; the country name is not a legal boundary check.
        bounds = {"DE": (47.2, 5.8, 55.1, 15.1),
                  "AT": (46.3, 9.5, 49.1, 17.2),
                  "CH": (45.7, 5.9, 47.9, 10.6)}[country]
        for page in range(1, args.pages + 1):
            params = {"taxon_name": "Morchella", "quality_grade": "research",
                      "geo": "true", "per_page": 200, "page": page,
                      "swlat": bounds[0], "swlng": bounds[1],
                      "nelat": bounds[2], "nelng": bounds[3],
                      "order_by": "id", "order": "desc"}
            data = get(API + "?" + urllib.parse.urlencode(params))
            for obs in data.get("results", []):
                oid = str(obs.get("id", ""))
                if not oid or oid in seen:
                    continue
                seen.add(oid)
                license_code = (obs.get("license_code") or "").lower()
                if license_code not in ALLOWED:
                    continue
                if obs.get("obscured") or obs.get("geoprivacy") in ("obscured", "private"):
                    continue
                if obs.get("taxon", {}).get("name", "").split(" ")[0] != "Morchella":
                    continue
                location = obs.get("location")
                if not location:
                    continue
                try:
                    lat, lon = map(float, location.split(","))
                except (ValueError, TypeError):
                    continue
                uncertainty = obs.get("positional_accuracy")
                if uncertainty is None or not isinstance(uncertainty, (int, float)) or uncertainty <= 0:
                    continue
                observer = (obs.get("user") or {}).get("login", "")
                records.append({
                    "source": "iNaturalist", "source_id": oid,
                    "scientific_name": obs["taxon"]["name"], "country": country,
                    "latitude": lat, "longitude": lon, "uncertainty_m": uncertainty,
                    "event_date": obs.get("observed_on") or "",
                    "license": ALLOWED[license_code], "rights_holder": observer,
                    "citation": "iNaturalist observation " + oid + " by " + observer,
                    "generalization": "", "issues": "STAGING_ONLY;COUNTRY_BBOX_NOT_VERIFIED;CHECK_GBIF_DUPLICATE",
                    "source_url": "https://www.inaturalist.org/observations/" + oid
                })
            print(name, "page", page, "candidates", len(records), flush=True)
            if len(data.get("results", [])) < 200:
                break
            time.sleep(1.1)
    target = pathlib.Path(args.output)
    target.parent.mkdir(parents=True, exist_ok=True)
    with target.open("w", newline="", encoding="utf-8") as file:
        writer = csv.DictWriter(file, fieldnames=FIELDS)
        writer.writeheader()
        writer.writerows(records)
    print("Staged", len(records), "records in", target, "(NOT published)")


if __name__ == "__main__":
    main()
