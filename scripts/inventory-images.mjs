import {execFileSync} from 'node:child_process';
import {fungiImages} from '../fungi-images.js';
import {packageImages} from '../package-images.js';
import {plantImages} from '../plant-images.js';
import {isEditorialImageShown} from '../release-rights.js';

const metadata = new Map([
  ...[...packageImages,...plantImages].map(row => [row.pfad,{...row,file:row.datei}]),
  ...Object.values(fungiImages).flatMap(({photos}) => photos.map(row => [row.path,row])),
]);
const previewOrigins = new Map(Object.values(fungiImages).flatMap(({photos}) =>
  photos.filter(row => row.preview).map(row => [row.preview,row.path])));
const files = execFileSync('git',['ls-files','-z','*.jpg','*.jpeg','*.png','*.webp','*.svg'],{encoding:'utf8'}).split('\0').filter(Boolean);
const tracked = new Set(files);
const escape = value => '"' + String(value ?? '').replaceAll('"','""') + '"';
const lines = [['datei','vorlage','quelle','urheber_laut_katalog','lizenz_laut_katalog','status']];
for (const path of files) {
  const relative = path.replace(/^previews\/v\d+\/\d+\//,'').replace(/\.webp$/,'.jpg');
  const alternatives = [relative,relative.replace(/\.jpg$/,'.png')];
  const original = previewOrigins.get(path) ?? (path.startsWith('previews/') ? alternatives.find(file => tracked.has(file)) : undefined) ?? path;
  const row = metadata.get(original);
  const pexels = /^pexels-.+-(\d+)\.jpg$/i.exec(row?.file);
  const unsplash = /-([a-zA-Z0-9_-]{11})-unsplash\.jpg$/.exec(row?.file);
  const source = row?.author && row.file ? 'https://commons.wikimedia.org/wiki/File:'+encodeURIComponent(row.file)
    : pexels ? 'https://www.pexels.com/photo/'+pexels[1]+'/'
    : unsplash ? 'https://unsplash.com/photos/'+unsplash[1]
    : original.startsWith('vendor/leaflet/') ? 'vendor/leaflet/LICENSE' : '';
  const status = !isEditorialImageShown(original) ? 'in Galerie und Wissensbereich ausgeblendet; Einzelnachweis fehlt'
    : row?.author && row.license ? 'Katalogangabe vorhanden; Nachweis bei Freigabe prüfen'
    : original.startsWith('vendor/leaflet/') ? 'Lizenztext enthalten'
    : original.startsWith('photos/') ? 'als Original geführt; Betreiberbestätigung abgleichen'
    : 'Herkunft bzw. Nutzungsumfang offen';
  lines.push([path,original===path?'':original,source,row?.author,row?.license ?? (original.startsWith('vendor/leaflet/')?'BSD-2-Clause':''),status]);
}
console.log(lines.map(line => line.map(escape).join(',')).join('\n'));
