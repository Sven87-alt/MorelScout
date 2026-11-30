#!/usr/bin/env python3
"""Download, classify and validate the local MorelScout habitat data package."""
import argparse
import hashlib
import json
import re
import runpy
import shutil
import sys
import tempfile
from collections import Counter
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from urllib.request import Request, urlopen
from zipfile import ZipFile

from osgeo import gdal, ogr, osr

HERE = Path(__file__).resolve().parent
builder = runpy.run_path(str(HERE / 'build-habitat-catalog.py'))
BASE = 'https://download.geofabrik.de/europe/'
REGIONS = {
    'karlsruhe': ('germany/baden-wuerttemberg/karlsruhe-regbez', 8),
    'brandenburg': ('germany/brandenburg', 12),
    'germany': ('germany', 60),
}
FVA_SOURCE = 'https://www.fva-bw.de/daten-tools/geodaten/open-data'
FVA_DOWNLOAD = 'https://www.fva-bw.de/fileadmin/scripts/forschung/geodaten/download/gpkg/fva_wbk.zip'
TAGS = builder['TAGS']
MiB = 1024**2


def http(url, method='GET'):
    return urlopen(Request(url, method=method, headers={
        'User-Agent': 'MorelScout-Habitatimport/1.0',
    }), timeout=60)


def digest(path, progress=None):
    md5 = hashlib.md5(usedforsecurity=False)
    with path.open('rb') as stream:
        total = path.stat().st_size
        for number,block in enumerate(iter(lambda: stream.read(MiB), b''),1):
            md5.update(block)
            if progress and number % 256 == 0:
                progress(f'MD5: {min(total, number*MiB)/total:.0%}')
    return md5.hexdigest()


def download(url, path, refresh=False, expected=None):
    metadata = path.with_suffix(path.suffix+'.json')
    if path.is_file() and metadata.is_file() and not refresh:
        cached = json.loads(metadata.read_text(encoding='utf-8'))
        if cached['url'] == url and cached['bytes'] == path.stat().st_size and (not expected or digest(path) == expected):
            print(f'Vorhandener Download: {path.name}', flush=True)
            return cached
    print(f'Lade {path.name} ...', flush=True)
    pending = path.with_suffix(path.suffix+'.part')
    try:
        with http(url) as response, pending.open('wb') as target:
            size = int(response.headers.get('Content-Length', 0))
            modified = response.headers.get('Last-Modified')
            now = datetime.now(timezone.utc).date()
            date = parsedate_to_datetime(modified).date() if modified else now
            total = 0
            for chunk in iter(lambda: response.read(MiB), b''):
                target.write(chunk)
                total += len(chunk)
                if total // (32*MiB) != (total-len(chunk)) // (32*MiB):
                    print(f'  {total // MiB} MiB'+(f' von {size // MiB}' if size else ''), flush=True)
        if total == 0 or (size and total != size) or (expected and digest(pending) != expected):
            raise ValueError('Download unvollstaendig oder Pruefsumme stimmt nicht: '+path.name)
        pending.replace(path)
        result = {'url':url, 'bytes':total, 'date':date.isoformat(), 'dateBasis':'HTTP Last-Modified' if modified else 'Abrufdatum'}
        if expected:
            result['md5'] = expected
        builder['write_json'](metadata,result)
        return result
    finally:
        pending.unlink(missing_ok=True)


def parse_poly(path):
    """Read Geofabrik's Osmosis polygon, including exclusions."""
    polygon = ogr.Geometry(ogr.wkbMultiPolygon)
    exclusions = []
    with path.open(encoding='utf-8-sig') as stream:
        next(stream)
        for header in stream:
            header = header.strip()
            if header == 'END':
                break
            ring = ogr.Geometry(ogr.wkbLinearRing)
            for line in stream:
                if line.strip() == 'END':
                    break
                x, y = map(float,line.split())
                ring.AddPoint_2D(x,y)
            ring.CloseRings()
            if ring.GetPointCount() < 4:
                raise ValueError('Ungueltiger Ring in der Geofabrik-Grenze')
            part = ogr.Geometry(ogr.wkbPolygon)
            part.AddGeometry(ring)
            if header.startswith('!'):
                exclusions.append(part)
            else:
                polygon.AddGeometry(part)
    if polygon.IsEmpty():
        raise ValueError('Leere Geofabrik-Grenze')
    result = polygon.UnionCascaded()
    for part in exclusions:
        result = result.Difference(part)
    if not result.IsValid():
        result = result.MakeValid()
    result = builder['polygonal'](result)
    if result.IsEmpty() or not result.IsValid():
        raise ValueError('Geofabrik-Grenze konnte nicht geprueft werden')
    return result


def output_layer(path):
    dataset = ogr.GetDriverByName('GPKG').CreateDataSource(str(path))
    layer = dataset.CreateLayer('habitats',builder['crs'](4326),ogr.wkbMultiPolygon)
    layer.StartTransaction()
    for key in ('source_id',*TAGS):
        layer.CreateField(ogr.FieldDefn(key,ogr.OFTString))
    return dataset,layer


def add_feature(layer, identity, tags, geom, quality=None):
    invalid = not geom.IsValid()
    if invalid:
        try:
            geom = geom.MakeValid()
        except RuntimeError:
            geom = None
    geom = builder['polygonal'](geom) if geom else None
    if geom is None or geom.IsEmpty() or not geom.IsValid():
        if quality is not None:
            quality['geometryRejected'] += 1
            quality.setdefault('geometryIssues',[]).append({'id':identity,'reason':'invalid or non-polygon after repair'})
        return False
    if invalid and quality is not None:
        quality['geometryRepaired'] += 1
    feature = ogr.Feature(layer.GetLayerDefn())
    feature.SetField('source_id',identity)
    for key in TAGS:
        if tags.get(key):
            feature.SetField(key,str(tags[key]))
    feature.SetGeometry(ogr.ForceToMultiPolygon(geom))
    layer.CreateFeature(feature)
    return True


def osm_classes(fields, include_other_orchards=False):
    if fields.get('area') == 'no':
        return []
    landuse = fields.get('landuse')
    wood = landuse == 'forest' or fields.get('natural') == 'wood'
    result = []
    if landuse == 'orchard' and fields.get('orchard') == 'meadow_orchard':
        result.append('orchard')
    elif landuse == 'orchard' and include_other_orchards:
        result.append('otherOrchard')
    if wood and fields.get('leaf_type') == 'needleleaved':
        result.append('conifer')
    if wood and fields.get('flood_prone') == 'yes':
        result.append('potentialFloodplain')
    if landuse == 'meadow':
        result.append('meadow')
    return result


def extract_osm(pbf, working, *, include_other_orchards=False, quality=None, water_index=None, progress=None):
    kinds = ('orchard','conifer','potentialFloodplain','meadow')
    if include_other_orchards:
        kinds += ('otherOrchard',)
    if water_index:
        kinds += ('woodlandCandidates',)
    paths = {kind:working / (kind+'.gpkg') for kind in kinds}
    outputs = {kind:output_layer(path) for kind,path in paths.items()}
    cfg = working / 'osmconf.ini'
    water_config = ',waterway' if water_index else ''
    lines = ''.join(f'[{layer}]\nosm_id=yes\nother_tags=no\nattributes=waterway,name\n'
                    for layer in ('lines','multilinestrings')) if water_index else ''
    cfg.write_text('closed_ways_are_polygons=landuse,natural'+water_config+'\n'
                   '[multipolygons]\nosm_id=yes\nother_tags=no\nattributes='+
                   ','.join(('area','landuse','natural','water','waterway',*TAGS))+'\n'+lines,encoding='utf-8')
    options = ['CONFIG_FILE='+str(cfg), 'INTERLEAVED_READING=YES']
    osm = gdal.OpenEx(str(pbf),gdal.OF_VECTOR | gdal.OF_READONLY,allowed_drivers=['OSM'],open_options=options)
    if osm is None:
        raise ValueError('OSM-Datei konnte nicht gelesen werden')
    osm.ExecuteSQL('SET interest_layers = multipolygons'+(',lines,multilinestrings' if water_index else ''))
    counts = Counter()
    water_kind = water_index.classify if water_index else None
    processed = 0
    while True:
        feature, layer = osm.GetNextFeature()
        if feature is None:
            break
        processed += 1
        if progress and processed % 10000 == 0:
            for _, output in outputs.values():
                output.CommitTransaction()
                output.StartTransaction()
            if water_index:
                water_index.finish()
                water_index.layer.StartTransaction()
            progress(f'OSM: {processed} Objekte verarbeitet, {sum(counts.values())} Habitat-Zuordnungen')
        polygon = layer.GetName() == 'multipolygons'
        fields = feature.items()
        geometry = feature.GetGeometryRef()
        if geometry is None or geometry.IsEmpty():
            if quality is not None and osm_classes(fields,include_other_orchards):
                quality['geometryMissing'] += 1
            continue
        way = fields.get('osm_way_id') or (fields['osm_id'] if layer.GetName() == 'lines' else None)
        identity = 'way/'+way if way else 'relation/'+str(fields['osm_id'])
        if water_kind and (kind := water_kind(fields,polygon)):
            water_index.add(kind,identity,geometry,fields)
        if not polygon:
            continue
        classes = osm_classes(fields,include_other_orchards)
        wood = fields.get('landuse') == 'forest' or fields.get('natural') == 'wood'
        if (water_index and wood and fields.get('area') != 'no' and 'potentialFloodplain' not in classes
                and fields.get('leaf_type') in {'broadleaved','mixed'}):
            classes.append('woodlandCandidates')
        for kind in classes:
            if add_feature(outputs[kind][1],identity,fields,geometry.Clone(),quality):
                counts[kind] += 1
    for dataset,layer in outputs.values():
        layer.CommitTransaction()
    del dataset,layer
    outputs.clear()
    if progress:
        progress(f'OSM: {processed} Objekte verarbeitet')
    for kind in kinds:
        print(f'OSM {kind}: {counts[kind]}',flush=True)
    if any(not counts[kind] for kind in ('conifer','meadow')) or not counts['orchard'] + counts['otherOrchard']:
        raise ValueError('Eine OSM-Eingangskategorie war leer. Quelle und GDAL-Tags pruefen.')
    return paths


def extract_fva(archive,working,footprint,quality=None):
    path = working / 'floodplain.gpkg'
    writer,output = output_layer(path)
    grouped = {}
    with ZipFile(archive) as zipped:
        files = [name for name in zipped.namelist() if name.lower().endswith('.gpkg')]
        if not files:
            raise ValueError('FVA-ZIP enthaelt kein GeoPackage')
        schemas = 0
        for index,name in enumerate(files):
            local = working / f'fva-{index}.gpkg'
            with zipped.open(name) as source, local.open('wb') as target:
                shutil.copyfileobj(source,target)
            dataset = ogr.Open(str(local))
            for layer in dataset:
                fields = {field.GetName().lower():field.GetName() for field in layer.schema}
                if not {'ffht_code_nr','biotopnr'} <= fields.keys() or layer.GetSpatialRef() is None:
                    continue
                schemas += 1
                source_crs = layer.GetSpatialRef()
                source_crs.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
                wgs84 = builder['crs'](4326)
                region = footprint.Clone()
                region.Transform(osr.CoordinateTransformation(wgs84,source_crs))
                layer.SetSpatialFilter(region)
                transform = osr.CoordinateTransformation(source_crs,wgs84)
                for feature in layer:
                    code = str(feature.GetField(fields['ffht_code_nr']) or '').strip().upper().rstrip('*')
                    identity = feature.GetField(fields['biotopnr'])
                    geom = feature.GetGeometryRef()
                    if code not in {'91E0','91F0'} or identity is None or geom is None or geom.IsEmpty():
                        continue
                    geom = geom.Clone()
                    try:
                        geom.Transform(transform)
                        geom.FlattenTo2D()
                        if not geom.IsValid():
                            geom = geom.MakeValid()
                        geom = builder['polygonal'](geom)
                        if geom.IsEmpty() or not geom.IsValid():
                            raise ValueError('Kein gueltiger FVA-Umriss nach Reparatur')
                    except (RuntimeError, ValueError) as exc:
                        if quality is not None:
                            quality['geometryRejected'] += 1
                            quality.setdefault('geometryIssues',[]).append({'id':f'{identity}-{code}','source':'fva-wbk','reason':str(exc)})
                        continue
                    tags = {'name':feature.GetField(fields['biotopname'])} if 'biotopname' in fields else {}
                    key = f'{identity}-{code}'
                    if key not in grouped:
                        grouped[key] = (tags,[])
                    grouped[key][1].append(geom)
            del dataset
    if not schemas:
        raise ValueError('FVA-Felder FFHT_CODE_NR und BiotopNr fehlen. Offizielle Felddokumentation pruefen.')
    for key,(tags,parts) in grouped.items():
        combined = ogr.Geometry(ogr.wkbMultiPolygon)
        for geom in parts:
            for polygon in builder['polygon_parts'](builder['polygonal'](geom)):
                combined.AddGeometry(polygon)
        if not combined.IsEmpty():
            try:
                geom = combined.UnionCascaded()
                if geom is None:
                    raise ValueError('FVA-Vereinigung ergab keine Geometrie')
            except (RuntimeError, ValueError) as exc:
                if quality is not None:
                    quality['geometryRejected'] += 1
                    quality.setdefault('geometryIssues',[]).append({'id':key,'source':'fva-wbk','reason':str(exc)})
                continue
            add_feature(output,key,tags,geom,quality)
    output.CommitTransaction()
    print(f'FVA Biotope mit LRT 91E0/91F0: {len(grouped)}',flush=True)
    if not grouped:
        raise ValueError('Keine bestaetigten FVA-Auwaldobjekte gefunden. Quelldatei und Filter pruefen.')
    return path


def package_tiles(package):
    manifest = json.loads((package/'manifest.json').read_text(encoding='utf-8'))
    if manifest.get('schema') != 1 or not re.fullmatch(r'[a-zA-Z0-9_-]+',manifest.get('version','')):
        raise ValueError('Ungueltiges Kataster-Manifest')
    version_dir = package/manifest['version']
    if not all(isinstance(tile,str) and re.fullmatch(r'-?\d+_-?\d+',tile) for tile in manifest['tiles']):
        raise ValueError('Ungueltiger Kachelname')
    listed = set(manifest['tiles'])
    actual = {path.stem for path in version_dir.glob('*.json')}
    if actual != listed or len(listed) != len(manifest['tiles']):
        raise ValueError('Kachelliste und exportierte Dateien stimmen nicht ueberein')
    return manifest, sorted(version_dir.glob('*.json'))


def record_signature(record):
    return hashlib.sha256(json.dumps(record,sort_keys=True).encode()).digest()


def validate_package(package, progress=None):
    manifest, files = package_tiles(package)
    checked = {}
    counts = Counter()
    total = (package/'manifest.json').stat().st_size
    largest = 0
    for index, path in enumerate(files,1):
        total += path.stat().st_size
        largest = max(largest,path.stat().st_size)
        rows = json.loads(path.read_text(encoding='utf-8'))
        if not isinstance(rows,list) or not rows:
            raise ValueError('Ungueltige Kachel: '+path.name)
        for record in rows:
            key = record['id']
            kind = record['kind']
            if kind not in {'orchard','otherOrchard','floodplain','potentialFloodplain','coniferMeadow'} or record['source'] not in manifest['sources']:
                raise ValueError('Ungueltige Kategorie oder Quelle: '+key)
            signature = record_signature(record)
            if key not in checked:
                geom = ogr.CreateGeometryFromJson(json.dumps(record['geometry'],allow_nan=False))
                if problem := builder['outline_problem'](geom):
                    raise ValueError(f'Ungueltiger Umriss: {key}. {problem}')
                bounds = builder['envelope'](geom)
                checked[key] = signature,set(builder['tiles'](bounds))
                counts[kind] += 1
            checksum,remaining = checked[key]
            if signature != checksum or path.stem not in remaining:
                raise ValueError('Falsche Kachel oder widerspruechliches Duplikat: '+key)
            remaining.remove(path.stem)
        if progress and (index == len(files) or index % 25 == 0):
            progress(f'Validierung: {index}/{len(files)} Kacheln ({100*index/len(files):.0f} %), {sum(counts.values())} Objekte')
    if any(remaining for _,remaining in checked.values()) or dict(counts) != manifest['counts']:
        raise ValueError('Unvollstaendiger Index oder falsche Flaechenzahlen')
    if not all(counts[kind] for kind in ('floodplain','coniferMeadow')) or not counts['orchard'] + counts['otherOrchard']:
        raise ValueError('Eine Kernkategorie ist im Ergebnis leer. Ursprungsdaten pruefen.')
    return manifest, {'packageBytes':total,'largestTileBytes':largest,'siteLimitBytes':1_000_000_000,
                      'tiles':len(files),'counts':dict(counts)}


def report(release,region,inputs,validation):
    result = {'region':region,'sources':inputs,'validation':validation}
    builder['write_json'](release/'Pruefbericht.json',result)
    counts = validation['counts']
    if region in {'brandenburg','germany'}:
        title = 'Brandenburg' if region == 'brandenburg' else 'Deutschland'
        authority = ('LfU Brandenburg und BKG (Grenze)' if region == 'brandenburg'
                     else 'Datengrundlage: FVA, www.fva-bw.de (amtliche Biotope in Baden-Württemberg)')
        (release/'Pruefbericht.md').write_text(
            f'# MorelScout-Kataster {title}\n\n'
            + '\n'.join(f'- {name}: {value}' for name,value in counts.items())
            + f'\n- Kacheln: {validation["tiles"]}\n- Paketgroesse: {validation["packageBytes"]} Byte\n'
            + '\n## Datenqualitaet\n\n'
            + '\n'.join(f'- {name}: {value}' for name,value in validation['quality'].items() if name != 'geometryIssues')
            + '\n\nErfassungs- und Abdeckungsluecken sind moeglich. Kartierung ist keine Zugangs- oder Sammelfreigabe.\n'
            + '\n## Quellen\n\n'
            + '\n'.join(f'- {name}: {data["url"]} ({data["date"]})' for name,data in inputs.items())
            + '\n\nOSM: © OpenStreetMap-Mitwirkende, Geofabrik (ODbL 1.0). '
              f'{authority}: DL-DE-BY 2.0. Auswahl und Zuschnitt durch MorelScout.\n',
            encoding='utf-8')
        return
    (release/'Pruefbericht.md').write_text(
        '# MorelScout-Kataster – Importbericht\n\n'
        f'Region: {region}\n\n'
        f'- Streuobst: {counts.get("orchard",0)}\n'
        f'- Amtlich kartierte Auwald-Biotope: {counts.get("floodplain",0)}\n'
        f'- Potenzielle Auwaldstandorte: {counts.get("potentialFloodplain",0)}\n'
        f'- Nadelwald-Wiesen-Übergänge: {counts.get("coniferMeadow",0)}\n'
        f'- Kacheln: {validation["tiles"]}\n'
        f'- Paketgröße: {validation["packageBytes"]:,} Byte\n'
        f'- Größte Kachel: {validation["largestTileBytes"]:,} Byte\n\n'
        'OSM-Daten © OpenStreetMap-Mitwirkende, ODbL 1.0. Geofabrik-Extrakt. Die daraus abgeleitete '
        'OSM-Datenbank unterliegt den Weitergabepflichten der ODbL. '
        '[Namensnennung und Lizenz](https://www.openstreetmap.org/copyright)\n\n'
        'Datengrundlage: FVA, www.fva-bw.de. Datenlizenz Deutschland – Namensnennung – Version 2.0. '
        'Auswahl der kartierten Biotope mit LRT 91E0 oder 91F0 und Zusammenführung zugehöriger Teilflächen. '
        'Der jeweilige LRT kann nur einen Teil eines Biotops belegen. '
        'Die fachliche Quelle beschränkt sich auf Baden-Württemberg. '
        '[FVA Open Data](https://www.fva-bw.de/daten-tools/geodaten/open-data) · '
        '[Lizenz](https://www.govdata.de/dl-de/by-2-0)\n\n'
        'OSM-Überflutungshinweise und amtliche Biotope bleiben getrennt. Überschneidungen sind möglich. '
        'Die Nadelwald-Wiesen-Übergänge sind abgeleitete Suchhinweise. Weiße Flecken können Erfassungslücken sein. '
        'Außerhalb der Geofabrik-Ausschnittsgrenze wechselt MorelScout zur bisherigen Suche.\n',
        encoding='utf-8')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--region',choices=REGIONS,default='karlsruhe')
    parser.add_argument('--offline-germany',action='store_true',help='Deutschland aus lokalen Rohdaten importieren oder fortsetzen')
    parser.add_argument('--output-root',type=Path,help='Ordner habitat-import-output im Offline-Modus')
    parser.add_argument('--refresh',action='store_true',help='FVA-Auszug erneut herunterladen')
    parser.add_argument('--repair',nargs='?',const='',help='Vorhandenes Kataster ohne Download reparieren')
    parser.add_argument('--validate',type=Path,help='Nur ein vorhandenes habitat-data-Verzeichnis pruefen')
    args = parser.parse_args()
    gdal.UseExceptions()
    ogr.UseExceptions()
    osr.UseExceptions()
    if args.offline_germany:
        offline = runpy.run_path(str(HERE/'resume-germany-import.py'))['offline_import']
        offline(args.output_root or HERE.parent/'habitat-import-output')
        return
    if args.repair is not None:
        repair = runpy.run_path(str(HERE/'repair-habitat-catalog.py'))['main']
        repair([args.repair] if args.repair else [])
        return
    if args.validate:
        _, stats = validate_package(args.validate)
        print(json.dumps(stats,indent=2))
        return
    if not ogr.GetDriverByName('OSM') or not ogr.GetGEOSVersionMajor():
        raise ValueError('GDAL benoetigt OSM-Treiber und GEOS. Bitte QGIS LTR verwenden.')
    path, required_gb = REGIONS[args.region]
    root = HERE.parent/'habitat-import-output'
    root.mkdir(exist_ok=True)
    free = shutil.disk_usage(root).free
    if free < required_gb*1024**3:
        raise ValueError(f'Mindestens {required_gb} GiB freien Platz fuer den Import bereitstellen.')
    if args.region != 'brandenburg':
        print('FVA-Lizenz und Hinweise: '+FVA_SOURCE)
        print('Die FVA uebernimmt keine Gewaehrleistung oder Haftung fuer die Daten.')
        if input('FVA-Bedingungen und Namensnennung gemaess Downloadseite akzeptieren? [j/N] ').strip().lower() != 'j':
            raise ValueError('FVA-Bedingungen wurden nicht akzeptiert. Es wurde nichts heruntergeladen.')
    raw = root/'downloads'
    raw.mkdir(exist_ok=True)
    pbf = raw/(args.region+'.osm.pbf')
    poly = raw/(args.region+'.poly')
    fva = raw/'fva_wbk.zip'
    pbf_url = BASE+path+'-latest.osm.pbf'
    with http(pbf_url+'.md5') as response:
        expected = response.read(4096).decode().split()[0].lower()
    if not re.fullmatch(r'[a-f0-9]{32}',expected):
        raise ValueError('Keine gueltige Geofabrik-MD5 erhalten')
    osm_meta = download(pbf_url,pbf,expected=expected)
    boundary_meta = download(BASE+path+'.poly',poly,refresh=True)
    footprint = parse_poly(poly)
    version = args.region+'-'+datetime.now(timezone.utc).strftime('%Y%m%d-%H%M%S')
    final = root/version
    if final.exists():
        raise ValueError('Ein Export mit derselben Version existiert bereits')
    with tempfile.TemporaryDirectory(dir=root) as temporary:
        work = Path(temporary)
        gdal.SetConfigOption('CPL_TMPDIR',str(work))
        brandenburg = args.region == 'brandenburg'
        germany = args.region == 'germany'
        water_enabled = brandenburg or germany
        quality = Counter()
        inputs = {'geofabrik':osm_meta,'grenze':boundary_meta}
        if brandenburg:
            bb = runpy.run_path(str(HERE/'brandenburg-habitat.py'))
            state_zip = raw/'vg250.zip'
            lfu_zip = raw/'biotope_lrt.zip'
            inputs['bkg'] = download(bb['BKG_URL'],state_zip,refresh=args.refresh)
            inputs['lfu'] = download(bb['LFU_URL'],lfu_zip,refresh=args.refresh)
            state = bb['state_boundary'](state_zip,work,builder)
            footprint = builder['polygonal'](state.Intersection(footprint))
            if footprint.IsEmpty() or not footprint.IsValid():
                raise ValueError('Keine gueltige gemeinsame Brandenburg-Abdeckung')
            official = bb['extract_biotopes'](lfu_zip,work,footprint,builder,output_layer,add_feature,quality)
            source = {'source':'lfu-bb','attribution':'Landesamt für Umwelt Brandenburg (LfU)',
                      'date':inputs['lfu']['date'],'url':bb['LFU_META']}
        else:
            inputs['fva'] = download(FVA_DOWNLOAD,fva,refresh=args.refresh)
            official = {'floodplain':extract_fva(fva,work,footprint)}
            source = {'source':'fva-wbk','attribution':'Datengrundlage: FVA, www.fva-bw.de',
                      'date':inputs['fva']['date'],'url':FVA_SOURCE}
        water = None
        if water_enabled:
            water_helpers = runpy.run_path(str(HERE/'catalog-water.py'))
            water = water_helpers['WaterIndex'](work/'osm-water.gpkg',builder['crs'])
        paths = extract_osm(pbf,work,include_other_orchards=water_enabled,quality=quality if water_enabled else None,
                            water_index=water)
        candidates = None
        if water:
            water.finish()
            candidates = paths.pop('woodlandCandidates')
            if not water.counts['osmWaterObjects'] + water.counts['osmDitchObjects']:
                raise ValueError('Keine OSM-Gewaesser gefunden. Geometrielayer der Quelle pruefen.')
            for kind,file in {**paths,**official}.items():
                if kind in {'floodplain','potentialFloodplain'}:
                    water.annotate(file)
            water.annotate(candidates,only_nearby=True)
            quality.update(water.counts)
            water.close()
        layers = [{'source':'geofabrik-osm','kind':kind,'path':str(name),'attribution':'© OpenStreetMap-Mitwirkende, Geofabrik',
                   'license':'ODbL 1.0','date':osm_meta['date'],'url':'https://www.openstreetmap.org/copyright'}
                  for kind,name in paths.items()]
        if candidates:
            layers.append({**layers[0],'kind':'potentialFloodplain','path':str(candidates)})
        layers.extend({**source,'kind':kind,'path':str(file),'license':'DL-DE-BY 2.0'}
                      for kind,file in official.items())
        spec = {'version':version,'coverage':builder['envelope'](footprint),
                'footprint':json.loads(footprint.ExportToJson()),'layers':layers,'clipToFootprint':brandenburg}
        if water_enabled:
            spec['waterSource'] = 'geofabrik-osm'
        if brandenburg:
            spec['boundarySource'] = {
                'attribution':'© BKG ('+inputs['bkg']['date'][:4]+')',
                'url':'https://www.bkg.bund.de','license':'DL-DE-BY 2.0',
                'licenseUrl':'https://www.govdata.de/dl-de/by-2-0',
            }
        release = work/'release'
        package_name = {'brandenburg':'habitat-data-brandenburg','germany':'habitat-data-deutschland'}
        package = release/package_name.get(args.region,'habitat-data')
        builder['build'](spec,package,work)
        try:
            _, stats = validate_package(package)
        except (OSError, ValueError, RuntimeError, KeyError):
            recovery = root/(version+'-zur-reparatur')
            release.rename(recovery)
            print('Erzeugte Kacheln zur Reparatur gesichert: '+str(recovery/package.name),flush=True)
            raise
        # Leave room for the rest of the site even when importing a national extract.
        stats['pagesReviewRequired'] = stats['packageBytes'] >= 800_000_000
        if water_enabled:
            stats['quality'] = {**dict.fromkeys(('geometryRepaired','geometryRejected','geometryMissing'),0),**quality}
        report(release,args.region,inputs,stats)
        if water_enabled:
            (work/'osm-water.gpkg').rename(release/'osm-water.gpkg')
        release.rename(final)
    print('Geprueftes Datenpaket: '+str(final),flush=True)
    if stats['pagesReviewRequired']:
        print('Die Paketgroesse erfordert eine Groessenpruefung vor GitHub Pages.',flush=True)


if __name__ == '__main__':
    if hasattr(sys.stdout,'reconfigure'):
        sys.stdout.reconfigure(errors='replace')
    try:
        main()
    except (OSError,ValueError,RuntimeError,EOFError) as exc:
        print('Importfehler: '+str(exc),file=sys.stderr)
        sys.exit(1)
