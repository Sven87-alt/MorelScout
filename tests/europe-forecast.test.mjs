import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildEuropeanForecast,countryAt,europeGroups} from '../europe-forecast.js';

const json = path => JSON.parse(readFileSync(new URL('../'+path,import.meta.url),'utf8'));
const dataset = json('historical-data/europe-forecast.json');
const audit = json('docs/europe-forecast-audit.json');

test('geography routes Germany, European microstates and non-European points independently', () => {
  for (const [point,expected] of [
    [[49.12,8.85],'DE'], [[48.85,2.35],'FR'], [[47.38,8.55],'CH'],
    [[43.749,7.408],'MC'], [[35.17,33.36],'CY'], [[40.71,-74.00],null],
    [[56.85,60.61],null],
  ]) assert.equal(countryAt(point,dataset.countries),expected,point.join(','));
  assert.ok(audit.countryCodes.every(code => dataset.countries.some(([id])=>id===code)));
});

test('the inventory reconciles totals and supported windows exclude Lorchels and unsupported taxa', () => {
  assert.equal(audit.inventory.reduce((sum,row)=>sum+row.at(-1),0),audit.records);
  assert.ok(audit.inventory.some(row=>row[0].endsWith('/lorchels')));
  assert.equal(audit.swissRegional.used,false);
  for (const groups of Object.values(dataset.windows)) {
    assert.ok(Object.keys(groups).every(group=>europeGroups.includes(group)));
    for (const [start,weeks,units,years] of Object.values(groups)) {
      assert.ok(start>=0&&start<53&&weeks>=1&&weeks<=20&&units>=8&&years>=4);
    }
  }
});

test('European estimates stay limited and missing observations or weather are not treated as absence', () => {
  const local = { ...dataset, windows:{'23,4':{yellow:[52,3,12,5]}} };
  const time = Array.from({length:15},(_,index) => new Date(Date.UTC(2025,11,24+index)).toISOString().slice(0,10));
  const weather = {
    timezone:'Europe/Zurich', elevation:480,
    daily:{time,temperature_2m_mean:time.map(()=>8),precipitation_sum:time.map(()=>0)},
    hourly:{time:time.map(day=>day+'T12:00'),soil_temperature_6cm:time.map((_,i)=>i===8?-1:4),
      soil_moisture_0_to_1cm:time.map((_,i)=>.4-.01*i)},
  };
  const point = [47.38,8.55];
  const now = new Date('2025-12-30T23:30:00Z');
  const finds = [{lat:point[0],lon:point[1],date:'2025-12-31',observation:{event:'ashLeaves'}},
    {lat:64,lon:8,date:'2025-12-31',observation:{event:'appleFull'}}];
  const model = buildEuropeanForecast({point,dataset:local,now,weather,finds});
  assert.equal(model.days[0].date,'2025-12-31');
  assert.equal(model.days[0].state,'drying');
  assert.equal(model.days[1].state,'frozen');
  assert.equal(model.days.length,8);
  assert.equal(model.elevation,480);
  assert.equal(model.vegetation.event,'ashLeaves');
  assert.deepEqual(model.groups.map(group=>group.state),['limited','unavailable','unavailable','unavailable']);
  assert.ok(model.groups[0].dates[0]);
  assert.ok(model.groups[0].dates[1]);
  const partial = buildEuropeanForecast({point,dataset:local,now,weather:{daily:weather.daily}});
  assert.equal(partial.days[0].state,'missing');
  assert.equal(partial.groups[0].state,'limited');
});
