import {locale, t} from './i18n.js';
import {sharedWeatherAt} from './radar.js';
import {buildSeasonOutlook, seasonClock, seasonSpecies, seasonWeatherRelevant} from './seasonal-outlook.js';

const monthFormat = new Intl.DateTimeFormat(locale,{month:'long',timeZone:'UTC'});
const dayFormat = new Intl.DateTimeFormat(locale,{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'});
const number = value => value === null ? '–' : value.toLocaleString(locale,{maximumFractionDigits:1});
const speciesName = kind => t(kind === 'black' ? 'season.black' : 'season.yellow');

function element(tag,text,className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function source(label,url) {
  const link = element('a',label);
  link.href = url;
  return link;
}

function rating(grade) {
  return element('span',t('season.grade.'+grade),'season-rating season-'+grade);
}

function render(output,model,{point,label,status}) {
  const {region,months,today,forecast} = model;
  const area = label || point.map(value => value.toLocaleString(locale,{maximumFractionDigits:4})).join(' / ');
  const heading = element('p',t('season.selected',{area}));
  const context = element('p');
  if (region.climate) {
    context.append(t('season.station',{station:region.climate.name})+' ',source('DWD / Wetteratlas',region.climate.url));
  } else {
    context.textContent = t('season.noClimate');
  }
  if (region.elevation !== null) context.append(' · '+t('season.height',{value:number(region.elevation)}));
  for (const report of region.reports) {
    context.append(' · ',source(t('season.report.'+report.key),report.url));
  }
  if ([...region.years.values()].some(years => years.size >= 3)) {
    context.append(' · '+t('season.localFinds'));
  }

  const calendar = element('ul','','season-grid season-months');
  for (const {month,baseline,grades} of months) {
    const row = element('li');
    row.append(element('strong',monthFormat.format(new Date(Date.UTC(2000,month-1,1)))),
      element('small',t('season.base')),rating(baseline));
    for (const kind of seasonSpecies) row.append(element('small',speciesName(kind)),rating(grades[kind]));
    calendar.append(row);
  }

  const current = element('div','','season-current');
  for (const kind of seasonSpecies) {
    const {grade,reasons,partial} = today.grades[kind];
    const block = element('div');
    block.append(element('strong',speciesName(kind)),rating(grade),
      element('p',reasons.map(reason => t('season.reason.'+reason)).join(' ')));
    if (partial && grade !== 'missing') block.append(element('p',t('season.partial')));
    current.append(block);
  }
  const {soil,trend,air,rain,frost,dry} = today.metrics;
  const metrics = element('p',t('season.metrics',{
    soil:number(soil),trend:number(trend),air:number(air),r7:number(rain[0]),r14:number(rain[1]),r30:number(rain[2]),
    frost:number(frost),dry:number(dry),
  }));
  metrics.hidden = status !== 'ready' || today.grades.black.grade === 'outside';

  const week = element('ul','','season-grid season-week');
  for (const day of forecast) {
    const row = element('li');
    row.append(element('strong',dayFormat.format(new Date(day.date+'T00:00:00Z'))));
    for (const kind of seasonSpecies) {
      row.append(element('small',speciesName(kind)),rating(day.grades[kind].grade));
      if (day.grades[kind].partial && day.grades[kind].grade !== 'missing') {
        row.append(element('small',t('season.partial')));
      }
    }
    week.append(row);
  }
  const progress = element('p',status === 'loading' || status === 'failed' ? t('season.'+status) : '');
  progress.setAttribute('role','status');
  progress.hidden = !progress.textContent;
  output.replaceChildren(heading,context,
    element('h3',t('season.history')),element('p',t('season.historyHelp')),calendar,
    element('h3',t('season.current')),progress,current,metrics,
    element('h3',t('season.forecast')),week);
}

export function initializeSeasonView(output) {
  let selected;
  let timer;
  return ({point,label,finds,radius,visible}) => {
    const now = new Date();
    const {date,hour} = seasonClock(now);
    const key = JSON.stringify([point,date,visible]);
    const enabled = visible && seasonWeatherRelevant(date);
    if (selected?.key !== key || (enabled && selected.expires <= now.getTime())) {
      clearTimeout(timer);
      const selection = selected = {key,status:enabled ? 'loading' : 'idle',expires:now.getTime()+15*60000};
      if (enabled) {
        timer = setTimeout(async () => {
          try {
            selection.weather = await sharedWeatherAt(point);
            selection.status = 'ready';
          } catch {
            selection.status = 'failed';
          }
          if (selected === selection) selection.draw();
        },250);
      }
    }
    selected.draw = () => render(output,buildSeasonOutlook({point,finds,radius,weather:selected.weather,now}),
      {point,label,status:selected.status});
    if (!visible) return;
    const drawKey = JSON.stringify([label,radius,hour]);
    if (selected.drawKey !== drawKey || selected.finds !== finds) {
      selected.drawKey = drawKey;
      selected.finds = finds;
      selected.draw();
    }
  };
}
