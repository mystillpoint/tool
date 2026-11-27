
'use strict';

const key = 'stillpoint-tracker-v1';
const screen = document.querySelector('#screen');
const metrics = [
  {key:'depression', label:'Depression', question:'How much did I feel low, flat, or hopeless today?', color:'#7754b0'},
  {key:'anxiety', label:'Anxiety', question:'How much did I feel worried, tense, or on edge today?', color:'#3c619d'},
  {key:'impact', label:'Daily functioning', question:'How much did symptoms interfere with work, self-care, or connecting with people?', color:'#376e60'},
  {key:'overwhelm', label:'Overwhelm', question:'How overwhelmed did I feel today?', color:'#aa633c', optional:true},
  {key:'sleep', label:'Sleep', color:'#71657f', max:24, unit:' h'}
];
const forms = {
  phq:{name:'PHQ-9', type:'Depression', color:'#7754b0', prompts:[
    'Little interest or pleasure in doing things',
    'Feeling down, depressed, or hopeless',
    'Trouble falling or staying asleep, or sleeping too much',
    'Feeling tired or having little energy',
    'Poor appetite or overeating',
    'Feeling bad about yourself — or that you are a failure or have let yourself or your family down',
    'Trouble concentrating on things, such as reading the newspaper or watching television',
    'Moving or speaking so slowly that other people could have noticed? Or the opposite — being so fidgety or restless that you have been moving around a lot more than usual',
    'Thoughts that you would be better off dead or of hurting yourself in some way'
  ]},
  gad:{name:'GAD-7', type:'Anxiety', color:'#376e60', prompts:[
    'Feeling nervous, anxious or on edge',
    'Not being able to stop or control worrying',
    'Worrying too much about different things',
    'Trouble relaxing',
    'Being so restless that it is hard to sit still',
    'Becoming easily annoyed or irritable',
    'Feeling afraid as if something awful might happen'
  ]}
};
const frequency = ['Not at all','Several days','More than half the days','Nearly every day'];
const difficulty = ['Not difficult at all','Somewhat difficult','Very difficult','Extremely difficult'];
const titles = {overview:'Overview',checkin:'Daily check-in',questionnaires:'Questionnaires',trends:'Trends',history:'History'};
const icon = name => `<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const dateKey = (date = new Date()) => [date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-');
const parseDay = day => new Date(day+'T12:00:00');
const dateAdd = (day, offset) => {
  const date = parseDay(day);
  date.setDate(date.getDate()+offset);
  return dateKey(date);
};
const displayDate = (day, opts = {month:'short',day:'numeric',year:'numeric'}) => parseDay(day).toLocaleDateString(undefined,opts);
const sortDays = rows => Object.keys(rows).sort().reverse();
const total = answers => answers.reduce((sum,value) => sum+value,0);
const state = {daily:{}, phq:{}, gad:{}};
let storageError = false;
let activeHash;
let period = 30;
let selectedMetric = 'sleep';
let announcementTimeout;
function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || '{}');
    for (const group of Object.keys(state)) state[group] = saved[group] || {};
    storageError = false;
  } catch {
    storageError = true;
  }
}
function persist(group, day, entry) {
  if (storageError) {
    announce('Saved entries are unavailable in this browser. Reload to try again.');
    return false;
  }
  try {
    // Read the latest saved entries so edits from another tab are preserved.
    const saved = JSON.parse(localStorage.getItem(key) || '{}');
    const rows = {...saved[group]};
    if (entry === null) delete rows[day];
    else rows[day] = entry;
    saved[group] = rows;
    localStorage.setItem(key, JSON.stringify(saved));
    load();
    return true;
  } catch {
    announce('Could not save. Check whether this browser allows site storage.');
    return false;
  }
}
function announce(message) {
  const status = document.querySelector('#announcement');
  status.textContent = message;
  clearTimeout(announcementTimeout);
  announcementTimeout = setTimeout(() => status.textContent = '', 4500);
}
const intro = (title, detail) => `<div class="intro"><h1 tabindex="-1">${title}</h1><p>${detail}</p></div>`;
const legend = series => `<div class="legend">${series.map(({label,color}) => `<span><i class="dot" style="--series:${color}"></i>${label}</span>`).join('')}</div>`;
function dailyPoints(metric, days, end = dateKey()) {
  return Array.from({length:days}, (_, index) => {
    const day = dateAdd(end, index-days+1);
    const readings = Array.from({length:7}, (_, offset) => state.daily[dateAdd(day,-offset)]?.[metric.key]).filter(Number.isFinite);
    return {day,value:readings.length ? readings.reduce((sum,value) => sum+value,0)/readings.length : null,count:readings.length};
  });
}
function chart(series, days, max, unit = '', gap = false) {
  const end = dateKey();
  const start = dateAdd(end,1-days);
  const indexes = [0,Math.round((days-1)/2),days-1];
  const x = index => 35 + index/(days-1)*479;
  const y = value => 142 - value/max*126;
  const lines = [0,.25,.5,.75,1].map(ratio => `<line x1="35" x2="514" y1="${y(ratio*max)}" y2="${y(ratio*max)}" stroke="#ece7f3"/><text x="27" y="${y(ratio*max)+4}" text-anchor="end">${ratio*max}</text>`).join('');
  const labels = indexes.map((index,i) => `<text x="${x(index)}" y="166" text-anchor="${['start','middle','end'][i]}">${displayDate(dateAdd(start,index),{month:'short',day:'numeric'})}</text>`).join('');
  const paths = series.map(({label,color,points}) => {
    let previous = false;
    let path = '';
    const dots = points.map((point,index) => {
      if (point.value === null) {
        if (gap) previous = false;
        return '';
      }
      path += `${previous?'L':'M'}${x(index)},${y(point.value)} `;
      previous = true;
      const detail = point.count === undefined ? '' : ` across ${point.count} of 7 days`;
      return `<circle cx="${x(index)}" cy="${y(point.value)}" r="3" fill="${color}"><title>${label}, ${displayDate(point.day)} — ${point.value.toFixed(1)}${unit}${detail}</title></circle>`;
    }).join('');
    return `<path d="${path}" fill="none" stroke="${color}" stroke-width="2.2"/>${dots}`;
  }).join('');
  const hasPoints = series.some(item => item.points.some(point => point.value !== null));
  return `<div class="chart-wrap"><svg class="plot" viewBox="0 0 529 175" role="img" aria-label="${series.map(item=>item.label).join(', ')} over the last ${days} days">${lines}${labels}${paths}</svg>
  ${hasPoints?'':'<div class="empty-chart"><span>Saved entries will appear here.</span></div>'}</div>`;
}
function symptomCard(days, overview = false) {
  const series = metrics.slice(0,3).map(metric => ({...metric,points:dailyPoints(metric,days)}));
  const end = dateKey();
  const count = Object.keys(state.daily).filter(day => day>=dateAdd(end,1-days) && day<=end).length;
  const averages = series.map(item => {
    const point = item.points.at(-1);
    return `<div><strong>${point.value === null?'—':point.value.toFixed(1)}</strong>${item.label}<br>${point.count} of 7 days logged</div>`;
  }).join('');
  return `<section class="card"><div class="card-head"><div><h2>Daily symptom trends</h2><p>7-day rolling averages · ratings from 0 to 10</p></div>
  ${overview?`<a class="text-button" href="#trends">View trends →</a>`:''}</div>
  ${legend(series)}${chart(series,days,10,'',true)}<div class="tally">${count} ${count === 1?'check-in':'check-ins'} in the past ${days} days</div>
  ${overview?'':`<div class="metrics">${averages}</div>`}</section>`;
}
function questionnaireStatus(group) {
  const last = sortDays(state[group])[0];
  if (!last) return 'Ready to start';
  const due = dateAdd(last,14);
  return due <= dateKey() ? 'Due for a check-in' : 'Next suggested '+displayDate(due,{month:'short',day:'numeric'});
}
function overview() {
  const saved = state.daily[dateKey()];
  const links = Object.entries(forms).map(([group,form]) => `<a class="question-link" href="#questionnaires/${group}">
  <span class="tile-icon ${group==='gad'?'green':''}">${icon('list')}</span><span><strong>${form.name} · ${form.type}</strong><small>${questionnaireStatus(group)}</small></span>${icon('arrow')}</a>`).join('');
  const latest = sortDays(state.daily)[0];
  return intro('Your overview','Track how you’re feeling and see what changes over time.') + `
    <section class="hero"><div><div class="kicker">${icon('moon')}<span>Daily check-in</span></div>
    <h2>${saved?'Today’s check-in is saved':'How was your day?'}</h2><p>Record your mood, anxiety, daily functioning, and sleep in about a minute.</p>
    <a class="button" href="#checkin">${saved?'Edit today’s check-in':'Start today’s check-in'} ${icon('arrow')}</a></div>
    <svg class="hero-art" viewBox="0 0 164 114" aria-hidden="true"><circle class="halo" cx="92" cy="56" r="42"/><circle class="halo" cx="92" cy="56" r="32"/><path d="M92 21c1 22 14 34 35 35-21 1-34 14-35 36-1-22-14-35-35-36 21-1 34-13 35-35ZM43 15v18m-9-9h18m93 47v14m-7-7h14M46 83v12m-6-6h12"/><circle cx="134" cy="27" r="3"/></svg></section>
    <div class="grid">${symptomCard(14,true)}<div class="side-stack">
    <section class="card"><h2>Questionnaires</h2><p>Review symptoms every two weeks.</p>${links}</section>
    <section class="card"><div class="card-head"><h2>Recent activity</h2><a class="text-button" href="#history">View history →</a></div>
    <p>${latest?`Last check-in · ${displayDate(latest)}`:'Your latest check-in will appear here.'}</p></section>
    </div></div>`;
}
function options(name, labels, selected, required, css='') {
  return `<div class="options ${css}">${labels.map((label,index) => `<label><input type="radio" name="${name}" value="${index}" ${index===selected?'checked':''} ${required?'required':''}><span>${label}</span></label>`).join('')}</div>`;
}
function fieldDate(day) {
  return `<label class="field"><span>Date</span><input name="date" type="date" value="${day}" min="1900-01-01" max="${dateKey()}" required></label>`;
}
function daily(day) {
  const entry = state.daily[day] || {};
  return intro('Daily check-in','Rate the day as a whole. Aim for around the same time each evening.') + `
    <form class="card form-card" data-group="daily">${fieldDate(day)}<p class="hint">0 = none · 5 = moderate · 10 = extreme</p>
    ${metrics.slice(0,4).map(metric => `<fieldset><legend>${metric.label}${metric.optional?' (optional)':''}</legend><p class="hint">${metric.question}</p>
    ${options(metric.key,Array.from({length:11},(_,i)=>i),entry[metric.key],!metric.optional)}
    ${metric.optional?`<button class="text-button" type="button" data-clear="${metric.key}">Clear rating</button>`:''}</fieldset>`).join('')}
    <label class="field"><span>Sleep last night</span><small>Hours slept</small><input type="number" name="sleep" required min="0" max="24" step="any" inputmode="decimal" value="${entry.sleep ?? ''}"></label>
    <label class="field"><span>Notes (optional)</span><small>Anything that stood out, such as a ketamine session, a medication change, or a major stressor.</small>
    <textarea name="notes" maxlength="3000" placeholder="What stood out?">${escapeHtml(entry.notes)}</textarea></label>
    <label class="field"><span>Motivation example (optional)</span><small>Describe something that was easier or harder to get started on.</small>
    <textarea name="motivation" maxlength="1000" placeholder="Started making dinner without putting it off.">${escapeHtml(entry.motivation)}</textarea></label>
    <div class="actions"><button class="button" type="submit">${state.daily[day]?'Update check-in':'Save check-in'}</button></div></form>`;
}
function questionnaires() {
  return intro('Questionnaires','Complete the PHQ-9 and GAD-7 about every two weeks. Each asks about the previous two weeks.') +
    `<div class="questions">${Object.entries(forms).map(([group,form]) => {
      const last = sortDays(state[group])[0];
      const result = last && state[group][last];
      return `<section class="card"><div class="card-head"><div><h2>${form.name} · ${form.type}</h2><p>${form.prompts.length} questions · ${questionnaireStatus(group)}</p></div></div>
      ${result?`<div class="metrics"><div><strong>${total(result.answers)} / ${form.prompts.length*3}</strong>${displayDate(last)}</div></div>`:''}
      <div class="actions"><a class="button" href="#questionnaires/${group}">${last===dateKey()?'Review today’s answers':'Open '+form.name} ${icon('arrow')}</a></div></section>`;
    }).join('')}<p class="muted">Use scores to track changes and discuss them with your care team.</p></div>`;
}
function assessment(group,day) {
  const form = forms[group];
  const entry = state[group][day];
  return intro(form.name+' · '+form.type,'Over the last 2 weeks, how often have you been bothered by the following problems?') + `
    <form class="card form-card" data-group="${group}">${fieldDate(day)}
    ${form.prompts.map((question,index) => `<fieldset><legend>${index+1}. ${question}</legend>
    ${options('q'+index,frequency,entry?.answers[index],true,'frequency')}</fieldset>`).join('')}
    ${group==='phq'?' <div class="notice support" id="support" role="status"></div>':''}
    <label class="field" id="difficulty"><span>If you checked off any problems, how difficult have these problems made it for you to do your work, take care of things at home, or get along with other people?</span>
    <select name="difficulty"><option value="">Select an answer (optional)</option>${difficulty.map((label,i)=>`<option value="${i}" ${entry?.difficulty===i?'selected':''}>${label}</option>`).join('')}</select></label>
    <div class="actions"><button class="button" type="submit">${entry?'Update answers':'Save answers'}</button><a class="text-button" href="#questionnaires">All questionnaires</a></div></form>`;
}
function trends() {
  const metric = metrics.find(item => item.key===selectedMetric);
  const points = dailyPoints(metric,period);
  const latest = points.at(-1);
  const series = {...metric,points};
  const days = Math.max(period,30);
  const end = dateKey();
  const assessments = Object.entries(forms).map(([group,form]) => {
    const points = Array.from({length:days}, (_,index) => {
      const day = dateAdd(end,index-days+1);
      const entry = state[group][day];
      return {day,value:entry?total(entry.answers):null};
    });
    const last = sortDays(state[group])[0];
    return `<section class="card"><h2>${form.name} · ${form.type}</h2>
    <p>${last?`Latest score ${total(state[group][last].answers)} / ${form.prompts.length*3} · ${displayDate(last)}`:'No completed questionnaires yet.'}</p>
    ${chart([{label:form.name,color:form.color,points}],days,form.prompts.length*3)}</section>`;
  });
  return intro('Trends','Daily averages use the entries available in each seven-day window. Missing days are left out.') + `
    <div class="stack"><label class="field"><span>Date range</span><select id="period">
    ${[14,30,60,90].map(n=>`<option value="${n}" ${n===period?'selected':''}>Past ${n} days</option>`).join('')}</select></label>
    ${symptomCard(period)}
    <section class="card"><div class="card-head"><div><h2>Sleep and overwhelm</h2><p>7-day rolling averages</p></div>
    <label><span class="hint">Metric </span><select id="metric" aria-label="Metric"><option value="sleep">Sleep</option><option value="overwhelm" ${selectedMetric==='overwhelm'?'selected':''}>Overwhelm</option></select></label></div>
    ${legend([series])}${chart([series],period,metric.max || 10,metric.unit,true)}
    <div class="metrics"><div><strong>${latest.value===null?'—':latest.value.toFixed(1)+(metric.unit||'')}</strong>${metric.label} · ${latest.count} of 7 days logged</div></div></section>
    <div class="grid">${assessments.join('')}</div>
    <p class="muted">Questionnaire charts show recorded scores over at least 30 days.</p></div>`;
}
function historyRow(group,day) {
  const entry = state[group][day];
  const isDaily = group==='daily';
  const route = isDaily?`checkin/${day}`:`questionnaires/${group}/${day}`;
  return `<article class="history-item"><div class="row"><h3>${displayDate(day)}${isDaily?'':' · '+forms[group].name}</h3>
  <div class="actions"><a class="text-button" href="#${route}">Edit</a><button class="text-button danger" type="button" data-delete="${group}/${day}">Delete</button></div></div>
  ${isDaily ? metrics.filter(metric=>Number.isFinite(entry[metric.key])).map(metric=>`<span class="badge">${metric.label} ${entry[metric.key]}${metric.unit||'/10'}</span>`).join('') : `<span class="badge">Score ${total(entry.answers)} / ${forms[group].prompts.length*3}</span>`}
  ${entry.notes?`<p class="entry-notes">${escapeHtml(entry.notes)}</p>`:''}
  ${entry.motivation?`<p class="entry-notes"><strong>Motivation</strong> · ${escapeHtml(entry.motivation)}</p>`:''}</article>`;
}
function history() {
  const checkins = sortDays(state.daily);
  const assessments = Object.keys(forms).flatMap(group=>sortDays(state[group]).map(day=>({group,day}))).sort((a,b)=>b.day.localeCompare(a.day));
  return intro('History','Review and edit your entries, or download a copy to share with your care team.') + `
  <div class="stack"><section class="card"><div class="card-head"><h2>Daily entries</h2>${checkins.length?'<button class="text-button" data-export="daily">Download CSV</button>':''}</div>
  ${checkins.length ? checkins.map(day=>historyRow('daily',day)).join('') : '<p>No daily check-ins yet.</p>'}</section>
  <section class="card"><div class="card-head"><h2>Questionnaire scores</h2>${assessments.length?'<button class="text-button" data-export="scores">Download CSV</button>':''}</div>
  ${assessments.length?assessments.map(({group,day})=>historyRow(group,day)).join(''):'<p>No questionnaire scores yet.</p>'}</section></div>`;
}
function csvCell(value) {
  let text = String(value ?? '');
  // Guard user-written text against spreadsheet formula evaluation.
  if (/^\s*[=+@-]|^[\t\r\n]/.test(text)) text = "'"+text;
  return '"'+text.replaceAll('"','""')+'"';
}
function download(kind) {
  const rows = kind==='daily'
    ? [['Date',...metrics.map(metric=>metric.label),'Notes','Motivation'],...sortDays(state.daily).map(day=>{
        const entry = state.daily[day];
        return [day,...metrics.map(metric=>entry[metric.key]),entry.notes,entry.motivation];
      })]
    : [['Date','Questionnaire','Score','Maximum','Functioning difficulty'],...Object.entries(forms).flatMap(([group,form])=>
        sortDays(state[group]).map(day=>{
          const entry = state[group][day];
          return [day,form.name,total(entry.answers),form.prompts.length*3,difficulty[entry.difficulty]];
        })).sort((a,b)=>b[0].localeCompare(a[0]))];
  const blob = new Blob(['\uFEFF'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
  const url = URL.createObjectURL(blob);
  const anchor = Object.assign(document.createElement('a'),{href:url,download:'stillpoint-'+kind+'.csv'});
  anchor.click();
  setTimeout(()=>URL.revokeObjectURL(url),3000);
}
function validDay(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value || '') && value>= '1900-01-01' && value<=dateKey() && dateKey(parseDay(value))===value;
}
function route() {
  const [section,detail,assessmentDate] = location.hash.slice(1).split('/');
  const page = Object.hasOwn(titles,section) ? section : 'overview';
  const group = Object.hasOwn(forms,detail) && page==='questionnaires' ? detail : null;
  const value = group ? assessmentDate : detail;
  return {page,group,day:validDay(value)?value:dateKey()};
}
function render(navigate = false, focusId = '') {
  const {page,group,day} = route();
  document.querySelector('#today').innerHTML = icon('calendar')+displayDate(dateKey(),{weekday:'long',month:'long',day:'numeric'});
  document.querySelector('#crumb').textContent = titles[page];
  for (const link of document.querySelectorAll('nav a')) {
    if (link.hash==='#'+page) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  }
  const pages = {overview,checkin:()=>daily(day),questionnaires:()=>group?assessment(group,day):questionnaires(),trends,history};
  screen.innerHTML = (storageError?'<p class="notice support" role="alert">Saved entries could not be read. Check that this browser allows site storage, then reload.</p>':'') + pages[page]();
  updateAssessment();
  if (navigate) {
    window.scrollTo(0,0);
    screen.querySelector('h1')?.focus({preventScroll:true});
  }
  if (focusId) document.getElementById(focusId)?.focus();
  activeHash = location.hash;
}
function updateAssessment() {
  const form = screen.querySelector('form[data-group="phq"],form[data-group="gad"]');
  if (!form) return;
  const support = form.querySelector('#support');
  if (support) {
    const show = Number(new FormData(form).get('q8'))>0;
    support.textContent = show
      ? 'If you’ve been having thoughts of death or self-harm, reach out to a trusted person or your care team. If you might act on these thoughts now, contact emergency services or go to the nearest emergency department.'
      : '';
  }
}
screen.addEventListener('change', event => {
  const input = event.target;
  if (input.name==='date' && input.checkValidity()) {
    const {group,day} = route();
    if (input.value === day) return;
    const edited = input.form.dataset.edited === 'true';
    if (edited && !confirm('Switch dates and discard unsaved changes?')) {
      input.value = day;
      return;
    }
    const next = group?`#questionnaires/${group}/${input.value}`:`#checkin/${input.value}`;
    window.history.replaceState(null,'',next);
    render();
    screen.querySelector('[name="date"]')?.focus();
  } else if (input.id === 'period' || input.id === 'metric') {
    if (input.id === 'period') period = Number(input.value);
    else selectedMetric = input.value;
    render(false,input.id);
  } else updateAssessment();
});
screen.addEventListener('input', event => {
  if (event.target.form && event.target.name!=='date') event.target.form.dataset.edited = 'true';
});
screen.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  const {clear,export:exportType,delete:remove} = button.dataset;
  if (clear) {
    const input = button.form.querySelector(`input[name="${clear}"]:checked`);
    if (input) {
      input.checked = false;
      button.form.dataset.edited = 'true';
    }
  }
  if (exportType) download(exportType);
  if (remove && confirm('Delete this saved entry?')) {
    const [group,day] = remove.split('/');
    if (!persist(group,day,null)) return;
    render();
    screen.querySelector('h1')?.focus();
    announce('Entry deleted.');
  }
});
screen.addEventListener('submit', event => {
  event.preventDefault();
  const form = event.target;
  const group = form.dataset.group;
  const data = new FormData(form);
  const day = data.get('date');
  if (!validDay(day)) {
    announce('Choose a valid date on or before today.');
    return;
  }
  const readNumber = name => data.has(name) && data.get(name) !== '' ? Number(data.get(name)) : null;
  const dailyEntry = () => ({
    ...Object.fromEntries(metrics.map(metric=>[metric.key,readNumber(metric.key)])),
    notes:data.get('notes').trim(),
    motivation:data.get('motivation').trim()
  });
  const assessmentEntry = () => ({
    answers:forms[group].prompts.map((_,index)=>readNumber('q'+index)),
    difficulty:readNumber('difficulty')
  });
  if (!persist(group,day,group==='daily'?dailyEntry():assessmentEntry())) return;
  form.dataset.edited = 'false';
  const message = group==='daily'?'Check-in saved.':`${forms[group].name} saved. Score ${total(state[group][day].answers)} / ${forms[group].prompts.length*3}.`;
  location.hash = group==='daily'?'overview':'questionnaires';
  announce(message);
});
window.addEventListener('hashchange', () => {
  if (location.hash === activeHash) return;
  const form = screen.querySelector('form[data-edited="true"]');
  if (form && !confirm('Leave this page and discard unsaved changes?')) {
    window.history.replaceState(null,'',activeHash || '#overview');
    return;
  }
  render(true);
});
window.addEventListener('storage', event => {
  if (event.key !== key && event.key !== null) return;
  load();
  if (!screen.querySelector('form[data-edited="true"]')) render();
});
load();
render();

