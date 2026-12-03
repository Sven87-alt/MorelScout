"""Generate aggregate European presence calendars and a reproducible holdout audit."""
import argparse
from collections import Counter, defaultdict
import csv
from datetime import date
import json
import math
from pathlib import Path
import re

from import_gbif_morels import canonical, classify, BAD_ISSUES, observation_id

ROOT = Path(__file__).resolve().parents[1]
COUNTRIES = set("AD AL AM AT AX AZ BA BE BG BY CH CY CZ DE DK EE ES FI FO FR GB GE GG GR HR HU IE IM IS IT JE KZ LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE SI SK SM TR UA VA XK".split())
GROUPS = {"yellow", "black", "half", "verpa"}
LICENSES = {"CC0 1.0", "CC BY 4.0", "CC0_1_0", "CC_BY_4_0"}
HOLDOUT = 2023


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def write(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":"), sort_keys=True) + "\n", encoding="utf-8")


def number(value):
    try:
        n = float(value)
        return n if math.isfinite(n) else None
    except (ValueError, TypeError):
        return None


def time_grade(value, year):
    value = value or ""
    if re.fullmatch(r"\d{4}-\d{2}-\d{2}(?:T[^/]+)?", value):
        try:
            day = date.fromisoformat(value[:10])
            if 1800 <= day.year <= 2026:
                return day.year, "day", day
        except ValueError:
            pass
    match = re.match(r"^(\d{4})(?:$|[-/])", value)
    year = match[1] if match else str(year or "")
    return (int(year) if year.isdigit() else None), ("month" if re.fullmatch(r"\d{4}-(0[1-9]|1[0-2])", value)
                                                       else "year" if value == year or not value and year
                                                       else "interval-or-unknown"), None


def geo_grade(lat, lon, uncertainty, protected, region):
    if protected:
        return "protected"
    if region:
        return "regional"
    if lat is None or lon is None or abs(lat) > 90 or abs(lon) > 180 or (not lat and not lon):
        return "missing-or-invalid"
    if uncertainty is None or uncertainty <= 0:
        return "unknown-uncertainty"
    if uncertainty > 2000:
        return "over-2000m"
    return "up-to-100m" if uncertainty <= 100 else "up-to-2000m"


def sources():
    data = ROOT / "historical-data"
    archive = ROOT / "morel-occurrences-deutschland"
    for filename in ["morelscout_historical_occurrences.csv", "inaturalist_candidates.csv", "swissfungi_candidates.csv"]:
        with (data / filename).open(encoding="utf-8", newline="") as stream:
            for row in csv.DictReader(stream):
                yield filename, {
                    "gbifId": row.get("gbif_id"), "originalId": row.get("source_id"),
                    "species": row.get("scientific_name"), "countryCode": row.get("country"),
                    "decimalLatitude": row.get("latitude"), "decimalLongitude": row.get("longitude"),
                    "coordinateUncertaintyInMeters": row.get("uncertainty_m"), "eventDate": row.get("event_date"),
                    "license": row.get("license"), "attribution": row.get("rights_holder"),
                    "datasetKey": row.get("dataset"), "gbifIssues": (row.get("issues") or "").split(";"),
                    "coordinateEvidence": [row.get("generalization")] if row.get("generalization") else [],
                }
    for tile in read(archive / "manifest.json")["tiles"].values():
        yield from ((archive.name, row) for row in read(archive / tile["file"]))
    yield from ((archive.name, row) for row in read(archive / "nicht-indexierbar.json"))
    archive = data / "gbif-0027699"
    for directory in ("tiles", "lorchels"):
        for tile in sorted((archive / directory).glob("*.json")):
            yield from ((archive.name + "/" + directory, row) for row in read(tile))


def cell(lat, lon):
    return math.floor(lat / 2), math.floor(lon / 2)


def representative_week(day):
    return (date(2000, day.month, day.day).timetuple().tm_yday - 1) // 7


def has_attribution(value):
    if isinstance(value, dict):
        return any(str(value.get(key) or "").strip() for key in ("recordedBy", "rightsHolder"))
    return bool(str(value or "").strip())


def inventory():
    rows, eligible, duplicate_count = Counter(), [], 0
    seen = set()
    for channel, row in sources():
        species = canonical(row.get("species") or row.get("acceptedScientificName") or row.get("scientificName") or "")
        group = row.get("group") or classify(species)
        group = "verpa" if group in {"bohemica", "conica"} else group
        country = (row.get("countryCode") or "?").upper()
        year, temporal, day = time_grade(row.get("eventDate"), row.get("year"))
        lat, lon, uncertainty = map(number, (row.get("decimalLatitude"), row.get("decimalLongitude"), row.get("coordinateUncertaintyInMeters")))
        flags = set(row.get("gbifIssues") or [])
        evidence = row.get("coordinateEvidence") or []
        protected = bool(evidence) if channel.endswith(".csv") else any(
            re.search("generalis|zurückgehalten|withheld|obscur|sensitive", str(item), re.I) for item in evidence)
        protected = protected or any(re.search("withheld|obscur|sensitive|generaliz", flag, re.I) for flag in flags)
        geo = geo_grade(lat, lon, uncertainty, protected, row.get("region"))
        point_ok = geo in {"up-to-100m", "up-to-2000m"}
        # No exact coordinates in the report. Staging and sensitive rows
        # contribute to inventory totals but never to the geographical index.
        spatial = None
        if not protected and "candidates.csv" not in channel:
            spatial = row.get("region") or ([lat, lon] if geo in {"up-to-100m", "up-to-2000m"} else None)
        square = cell(*spatial[:2]) if spatial else None
        rows[(channel, country, ",".join(map(str, square)) if square else "?", species or "?", str(year or "?"), temporal, geo, group or "other")] += 1
        if not (country in COUNTRIES and square and point_ok and day and 2000 <= year < 2026
                and group in GROUPS and row.get("license") in LICENSES
                and (row["license"] in {"CC0 1.0", "CC0_1_0"} or has_attribution(row.get("attribution")))
                and "candidates.csv" not in channel and "STAGING_ONLY" not in flags
                and not (flags & BAD_ISSUES) and row.get("basisOfRecord") != "MATERIAL_SAMPLE"
                and 34 <= lat <= 83 and -32 <= lon <= 60):
            continue
        ids = {("content", species, day.isoformat(), round(lat, 5), round(lon, 5))}
        if row.get("gbifId"):
            ids.add(("gbif", str(row["gbifId"])))
        original = observation_id(row.get("originalId") or row.get("occurrenceID") or row.get("sourceUrl"))
        if original:
            ids.add(("inat", original))
        if seen & ids:
            duplicate_count += 1
            seen.update(ids)
            continue
        seen.update(ids)
        eligible.append((square, group, year, representative_week(day), country, day.month))
    return rows, eligible, duplicate_count


def weighted_windows(evidence):
    units = defaultdict(set)
    for square, group, year, week, *_ in evidence:
        units[square, group, year].add(week)
    models = defaultdict(set)
    for (y, x), group, year in units:
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                models[y+dy, x+dx].add((y, x, group, year))
    result = {}
    for (y, x), keys in sorted(models.items()):
        group_windows = {}
        for group in sorted(GROUPS):
            local = [((yy, xx), year) for yy, xx, g, year in keys if g == group]
            if len(local) < 8 or len({year for _, year in local}) < 4 or len({square for square, _ in local}) < 2:
                continue
            histogram = [0.] * 53
            for square, year in sorted(local):
                weeks = units[square, group, year]
                for week in sorted(weeks):
                    histogram[week] += 1 / len(weeks)
            window = next(((start, length) for length in range(1, 21) for start in range(53)
                           if sum((histogram * 2)[start:start+length]) + 1e-8 >= .75 * len(local)), None)
            if window:
                group_windows[group] = [*window, len(local), len({year for _, year in local})]
        if group_windows:
            result[f"{y},{x}"] = group_windows
    return result


def monthly_history(evidence):
    units = defaultdict(set)
    for (y, x), group, year, _, _, month in evidence:
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                units[(y+dy, x+dx), group].add((y, x, year, month))
    history = defaultdict(dict)
    for ((y, x), group), observations in units.items():
        if len({year for _, _, year, _ in observations}) < 2:
            continue
        months = Counter(month for _, _, _, month in observations)
        history[f"{y},{x}"][group] = [months[month] for month in range(1, 13)]
    return dict(history)


def spatial_holdout(square):
    # Repeating 4° x 4° blocks, entire blocks excluded from spatial training.
    y, x = square
    return (y // 2 + 2 * (x // 2)) % 5 == 0


def evaluate(models, records):
    result = defaultdict(Counter)
    units = {(square, group, year, week) for square, group, year, week, *_ in records}
    for (y, x), group, _, week in units:
        counter = result[group]
        counter["presenceUnits"] += 1
        window = models.get(f"{y},{x}", {}).get(group)
        if window:
            counter["withWindow"] += 1
            if (week - window[0]) % 53 < window[1]:
                counter["insideWindow"] += 1
            if 9 <= week <= 21:
                counter["marchToMayBaseline"] += 1
    return result


def boundaries(path):
    # Natural Earth 1:50m admin-0, public domain, tag v5.1.2.
    result = []
    for feature in read(path)["features"]:
        properties = feature["properties"]
        code = properties["ISO_A2_EH"]
        if properties["ADMIN"] == "Northern Cyprus":
            code = "CY"
        if code not in COUNTRIES:
            continue
        geom = feature["geometry"]
        polygons = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
        for polygon in polygons:
            xs, ys = zip(*polygon[0])
            box = [min(xs), min(ys), max(xs), max(ys)]
            if box[2] < -32 or box[0] > 60 or box[3] < 34 or box[1] > 83:
                continue
            result.append([code, [round(v, 4) for v in box],
                           [[[round(x, 4), round(y, 4)] for x, y in ring] for ring in polygon]])
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--boundaries", required=True, type=Path)
    args = parser.parse_args()
    rows, evidence, duplicates = inventory()
    train = [row for row in evidence if row[2] < HOLDOUT]
    temporal = [row for row in evidence if row[2] >= HOLDOUT]
    geography = [row for row in train if spatial_holdout(row[0])]
    models = weighted_windows(train)
    spatial_models = weighted_windows([row for row in train if not spatial_holdout(row[0])])
    regions = boundaries(args.boundaries)
    history = monthly_history(evidence)
    write(ROOT / "historical-data/europe-forecast.json", {"countries": regions, "history": history})
    aggregates = read(ROOT / "historical-data/swissfungi_regions.json")
    write(ROOT / "docs/europe-forecast-audit.json", {
        "columns": ["catalog", "country", "2degCell", "taxon", "year", "dateAccuracy", "locationAccuracy", "group", "count"],
        "inventory": [[*key, count] for key, count in sorted(rows.items())],
        "records": sum(rows.values()),
        "swissRegional": {"cells": len(aggregates), "reportedSum": sum(row["count"] for row in aggregates), "used": False},
        "eligibleUnique": len(evidence), "duplicatesInEligibleRecords": duplicates, "training": len(train),
        "eligibleByCountryAndGroup": [[*key, count] for key, count in sorted(Counter((row[4], row[1]) for row in evidence).items())],
        "holdout": {"2023-2025": evaluate(models, temporal), "distinctSpatialBlocks": evaluate(spatial_models, geography)},
        "countryCodes": sorted(COUNTRIES), "modelCells": len(models), "historyCells": len(history),
    })


if __name__ == "__main__":
    main()
