#!/usr/bin/env python3
"""Repariert vorhandene MorelScout-Kacheln lokal und validiert eine separate Kopie."""
import argparse
import json
import runpy
import shutil
import tempfile
from collections import Counter, defaultdict
from pathlib import Path

from osgeo import gdal, ogr

HERE = Path(__file__).resolve().parent
importer = runpy.run_path(str(HERE/'import-habitat-geofabrik.py'))
builder = importer['builder']


def tile_records(path):
    records = json.loads(path.read_text(encoding='utf-8'))
    if not isinstance(records,list) or not records:
        raise ValueError('Ungueltige Eingabekachel: '+str(path))
    return records


def repair(package, output):
    package, output = package.resolve(), output.resolve()
    if output == package or package in output.parents or output.exists():
        raise ValueError('Ausgabe muss ein neues Verzeichnis ausserhalb des Quellpakets sein: '+str(output))
    manifest, files = importer['package_tiles'](package)
    counts_before = Counter()
    counts = Counter()
    signatures = {}
    replaced = set()
    additions = defaultdict(list)
    events = []
    for number,path in enumerate(files,1):
        if number == 1 or number % 50 == 0:
            print(f'Geometriepruefung: {number}/{len(files)} Kacheln',flush=True)
        for record in tile_records(path):
            key = record['id']
            signature = importer['record_signature'](record)
            if key in signatures:
                if signatures[key] != signature:
                    raise ValueError('Widerspruechliche Exemplare desselben Objekts: '+key)
                continue
            signatures[key] = signature
            kind = record['kind']
            counts_before[kind] += 1
            try:
                geom = ogr.CreateGeometryFromJson(json.dumps(record['geometry'],allow_nan=False))
                problem = builder['outline_problem'](geom)
            except (RuntimeError,TypeError,ValueError) as exc:
                geom, problem = None, str(exc) or 'Umriss nicht lesbar'
            if problem:
                event = {'id':key,'originalTile':path.stem,'reason':problem}
                try:
                    if geom is None:
                        raise ValueError(problem)
                    geometry, fixed, _ = builder['export_outline'](geom)
                except ValueError as exc:
                    event.update(action='excluded',repairError=str(exc))
                    replaced.add(key)
                    events.append(event)
                    continue
                replacement = {**record,'geometry':geometry}
                replaced.add(key)
                for tile in builder['tiles'](builder['envelope'](fixed)):
                    additions[tile].append(replacement)
                event['action'] = 'repaired'
                events.append(event)
            counts[kind] += 1
    # Rebuild only affected memberships. Copy unchanged tiles byte-for-byte.
    output.parent.mkdir(parents=True,exist_ok=True)
    version = manifest['version']+'-repaired'
    with tempfile.TemporaryDirectory(dir=output.parent) as directory:
        staged = Path(directory)/'package'
        target = staged/version
        target.mkdir(parents=True)
        for path in files:
            rows = tile_records(path)
            added = additions.pop(path.stem,[])
            kept = [record for record in rows if record['id'] not in replaced]
            if not added and len(kept) == len(rows):
                shutil.copyfile(path,target/path.name)
            elif kept or added:
                builder['write_json'](target/path.name,kept+added)
        for tile,records in additions.items():
            builder['write_json'](target/(tile+'.json'),records)
        manifest.update(version=version,counts=dict(counts),tiles=sorted(p.stem for p in target.glob('*.json')))
        builder['write_json'](staged/'manifest.json',manifest)
        print(f'Abschlussvalidierung: {len(manifest["tiles"])} Kacheln',flush=True)
        _,stats = importer['validate_package'](staged)
        report = {'inputVersion':version.removesuffix('-repaired'),'inputCounts':dict(counts_before),
                  'inputTiles':len(files),'output':stats,'actions':dict(Counter(e['action'] for e in events)),
                  'objects':events}
        builder['write_json'](staged/'geometry-repair-report.json',report)
        staged.rename(output)
    return stats, report['actions']


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('package',type=Path,nargs='?',help='Verzeichnis mit manifest.json oder die Manifestdatei')
    parser.add_argument('--output',type=Path,help='Neues Ausgabeverzeichnis')
    args = parser.parse_args(argv)
    gdal.UseExceptions()
    ogr.UseExceptions()
    if not ogr.GetGEOSVersionMajor():
        raise ValueError('GDAL mit GEOS erforderlich. Bitte QGIS LTR verwenden.')
    package = args.package
    if package is None:
        candidates = sorted((HERE.parent/'habitat-import-output').rglob('habitat-data-deutschland/manifest.json'))
        if len(candidates) != 1:
            paths = '\n'.join(str(p.parent) for p in candidates)
            raise ValueError('Bitte den Ordner habitat-data-deutschland mit manifest.json angeben.'
                             + ('\nGefunden:\n'+paths if paths else '\nKein vorhandenes Deutschland-Paket gefunden.'))
        package = candidates[0].parent
    elif package.name == 'manifest.json':
        package = package.parent
    output = args.output or package.with_name(package.name+'-repariert')
    stats,actions = repair(package,output)
    print(json.dumps({'output':str(output.resolve()),'actions':actions,**stats},ensure_ascii=False,indent=2))


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, RuntimeError, KeyError) as exc:
        raise SystemExit('Reparaturfehler: '+str(exc))
