"""Deutschland-Katalog aus bereits vorhandenen Downloads erzeugen."""
import argparse
from collections import Counter
from contextlib import contextmanager
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import runpy
import shutil
import tempfile
from zipfile import ZipFile

from osgeo import gdal, ogr, osr

HERE = Path(__file__).resolve().parent
importer = runpy.run_path(str(HERE/'import-habitat-geofabrik.py'))
builder = importer['builder']
WaterIndex = runpy.run_path(str(HERE/'catalog-water.py'))['WaterIndex']
PACKAGE = 'habitat-data-deutschland'
RAW_FILES = ('germany.osm.pbf', 'germany.poly', 'fva_wbk.zip')


def progress(message):
    print(message,flush=True)


@contextmanager
def import_lock(path):
    with path.open('a+b') as lock:
        if os.name == 'nt':
            import msvcrt
            lock.seek(0)
            try:
                msvcrt.locking(lock.fileno(),msvcrt.LK_NBLCK,1)
            except OSError as exc:
                raise ValueError('Fuer diesen Ausgabeordner laeuft bereits ein Import') from exc
        else:
            import fcntl
            try:
                fcntl.flock(lock.fileno(),fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError as exc:
                raise ValueError('Fuer diesen Ausgabeordner laeuft bereits ein Import') from exc
        yield


def write_state(path,state):
    pending = path.with_suffix('.tmp')
    builder['write_json'](pending,state)
    pending.replace(path)


def source_metadata(path,url):
    sidecar = path.with_suffix(path.suffix+'.json')
    if sidecar.is_file():
        data = json.loads(sidecar.read_text(encoding='utf-8'))
        if data.get('url') != url or data.get('bytes') != path.stat().st_size:
            raise ValueError('Dateigroesse oder Herkunft stimmt nicht mit den Download-Metadaten ueberein: '+path.name)
        datetime.fromisoformat(data['date'])
        return data
    return {'url':url,'bytes':path.stat().st_size,
            'date':datetime.fromtimestamp(path.stat().st_mtime,timezone.utc).date().isoformat(),
            'dateBasis':'Lokales Datei-Aenderungsdatum (Quellstand nicht dokumentiert)'}


def local_inputs(raw):
    url = importer['BASE']+'germany'
    pbf,poly,fva = (raw/name for name in RAW_FILES)
    inputs = {
        'geofabrik':source_metadata(pbf,url+'-latest.osm.pbf'),
        'grenze':source_metadata(poly,url+'.poly'),
        'fva':source_metadata(fva,importer['FVA_DOWNLOAD']),
    }
    progress('Pruefe lokale OSM-Pruefsumme ...')
    expected = inputs['geofabrik'].get('md5')
    checksum_file = pbf.with_suffix(pbf.suffix+'.md5')
    if expected is None and checksum_file.exists():
        expected = checksum_file.read_text(encoding='ascii').strip().split(maxsplit=1)[0].lower()
    actual = importer['digest'](pbf,progress=progress)
    if expected is not None:
        if not re.fullmatch(r'[a-f0-9]{32}',expected) or actual != expected:
            raise ValueError('Die lokale OSM-Datei stimmt nicht mit ihrer gespeicherten MD5 ueberein')
    else:
        progress('Keine fruehere MD5 vorhanden. Der PBF wird beim Import vollstaendig mit GDAL gelesen.')
        inputs['geofabrik']['localMd5'] = actual
    importer['parse_poly'](poly)
    progress('Pruefe das lokale FVA-ZIP ...')
    with ZipFile(fva) as archive:
        if not any(name.lower().endswith('.gpkg') for name in archive.namelist()):
            raise ValueError('Das lokale FVA-ZIP enthaelt kein GeoPackage')
        if invalid := archive.testzip():
            raise ValueError('Defekte Datei im FVA-ZIP: '+invalid)
    return inputs


def offline_import(root):
    gdal.UseExceptions()
    ogr.UseExceptions()
    osr.UseExceptions()
    if not ogr.GetDriverByName('OSM') or not ogr.GetGEOSVersionMajor():
        raise ValueError('QGIS/GDAL mit OSM-Treiber und GEOS erforderlich')
    root = root.resolve()
    raw = root/'downloads'
    missing = [name for name in RAW_FILES if not (raw/name).is_file() or not (raw/name).stat().st_size]
    if missing:
        raise ValueError(f'Fehlende lokale Rohdaten in {raw}: '+', '.join(missing))
    workspace = root/'germany-work'
    workspace.mkdir(exist_ok=True)
    with import_lock(workspace/'import.lock'):
        run_import(root,raw,workspace)


def run_import(root,raw,workspace):
    path = workspace/'checkpoint.json'
    fingerprints = {}
    for name in RAW_FILES:
        stat = (raw/name).stat()
        fingerprints[name] = [stat.st_size,stat.st_mtime_ns]
    if path.exists():
        state = json.loads(path.read_text(encoding='utf-8'))
        if state.get('schema') != 1 or state.get('raw') != fingerprints:
            raise ValueError('Rohdateien haben sich geaendert. Fuer neue Daten germany-work umbenennen und neu starten.')
    else:
        progress('FVA-Lizenz und Hinweise: '+importer['FVA_SOURCE'])
        if input('FVA-Bedingungen und Namensnennung gemaess Downloadseite akzeptieren? [j/N] ').strip().lower() != 'j':
            raise ValueError('FVA-Bedingungen wurden nicht akzeptiert')
        state = {'schema':1,'raw':fingerprints,'inputs':local_inputs(raw),'steps':{},
                 'version':'germany-'+datetime.now(timezone.utc).strftime('%Y%m%d-%H%M%S')}
        write_state(path,state)
    version = state['version']
    final = root/version
    if final.exists():
        progress('Pruefe vorhandenen fertigen Export erneut ...')
        importer['validate_package'](final/PACKAGE,progress=progress)
        progress('Geprueftes Datenpaket: '+str(final))
        return

    def step(number,key,label,process):
        if key in state['steps']:
            progress(f'[{number}/6] Bereits abgeschlossen: {label}')
            return state['steps'][key]
        attempt = Path(tempfile.mkdtemp(prefix=key+'-',dir=workspace))
        gdal.SetConfigOption('CPL_TMPDIR',str(attempt))
        progress(f'[{number}/6] {label} | Arbeitsordner: {attempt}')
        value = process(attempt)
        state['steps'][key] = value
        write_state(path,state)
        return value

    footprint = importer['parse_poly'](raw/'germany.poly')

    def official(attempt):
        quality = Counter()
        source = importer['extract_fva'](raw/'fva_wbk.zip',attempt,footprint,quality)
        return {'path':str(source),'quality':dict(quality)}

    def osm(attempt):
        quality = Counter()
        water_path = attempt/'osm-water.gpkg'
        water = WaterIndex(water_path,builder['crs'])
        try:
            paths = importer['extract_osm'](raw/'germany.osm.pbf',attempt,include_other_orchards=True,
                                            quality=quality,water_index=water,progress=progress)
            water.finish()
            if not water.counts['osmWaterObjects'] + water.counts['osmDitchObjects']:
                raise ValueError('Keine OSM-Gewaesser gefunden')
            quality.update(water.counts)
            if water.issues:
                quality.setdefault('geometryIssues',[]).extend(water.issues)
        finally:
            water.close()
        return {'paths':{name:str(file) for name,file in paths.items()},'water':str(water_path),'quality':dict(quality)}

    fva = step(1,'fva','Amtliche Auwaldobjekte extrahieren',official)
    osm_data = step(2,'osm','OSM-Objekte und Gewaesser extrahieren',osm)

    def annotate(attempt):
        paths = dict(osm_data['paths'],floodplain=fva['path'])
        water = WaterIndex(Path(osm_data['water']),builder['crs'],existing=True)
        try:
            for kind in ('floodplain','potentialFloodplain','woodlandCandidates'):
                dest = attempt/(kind+'.gpkg')
                shutil.copyfile(paths[kind],dest)
                water.annotate(dest,only_nearby=kind == 'woodlandCandidates',progress=progress)
                paths[kind] = str(dest)
        finally:
            water.close()
        return {'paths':paths,'quality':dict(water.counts)}

    annotated = step(3,'water','Gewaessernaehe zuordnen',annotate)

    def export(attempt):
        inputs = state['inputs']
        source = {'source':'geofabrik-osm','attribution':'© OpenStreetMap-Mitwirkende, Geofabrik',
                  'license':'ODbL 1.0','date':inputs['geofabrik']['date'],'url':'https://www.openstreetmap.org/copyright'}
        layers = []
        for kind,file in annotated['paths'].items():
            if kind == 'floodplain':
                layers.append({'source':'fva-wbk','attribution':'Datengrundlage: FVA, www.fva-bw.de',
                               'license':'DL-DE-BY 2.0','date':inputs['fva']['date'],'url':importer['FVA_SOURCE'],
                               'kind':kind,'path':file})
            else:
                layers.append({**source,'kind':'potentialFloodplain' if kind == 'woodlandCandidates' else kind,'path':file})
        spec = {'version':version,'coverage':builder['envelope'](footprint),'footprint':json.loads(footprint.ExportToJson()),
                'layers':layers,'waterSource':'geofabrik-osm'}
        package = attempt/'release'/PACKAGE
        builder['build'](spec,package,attempt,progress=progress,staging_directory=attempt/'tiles-in-progress')
        return str(package)

    package = Path(step(4,'catalog','Habitatflaechen berechnen und Kacheln schreiben',export))

    def validate(_):
        _,stats = importer['validate_package'](package,progress=progress)
        quality = {}
        for source in (fva,osm_data,annotated):
            for key,value in source['quality'].items():
                if isinstance(value,list):
                    quality.setdefault(key,[]).extend(value)
                else:
                    quality[key] = quality.get(key,0)+value
        stats['quality'] = dict.fromkeys(('geometryRepaired','geometryRejected','geometryMissing'),0) | quality
        stats['pagesReviewRequired'] = stats['packageBytes'] >= 800_000_000
        return stats

    # Always validate immediately before publishing, also after a restart.
    state['steps'].pop('validation',None)
    stats = step(5,'validation','Alle exportierten Kacheln validieren',validate)
    progress('[6/6] Geprueften Export bereitstellen')
    release = package.parent
    importer['report'](release,'germany',state['inputs'],stats)
    shutil.copyfile(osm_data['water'],release/'osm-water.gpkg')
    release.rename(final)
    progress('Geprueftes Datenpaket: '+str(final))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root',type=Path,nargs='?',default=HERE.parent/'habitat-import-output')
    args = parser.parse_args()
    try:
        offline_import(args.root)
    except (OSError,ValueError,RuntimeError,EOFError) as exc:
        raise SystemExit('Importfehler: '+str(exc))
