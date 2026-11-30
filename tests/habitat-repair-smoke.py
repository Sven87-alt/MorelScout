"""Exercise offline repair with temporary fixture data and a real GEOS validator."""
import json
import runpy
import tempfile
from pathlib import Path

from osgeo import gdal, ogr

ROOT = Path(__file__).resolve().parents[1]
repair = runpy.run_path(str(ROOT/'scripts'/'repair-habitat-catalog.py'))
builder = repair['builder']
validator = repair['importer']['validate_package']
gdal.UseExceptions()
ogr.UseExceptions()


with tempfile.TemporaryDirectory() as directory:
    root = Path(directory)
    source, result = root/'source', root/'result'
    version = source/'fixture'
    version.mkdir(parents=True)
    rows = {
        '32_196': [{
            'id':'orchard','kind':'orchard','source':'osm','tags':{},
            'geometry':json.loads(builder['rectangle']([8.01,49.01,8.1,49.1]).ExportToJson()),
        }, {
            'id':'floodplain','kind':'floodplain','source':'osm','tags':{},
            'geometry':json.loads(builder['rectangle']([8.11,49.11,8.2,49.2]).ExportToJson()),
        }],
        '35_196': [{
            'id':'unrepairable','kind':'otherOrchard','source':'osm','tags':{},
            'geometry':{'type':'Polygon','coordinates':[[[8.8,49.01],[8.9,49.01],[9,49.01],[8.8,49.01]]]},
        }],
    }
    broken = {
        'id':'split-across-tiles','kind':'coniferMeadow','source':'osm','tags':{'name':'keep metadata'},
        'geometry':{'type':'Polygon','coordinates':[[[8.2,49.05],[8.3,49.15],[8.3,49.05],[8.2,49.15],[8.2,49.05]]]},
    }
    rows['32_196'].append(broken)
    rows['33_196'] = [broken]
    rows['34_196'] = [{
        'id':'unchanged','kind':'orchard','source':'osm','tags':{},
        'geometry':json.loads(builder['rectangle']([8.55,49.01,8.6,49.05]).ExportToJson()),
    }]
    for tile,records in rows.items():
        builder['write_json'](version/(tile+'.json'),records)
    source_meta = {'attribution':'fixture'}
    builder['write_json'](source/'manifest.json',{
        'schema':1,'version':'fixture','tiles':list(rows),'sources':{'osm':source_meta},
        'counts':{'orchard':2,'floodplain':1,'coniferMeadow':1,'otherOrchard':1},
    })
    source_files = {path.relative_to(source):path.read_bytes() for path in source.rglob('*.json')}
    try:
        validator(source)
    except ValueError as error:
        assert 'split-across-tiles' in str(error)
    else:
        raise AssertionError('Invalid geometry was accepted')
    stats,actions = repair['repair'](source,result)
    manifest,_ = validator(result)
    assert actions == {'repaired':1,'excluded':1}
    assert stats['counts'] == {'orchard':2,'floodplain':1,'coniferMeadow':1}
    assert manifest['tiles'] == ['32_196','33_196','34_196']
    assert manifest['version'] == 'fixture-repaired'
    assert manifest['sources']['osm'] == source_meta
    assert source_files == {path.relative_to(source):path.read_bytes() for path in source.rglob('*.json')}
    assert (result/'fixture-repaired'/'34_196.json').read_bytes() == source_files[Path('fixture/34_196.json')]
    events = json.loads((result/'geometry-repair-report.json').read_text())['objects']
    assert {event['id'] for event in events} == {'split-across-tiles','unrepairable'}
    assert all(event['reason'] for event in events)
    print(events)
