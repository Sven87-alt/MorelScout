"""Derive offline water and ditch evidence from the same regional OSM snapshot."""
from collections import Counter

from osgeo import ogr, osr

WATERWAYS = {'river','stream','ditch','drain','canal'}


def water_kind(fields, polygon):
    way = fields.get('waterway')
    if polygon:
        if fields.get('natural') == 'water' or way == 'riverbank':
            return 'ditch' if fields.get('water') in {'ditch','drain'} else 'water'
    if way in WATERWAYS:
        return 'ditch' if way in {'ditch','drain'} else 'water'
    return None


class WaterIndex:
    classify = staticmethod(water_kind)

    def __init__(self, path, crs, *, existing=False):
        self.metric = crs(3035)
        self.to_metric = osr.CoordinateTransformation(crs(4326),self.metric)
        self.counts = Counter()
        self.issues = []
        if existing:
            self.dataset = ogr.Open(str(path))
            if self.dataset is None:
                raise ValueError('Gespeicherter Gewaesserindex ist nicht lesbar')
            self.layer = self.dataset.GetLayerByName('osm_water')
            if self.layer is None:
                raise ValueError('Gespeicherter Gewaesserlayer fehlt')
            return
        self.dataset = ogr.GetDriverByName('GPKG').CreateDataSource(str(path))
        self.layer = self.dataset.CreateLayer('osm_water',self.metric,ogr.wkbUnknown)
        self.layer.CreateField(ogr.FieldDefn('kind',ogr.OFTString))
        self.layer.CreateField(ogr.FieldDefn('source_id',ogr.OFTString))
        for tag in ('waterway','natural','water','name'):
            self.layer.CreateField(ogr.FieldDefn(tag,ogr.OFTString))
        self.layer.StartTransaction()

    def add(self, kind, identity, geometry, fields):
        try:
            linear = fields.get('waterway') in WATERWAYS and fields.get('natural') != 'water'
            geom = geometry.Boundary() if linear and geometry.GetDimension() == 2 else geometry.Clone()
            geom.Transform(self.to_metric)
            if not geom.IsValid():
                geom = geom.MakeValid()
            if geom is None or geom.IsEmpty() or not geom.IsValid():
                raise ValueError('invalid water geometry')
        except (RuntimeError,ValueError) as exc:
            self.counts['waterGeometryRejected'] += 1
            self.issues.append({'id':identity,'kind':kind,'source':'geofabrik-osm','reason':str(exc)})
            return
        feature = ogr.Feature(self.layer.GetLayerDefn())
        feature.SetField('kind',kind)
        feature.SetField('source_id',identity)
        for tag in ('waterway','natural','water','name'):
            if fields.get(tag):
                feature.SetField(tag,fields[tag])
        feature.SetGeometry(geom)
        self.layer.CreateFeature(feature)
        self.counts['osmDitchObjects' if kind == 'ditch' else 'osmWaterObjects'] += 1

    def finish(self):
        self.layer.CommitTransaction()

    def nearby(self, polygon):
        if polygon.IsEmpty() or not polygon.IsValid():
            return {}
        border = polygon.Boundary()
        border.Transform(self.to_metric)
        west, east, south, north = border.GetEnvelope()
        self.layer.SetSpatialFilterRect(west-250,south-250,east+250,north+250)
        tags = {}
        for feature in self.layer:
            geom = feature.GetGeometryRef()
            distance = border.Distance(geom)
            if 0 <= distance <= 250:
                tags['water_nearby'] = 'yes'
                if distance <= 120 and feature.GetField('kind') == 'ditch':
                    tags['ditch_nearby'] = 'yes'
                    break
        return tags

    def annotate(self, path, *, only_nearby=False, progress=None):
        dataset = ogr.Open(str(path),1)
        layer = dataset.GetLayer()
        layer.StartTransaction()
        removed = []
        total = layer.GetFeatureCount()
        for index, feature in enumerate(layer, 1):
            if progress and index % 5000 == 0:
                progress(f'{path.stem}: {index}/{total} Objekte ({100*index/total:.0f} %)')
            geometry = feature.GetGeometryRef()
            tags = self.nearby(geometry) if geometry is not None else {}
            if only_nearby and not tags:
                removed.append(feature.GetFID())
                continue
            for key,value in tags.items():
                feature.SetField(key,value)
                self.counts[key] += 1
            if tags:
                layer.SetFeature(feature)
        for fid in removed:
            layer.DeleteFeature(fid)
        layer.CommitTransaction()
        if progress:
            progress(f'{path.stem}: {total}/{total} Objekte (100 %)')
        return layer.GetFeatureCount()

    def close(self):
        self.layer = None
        self.dataset = None
