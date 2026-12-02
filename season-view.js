import {communityEnabled, publicFindAnalysis} from './community.js';
import {locale, t, language} from './i18n.js';
import {sharedWeatherAt} from './radar.js';
import {buildSeasonOutlook, seasonClock, seasonSpecies, seasonWeatherRelevant} from './seasonal-outlook.js';

const monthFormat = new Intl.DateTimeFormat(locale,{month:'short',timeZone:'UTC'});
const dayFormat = new Intl.DateTimeFormat(locale,{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'});
const number = value => value === null ? '–' : value.toLocaleString(locale,{maximumFractionDigits:1});
const speciesName = kind => t(kind === 'black' ? 'season.black' : 'season.yellow');

function element(tag,text,className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function rating(grade) {
  return element('span',t('season.grade.'+grade),'season-rating season-'+grade);
}

const symbols = {outside:'–',veryLow:'·',low:'1',moderate:'2',good:'3'};
const dateLabel = date => dayFormat.format(new Date(date+'T00:00:00Z'));
const gradeLabel = grade => t('season.grade.'+grade);

function yearBar(months,status,todayDate) {
  const calendar = element('ul','','season-year');
  for (const {month,baseline,weeks} of months) {
    const row = element('li');
    const title = element('strong',monthFormat.format(new Date(Date.UTC(2000,month-1,1))));
    title.title = t('season.base')+' · '+gradeLabel(baseline);
    row.append(title);
    if (weeks.some(week => week.current)) {
      row.setAttribute('aria-current','date');
      title.append(element('span',' '+t('season.today')+' '+new Intl.DateTimeFormat(locale,{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'}).format(new Date(todayDate+'T00:00:00Z')),'season-today-label'));
    }
    for (const kind of seasonSpecies) {
      const track = element('div','','season-track');
      track.setAttribute('role','group');
      track.setAttribute('aria-label',speciesName(kind));
      const label = element('span',speciesName(kind),'season-track-label');
      label.style.cssText = 'display:block;grid-column:1 / -1;font-size:0.72rem;font-weight:600;white-space:normal;overflow-wrap:anywhere;';
      track.append(label);
      for (const week of weeks) {
        const {history,weather} = week.grades[kind];
        const hasWeather = status === 'ready' && weather && !['outside','missing'].includes(weather);
        const grade = hasWeather ? weather : history;
        const segment = element('span',symbols[grade],'season-segment season-'+grade);
        let label = dateLabel(week.start)+' – '+dateLabel(week.end)+' · '+gradeLabel(history);
        if (hasWeather) {
          segment.classList.add('season-weather-segment');
          label += ' · '+t('season.weatherSegment',{date:dateLabel(week.weatherDate),grade:gradeLabel(grade)});
        }
        if (week.current) {
          segment.classList.add('season-today-segment');
          label += ' · '+t('season.today');
        }
        segment.title = label;
        segment.setAttribute('role','img');
        segment.setAttribute('aria-label',label);
        track.append(segment);
      }
      row.append(track);
    }
    calendar.append(row);
  }
  return calendar;
}

function compactSeason(months,status,today,forecast,output) {
  const details = element('details','','season-expand');
  details.open = output.querySelector('.season-expand')?.open ?? false;
  const summary = element('summary','','season-compact');
  summary.append(element('span',t('season.history'),'season-compact-title'));
  const grid = element('div','','season-compact-grid');
  const grades = ['outside','veryLow','low','moderate','good'];
  for (const {month,weeks} of months) {
    const rank = Math.max(0,...weeks.flatMap(week => seasonSpecies.map(kind => {
      const {history,weather} = week.grades[kind];
      return grades.indexOf(status === 'ready' && weather && !['outside','missing'].includes(weather) ? weather : history);
    })));
    const grade = grades[rank];
    const label = monthFormat.format(new Date(Date.UTC(2000,month-1,1)));
    const cell = element('span','','season-compact-month');
    const swatch = element('span','','season-compact-swatch season-'+grade);
    swatch.setAttribute('aria-label',label+' · '+gradeLabel(grade));
    swatch.setAttribute('role','img');
    if (weeks.some(w=>w.current)) swatch.classList.add('season-today-segment');
    cell.append(swatch,element('span',label.slice(0,1).toUpperCase()));
    grid.append(cell);
  }
  summary.append(grid);
  const currentGrades = seasonSpecies.map(kind=>today.grades[kind].grade);
  summary.append(element('span',currentGrades.every(g=>g==='outside') ? gradeLabel('outside') : seasonSpecies.map(kind=>speciesName(kind)+': '+gradeLabel(today.grades[kind].grade)).join(' · '),'season-compact-status'));
  details.append(summary);
  return details;
}

function render(output,model,{status,publicAnalysis}) {
  const {region,months,today,forecast} = model;
  const dashboard=document.getElementById('radar-season-summary');
  if(dashboard){const heading=element('h3',t('season.title'));const grid=element('div','','radar-season-rings');for(const kind of seasonSpecies){const grade=today.grades[kind].grade;const rank=['outside','veryLow','low','moderate','good'].indexOf(grade);const tile=element('div','','radar-season-tile');const ring=element('div','','radar-grade-ring');ring.style.setProperty('--grade-angle',Math.max(0,rank)*90+'deg');if(grade==='outside'){const inner=element('span','','radar-rest');inner.innerHTML='<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><path d="M13 21L12 29H20L19 21M16 2C9 4 5 15 8 19Q16 25 24 19C27 15 23 4 16 2Z" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M12 8L20 13 11 18M20 7L12 13 21 18M9 15H23" stroke="currentColor" stroke-width="1.3" fill="none"/></svg>';inner.append(element('small',language==='de'?'Ruhephase':'Dormant'));ring.append(inner);}else ring.append(element('span',rank>0?String(rank)+'/4':'–'));ring.setAttribute('aria-hidden','true');const copy=element('div');const state=rating(grade);if(grade==='outside')state.textContent=language==='de'?'Außerhalb der Saison':'Outside season';copy.append(element('strong',speciesName(kind)),state);tile.append(ring,copy);grid.append(tile);}dashboard.replaceChildren(heading,grid);}
  const hasLocalFinds = [...region.years.values()].some(years => years.size >= 3);
  const context = element('p',t(region.regional || hasLocalFinds || Object.values(region.history ?? {}).some(counts => counts.reduce((a,b)=>a+b,0) >= 20) ? 'season.regionalBasis' : 'season.nationalBasis'));
  if (hasLocalFinds) context.append(' · '+t('season.localFinds'));
  const legend = element('ul','','season-legend');
  for (const [grade,symbol] of Object.entries(symbols)) {
    const item = element('li');
    item.append(element('span',symbol,'season-segment season-'+grade),gradeLabel(grade));
    legend.append(item);
  }
  const calendar = yearBar(months,status,today.date);
  const details = compactSeason(months,status,today,forecast,output);

  if ([today,...forecast].every(day => seasonSpecies.every(kind => day.grades[kind].grade === 'outside'))) {
    const summary = element('div');
    summary.append(rating('outside'),element('p',t('season.offSeasonSummary')));
    details.append(element('h3',t('season.history')),context,
      legend,calendar,
      element('h3',t('season.current')),summary);
    if (publicAnalysis) {
    const section = element('section');
    section.append(element('h3',t('season.publicTitle')));
    if (publicAnalysis.result) {
      const {years,limited} = publicAnalysis.result;
      section.append(element('p',t('season.publicMethod')));
      if (years.length) {
        const list = element('ul');
        for (const [year,count] of years) list.append(element('li',year+' · '+count.toLocaleString(locale)));
        section.append(list);
      } else section.append(element('p',t('season.publicEmpty')));
      if (limited) section.append(element('p',t('season.publicLimited')));
    } else section.append(element('p',t('season.public.'+publicAnalysis.status)));
    details.append(section);
  }
  output.replaceChildren(details);
    return;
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
  details.append(element('h3',t('season.history')),context,
    legend,calendar,
    element('h3',t('season.current')),progress,current,metrics,
    element('h3',t('season.forecast')),week);
  output.replaceChildren(details);
}

export function initializeSeasonView(output) {
  let selected;
  let timer;
  let publicAnalysis;
  return ({point,finds,radius,visible,reloadPublic}) => {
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
    if (reloadPublic) publicAnalysis = undefined;
    if (visible && communityEnabled) {
      const publicKey = JSON.stringify([point,radius]);
      if (publicAnalysis?.key !== publicKey || publicAnalysis.expires <= now.getTime()) {
        const request = publicAnalysis = {key:publicKey,status:'loading',expires:now.getTime()+15*60000};
        publicFindAnalysis(point,radius).then(result => { request.result = result; }).catch(() => {
          request.status = 'failed';
          request.expires = Date.now()+60000;
        }).finally(() => { if (publicAnalysis === request && selected.key === key) selected.draw(); });
      }
    }
    selected.draw = () => render(output,buildSeasonOutlook({point,finds,radius,weather:selected.weather,now}),
      {status:selected.status,publicAnalysis:visible ? publicAnalysis : undefined});
    if (!visible) return;
    const drawKey = JSON.stringify([radius,hour]);
    if (selected.drawKey !== drawKey || selected.finds !== finds) {
      selected.drawKey = drawKey;
      selected.finds = finds;
      selected.draw();
    }
  };
}
