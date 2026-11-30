"""Offline integration check for the GDAL import. Temporary data only."""
import json
import runpy
import tempfile
from pathlib import Path
from zipfile import ZipFile

from osgeo import gdal, ogr, osr

ROOT = Path(__file__).resolve().parents[1]
script = runpy.run_path(str(ROOT/'scripts'/'import-habitat-geofabrik.py'))
builder = script['builder']
gdal.UseExceptions()
ogr.UseExceptions()
osr.UseExceptions()


def osm_fixture(path):
    tags = [
        (8.01,{'landuse':'orchard','orchard':'meadow_orchard'}),
        (8.02,{'landuse':'orchard'}),
        (8.03,{'landuse':'forest','leaf_type':'needleleaved','flood_prone':'yes'}),
        (8.034,{'landuse':'meadow'}),
        (8.05,{'natural':'wood','leaf_type':'mixed'}),
        (8.06,{'natural':'wood','leaf_type':'needleleaved','area':'no'}),
    ]
    nodes,ways = [],[]
    for index,(x,attributes) in enumerate(tags,1):
        for n,(lon,lat) in enumerate([(x,49.01),(x+.004,49.01),(x+.004,49.014),(x,49.014)],index*10):
            nodes.append(f'<node id="{n}" lon="{lon}" lat="{lat}"/>')
        refs = [index*10+i for i in [0,1,2,3,0]]
        ways.append(f'<way id="{index}">'+''.join(f'<nd ref="{ref}"/>' for ref in refs)
                    +''.join(f'<tag k="{key}" v="{value}"/>' for key,value in attributes.items())+'</way>')
    path.write_text('<osm version="0.6">'+''.join(nodes+ways)+'</osm>',encoding='utf-8')


def official_fixture(path,archive):
    ds = ogr.GetDriverByName('GPKG').CreateDataSource(str(path))
    layer = ds.CreateLayer('wbk',builder['crs'](4326),ogr.wkbPolygon)
    for key in ('BiotopNr','FFHT_CODE_NR','BiotopName'):
        layer.CreateField(ogr.FieldDefn(key,ogr.OFTString))
    for x,code in [(8.10,'91E0*'),(8.11,'91F0'),(8.12,'91D0')]:
        feature = ogr.Feature(layer.GetLayerDefn())
        feature.SetField('BiotopNr',str(x))
        feature.SetField('FFHT_CODE_NR',code)
        feature.SetField('BiotopName','Test')
        feature.SetGeometry(builder['rectangle']([x,49.01,x+.003,49.014]))
        layer.CreateFeature(feature)
    ds = None
    with ZipFile(archive,'w') as zipped:
        zipped.write(path,'fixture/fva.gpkg')


with tempfile.TemporaryDirectory() as directory:
    work = Path(directory)
    (work/'region.poly').write_text(
        'Region\n1\n 7.9 48.9\n 8.2 48.9\n 8.2 49.2\n 7.9 49.2\nEND\n'
        '!2\n 7.92 49.1\n 7.94 49.1\n 7.94 49.12\n 7.92 49.12\nEND\nEND\n',encoding='utf-8')
    region = script['parse_poly'](work/'region.poly')
    assert not region.Contains(ogr.CreateGeometryFromWkt('POINT (7.93 49.11)'))
    osm_fixture(work/'fixture.osm')
    official_fixture(work/'official.gpkg',work/'official.zip')
    paths = script['extract_osm'](work/'fixture.osm',work)
    paths['floodplain'] = script['extract_fva'](work/'official.zip',work,region)
    sources = [{'source':kind,'kind':kind,'path':str(path),'attribution':'Test only',
                'license':'Fixture','date':'2026-01-01','url':'https://example.test/'+kind}
               for kind,path in paths.items()]
    spec = {'version':'fixture','coverage':builder['envelope'](region),
            'footprint':json.loads(region.ExportToJson()),'layers':sources}
    package = work/'habitat-data'
    builder['build'](spec,package,work)
    manifest,validation = script['validate_package'](package)
    assert validation['counts'] == {'orchard':1,'floodplain':2,'potentialFloodplain':1,'coniferMeadow':1}
    assert manifest['footprint']['type'] in {'Polygon','MultiPolygon'}
    tile = next((package/'fixture').glob('*.json'))
    tile.unlink()
    try:
        script['validate_package'](package)
    except ValueError:
        pass
    else:
        raise AssertionError('Missing tile was not detected')

bb = runpy.run_path(str(ROOT/'scripts'/'brandenburg-habitat.py'))
assert [bb['habitat_code']('91E0', subtype) for subtype in (None,1,2,3)] == ['91E0','91E0B','91E0C','91E0D']
assert bb['habitat_code']('*91E0c',None) == '91E0C'
assert bb['habitat_code']('91F0',None) == '91F0'
assert bb['habitat_code']('91D0',None) is None
assert script['osm_classes']({'landuse':'orchard'},include_other_orchards=True) == ['otherOrchard']
assert script['osm_classes']({'landuse':'orchard','orchard':'meadow_orchard'},include_other_orchards=True) == ['orchard']
assert bb['orchard_kind']('07171') == 'orchard'
assert bb['orchard_kind'](7173) == 'orchard'
assert bb['orchard_kind']('071721') == 'otherOrchard'
assert bb['orchard_kind']('091E0') is None

with tempfile.TemporaryDirectory() as directory:
    from collections import Counter
    work = Path(directory)
    official_fixture(work/'official.gpkg',work/'official.zip')
    area = builder['rectangle']([7.9,48.9,8.2,49.2])
    quality = Counter()
    paths = bb['extract_biotopes'](work/'official.zip',work,area,builder,
                                   script['output_layer'],script['add_feature'],quality)
    assert quality == {'lrt:91E0':1,'lrt:91F0':1}
    ds = ogr.Open(str(paths['floodplain']))
    assert {feature.GetField('habitat_code') for feature in ds.GetLayer()} == {'91E0','91F0'}
    ds = None

water_helpers = runpy.run_path(str(ROOT/'scripts'/'catalog-water.py'))
with tempfile.TemporaryDirectory() as directory:
    work = Path(directory)
    fixture = work/'fixture.osm'
    osm_fixture(fixture)
    xml = fixture.read_text(encoding='utf-8')
    nodes = '<node id="100" lon="8.0499" lat="49.01005"/><node id="101" lon="8.055" lat="49.01005"/>'
    ditch = '<way id="100"><nd ref="100"/><nd ref="101"/><tag k="waterway" v="ditch"/></way>'
    fixture.write_text(xml.replace('<way id="1">',nodes+'<way id="1">').replace('</osm>',ditch+'</osm>'),encoding='utf-8')
    water = water_helpers['WaterIndex'](work/'water.gpkg',builder['crs'])
    paths = script['extract_osm'](fixture,work,include_other_orchards=True,water_index=water)
    water.finish()
    assert water.counts['osmDitchObjects'] == 1
    assert water.annotate(paths['woodlandCandidates'],only_nearby=True) == 1
    ds = ogr.Open(str(paths['woodlandCandidates']))
    record = ds.GetLayer().GetNextFeature()
    assert record.GetField('water_nearby') == record.GetField('ditch_nearby') == 'yes'
    ds = None
    water.close()

# Start from local inputs, interrupt before validation, then resume without
# re-running any of the finished extraction, annotation or export stages.
from unittest.mock import patch

offline = runpy.run_path(str(ROOT/'scripts'/'resume-germany-import.py'))
with tempfile.TemporaryDirectory() as directory:
    output = Path(directory)
    raw = output/'downloads'
    raw.mkdir()
    fixture = raw/'germany.osm'
    osm_fixture(fixture)
    xml = fixture.read_text(encoding='utf-8')
    ditch = ('<node id="100" lon="8.0499" lat="49.01005"/>'
             '<node id="101" lon="8.055" lat="49.01005"/>'
             '<way id="100"><nd ref="100"/><nd ref="101"/><tag k="waterway" v="ditch"/></way>')
    fixture.write_text(xml.replace('<way id="1">',ditch.split('<way')[0]+'<way id="1">')
                       .replace('</osm>','<way'+ditch.split('<way')[1]+'</osm>'),encoding='utf-8')
    # The fixture uses XML. Route the extraction call to GDAL's XML entry point.
    pbf = raw/'germany.osm.pbf'
    pbf.write_bytes(fixture.read_bytes())
    (raw/'germany.osm.pbf.md5').write_text(script['digest'](pbf),encoding='ascii')
    (raw/'germany.poly').write_text(
        'Region\n1\n 7.9 48.9\n 8.2 48.9\n 8.2 49.2\n 7.9 49.2\nEND\nEND\n',encoding='utf-8')
    official_fixture(output/'official.gpkg',raw/'fva_wbk.zip')
    originals = {path.name:script['digest'](path) for path in raw.iterdir()}
    driver = offline['importer']
    extract = driver['extract_osm']
    validate = driver['validate_package']
    with patch('builtins.input',return_value='j'), patch('urllib.request.urlopen',side_effect=AssertionError('Network access')):
        with patch.dict(driver,{
            'extract_osm':lambda path,*args,**kwargs: extract(fixture,*args,**kwargs),
            'validate_package':lambda *args,**kwargs: (_ for _ in ()).throw(RuntimeError('fixture interruption')),
        }):
            try:
                offline['offline_import'](output)
            except RuntimeError as error:
                assert str(error) == 'fixture interruption'
            else:
                raise AssertionError('Expected an interrupted import')
        checkpoint = json.loads((output/'germany-work'/'checkpoint.json').read_text())
        assert set(checkpoint['steps']) == {'fva','osm','water','catalog'}
        assert Path(checkpoint['steps']['catalog'],'manifest.json').exists()

        def unexpected_step(*args, **kwargs):
            raise AssertionError('A completed stage was executed again')

        with patch.dict(driver,{'extract_fva':unexpected_step,'extract_osm':unexpected_step}), \
             patch.dict(offline['builder'],{'build':unexpected_step}):
            offline['offline_import'](output)
    final = output/checkpoint['version']
    _, stats = validate(final/'habitat-data-deutschland')
    assert stats['counts']['coniferMeadow'] == 1
    assert (final/'osm-water.gpkg').is_file()
    assert (final/'Pruefbericht.json').is_file()
    assert originals == {path.name:script['digest'](path) for path in raw.iterdir()}
