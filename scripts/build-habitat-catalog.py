#!/usr/bin/env python3
"""Build same-origin catalog tiles from attributed, preselected polygon layers."""
import argparse
import json
import math
import re
from hashlib import sha256
from collections import defaultdict
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory

from osgeo import gdal, ogr, osr

CELL_SIZE = 0.25
KINDS = {'orchard', 'otherOrchard', 'floodplain', 'potentialFloodplain', 'conifer', 'meadow'}
TAGS = ('name', 'name:de', 'name:en', 'leaf_type', 'orchard', 'species', 'species:de',
        'genus', 'trees', 'flood_prone', 'habitat_code', 'protection', 'site',
        'protect_class', 'protection_title', 'access', 'water_nearby', 'ditch_nearby')


def crs(code):
    value = osr.SpatialReference()
    value.ImportFromEPSG(code)
    value.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
    return value


def envelope(geom):
    west, east, south, north = geom.GetEnvelope()
    return west, south, east, north


def tiles(bounds):
    west, south, east, north = bounds
    for x in range(math.floor(west / CELL_SIZE), math.floor(east / CELL_SIZE) + 1):
        for y in range(math.floor(south / CELL_SIZE), math.floor(north / CELL_SIZE) + 1):
            yield f'{x}_{y}'


def rectangle(bounds):
    west, south, east, north = bounds
    return ogr.CreateGeometryFromWkt(
        f'POLYGON(({west} {south},{east} {south},{east} {north},{west} {north},{west} {south}))')


def polygonal(geom):
    if geom is None:
        raise ValueError('GDAL hat kein Geometrieergebnis geliefert')
    kind = geom.GetGeometryName()
    if kind in {'POLYGON', 'MULTIPOLYGON'}:
        return geom
    result = ogr.Geometry(ogr.wkbMultiPolygon)
    if kind == 'GEOMETRYCOLLECTION':
        for part in geom:
            for polygon in polygon_parts(polygonal(part)):
                result.AddGeometry(polygon)
    return result


def polygon_parts(geom):
    return [geom] if geom.GetGeometryName() == 'POLYGON' else list(geom)


def outline_problem(geom):
    if geom is None or geom.IsEmpty() or geom.GetGeometryName() not in {'POLYGON', 'MULTIPOLYGON'}:
        return 'Kein nichtleerer Polygonumriss'
    if not all(math.isfinite(value) for value in envelope(geom)):
        return 'Nicht endliche Koordinaten'
    west, south, east, north = envelope(geom)
    if not (-180 <= west <= east <= 180 and -90 <= south <= north <= 90):
        return 'Koordinaten ausserhalb WGS84'
    gdal.ErrorReset()
    gdal.PushErrorHandler('CPLQuietErrorHandler')
    try:
        if not geom.IsValid():
            return gdal.GetLastErrorMsg() or 'GEOS meldet ungueltige Topologie'
    finally:
        gdal.PopErrorHandler()
    return None


def export_outline(geom):
    """Validate the actual serialized geometry and repair if necessary."""
    try:
        data = json.loads(geom.ExportToJson())
        decoded = ogr.CreateGeometryFromJson(json.dumps(data, allow_nan=False))
        problem = outline_problem(decoded)
        if problem is None:
            return data, decoded, None
        if decoded is None or decoded.IsEmpty() or problem.startswith(('Koordinaten', 'Nicht endliche')):
            raise ValueError(problem)
        fixed = polygonal(decoded.MakeValid())
        data = json.loads(fixed.ExportToJson())
        decoded = ogr.CreateGeometryFromJson(json.dumps(data, allow_nan=False))
        if remaining := outline_problem(decoded):
            raise ValueError(f'{problem}. Reparatur: {remaining}')
        return data, decoded, problem
    except (RuntimeError, TypeError, ValueError, AttributeError) as exc:
        raise ValueError(str(exc) or 'Umriss kann nicht exportiert werden') from exc


def layer_records(path, coverage):
    dataset = ogr.Open(str(path))
    if dataset is None or dataset.GetLayerCount() != 1:
        raise ValueError(f'Expected one readable layer in {path}')
    layer = dataset.GetLayer()
    source_crs = layer.GetSpatialRef()
    if source_crs is None:
        raise ValueError(f'Missing coordinate reference system in {path}')
    source_crs.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
    to_wgs84 = osr.CoordinateTransformation(source_crs, crs(4326))
    filter_polygon = coverage.Clone()
    filter_polygon.Transform(osr.CoordinateTransformation(crs(4326), source_crs))
    layer.SetSpatialFilter(filter_polygon)
    for feature in layer:
        geom = feature.GetGeometryRef()
        if geom is None or geom.IsEmpty():
            continue
        geom = geom.Clone()
        geom.Transform(to_wgs84)
        geom.FlattenTo2D()
        if not geom.IsValid():
            geom = geom.MakeValid()
        geom = polygonal(geom)
        if geom.IsEmpty() or not geom.Intersects(coverage):
            continue
        fields = feature.items()
        tags = {key: fields[key] for key in TAGS if isinstance(fields.get(key), str) and fields[key]}
        original_id = fields.get('source_id')
        if original_id is None or str(original_id) == '':
            raise ValueError(f'Missing stable source_id in {path}, feature {feature.GetFID()}')
        yield str(original_id), tags, geom


def write_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(',', ':'))+'\n', encoding='utf-8')


def build(spec, output, base):
    coverage = spec['coverage']
    west, south, east, north = coverage
    if not (-180 <= west < east <= 180 and -90 <= south < north <= 90):
        raise ValueError('Coverage must be a WGS84 bounding rectangle')
    version = spec['version']
    if not re.fullmatch(r'[a-zA-Z0-9_-]+', version):
        raise ValueError('Invalid version')
    if (output / version).exists():
        raise ValueError('Use a new version when replacing a catalog')
    tolerance = spec.get('meadowDistanceMetres', 50)
    if not isinstance(tolerance, (float, int)) or not 0 < tolerance <= 250:
        raise ValueError('meadowDistanceMetres must be in (0, 250]')
    footprint = spec.get('footprint')
    area = ogr.CreateGeometryFromJson(json.dumps(footprint)) if footprint else rectangle(coverage)
    if area is None or area.IsEmpty() or not area.IsValid() or envelope(area) != tuple(coverage):
        raise ValueError('Invalid catalog footprint or bounding rectangle')
    sources, inputs = {}, defaultdict(list)
    for item in spec['layers']:
        name, kind = item['source'], item['kind']
        if kind not in KINDS or not re.fullmatch(r'[a-zA-Z0-9_-]+', name):
            raise ValueError('Invalid input kind or source identifier')
        source = {field: item[field] for field in ('attribution', 'license', 'date', 'url')}
        if any(not isinstance(value, str) or not value for value in source.values()) or not source['url'].startswith('https://'):
            raise ValueError('Each source requires attribution, license, date and an HTTPS URL')
        date.fromisoformat(source['date'])
        if name in sources and sources[name] != source:
            raise ValueError('Conflicting provenance for '+name)
        sources[name] = source
        inputs[kind].append((name,item['path']))
    if not {'orchard','floodplain','conifer','meadow'}.issubset(inputs):
        raise ValueError('Coverage requires orchard, confirmed floodplain, conifer and meadow inputs')

    index, counts, seen = defaultdict(list), defaultdict(int), set()
    geometry_events = []

    def add(kind, identity, tags, geom, source):
        if spec.get('clipToFootprint'):
            geom = polygonal(geom.Intersection(area))
            if geom.IsEmpty():
                return
        identifier = f'catalog/{kind}/{source}/{identity}'
        if identifier in seen:
            raise ValueError('Duplicate source feature: '+identifier)
        seen.add(identifier)
        attrs = {'landuse': 'orchard' if kind in {'orchard','otherOrchard'} else 'forest', **tags}
        try:
            geometry, geom, problem = export_outline(geom)
        except ValueError as exc:
            geometry_events.append({'id': identifier, 'action': 'excluded', 'reason': str(exc)})
            return
        if problem:
            geometry_events.append({'id': identifier, 'action': 'repaired', 'reason': problem})
        record = {'id': identifier, 'kind': kind, 'source': source, 'tags': attrs, 'geometry': geometry}
        counts[kind] += 1
        for tile in tiles(envelope(geom)):
            index[tile].append(record)

    for kind in ('orchard','otherOrchard','floodplain','potentialFloodplain'):
        for source, path in inputs[kind]:
            for identity, tags, geom in layer_records(base / path, area):
                add(kind, identity, tags, geom, source)

    to_metres = osr.CoordinateTransformation(crs(4326), crs(3035))
    from_metres = osr.CoordinateTransformation(crs(3035), crs(4326))
    meadow_area = area.Clone()
    meadow_area.Transform(to_metres)
    meadow_area = meadow_area.Buffer(tolerance)
    meadow_area.Transform(from_metres)
    meadow_index = defaultdict(list)
    for source, path in inputs['meadow']:
        for _, _, geom in layer_records(base / path, meadow_area):
            geom.Transform(to_metres)
            buffered = geom.Boundary().Buffer(tolerance)
            geo_buffer = buffered.Clone()
            geo_buffer.Transform(from_metres)
            for key in tiles(envelope(geo_buffer)):
                meadow_index[key].append((source, buffered))

    for conifer_source, path in inputs['conifer']:
        for identity, tags, forest in layer_records(base / path, area):
            keys = list(tiles(envelope(forest)))
            forest.Transform(to_metres)
            overlaps, meadow_sources, processed = [], set(), set()
            for key in keys:
                for source, buffered in meadow_index[key]:
                    if id(buffered) in processed:
                        continue
                    processed.add(id(buffered))
                    if not forest.Intersects(buffered):
                        continue
                    overlap = polygonal(forest.Intersection(buffered))
                    if not overlap.IsEmpty() and overlap.GetArea() > 0:
                        meadow_sources.add(source)
                        overlaps.extend(polygon_parts(overlap))
            if not overlaps:
                continue
            collection = ogr.Geometry(ogr.wkbMultiPolygon)
            for overlap in overlaps:
                collection.AddGeometry(overlap)
            try:
                combined = polygonal(collection.UnionCascaded())
                combined.Transform(from_metres)
            except (RuntimeError, ValueError) as exc:
                geometry_events.append({'id':identity, 'kind':'coniferMeadow', 'source':conifer_source,
                                        'action':'excluded', 'reason':str(exc)})
                continue
            source_names = sorted({conifer_source,*meadow_sources})
            merged = 'derived_'+sha256(json.dumps(source_names).encode()).hexdigest()[:16]
            sources[merged] = {
                'attribution': ' / '.join(sources[name]['attribution'] for name in source_names),
                'license': ' / '.join(sources[name]['license'] for name in source_names),
                'date': min(sources[name]['date'] for name in source_names),
                'url': sources[conifer_source]['url'],
                'links': sorted({sources[name]['url'] for name in source_names}),
            }
            add('coniferMeadow', conifer_source+'-'+identity, {**tags, 'leaf_type': 'needleleaved'}, combined, merged)

    if not index:
        raise ValueError('No habitat polygons were found inside the requested coverage')
    output.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=output) as directory:
        staging = Path(directory)
        (staging / version).mkdir()
        for key, records in sorted(index.items()):
            write_json(staging / version / (key+'.json'), records)
        sizes = [p.stat().st_size for p in (staging / version).glob('*.json')]
        manifest = {'schema': 1, 'version': version, 'coverage': coverage, 'sources': sources,
                    'tiles': sorted(index), 'counts': dict(counts), 'meadowDistanceMetres': tolerance}
        if footprint:
            manifest['footprint'] = footprint
        if spec.get('waterSource'):
            manifest['waterSource'] = spec['waterSource']
        if spec.get('boundarySource'):
            manifest['boundarySource'] = spec['boundarySource']
        write_json(staging / 'manifest.json', manifest)
        (staging / version).rename(output / version)
        (staging / 'manifest.json').replace(output / 'manifest.json')
    if geometry_events:
        write_json(output / 'geometry-import-report.json', geometry_events)
    print(json.dumps({'counts':dict(counts),'tiles':len(sizes),'bytes':sum(sizes),'maxTileBytes':max(sizes)}))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('spec', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    ogr.UseExceptions()
    osr.UseExceptions()
    build(json.loads(args.spec.read_text(encoding='utf-8')), args.output, args.spec.parent)


if __name__ == '__main__':
    main()
