"""Verify an iNaturalist GBIF candidate stream and build MorelScout map tiles."""

import argparse
import collections
import csv
import datetime
import html
import json
import math
import pathlib
import re
import time
import urllib.request
import zipfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
DOWNLOAD = "10.15468/dl.6jxjbb"
ARCHIVE_ROWS = 175058208
DATASET = "50c9509d-22c7-4a22-a47d-8c48425ef4a7"
LICENSES = {
    "CC0_1_0": ("cc0", "https://creativecommons.org/publicdomain/zero/1.0/"),
    "CC_BY_4_0": ("cc-by", "https://creativecommons.org/licenses/by/4.0/"),
}
LORCHELS = set("gyromitra discina paragyromitra pseudodiscina pseudoverpa pseudorhizina neogyromitra maublancomyces piscidiscina melaleucoides fastigiella".split())
# Richard et al. (2015), table I, DOI 10.3852/14-166, supplemented by
# the regional phylogenies cited below. Half-free morels are an app
# display group within the Elata clade.
GROUPS = {
    "half": set("semilibera punctipes populiphila".split()),
    "yellow": set("steppicola diminutiva sceptriformis americana prava esculenta ulmaria vulgaris galilaea castaneae gracilis palazonii nipponensis crassipes".split()),
    "black": set("tomentosa angusticeps septentrionalis brunnea tridentina importuna sextelata snyderi eximia exuberans purpurascens pulchella deliciosa eximioides dunalii norvegiensis laurentiana australiana andinensis aysenina hispaniolensis kaibabensis".split()),
}
ALIASES = {
    "morchella esculentoides": "morchella americana",
    "morchella virginiana": "morchella sceptriformis",
    "morchella cryptica": "morchella ulmaria",
    "morchella frustrata": "morchella tridentina",
    "morchella septimelata": "morchella eximia",
    "morchella capitata": "morchella exuberans",
    "morchella eohespera": "morchella norvegiensis",
    "morchella caroliniana": "neogyromitra caroliniana",
    "mitrophora semilibera": "morchella semilibera",
    "morchella hybrida": "morchella semilibera",
    "ptychoverpa bohemica": "verpa bohemica",
    "peziza venosa": "disciotis venosa",
    "discina venosa": "disciotis venosa",
    "helvella esculenta": "gyromitra esculenta",
    "helvella infula": "paragyromitra infula",
    "helvella gigas": "maublancomyces gigas",
    "helvella grandis": "neogyromitra grandis",
    "gyromitra infula": "paragyromitra infula",
    "gyromitra ambigua": "paragyromitra ambigua",
    "gyromitra gigas": "maublancomyces gigas",
    "discina gigas": "maublancomyces gigas",
    "gyromitra montana": "maublancomyces montanus",
    "discina montana": "maublancomyces montanus",
    "gyromitra californica": "pseudorhizina californica",
    "gyromitra sphaerospora": "pseudorhizina sphaerospora",
    "gyromitra melaleucoides": "pseudodiscina melaleucoides",
    "gyromitra anthracobia": "pseudoverpa anthracobia",
    "gyromitra leucoxantha": "piscidiscina leucoxantha",
    "discina leucoxantha": "piscidiscina leucoxantha",
    "peziza leucoxantha": "piscidiscina leucoxantha",
    "gyromitra caroliniana": "neogyromitra caroliniana",
    "discina caroliniana": "neogyromitra caroliniana",
    "gyromitra fastigiata": "neogyromitra grandis",
    "discina fastigiata": "neogyromitra grandis",
    "gyromitra brunnea": "neogyromitra brunnea",
    "discina brunnea": "neogyromitra brunnea",
    "gyromitra parma": "neogyromitra parma",
    "discina parma": "neogyromitra parma",
    "gyromitra martinii": "neogyromitra martinii",
    "discina martinii": "neogyromitra martinii",
}
BAD_ISSUES = {"COUNTRY_COORDINATE_MISMATCH", "ZERO_COORDINATE", "COORDINATE_INVALID",
              "COORDINATE_OUT_OF_RANGE", "GEODETIC_DATUM_INVALID", "RECORDED_DATE_INVALID"}


def canonical(name):
    pair = " ".join((name or "").lower().split()[:2])
    return ALIASES.get(pair, pair)


def classify(name):
    key = canonical(name)
    genus, _, epithet = key.partition(" ")
    if genus == "morchella":
        return next((group for group, names in GROUPS.items() if epithet in names), "other")
    if genus == "verpa":
        return epithet if epithet in {"bohemica", "conica"} else "verpa"
    if key == "disciotis venosa":
        return "cup"
    if genus in LORCHELS or key in {"paradiscina convoluta", "paradiscina leucoxantha"}:
        return "lorchel"
    return None


def dump(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    temporary.replace(path)


def write_credits(path, records):
    with path.open("w", encoding="utf-8") as file:
        file.write('<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width">'
                   '<title>MorelScout · Fundnachweise</title><h1>MorelScout · Fundnachweise</h1>'
                   '<p><a href="https://doi.org/10.15468/dl.6jxjbb">GBIF-Download</a> · '
                   '<a href="https://doi.org/10.15468/ab3s5x">iNaturalist Research-grade Observations</a></p>'
                   '<p>MorelScout hat die Meldungen gefiltert, Gruppen zugeordnet und Standortangaben bei Bedarf vergröbert.</p><ul>')
        for row in sorted(records, key=lambda row: int(row["gbifId"])):
            attribution = " · ".join(dict.fromkeys(filter(None, row["attribution"].values())))
            file.write(f'<li><a href="{html.escape(row["sourceUrl"])}">{html.escape(row["species"])}</a>'
                       f' · {html.escape(attribution or "iNaturalist contributors")}'
                       f' · <a href="{row["licenseUrl"]}">{row["license"]}</a></li>\n')
        file.write("</ul></html>\n")


def observation_id(value):
    match = re.fullmatch(r"https?://(?:www\.)?inaturalist\.org/observations/(\d+)/?", value or "")
    return match[1] if match else None


def known_ids():
    gbif, inat, fingerprints = set(), set(), set()

    def remember(identifier, original, dataset, name, date, lat, lon):
        if identifier:
            gbif.add(str(identifier))
        original_id = observation_id(original)
        if original_id or (dataset == "iNaturalist" and str(original).isdigit()):
            inat.add(original_id or str(original))
        if name and date and lat not in (None, "") and lon not in (None, ""):
            fingerprints.add((canonical(name), date[:10], round(float(lat), 5), round(float(lon), 5)))

    for path in (ROOT / "morel-occurrences-deutschland" / "tiles").glob("*.json"):
        for row in json.loads(path.read_text(encoding="utf-8")):
            remember(row.get("gbifId"), row.get("occurrenceId") or row.get("occurrenceID"),
                     row.get("datasetKey"), row.get("species"), row.get("eventDate"),
                     row.get("decimalLatitude"), row.get("decimalLongitude"))
    with (ROOT / "historical-data/morelscout_historical_occurrences.csv").open(encoding="utf-8", newline="") as file:
        for row in csv.DictReader(file):
            if "STAGING_ONLY" not in row["issues"] and row["license"] in {"CC0 1.0", "CC BY 4.0"}:
                remember(row.get("gbif_id"), row.get("source_id"), row.get("source"), row.get("scientific_name"),
                         row.get("event_date"), row.get("latitude"), row.get("longitude"))
    return gbif, inat, fingerprints


def verification(ids, path):
    cache = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    pending = sorted(set(ids) - cache.keys(), key=int)
    for offset in range(0, len(pending), 100):
        batch = pending[offset:offset + 100]
        url = "https://api.inaturalist.org/v1/observations/" + ",".join(batch) + "?per_page=200"
        request = urllib.request.Request(url, headers={"User-Agent": "MorelScout GBIF import (repository Sven87-alt/MorelScout)"})
        for attempt in range(4):
            try:
                with urllib.request.urlopen(request, timeout=30) as response:
                    results = json.load(response)["results"]
                break
            except (OSError, ValueError):
                if attempt == 3:
                    raise
                time.sleep(2 ** attempt)
        for identifier in batch:
            cache[identifier] = None
        for result in results:
            if str(result["id"]) not in batch:
                continue
            visible = (result.get("obscured") is False
                       and result.get("geoprivacy") in (None, "open")
                       and "geoprivacy" in result and "taxon_geoprivacy" in result
                       and result["taxon_geoprivacy"] in (None, "open"))
            cache[str(result["id"])] = {
                "visible": visible, "license": result.get("license_code"),
                "location": (result.get("geojson") or {}).get("coordinates") if visible else None,
                "accuracy": result.get("public_positional_accuracy") if visible else None,
                "name": (result.get("taxon") or {}).get("name"),
                "date": result.get("observed_on") if visible else None,
                "research": result.get("quality_grade") == "research",
            }
        dump(path, cache)
        time.sleep(1.1)
    return cache


def coordinates(row):
    try:
        lat, lon = (float(row[key]) for key in ("decimalLatitude", "decimalLongitude"))
    except ValueError:
        return None
    return (lat, lon) if abs(lat) <= 90 and abs(lon) <= 180 and (lat or lon) else None


def archive_quality_reason(row, identifier):
    if not identifier:
        return "missingSourceObservationId"
    if row["datasetKey"] != DATASET:
        return "unexpectedDataset"
    if row["occurrenceStatus"] not in {"PRESENT", "DETECTED"}:
        return "notPresent"
    issues = BAD_ISSUES.intersection(row["issue"].split(";"))
    if issues:
        return "archiveIssue:" + "+".join(sorted(issues))
    if not row["countryCode"]:
        return "missingCountry"
    if not coordinates(row):
        return "missingOrInvalidCoordinates"
    return None


def forecast_baseline_ids(path):
    with zipfile.ZipFile(path) as archive, archive.open(archive.namelist()[0]) as data:
        rows = csv.DictReader((line.decode("utf-8") for line in data), delimiter="\t", quoting=csv.QUOTE_NONE)
        return {row["gbifID"] for row in rows}


def run(args):
    if not args.verify_only and not args.preview and args.rows != ARCHIVE_ROWS:
        raise ValueError(f"Expected {ARCHIVE_ROWS:,} archive rows before integration")
    totals = collections.Counter()
    exclusion_details = collections.Counter()
    breakdown = {key: collections.Counter() for key in ("country", "group", "species", "year", "source", "license", "display")}
    tiles, lorchels = collections.defaultdict(list), collections.defaultdict(list)
    gbif_ids, inat_ids, fingerprints = known_ids()
    seen = set()
    candidates = []
    baseline = forecast_baseline_ids(args.forecast_baseline)
    forecast = {f"{band}-{direction}": {key: [0]*17 for key in ("yellow", "black")}
                for band in ("north", "central", "south") for direction in ("east", "west")}
    with args.candidates.open(encoding="utf-8", newline="") as file:
        for row in csv.DictReader(file, delimiter="\t", quoting=csv.QUOTE_NONE):
            if None in row or not row.get("gbifID"):
                totals["malformedCandidate"] += 1
                continue
            name = row["species"] or row["genus"] or row["scientificName"]
            group = classify(name)
            if not group:
                verbatim = row["verbatimScientificName"]
                group = classify(verbatim)
                if not group:
                    totals["otherTaxa"] += 1
                    continue
                name = verbatim
            totals["targetRecords"] += 1
            identifier = observation_id(row["occurrenceID"])
            license_info = LICENSES.get(row["license"])
            if not license_info:
                totals["excludedLicense"] += 1
                exclusion_details["archiveLicense:" + (row["license"] or "missing")] += 1
                continue
            quality_reason = archive_quality_reason(row, identifier)
            if quality_reason:
                totals["excludedQuality"] += 1
                exclusion_details[quality_reason] += 1
                continue
            date = row["eventDate"]
            try:
                day = datetime.date.fromisoformat(date[:10])
                if day > datetime.date(2026, 12, 1):
                    raise ValueError
            except ValueError:
                totals["excludedDate"] += 1
                continue
            lat, lon = coordinates(row)
            fingerprint = (canonical(name), date[:10], round(lat, 5), round(lon, 5))
            if row["gbifID"] in gbif_ids or identifier in inat_ids or fingerprint in fingerprints:
                totals["duplicateExisting"] += 1
                continue
            candidates.append((identifier, row, name, group, fingerprint))

    source = verification((entry[0] for entry in candidates), args.verification)
    if args.verify_only:
        return
    for identifier, row, name, group, fingerprint in candidates:
        license_code, license_url = LICENSES[row["license"]]
        proof = source.get(identifier)
        if not proof or proof["license"] != license_code:
            totals["excludedSourceLicense"] += 1
            continue
        if not proof["visible"]:
            totals["excludedPrivacy"] += 1
            continue
        if not proof["research"] or proof["date"] != row["eventDate"][:10] or not proof["location"]:
            totals["excludedSourceQuality"] += 1
            continue
        if classify(proof["name"]) != group and canonical(proof["name"]) != canonical(name):
            totals["excludedSourceTaxonomy"] += 1
            continue
        lat, lon = coordinates(row)
        live_lon, live_lat = proof["location"]
        if abs(live_lat - lat) > .000001 or abs(live_lon - lon) > .000001:
            totals["excludedSourceLocation"] += 1
            continue
        author = row["rightsHolder"] or row["recordedBy"]
        if not author and license_code == "cc-by":
            totals["excludedAttribution"] += 1
            continue
        if identifier in seen or fingerprint in seen:
            totals["duplicateArchive"] += 1
            continue
        seen.update((identifier, fingerprint))
        try:
            original = float(row["coordinateUncertaintyInMeters"])
        except ValueError:
            original = float("nan")
        live = proof["accuracy"]
        uncertainty = max(original, live) if math.isfinite(original) and original > 0 and live and live > 0 else None
        display = "point" if uncertainty is not None and uncertainty <= 2000 else "region"
        row_data = {
            "gbifId": row["gbifID"], "originalId": row["occurrenceID"],
            "sourceUrl": "https://www.inaturalist.org/observations/" + identifier,
            "gbifUrl": "https://www.gbif.org/occurrence/" + row["gbifID"],
            "species": name, "acceptedScientificName": proof["name"], "scientificName": row["scientificName"],
            "verbatimScientificName": row["verbatimScientificName"], "group": group,
            "datasetKey": DATASET, "countryCode": row["countryCode"], "eventDate": row["eventDate"],
            "citation": "iNaturalist contributors. iNaturalist Research-grade Observations (10.15468/ab3s5x), via GBIF.org (" + DOWNLOAD + ").",
            "license": row["license"], "licenseUrl": license_url,
            "attribution": {"recordedBy": row["recordedBy"], "rightsHolder": row["rightsHolder"]},
            "coordinateUncertaintyInMeters": uncertainty,
            "originalUncertaintyInMeters": original if math.isfinite(original) and original > 0 else None,
        }
        if display == "point":
            row_data.update(decimalLatitude=row["decimalLatitude"], decimalLongitude=row["decimalLongitude"])
        else:
            step = max(.5, math.ceil((uncertainty or 0) / 55000) * .5)
            center = [max(-90, min(90, round(lat / step) * step)), max(-180, min(180, round(lon / step) * step))]
            row_data["region"] = [*center, (uncertainty or 0) + step * 80000]
        key = f"{math.floor((lon if display == 'point' else center[1]) / 5)}_{math.floor((lat if display == 'point' else center[0]) / 5)}"
        (lorchels if group == "lorchel" else tiles)[key].append(row_data)
        totals["newLorchels" if group == "lorchel" else "newMorels"] += 1
        year, month, day = map(int, row["eventDate"][:10].split("-"))
        in_season = (month == 2 and day >= 15) or 3 <= month <= 5 or (month == 6 and day <= 7)
        if (row["countryCode"] == "DE" and display == "point" and group in ("yellow", "black")
                and year >= 2000 and in_season and row["gbifID"] not in baseline):
            # Only use points whose uncertainty circle stays within the forecast bin.
            metres_lat = uncertainty / 110_000
            metres_lon = uncertainty / (110_000 * math.cos(math.radians(lat)))
            if min(abs(lat-50), abs(lat-52)) > metres_lat and abs(lon-11) > metres_lon:
                band = "north" if lat >= 52 else "central" if lat >= 50 else "south"
                direction = "east" if lon >= 11 else "west"
                forecast[f"{band}-{direction}"][group][(month-2)*4+min(3, (day-1)//7)] += 1
                totals["forecastMorels"] += 1
        species = canonical(name).capitalize()
        for field, value in zip(breakdown, (row["countryCode"], group, species, row["eventDate"][:4], DATASET, row["license"], display)):
            breakdown[field][value] += 1

    report = {"download": DOWNLOAD, "archiveRows": args.rows, "counts": totals,
              "archiveExclusionDetails": exclusion_details, "breakdown": breakdown}
    if args.audit_only:
        dump(args.report, report)
        return
    output = args.output
    for name, records in (("tiles", tiles), ("lorchels", lorchels)):
        for key, batch in records.items():
            dump(output / name / (key + ".json"), batch)
    dump(output / "manifest.json", {"download": DOWNLOAD, "tiles": sorted(tiles), "lorchels": sorted(lorchels),
                                   "count": totals["newMorels"], "lorchelCount": totals["newLorchels"]})
    write_credits(output / "credits.html", (row for catalog in (tiles, lorchels) for batch in catalog.values() for row in batch))
    (output / "forecast.js").write_text(
        "// Generated by scripts/import_gbif_morels.py. Historical counts by German forecast region.\n"
        + "export const gbifForecastCounts = " + json.dumps(forecast, separators=(",", ":")) + ";\n",
        encoding="utf-8")
    dump(args.report, report)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("candidates", type=pathlib.Path)
    parser.add_argument("verification", type=pathlib.Path)
    parser.add_argument("report", type=pathlib.Path)
    parser.add_argument("--rows", type=int, required=True)
    parser.add_argument("--forecast-baseline", type=pathlib.Path, required=True)
    parser.add_argument("--output", type=pathlib.Path, default=ROOT / "historical-data" / "gbif-0027699")
    parser.add_argument("--verify-only", action="store_true")
    parser.add_argument("--preview", action="store_true")
    parser.add_argument("--audit-only", action="store_true", help="Write the aggregate report without writing app data")
    run(parser.parse_args())
