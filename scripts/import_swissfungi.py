#!/usr/bin/env python3
"""Stage CC BY SwissFungi Morchella occurrences from the official Darwin Core archive.
No private, generalized, or low-precision coordinates are published.
"""
import csv, io, pathlib, urllib.request, zipfile, xml.etree.ElementTree as ET
URL='https://ipt.gbif.ch/archive.do?r=swissfungi-ch'
FIELDS=['source','source_id','scientific_name','country','latitude','longitude','uncertainty_m','event_date','license','rights_holder','citation','generalization','issues','source_url']
DW='http://rs.tdwg.org/dwc/terms/'
def download():
    req=urllib.request.Request(URL,headers={'User-Agent':'MorelScout open-data importer/1.0'})
    with urllib.request.urlopen(req,timeout=180) as res:return res.read()
def main():
    print('Downloading SwissFungi Darwin Core archive...',flush=True)
    payload=download()
    print('Downloaded bytes:',len(payload),flush=True)
    archive=zipfile.ZipFile(io.BytesIO(payload))
    print('Archive entries:',archive.namelist()[:12],flush=True)
    meta=ET.fromstring(archive.read('meta.xml'))
    ns={'a':'http://rs.tdwg.org/dwc/text/'}
    core=meta.find('a:core',ns)
    if core is None:raise ValueError('Missing Darwin Core core')
    loc=core.find('a:files/a:location',ns).text
    delimiter=core.get('fieldsTerminatedBy','\\t')
    delimiter=bytes(delimiter,'utf-8').decode('unicode_escape')
    quote=core.get('fieldsEnclosedBy','"')
    skip=int(core.get('ignoreHeaderLines','0'))
    fields={int(f.get('index')):f.get('term','').split('/')[-1] for f in core.findall('a:field',ns)}
    idfield=core.find('a:id',ns)
    if idfield is not None:fields[int(idfield.get('index'))]='core_id'
    print('Darwin Core core:',loc,'mapped fields:',list(fields.values())[:60],flush=True)
    rows=[];seen=set(); regional={}; sample_taxa=[]; stats={'total':0,'morchella':0,'licensed':0,'with_coordinates':0,'with_accuracy':0,'generalized':0,'missing_id':0,'bad_date':0,'eligible':0,'accuracy_rejected':0}
    with archive.open(loc) as raw:
        reader=csv.reader(io.TextIOWrapper(raw,encoding=core.get('encoding','UTF-8'),errors='replace',newline=''),delimiter=delimiter,quotechar=quote if len(quote)==1 else '"')
        for _ in range(skip):next(reader,None)
        for values in reader:
            stats['total']+=1
            d={name:values[i] for i,name in fields.items() if i<len(values)}
            taxon=(d.get('scientificName') or d.get('acceptedNameUsage') or '').strip()
            genus=(d.get('genus') or taxon.split(' ')[0]).strip()
            if len(sample_taxa)<5:sample_taxa.append((taxon,genus,d.get('decimalLatitude'),d.get('eventDate')))
            if genus.lower()!='morchella':continue
            stats['morchella']+=1
            if (d.get('occurrenceStatus') or 'present').lower() in ('absent','absence'):continue
            license=(d.get('license') or '').lower()
            if license and not ('by/4.0' in license or 'by 4.0' in license or 'creativecommons.org/publicdomain/zero' in license):continue
            # The dataset itself is CC BY 4.0; blank record-level license inherits it.
            stats['licensed']+=1
            try:lat=float(d.get('decimalLatitude',''));lon=float(d.get('decimalLongitude',''))
            except ValueError:continue
            if not (45.7<=lat<=47.9 and 5.9<=lon<=10.6):continue
            stats['with_coordinates']+=1
            if d.get('informationWithheld') or d.get('dataGeneralizations'):
                stats['generalized']+=1
                if not d.get('informationWithheld'):
                    # Aggregate to a coarse 0.1-degree grid; never export original coordinates.
                    key=(round(lat,1),round(lon,1))
                    regional[key]=regional.get(key,0)+1
                continue
            raw_accuracy=(d.get('coordinateUncertaintyInMeters') or '').strip()
            try:uncertainty=float(raw_accuracy)
            except ValueError:uncertainty=None
            if uncertainty is not None and not 0<uncertainty<=1000:
                stats['accuracy_rejected']+=1
                continue
            if uncertainty is not None:stats['with_accuracy']+=1
            sid=d.get('occurrenceID') or d.get('core_id') or ''
            if not sid or sid in seen:
                stats['missing_id']+=1
                continue
            seen.add(sid)
            event=d.get('eventDate') or ''
            if len(event)<10 or not event[:10].replace('-','').isdigit():
                stats['bad_date']+=1
                continue
            stats['eligible']+=1
            rows.append({'source':'SwissFungi','source_id':sid,'scientific_name':taxon,'country':'CH','latitude':lat,'longitude':lon,'uncertainty_m':uncertainty if uncertainty is not None else '','event_date':event[:10],'license':'CC BY 4.0','rights_holder':'Swiss National Biodiversity Data and Information Centres – InfoSpecies','citation':'Gross A, Blaser S, Senn-Irlet B (2026). Swiss National Fungi Databank. DOI: 10.16904/envidat.136','generalization':'','issues':'STAGING_ONLY;CHECK_GBIF_DUPLICATE;CHECK_COUNTRY_BOUNDARY' + (';UNKNOWN_COORDINATE_ACCURACY' if uncertainty is None else ''),'source_url':'https://www.gbif.org/dataset/c0633ec5-19cd-4a58-b84c-ca55c2e7ae64'})
    print('SwissFungi sample:',sample_taxa,flush=True)
    print('SwissFungi filter diagnostics:',stats,flush=True)
    print('SwissFungi validation run: importer execution triggered by GitHub push',flush=True)
    import json
    regional_output=pathlib.Path('historical-data/swissfungi_regions.json')
    regional_output.write_text(json.dumps([{'latitude':a,'longitude':b,'count':n,'radius_m':10000,'source':'SwissFungi','license':'CC BY 4.0'} for (a,b),n in sorted(regional.items()) if n>=3]),encoding='utf-8')
    print('Regional cells with at least three observations:',sum(n>=3 for n in regional.values()),flush=True)
    if not rows and not regional:
        raise RuntimeError('No eligible records or regional aggregates')
    output=pathlib.Path('historical-data/swissfungi_candidates.csv');output.parent.mkdir(exist_ok=True)
    with output.open('w',encoding='utf-8',newline='') as f:
        writer=csv.DictWriter(f,fieldnames=FIELDS);writer.writeheader();writer.writerows(rows)
    print('SwissFungi Morchella candidate rows:',len(rows))
if __name__=='__main__':main()
