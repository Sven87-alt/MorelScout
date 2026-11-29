"""Source adapters for Brandenburg's LfU inventory and BKG state boundary."""
import re
import shutil
from pathlib import Path
from zipfile import ZipFile

from osgeo import ogr, osr

LFU_URL = 'https://data.geobasis-bb.de/geofachdaten/Natur_und_Landschaft/Biotope_und_Lebensraumtypen/biotope_lrt.zip'
LFU_META = 'https://geobroker.geobasis-bb.de/gbss.php?MODE=GetProductInformation&PRODUCTID=A061BB02-70AC-4422-BB58-4A49F585D7F2'
BKG_URL = 'https://daten.gdz.bkg.bund.de/produkte/vg/vg250_ebenen_0101/aktuell/vg250_01-01.utm32s.gpkg.ebenen.zip'


def layers_from_zip(archive, folder):
    folder.mkdir()
    with ZipFile(archive) as zipped:
        files = []
        for entry in zipped.infolist():
            path = Path(entry.filename)
            if entry.is_dir() or path.suffix.lower() not in {'.gpkg','.shp','.shx','.dbf','.prj','.cpg'}:
                continue
            target = (folder/path).resolve()
            if folder.resolve() not in target.parents:
                raise ValueError('Ungueltiger Pfad im Geodatenarchiv')
            target.parent.mkdir(parents=True,exist_ok=True)
            with zipped.open(entry) as source, target.open('wb') as dest:
                shutil.copyfileobj(source,dest)
            if target.suffix.lower() in {'.shp','.gpkg'}:
                files.append(target)
    for path in sorted(files):
        dataset = ogr.Open(str(path))
        for layer in dataset:
            if ogr.GT_Flatten(layer.GetGeomType()) in {ogr.wkbPolygon,ogr.wkbMultiPolygon,ogr.wkbUnknown}:
                yield layer


def geometry_transform(layer, target):
    source = layer.GetSpatialRef()
    if source is None:
        raise ValueError('Kein Koordinatensystem fuer '+layer.GetName())
    source.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
    return osr.CoordinateTransformation(source,target)


def state_boundary(archive, working, builder):
    areas = ogr.Geometry(ogr.wkbMultiPolygon)
    for layer in layers_from_zip(archive,working/'bkg'):
        if layer.GetName().upper() != 'VG250_LAN':
            continue
        transform = geometry_transform(layer,builder['crs'](4326))
        for feature in layer:
            fields = {key.upper():value for key,value in feature.items().items()}
            if str(fields.get('SN_L','')).strip() != '12' and str(fields.get('AGS','')).strip() != '12':
                continue
            geometry = feature.GetGeometryRef().Clone()
            geometry.Transform(transform)
            geometry.FlattenTo2D()
            for part in builder['polygon_parts'](builder['polygonal'](geometry.MakeValid())):
                areas.AddGeometry(part)
    if areas.IsEmpty():
        raise ValueError('Brandenburg (Landesschluessel 12) fehlt im BKG-Layer VG250_LAN')
    return areas.UnionCascaded()


def habitat_code(raw, subtype):
    code = re.fullmatch(r'\s*\*?(91E0[BCD]?|91F0)\*?\s*', str(raw or '').upper())
    if not code:
        return None
    result = code.group(1)
    if result == '91E0':
        result += {'1':'B','2':'C','3':'D','1.0':'B','2.0':'C','3.0':'D'}.get(str(subtype).strip(),'')
    return result


def orchard_kind(raw):
    code = str(raw or '').strip()
    if code.isdecimal() and code.startswith('717'):
        code = '0'+code
    if not code.isdecimal():
        return None
    if code[:5] in {'07170','07171','07173'}:
        return 'orchard'
    if code[:5] in {'07172','07174'}:
        return 'otherOrchard'
    return None


def extract_biotopes(archive, working, footprint, builder, output_layer, add_feature, quality):
    paths = {kind:working/('lfu-'+kind+'.gpkg') for kind in ('floodplain','orchard','otherOrchard')}
    outputs = {kind:output_layer(path) for kind,path in paths.items()}
    schemas = []
    for layer in layers_from_zip(archive,working/'lfu'):
        fields = {re.sub(r'[^a-z0-9]', '', field.GetName().lower()):field.GetName() for field in layer.schema}
        schemas.append(layer.GetName()+': '+', '.join(fields.values()))

        def column(*names):
            return next((fields[name] for name in names if name in fields),None)

        lrt = column('lrt','lrtcode','lrt1','ffhlrt','ffhcode','ffhtcodenr','ffhlrt1','ffhcodenr','lrtffh','lebenstyp','lrtcode1','lrtlrt','ffhcode1','lrtk','lrtkurz')
        biotop = column('biotoptyp','biotoptypc','biotoptypen','btcode','biotopcode','biotoptypn','biotoptypnr','bt','biotop1')
        if not (lrt or biotop):
            continue
        subtype = column('lrtsubtyp','subtyp','subtype','lrtsub','subtyp91e0')
        identifier = column('biotopid','biotopnr','biotopnum','biotop','ident','biotident','pkuid','objektid','objectid')
        name = column('biotopname','biotopbez','biotoptypn','biotoptext','bezeichnun','bezeichnung','name','biotoptyp')
        protection = [fields[key] for key in fields if key.startswith(('schutz','gesetzl','paragraph','gebiet','nsg','ffhgeb','gesetz','paragraf'))]
        site = [fields[key] for key in fields if key.startswith(('standort','feuchte','boden','substrat','bewert','erhalt','biotoptyp'))]
        transform = geometry_transform(layer,builder['crs'](4326))
        region = footprint.Clone()
        region.Transform(osr.CoordinateTransformation(builder['crs'](4326),layer.GetSpatialRef()))
        layer.SetSpatialFilter(region)
        for feature in layer:
            code = habitat_code(feature.GetField(lrt) if lrt else None,feature.GetField(subtype) if subtype else None)
            kind = 'floodplain' if code else orchard_kind(feature.GetField(biotop) if biotop else None)
            if not kind:
                continue
            geometry = feature.GetGeometryRef()
            if geometry is None or geometry.IsEmpty():
                quality['geometryMissing'] += 1
                continue
            geom = geometry.Clone()
            geom.Transform(transform)
            geom.FlattenTo2D()
            original = feature.GetField(identifier) if identifier else None
            key = f'{layer.GetName()}/{original or ""}/{feature.GetFID()}'+(f'-{code}' if code else '')
            tags = {'habitat_code':code,'name':feature.GetField(name) if name else None}
            for label,columns in [('protection',protection),('site',site)]:
                tags[label] = '; '.join(f'{field}={feature.GetField(field)}' for field in columns
                                        if feature.GetField(field) not in (None,''))
            if add_feature(outputs[kind][1],key,tags,geom,quality):
                quality['lrt:'+code if code else 'lfu:'+kind] += 1
                if tags['protection']:
                    quality['recordsWithProtection'] += 1
                if tags['site']:
                    quality['recordsWithSiteAttributes'] += 1
    for writer,output in outputs.values():
        output.CommitTransaction()
    del writer,output
    outputs.clear()
    if not any(key.startswith('lrt:') for key in quality):
        raise ValueError('Keine LfU-Auwaldpolygone gefunden. Gelesene Schemata: '+' | '.join(schemas))
    return paths
