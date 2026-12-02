import assert from 'node:assert/strict';
import test from 'node:test';
import {buildSeasonOutlook, seasonClock, seasonWeatherRelevant} from '../seasonal-outlook.js';

const point = [49.12,8.85];
const now = new Date('2026-03-19T10:35:00Z');
const model = (options = {}) => buildSeasonOutlook({point,now,...options});

function weather({soil = 9,air = 11,frost = 4,rain = 2} = {}) {
  const days = Array.from({length:38},(_,i) => new Date(Date.UTC(2026,2,19+i-30)).toISOString().slice(0,10));
  return {
    elevation:160,
    daily:{time:days,precipitation_sum:days.map(() => rain),temperature_2m_mean:days.map(() => air),
      temperature_2m_min:days.map(() => frost)},
    hourly:{time:days.flatMap(day => [day+'T11:00',day+'T12:00']),soil_temperature_6cm:days.flatMap(() => [soil,soil])},
  };
}

test('the fixed baseline and seven following dates respect the Berlin calendar', () => {
  assert.deepEqual(model().months.map(({month,baseline}) => [month,baseline]),
    [[1,'outside'],[2,'low'],[3,'moderate'],[4,'good'],[5,'moderate'],[6,'veryLow'],
      ...[7,8,9,10,11,12].map(month => [month,'outside'])]);
  assert.equal(model().months.flatMap(month => month.weeks).filter(week => week.current).length,1);
  assert.equal(model().forecast[0].date,'2026-03-20');
  assert.equal(model().forecast.at(-1).date,'2026-03-26');
  assert.equal(seasonClock(new Date('2026-01-31T23:30:00Z')).date,'2026-02-01');
  assert.equal(seasonWeatherRelevant('2026-01-25'),false);
  assert.equal(seasonWeatherRelevant('2026-06-01'),true);
  const transition = model({now:new Date('2026-05-29T11:00:00Z')});
  assert.equal(transition.forecast[2].grades.black.grade,'veryLow');
  assert.equal(transition.forecast.length,7);
  assert.equal(model({now:new Date('2026-11-29T10:00:00Z'),weather:weather()}).today.grades.black.grade,'outside');
});

test('regional windows and repeated local finds change specific weeks when data supports it', () => {
  const historical = (report,month,week,kind) => report.months[month-1].weeks[week-1].grades[kind].history;
  assert.equal(historical(model({point:[51.76,14.33]}),3,4,'black'),'moderate');
  const north = model({point:[53.89,11.46]});
  assert.equal(historical(north,4,1,'yellow'),'low');
  assert.equal(historical(north,4,3,'yellow'),'moderate');
  assert.equal(historical(north,5,1,'yellow'),'moderate');
  const south = model({point:[48.65,12.65]});
  assert.equal(historical(south,3,4,'black'),'good');
  assert.equal(historical(south,5,4,'black'),'veryLow');
  const elevated = model({point:[48.65,12.65],weather:{...weather(),elevation:710}});
  assert.equal(historical(elevated,4,1,'black'),'moderate');

  const entry = {lat:point[0],lon:point[1],kind:'Speisemorchel',outcome:'found'};
  const finds = ['2020','2021','2022'].map(year => ({...entry,date:year+'-03-21'}));
  assert.equal(historical(model({finds}),3,3,'yellow'),'moderate');
  assert.equal(historical(model({finds}),3,4,'yellow'),'low');
  assert.equal(historical(model({finds:Array(3).fill(finds[0])}),3,3,'yellow'),'low');
  assert.equal(historical(model({finds:finds.map(find => ({...find,outcome:'none'}))}),3,3,'yellow'),'low');
});

test('June starts with a capped late tail and weather cannot open the off-season', () => {
  assert.equal(seasonWeatherRelevant('2026-06-07'),true);
  assert.equal(seasonWeatherRelevant('2026-06-08'),false);
  const june = model({now:new Date('2026-06-04T10:00:00Z')});
  assert.equal(june.today.grades.yellow.grade,'veryLow');
  assert.equal(june.forecast[3].date,'2026-06-08');
  assert.equal(june.forecast[3].grades.yellow.grade,'outside');
  const sample = weather();
  const may = date => new Date(new Date(date.slice(0,10)+'T00:00:00Z').getTime()+77*86400000).toISOString().slice(0,10)+date.slice(10);
  sample.daily.time = sample.daily.time.map(may);
  sample.hourly.time = sample.hourly.time.map(may);
  const late = model({now:new Date('2026-06-04T10:00:00Z'),weather:{...sample,elevation:750}});
  assert.equal(late.today.grades.yellow.grade,'veryLow');
  assert.deepEqual(late.today.grades.yellow.reasons,['latePossible']);
  const january = model({now:new Date('2026-01-31T10:00:00Z'),weather:sample});
  assert.equal(january.today.grades.yellow.grade,'outside');
  assert.equal(january.forecast[0].date,'2026-02-01');
});

test('complete model data adjusts the species separately and keeps rain windows separate from today', () => {
  const wet = model({weather:weather({soil:7})});
  assert.deepEqual(wet.today.metrics.rain,[14,28,60]);
  assert.equal(wet.today.metrics.soil,7);
  assert.equal(wet.today.grades.black.grade,'moderate');
  assert.ok(wet.today.grades.black.reasons.includes('favorable'));
  assert.ok(wet.today.grades.yellow.reasons.includes('cold'));
  const dry = model({weather:weather({rain:0,frost:-2})});
  assert.equal(dry.today.metrics.dry,30);
  assert.equal(dry.today.metrics.frost,3);
  assert.equal(dry.today.grades.black.grade,'low');
  assert.ok(dry.today.grades.black.reasons.includes('dry'));
  assert.ok(dry.forecast[0].grades.black.reasons.includes('frost'));
});

test('missing values remain missing and cannot improve the rating', () => {
  assert.equal(model().today.grades.black.grade,'missing');
  const incomplete = weather();
  incomplete.daily.precipitation_sum[0] = null;
  const report = model({point:[51.76,14.33],weather:incomplete});
  assert.deepEqual(report.today.metrics.rain,[14,28,null]);
  assert.equal(report.today.grades.black.grade,'moderate');
  assert.equal(report.today.grades.black.partial,true);
});

test('cooling at soil depth and forecast rain are represented separately', () => {
  const sample = weather();
  for (const [i,hour] of sample.hourly.time.entries()) {
    if (hour >= '2026-03-13' && hour < '2026-03-16') sample.hourly.soil_temperature_6cm[i] = 12;
  }
  sample.daily.precipitation_sum[31] = 5;
  const report = model({weather:sample});
  assert.equal(report.today.metrics.trend,-3);
  assert.ok(report.today.grades.black.reasons.includes('cooling'));
  assert.ok(report.forecast[0].grades.black.reasons.includes('rainAhead'));
  assert.equal(report.forecast[0].metrics.rain[0],14);
  assert.equal(report.forecast[1].metrics.rain[0],17);
});
