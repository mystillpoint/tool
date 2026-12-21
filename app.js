
'use strict';

const key = 'stillpoint-tracker-v1';
const screen = document.querySelector('#screen');
const metrics = [
  {key:'depression', label:'Depression', question:'How much did I feel low, flat, or hopeless today?', color:'#7754b0'},
  {key:'anxiety', label:'Anxiety', question:'How much did I feel worried, tense, or on edge today?', color:'#3c619d'},
  {key:'impact', label:'Symptom interference', question:'How much did symptoms interfere with work, self-care, or connecting with people?', color:'#376e60'},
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
const titles = {behaviour:'Behaviour log',overview:'Home',monitor:'Monitor',reflect:'Reflect',checkin:'Daily check-in',questionnaires:'Questionnaires',trends:'Trends',history:'History',summary:'Appointment summary',backup:'Settings',respond:'Respond',events:'Significant events',results:'Questionnaire results',discussion:'Discussion list', 'reflection-edit':'Edit reflection'};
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
const groups = ['daily','phq','gad','reflections','drafts','behaviour','events','topics'];
const defaultPrivacy = () => ({idleMinutes:5,backgroundLock:false,backupDays:30,lastBackup:null,reportTypes:null});
const state = {daily:{}, phq:{}, gad:{}, reflections:{}, drafts:{}, behaviour:{}, events:{}, topics:{}, privacy:defaultPrivacy()};
let idleTimer, lastActivity=0, hiddenAt=null, autoLocking=false, pendingEncrypted=null, backupMessage='';
let storageError = false;
let activeHash;
let renderedDay;
let period = 30;
let trendMode='average', showEvents=true;
const eventCategories=['Treatment','Medication','Appointment','Life event','Other'];
let selectedMetric = 'sleep';
let announcementTimeout;
const vaultKey = 'stillpoint-vault-v2';
let secret, salt, unlocked=false, busy=false, vaultSnapshot=null;
const bytes = a => Uint8Array.from(atob(a), c=>c.charCodeAt(0));
const b64 = a => btoa(Array.from(new Uint8Array(a), c=>String.fromCharCode(c)).join(''));
async function derive(pass,salt) { const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(pass),'PBKDF2',false,['deriveKey']); return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']); }
async function seal(value,k=secret,sa=salt) { const iv=crypto.getRandomValues(new Uint8Array(12)); const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},k,new TextEncoder().encode(JSON.stringify(value))); return {format:'stillpoint-encrypted',version:2,salt:b64(sa),iv:b64(iv),cipher:b64(cipher)}; }
async function unseal(record,k) { if(record.format!=='stillpoint-encrypted'||record.version!==2) throw Error('Invalid vault'); return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(record.iv)},k,bytes(record.cipher)))); }
function envelope(record) {
  if(!record || record.format!=='stillpoint-encrypted' || record.version!==2) throw Error('Unsupported encrypted backup format.');
  for(const field of ['salt','iv','cipher']) if(typeof record[field]!=='string'||!record[field].length||!/^[A-Za-z0-9+/]+={0,2}$/.test(record[field]))throw Error('Malformed encrypted file.');
  try {if(bytes(record.salt).length!==16||bytes(record.iv).length!==12||bytes(record.cipher).length<16)throw Error();} catch {throw Error('Malformed encrypted file.');}
  return record;
}
function passField(name,label,requiredMin=false) {return `<div class="field"><label for="pass-${name}">${label}</label><div class="pass-row"><input id="pass-${name}" name="${name}" type="password" required ${requiredMin?'minlength="12"':''} autocomplete="${requiredMin?'new-password':'current-password'}" spellcheck="false" autocapitalize="none"><button type="button" class="button secondary" data-show-pass="pass-${name}" aria-controls="pass-${name}" aria-pressed="false">Show</button></div></div>`;}
function backupDue(){const p=state.privacy;return p.backupDays>0&&(!p.lastBackup||Date.now()-Date.parse(p.lastBackup)>=p.backupDays*86400000);}
function backupDateLabel(){return state.privacy.lastBackup?new Date(state.privacy.lastBackup).toLocaleString():'No backup recorded on this device';}
function load() {} // State is loaded only after unlocking.
async function commit(next) { if(!unlocked||busy){announce('Please wait for the current save to finish.');return false;} busy=true; try { const record=await seal(next); if(!unlocked||localStorage.getItem(vaultKey)!==vaultSnapshot) throw Error('Vault changed'); const encoded=JSON.stringify(record);localStorage.setItem(vaultKey,encoded);vaultSnapshot=encoded; Object.assign(state,next); return true; } catch { announce('Encrypted save failed. Please retry.'); return false; } finally {busy=false;} }
async function persist(group,day,entry) { const next=structuredClone(state); if(entry===null) delete next[group][day]; else next[group][day]=entry; return commit(next); }
function gate(message='') { unlocked=false; document.querySelector('.sidebar').hidden=true; document.querySelector('.topbar').hidden=true; let exists;try{exists=!!localStorage.getItem(vaultKey);}catch{screen.innerHTML=intro('Stillpoint','Private check-ins and guided exercises.')+'<section class="card" role="alert"><h2>Storage unavailable</h2><p>Allow site storage in your browser and reload. No vault has been created or changed.</p></section>';return;} screen.innerHTML=intro('Stillpoint','Private check-ins and guided exercises.')+`<section class="card"><h2>${exists?'Unlock your vault':'Create your private vault'}</h2><p>${exists?'Enter your passphrase to continue.':'Use at least 12 characters. Keep the passphrase safe, as it cannot be recovered. Your entries stay in this browser.'}</p>${message?`<p class="notice">${escapeHtml(message)}</p>`:''}<form id="vault-form">${passField('pass','Passphrase',!exists)}${exists?'':passField('confirm','Confirm passphrase',true)}<button class="button" type="submit">${exists?'Unlock':'Create vault'}</button><p id="vault-error" role="alert"></p></form></section>`; }
async function unlock(form) {
 if(busy)return; if(!globalThis.crypto?.subtle){form.querySelector('#vault-error').textContent='Secure encryption is unavailable. Open Stillpoint through its HTTPS website, not a downloaded HTML file.';return;} busy=true; const button=form.querySelector('button[type=submit]');button.disabled=true;button.textContent='Working…';
 try {const pass=form.elements.pass.value; const raw=localStorage.getItem(vaultKey); let loaded,k,sa,encoded=raw;
 if(raw){const record=envelope(JSON.parse(raw));sa=bytes(record.salt);k=await derive(pass,sa);loaded=verifiedBackup({format:'stillpoint-backup',version:1,entries:await unseal(record,k)});if(localStorage.getItem(vaultKey)!==raw)throw Error('Vault changed.');}
 else {if(pass.length<12||pass!==form.elements.confirm.value)throw Error('Passphrases must match and contain at least 12 characters.');sa=crypto.getRandomValues(new Uint8Array(16));k=await derive(pass,sa);const legacy=localStorage.getItem(key);const old=JSON.parse(legacy||'{}');loaded=verifiedBackup({format:'stillpoint-backup',version:1,entries:{daily:{},phq:{},gad:{},...old}});const record=await seal(loaded,k,sa);encoded=JSON.stringify(record);await unseal(JSON.parse(encoded),k);if(localStorage.getItem(vaultKey)!==null||localStorage.getItem(key)!==legacy)throw Error('Vault changed.');localStorage.setItem(vaultKey,encoded);if(localStorage.getItem(vaultKey)!==encoded)throw Error('Vault write failed.');try{localStorage.removeItem(key);}catch{announce('Vault created, but the old unencrypted copy could not be removed.');}}
 Object.assign(state,loaded);salt=sa;secret=k;vaultSnapshot=encoded;unlocked=true;document.querySelector('.sidebar').hidden=false;document.querySelector('.topbar').hidden=false;lastActivity=Date.now();hiddenAt=document.hidden?lastActivity:null;scheduleLock();render(true);
 }catch(e){form.querySelector('#vault-error').textContent=e.message.startsWith('Passphrases must')?e.message:'Unable to unlock or create vault. Check your passphrase and browser storage.';secret=null;salt=null;for(const group of groups)state[group]={};state.privacy=defaultPrivacy();}finally{busy=false;button.disabled=false;button.textContent=form.elements.confirm?'Create vault':'Unlock';}
}
function announce(message) {
  const status = document.querySelector('#announcement');
  status.textContent = message;
  clearTimeout(announcementTimeout);
  announcementTimeout = setTimeout(() => status.textContent = '', 4500);
}
const intro = (title,detail='') => `<div class="intro"><h1 tabindex="-1">${title}</h1>${detail?`<p>${detail}</p>`:''}</div>`;
const legend = series => `<div class="legend">${series.map(({label,color}) => `<span><i class="dot" style="--series:${color}"></i>${label}</span>`).join('')}</div>`;
function dailyPoints(metric, days, end = dateKey(), mode='average') {
  return Array.from({length:days}, (_, index) => {
    const day = dateAdd(end, index-days+1), raw=state.daily[day]?.[metric.key];
    if(mode==='daily')return {day,value:Number.isFinite(raw)?raw:null};
    const readings = Array.from({length:7}, (_, offset) => state.daily[dateAdd(day,-offset)]?.[metric.key]).filter(Number.isFinite);
    return {day,value:Number.isFinite(raw)&&readings.length ? readings.reduce((sum,value) => sum+value,0)/readings.length : null,count:readings.length};
  });
}
function trendSeries(metric,days){return (trendMode==='both'?['daily','average']:[trendMode]).map(mode=>({...metric,label:metric.label+(trendMode==='both'?(mode==='daily'?' · daily':' · 7-day avg'):''),points:dailyPoints(metric,days,dateKey(),mode),dashed:mode==='daily'&&trendMode==='both'}));}
function latestTrend(metric,days){const mode=trendMode==='daily'?'daily':'average';return dailyPoints(metric,days,dateKey(),mode).filter(p=>p.value!==null).at(-1);}
function trendSummary(metric,days){const p=latestTrend(metric,days);return `<div><strong>${p?p.value.toFixed(1)+(metric.unit||''):'—'}</strong>${metric.label}${p?`<br>${displayDate(p.day,{month:'short',day:'numeric'})}${p.count!==undefined?' · '+p.count+' of 7 days':''}`:'<br>No ratings in range'}</div>`;}

function chart(series, days, max, unit = '', gap = false, events = false) {
  const end = dateKey();
  const start = dateAdd(end,1-days);
  const indexes = [0,Math.round((days-1)/2),days-1];
  const x = index => 35 + index/(days-1)*479;
  const y = value => 142 - value/max*126;
  const lines = [0,.25,.5,.75,1].map(ratio => `<line x1="35" x2="514" y1="${y(ratio*max)}" y2="${y(ratio*max)}" stroke="#ece7f3"/><text x="27" y="${y(ratio*max)+4}" text-anchor="end">${ratio*max}</text>`).join('');
  const labels = indexes.map((index,i) => `<text x="${x(index)}" y="166" text-anchor="${['start','middle','end'][i]}">${displayDate(dateAdd(start,index),{month:'short',day:'numeric'})}</text>`).join('');
  const paths = series.map(({label,color,points,dashed}) => {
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
    return `<path d="${path}" fill="none" stroke="${color}" stroke-width="2.2" ${dashed?'stroke-dasharray="5 4"':''}/>${dots}`;
  }).join('');
  const markers=events&&showEvents?Object.entries(state.events).filter(([,e])=>e.day>=start&&e.day<=end):[];
  const markerDays=[...new Set(markers.map(([,e])=>e.day))];
  const markerLines=markerDays.map(day=>{const i=Math.round((Date.parse(day)-Date.parse(start))/86400000),px=x(i);return `<line x1="${px}" x2="${px}" y1="16" y2="142" stroke="#376e60" stroke-dasharray="3 4" opacity=".8"/><circle cx="${px}" cy="12" r="3.5" fill="#376e60"><title>${displayDate(day)} · ${markers.filter(([,e])=>e.day===day).length} event(s)</title></circle>`;}).join('');
  const hasPoints = series.some(item => item.points.some(point => point.value !== null));
  return `<div class="chart-wrap"><svg class="plot" viewBox="0 0 529 175" role="img" aria-label="${series.map(item=>item.label).join(', ')} over the last ${days} days">${lines}${labels}${markerLines}${paths}</svg>
  ${hasPoints||markers.length?'':'<div class="empty-chart"><span>Saved entries will appear here.</span></div>'}</div>`;
}
function symptomCard(days, overview = false) {
  const series = metrics.slice(0,3).flatMap(metric=>trendSeries(metric,days));
  const end = dateKey();
  const count = Object.keys(state.daily).filter(day => day>=dateAdd(end,1-days) && day<=end).length;
  return `<section class="card"><div class="card-head"><div><h2>Daily symptom trends</h2><p>${trendMode==='daily'?'Daily ratings':trendMode==='both'?'Daily ratings (dashed) and 7-day averages (solid)':'7-day rolling averages'} · ratings from 0 to 10</p></div></div>
  ${legend(series)}${chart(series,days,10,'',true,true)}<div class="tally">${count} ${count===1?'check-in':'check-ins'} in the past ${days} days</div>${overview?'':`<div class="metrics">${metrics.slice(0,3).map(m=>trendSummary(m,days)).join('')}</div>`}</section>`;
}
function severity(group,score){return score<5?'Minimal':score<10?'Mild':score<15?'Moderate':group==='phq'&&score<20?'Moderately severe':'Severe';}

function questionnaireDue(group) {
  const last = sortDays(state[group])[0];
  return last ? dateAdd(last,14) : null;
}
function questionnaireStatus(group) {
  const due = questionnaireDue(group);
  if (!due) return 'Ready to start';
  if (due===dateKey()) return 'Due today';
  const label = displayDate(due,{month:'short',day:'numeric'});
  const delta=Math.round((Date.parse(due)-Date.parse(dateKey()))/86400000);return delta<0?`Suggested ${-delta} day${delta===-1?'':'s'} ago · ${label}`:`In ${delta} day${delta===1?'':'s'} · ${label}`;
}
const toolPresentation = {urge:{icon:'heart',label:'Urge response'},cbt:{icon:'brain',label:'CBT thought record'},dbt:{icon:'waves',label:'DBT skills guide'}};
function destination(href, pictogram, title, description, extra='') {
  return `<a class="destination" href="${href}"><span class="tile-icon">${icon(pictogram)}</span><span class="destination-copy"><strong>${title}</strong><small>${description}</small>${extra}</span>${icon('arrow')}</a>`;
}
function questionnaireLinks(include=Object.keys(forms)) {
  return Object.entries(forms).filter(([key])=>include.includes(key)).map(([group,form])=>{
    const last=sortDays(state[group])[0], result=last&&state[group][last];
    return destination('#questionnaires/'+group,'list',form.name+' · '+form.type,questionnaireStatus(group),result?`<small>Latest score: ${total(result.answers)} / ${form.prompts.length*3} · ${severity(group,total(result.answers))}</small>`:'');
  }).join('');
}
function toolLinks() {
  return Object.entries(tools).map(([id,t])=>destination('#respond/'+id,toolPresentation[id].icon,toolPresentation[id].label,t.desc,state.drafts[id]?'<small class="draft-label">Draft available</small>':'')).join('');
}
function overview() {
  const today=dateKey(),saved=state.daily[today], latest=sortDays(state.daily)[0];
  const due=Object.keys(forms).filter(g=>questionnaireDue(g)&&questionnaireDue(g)<=today);
  const days=Object.keys(state.daily).filter(day=>day>=dateAdd(today,-6)&&day<=today);
  const snapshot=metrics.slice(0,3).map(m=>{
    const values=days.map(d=>state.daily[d][m.key]).filter(Number.isFinite);
    return `<div><strong>${values.length?(total(values)/values.length).toFixed(1):'—'}</strong>${m.key==='impact'?'Interference':m.label}</div>`;
  }).join('');
  const hasData=groups.some(g=>Object.keys(state[g]).length);
  return `<div class="home-stack">
    <section class="hero"><div class="kicker">${icon('calendar')}${displayDate(today,{weekday:'long',month:'short',day:'numeric'})}</div>
      <h1 tabindex="-1">${saved?'Today’s check-in is saved':'How are you feeling today?'}</h1>
      <a class="button" href="#checkin">${saved?'Edit check-in':'Daily check-in'} ${icon('arrow')}</a>
    </section>
    <section class="card"><h2>Guided exercises</h2><div class="destination-list tool-links">${toolLinks()}</div></section>
    ${due.length?`<section class="card home-due"><h2>Questionnaires due</h2><div class="destination-list">${questionnaireLinks(due)}</div></section>`:''}
    ${days.length?`<section class="card"><div class="card-head"><div><h2>Past 7 days</h2><p>Average out of 10 · ${days.length} of 7 days logged</p></div><a class="text-button" href="#trends">Trends ${icon('arrow')}</a></div><div class="metrics snapshot">${snapshot}</div></section>`:
      latest?`<div class="quiet-row"><span>Last check-in · ${displayDate(latest)}</span><a href="#trends" class="text-button">View trends</a></div>`:''}
    ${backupDue()&&hasData?`<div class="quiet-row"><span>${state.privacy.lastBackup?'Time for a fresh backup':'Keep a backup of your entries'}</span><a class="text-button" href="#settings/backup">Back up ${icon('arrow')}</a></div>`:''}
  </div>`;
}
function monitor() {
  const saved=state.daily[dateKey()];
  return intro('Monitor','')+`<div class="stack">
  <section class="card"><div class="destination-list">
    ${destination('#checkin','moon','Daily check-in',saved?'Today’s entry is saved. Tap to edit.':'Rate symptoms, daily functioning and sleep.')}
    ${destination('#events','calendar','Significant events','Add context to your trends.')}
    ${destination('#behaviour','edit','Behaviour log','Record a daily count and optional notes.')}
  </div></section>
  <section class="card"><h2>Questionnaires</h2><p class="hint">Suggested every two weeks.</p>
    <div class="destination-list">${questionnaireLinks()}</div>
    ${Object.keys(forms).some(g=>Object.keys(state[g]).length)?'<a class="text-button" href="#questionnaires">Review results '+icon('arrow')+'</a>':''}
  </section></div>`;
}
function reflect() {
  return intro('Reflect','')+`<div class="stack">
    <section class="card"><div class="destination-list">
      ${destination('#trends','chart','Trends','Compare your daily ratings and questionnaire scores.')}
      ${destination('#history','clock','History','Search check-ins, questionnaires, events, exercises and logs.')}
    </div></section>
    <section class="card"><h2>Appointment preparation</h2><div class="destination-list">
      ${destination('#discussion','list','Discussion list','Keep track of what you want to bring up.')}
      ${destination('#summary','book','Appointment summary','Choose what to share and preview your report.')}
    </div></section></div>`;
}
function behaviourPage(day) {
  return intro('Behaviour log','Record one count for the selected day.')+`<section class="card form-card"><form id="behaviour-form">
    <label class="field">Date<input type="date" name="day" min="1900-01-01" value="${day}" max="${dateKey()}" required></label>
    <label class="field">Number of times you acted on an urge<input type="number" inputmode="numeric" name="count" min="0" step="1" required></label>
    <label class="field">Type or notes (optional)<textarea name="notes"></textarea></label>
    <div class="actions"><button class="button" type="submit">Save daily log</button><a class="text-button" href="#respond/history">View reflections and logs</a></div>
  </form></section>`;
}

const ratingAnchors={depression:['No noticeable low mood','Moderate low mood, flatness or hopelessness','Extremely intense low mood'],anxiety:['No noticeable anxiety','Moderate worry or tension','Extremely intense anxiety'],impact:['No interference','Moderate interference with activities','Extreme interference with everyday activities'],overwhelm:['Not overwhelmed','Moderately overwhelmed','Extremely overwhelmed']};
function ratingGuide(metric){return `<div class="rating-anchors"><span>0 · ${ratingAnchors[metric.key][0]}</span><span>5 · ${ratingAnchors[metric.key][1]}</span><span>10 · ${ratingAnchors[metric.key][2]}</span></div>`;}
function options(name, labels, selected, required, css='') {
  return `<div class="options ${css}">${labels.map((label,index) => `<label><input type="radio" name="${name}" value="${index}" ${index===selected?'checked':''} ${required?'required':''}><span>${label}</span></label>`).join('')}</div>`;
}
function fieldDate(day) {
  return `<label class="field"><span>Date</span><input name="date" type="date" value="${day}" min="1900-01-01" max="${dateKey()}" required></label><div class="date-shortcuts" aria-label="Quick date selection"><button type="button" class="button secondary" data-date-jump="previous" ${day==='1900-01-01'?'disabled':''}>← Previous day</button><button type="button" class="button secondary" data-date-jump="today" ${day===dateKey()?'disabled':''}>Today</button><button type="button" class="button secondary" data-date-jump="next" ${day===dateKey()?'disabled':''}>Next day →</button></div>`;
}
function daily(day) {
  const entry = state.daily[day] || {};
  return intro('Daily check-in','Rate the day as a whole. Aim for around the same time each evening.') + `
    <form class="card form-card" data-group="daily">${fieldDate(day)}${state.daily[day]?'<p class="notice">Editing a saved check-in for this date.</p>':''}<p class="hint">Higher ratings mean stronger symptoms or more interference. These are personal ratings.</p>
    ${metrics.slice(0,4).map(metric => `<fieldset><legend>${metric.label}${metric.optional?' (optional)':''}</legend><p class="hint">${metric.question}</p>
    ${options(metric.key,Array.from({length:11},(_,i)=>i),entry[metric.key],!metric.optional)}${ratingGuide(metric)}
    ${metric.optional?`<button class="text-button" type="button" data-clear="${metric.key}">Clear rating</button>`:''}</fieldset>`).join('')}
    <label class="field"><span>Sleep last night (hours)</span><input type="number" name="sleep" required min="0" max="24" step="any" inputmode="decimal" value="${entry.sleep ?? ''}"></label>
    <label class="field"><span>Notes (optional)</span>
    <textarea name="notes" maxlength="3000" placeholder="What stood out?">${escapeHtml(entry.notes)}</textarea></label>
    <label class="field"><span>Motivation example (optional)</span><small>Describe something that was easier or harder to get started on.</small>
    <textarea name="motivation" maxlength="1000" placeholder="Started making dinner without putting it off.">${escapeHtml(entry.motivation)}</textarea></label>
    <div class="actions"><button class="button" type="submit">${state.daily[day]?'Update check-in':'Save check-in'}</button></div></form>`;
}
function questionnaires() {
  return intro('Questionnaires','Each questionnaire covers the previous two weeks.') +
    `<div class="questions">${Object.entries(forms).map(([group,form]) => {
      const last = sortDays(state[group])[0];
      const result = last && state[group][last];
      return `<section class="card"><div class="card-head"><div><h2>${form.name} · ${form.type}</h2><p>${form.prompts.length} questions · ${questionnaireStatus(group)}</p></div></div>
      ${result?`<div class="metrics"><div><strong>${total(result.answers)} / ${form.prompts.length*3}</strong>${severity(group,total(result.answers))} · ${displayDate(last)}</div></div>`:''}
      <div class="actions"><a class="button" href="#questionnaires/${group}">${last===dateKey()?'Review today’s answers':'Open '+form.name} ${icon('arrow')}</a>${result?`<a class="button secondary" href="#results/${group}/${last}">Latest results</a>`:''}</div></section>`;
    }).join('')}<p class="muted">These screening scores track symptoms, not diagnoses. Discuss changes with your care team.</p></div>`;
}
function assessment(group,day) {
  const form = forms[group];
  const entry = state[group][day];
  return intro(form.name+' · '+form.type,'Over the last 2 weeks, how often have you been bothered by the following problems?') + `
    <form class="card form-card" data-group="${group}">${fieldDate(day)}${entry?'<p class="notice">Editing saved answers for this date.</p>':''}<p id="assessment-progress" class="hint" role="status"></p><progress id="assessment-bar" max="${form.prompts.length}" value="0" aria-label="Questions answered"></progress>
    ${form.prompts.map((question,index) => `<fieldset><legend>${index+1}. ${question}</legend>
    ${options('q'+index,frequency,entry?.answers[index],true,'frequency')}</fieldset>`).join('')}
    ${group==='phq'?' <div class="notice support" id="support" role="status"></div>':''}
    <label class="field" id="difficulty"><span>If you checked off any problems, how difficult have these problems made it for you to do your work, take care of things at home, or get along with other people?</span>
    <select name="difficulty"><option value="">Select an answer (optional)</option>${difficulty.map((label,i)=>`<option value="${i}" ${entry?.difficulty===i?'selected':''}>${label}</option>`).join('')}</select></label>
    <div class="actions"><button class="button" type="submit">${entry?'Update answers':'Save answers'}</button></div></form>`;
}
function questionnaireResult(group,day){
  if(!group||!state[group][day])return questionnaires();
  const form=forms[group],entry=state[group][day],score=total(entry.answers),prior=sortDays(state[group]).find(d=>d<day),previous=prior?total(state[group][prior].answers):null;
  const bands=group==='phq'?[[0,4,'Minimal'],[5,9,'Mild'],[10,14,'Moderate'],[15,19,'Moderately severe'],[20,27,'Severe']]:[[0,4,'Minimal'],[5,9,'Mild'],[10,14,'Moderate'],[15,21,'Severe']];
  return intro(form.name+' results',displayDate(day))+`<section class="card form-card"><div class="result-score"><strong>${score} / ${form.prompts.length*3}</strong><span>${severity(group,score)} symptoms</span></div><div class="severity-bands">${bands.map(([lo,hi,label])=>`<div class="${score>=lo&&score<=hi?'current':''}">${lo}–${hi}<br>${label}${score>=lo&&score<=hi?' · Your score':''}</div>`).join('')}</div><div class="metrics"><div><strong>${previous===null?'—':previous}</strong>Previous score${prior?' · '+displayDate(prior):''}</div><div><strong>${previous===null?'—':(score-previous>0?'+':'')+(score-previous)}</strong>Point change</div></div><p class="hint">These scores describe reported symptoms and are not diagnoses. Discuss changes with your care team.</p>${group==='phq'&&entry.answers[8]>0?'<p class="notice support">If you’ve been having thoughts of death or self-harm, consider reaching out to a trusted person or your care team. If you might act on these thoughts now, contact emergency services or go to the nearest emergency department.</p>':''}<p>Current reminder: ${questionnaireStatus(group)}</p><div class="actions"><a class="button" href="#questionnaires">All questionnaires</a><a class="button secondary" href="#questionnaires/${group}/${day}">Review answers</a></div></section>`;
}
function eventsPage(){const id=location.hash.split('/')[1],e=Object.hasOwn(state.events,id||'')?state.events[id]:null;return intro('Significant events','Add context to your trends. Events do not establish what caused changes.')+`<div class="stack"><section class="card form-card"><h2>${e?'Edit event':'Add event'}</h2><form id="event-form" data-id="${e?escapeHtml(id):''}"><label class="field">Date<input type="date" name="day" min="1900-01-01" max="${dateKey()}" value="${e?.day||dateKey()}" required></label><label class="field">Category<select name="category">${eventCategories.map(c=>`<option ${c===e?.category?'selected':''}>${c}</option>`).join('')}</select></label><label class="field">Title<input name="title" type="text" maxlength="120" value="${escapeHtml(e?.title||'')}" required></label><label class="field">Notes (optional)<textarea name="notes" maxlength="3000">${escapeHtml(e?.notes||'')}</textarea></label><div class="actions"><button class="button">${e?'Update event':'Save event'}</button>${e?'<a class="button secondary" href="#events">Cancel</a>':''}</div></form></section><section class="card"><h2>Saved events</h2>${eventList(Object.entries(state.events),true)||'<p>No events yet.</p>'}</section></div>`;}
function eventList(rows,editable=false){return rows.sort((a,b)=>b[1].day.localeCompare(a[1].day)).map(([id,e])=>`<article class="history-item"><h3>${escapeHtml(e.title)}</h3><p class="hint">${displayDate(e.day)} · ${escapeHtml(e.category)}</p>${editable&&e.notes?`<p class="entry-notes">${escapeHtml(e.notes)}</p>`:''}${editable?`<div class="actions"><a class="text-button" href="#events/${escapeHtml(id)}">Edit</a><button class="text-button danger" data-delete="events/${escapeHtml(id)}">Delete</button></div>`:''}</article>`).join('');}
async function saveEvent(form){const d=new FormData(form),day=d.get('day'),category=d.get('category'),title=d.get('title').trim(),notes=d.get('notes').trim();if(!validDay(day)||!eventCategories.includes(category)||!title||title.length>120||notes.length>3000){announce('Enter a valid date, category and title.');return;}const id=form.dataset.id||crypto.randomUUID();if(await persist('events',id,{day,category,title,notes})){form.dataset.edited='false';window.history.replaceState(null,'','#events');render(true);announce('Event saved.');}}
function trends() {
  const metric=metrics.find(item=>item.key===selectedMetric),series=trendSeries(metric,period),end=dateKey(),start=dateAdd(end,1-period);
  const assessments=Object.entries(forms).map(([group,form])=>{
    const points=Array.from({length:period},(_,index)=>{const day=dateAdd(end,index-period+1),entry=state[group][day];return {day,value:entry?total(entry.answers):null};});
    const last=sortDays(state[group]).find(day=>day>=start&&day<=end);return `<section class="card"><h2>${form.name} · ${form.type}</h2><p>${last?`Latest score ${total(state[group][last].answers)} / ${form.prompts.length*3} · ${severity(group,total(state[group][last].answers))} · ${displayDate(last)}`:'No scores in this date range.'}</p>${chart([{label:form.name,color:form.color,points}],period,form.prompts.length*3,'',false,true)}</section>`;
  });
  return intro('Trends','Explore recorded ratings and questionnaire scores. Missing ratings are not zero.')+`<div class="stack"><section class="card trend-controls"><label class="field">Date range<select id="period">${[14,30,60,90].map(n=>`<option value="${n}" ${n===period?'selected':''}>Past ${n} days</option>`).join('')}</select></label><label class="field">Daily chart view<select id="trend-mode">${[['daily','Daily ratings'],['average','7-day average'],['both','Both']].map(([v,l])=>`<option value="${v}" ${trendMode===v?'selected':''}>${l}</option>`).join('')}</select></label><label class="privacy-check"><input id="show-events" type="checkbox" ${showEvents?'checked':''}> Show significant events</label><details class="trend-key"><summary>How to read these charts</summary><p class="hint">Each average uses recorded ratings from that day and the six days before it. Gaps mean no rating. The values below the daily charts show the latest rating in range or its rolling average when you choose Both. Questionnaire scores use their own scales.</p></details></section>${symptomCard(period)}<section class="card"><div class="card-head"><div><h2>Sleep and overwhelm</h2><p>${trendMode==='daily'?'Daily ratings':trendMode==='both'?'Daily (dashed) and average (solid)':'7-day rolling averages'}</p></div><label><span class="hint">Metric </span><select id="metric" aria-label="Metric"><option value="sleep">Sleep</option><option value="overwhelm" ${selectedMetric==='overwhelm'?'selected':''}>Overwhelm</option></select></label></div>${legend(series)}${chart(series,period,metric.max||10,metric.unit,true,true)}<div class="metrics">${trendSummary(metric,period)}</div></section><div class="grid questionnaire-charts">${assessments.join('')}</div>${showEvents?`<section class="card"><h2>Significant events in this range</h2><p class="hint">Green dotted lines mark event dates. They provide context, not evidence of causation.</p>${eventList(Object.entries(state.events).filter(([,e])=>e.day>=start&&e.day<=end))||'<p>No events in this range.</p>'}<a class="button secondary" href="#events">Manage events</a></section>`:''}</div>`;
}
function historyRow(group,day) {
  const entry = state[group][day];
  const isDaily = group==='daily';
  const route = isDaily?`checkin/${day}`:`questionnaires/${group}/${day}`;
  return `<article class="history-item"><div class="row"><h3>${displayDate(day)}${isDaily?'':' · '+forms[group].name}</h3>
  <div class="actions">${isDaily?'':`<a class="text-button" href="#results/${group}/${day}">Results</a>`}<a class="text-button" href="#${route}">Edit</a><button class="text-button danger" type="button" data-delete="${group}/${day}">Delete</button></div></div>
  ${isDaily ? metrics.filter(metric=>Number.isFinite(entry[metric.key])).map(metric=>`<span class="badge">${metric.label} ${entry[metric.key]}${metric.unit||'/10'}</span>`).join('') : `<span class="badge">Score ${total(entry.answers)} / ${forms[group].prompts.length*3} · ${severity(group,total(entry.answers))}</span>`}
  ${entry.notes?`<p class="entry-notes">${escapeHtml(entry.notes)}</p>`:''}
  ${entry.motivation?`<p class="entry-notes"><strong>Motivation</strong> · ${escapeHtml(entry.motivation)}</p>`:''}</article>`;
}
function historyPage(only=false){
  return intro('History')+`<nav aria-label="History view" class="history-tabs"><a href="#history" ${only?'':'aria-current="page"'}>All entries</a><a href="#respond/history" ${only?'aria-current="page"':''}>Reflections &amp; logs</a></nav>`+(only?reflectionHistory():historyControls(false));
}
function historyControls(reflectionsOnly){
 const types=reflectionsOnly?[['all','All reflections and logs'],['urge','4 Steps + 1'],['cbt','CBT'],['dbt','DBT'],['behaviour','Behaviour logs']]:[['all','All entries'],['daily','Daily check-ins'],['phq','PHQ-9'],['gad','GAD-7'],['urge','4 Steps + 1'],['cbt','CBT'],['dbt','DBT'],['events','Significant events'],['behaviour','Behaviour logs']];
 if(!types.some(([k])=>k===historyFilter.type)){historyFilter.type='all';historyFilter.page=1;}
 return `<div class="stack"><section class="card"><form id="history-filter"><label class="field">Search<input name="q" type="search" value="${escapeHtml(historyFilter.q)}" placeholder="Search on this device"></label><div class="history-filters"><label class="field">Type<select name="type">${types.map(([k,l])=>`<option value="${k}" ${historyFilter.type===k?'selected':''}>${l}</option>`).join('')}</select></label><label class="field">From<input type="date" name="start" min="1900-01-01" max="${dateKey()}" value="${historyFilter.start}"></label><label class="field">Through<input type="date" name="end" min="1900-01-01" max="${dateKey()}" value="${historyFilter.end}"></label></div><div class="actions"><button class="button">Apply filters</button><button type="button" class="button secondary" data-history="clear">Clear filters</button></div></form></section><section class="card" id="history-results">${historyResults(reflectionsOnly)}</section></div>`;
}
function historyResults(only){
 const rows=[];const add=(type,id,day,search,markup,stamp=day)=>rows.push({type,id,day,search,markup,stamp});
 if(!only){for(const g of ['daily','phq','gad'])for(const [d,r] of Object.entries(state[g]))add(g,d,d,JSON.stringify(r)+' '+(forms[g]?.name||'daily check-in'),()=>historyRow(g,d));for(const [id,e] of Object.entries(state.events))add('events',id,e.day,`${e.title} ${e.category} ${e.notes}`,()=>eventList([[id,e]],true));}
 for(const [id,r] of Object.entries(state.reflections))add(r.tool,id,reflectionDay(r),`${tools[r.tool]?.title} ${reflectionText(r)}`,()=>reflectionEntry(id,r),r.createdAt);
 for(const [day,r] of Object.entries(state.behaviour))add('behaviour',day,day,`Behaviour log ${r.count} ${r.notes}`,()=>`<article class="history-item"><h3>Behaviour log · ${displayDate(day)}</h3><p>Count · ${r.count}</p>${r.notes?`<p class="entry-notes">${escapeHtml(r.notes)}</p>`: ''}<a class="text-button log-edit" href="#behaviour/${day}">Edit</a><button class="text-button danger" data-tool-action="delete-behaviour" data-id="${escapeHtml(day)}">Delete</button></article>`);
 const f=historyFilter,q=f.q.trim().toLowerCase();const matches=rows.filter(r=>(f.type==='all'||r.type===f.type)&&(!f.start||r.day>=f.start)&&(!f.end||r.day<=f.end)&&(!q||(r.search+' '+r.day+' '+displayDate(r.day)).toLowerCase().includes(q))).sort((a,b)=>b.day.localeCompare(a.day)||b.stamp.localeCompare(a.stamp)||a.id.localeCompare(b.id));
 const pages=Math.max(1,Math.ceil(matches.length/20));f.page=Math.min(pages,Math.max(1,f.page));return `<h2>Saved entries</h2><p class="hint" role="status">${matches.length} matching ${matches.length===1?'entry':'entries'}${pages>1?' · Page '+f.page+' of '+pages:''}</p>${matches.slice((f.page-1)*20,f.page*20).map(r=>r.markup()).join('')||'<p>No matching entries.</p>'}${pages>1?`<div class="actions"><button class="button secondary" data-history="prev" ${f.page<=1?'disabled':''}>Previous</button><button class="button secondary" data-history="next" ${f.page>=pages?'disabled':''}>Next</button></div>`:''}`;
}
function refreshHistory(){const node=document.getElementById('history-results');if(node)node.innerHTML=historyResults(location.hash==='#respond/history');}
function applyHistory(form){const d=new FormData(form),start=d.get('start'),end=d.get('end');if((start&&!validDay(start))||(end&&!validDay(end))||(start&&end&&start>end))return announce('Choose a valid date range.');historyFilter={q:d.get('q'),type:d.get('type'),start,end,page:1};refreshHistory();}

function csvCell(value) {
  let text = String(value ?? '');
  // Guard user-written text against spreadsheet formula evaluation.
  if (/^\s*[=+@-]|^[\t\r\n]/.test(text)) text = "'"+text;
  return '"'+text.replaceAll('"','""')+'"';
}
function download(kind) {
  const rows = kind==='events' ? [['ID','Date','Category','Title','Notes'],...Object.entries(state.events).sort((a,b)=>b[1].day.localeCompare(a[1].day)).map(([id,e])=>[id,e.day,e.category,e.title,e.notes])] : kind==='daily'
    ? [['Date',...metrics.map(metric=>metric.label),'Notes','Motivation'],...sortDays(state.daily).map(day=>{
        const entry = state.daily[day];
        return [day,...metrics.map(metric=>entry[metric.key]),entry.notes,entry.motivation];
      })]
    : [['Date','Questionnaire','Score','Maximum','Functioning difficulty'],...Object.entries(forms).flatMap(([group,form])=>
        sortDays(state[group]).map(day=>{
          const entry = state[group][day];
          return [day,form.name,total(entry.answers),form.prompts.length*3,difficulty[entry.difficulty]];
        })).sort((a,b)=>b[0].localeCompare(a[0]))];
  downloadFile('\uFEFF'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n'),'text/csv;charset=utf-8','stillpoint-'+kind+'.csv');
}
function downloadFile(content,type,filename) {
  const blob = new Blob([content],{type});
  const url = URL.createObjectURL(blob);
  const anchor = Object.assign(document.createElement('a'),{href:url,download:filename});
  anchor.click();
  setTimeout(()=>URL.revokeObjectURL(url),3000);
}
function validDay(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value || '') && value>= '1900-01-01' && value<=dateKey() && dateKey(parseDay(value))===value;
}

let reportRange = {start:dateAdd(dateKey(),-29),end:dateKey()};
let reportTypes=null; const reportOverrides=new Map(); let historyFilter={q:'',type:'all',start:'',end:'',page:1};
let pendingBackup = null;
let backupRead = 0;

function reportRows(start, end) {
  return sortDays(state.daily).filter(day => day >= start && day <= end);
}
function questionnaireRows(start, end) {
  return Object.keys(forms).flatMap(group =>
    sortDays(state[group]).filter(day => day >= start && day <= end).map(day => ({group,day}))
  ).sort((a,b) => b.day.localeCompare(a.day));
}
function reportAverages(days) {
  return metrics.map(metric => {
    const values = days.map(day => state.daily[day][metric.key]).filter(Number.isFinite);
    if (!values.length) return '—';
    const mean = values.reduce((sum,value) => sum+value,0)/values.length;
    return `${mean.toFixed(1)}${metric.unit || '/10'}`;
  });
}
const reflectionDay = r => dateKey(new Date(r.createdAt));
const answerLabel = (tool,k) => k==='before'?'Intensity before (0–10)':k==='after'?'Intensity after (0–10)':tools[tool]?.steps.flatMap(s=>s.fields).find(f=>f[0]===k)?.[1]||k;
const reportGroups=[
 {label:'Symptom tracking',types:[['dailyAvg','Daily symptom averages'],['weeklyAvg','Weekly averages'],['charts','Symptom trend charts'],['optional','Sleep and overwhelm']]},
 {label:'Questionnaires',types:[['phq','PHQ-9 results'],['gad','GAD-7 results']]},
 {label:'Significant events',types:eventCategories.map(c=>['event:'+c,c])},
 {label:'Daily check-in notes',types:[['notes','Daily notes'],['motivation','Motivation examples']]},
 {label:'Therapeutic reflections',types:[['urge','4 Steps + 1'],['cbt','CBT thought records'],['dbt','DBT reflections']]},
 {label:'Behaviour tracking',types:[['behaviourCount','Behaviour frequency'],['behaviourNotes','Behaviour notes']]},
 {label:'Appointment discussion list',types:[['openTopics','Outstanding topics (all dates)'],['closedTopics','Previously discussed topics']]}];
const reportTypeKeys=reportGroups.flatMap(g=>g.types.map(([k])=>k));
const reportDefaults=['dailyAvg','weeklyAvg','charts','optional','phq','gad','openTopics'];
const recordTypes=new Set(reportTypeKeys.filter(k=>!['dailyAvg','weeklyAvg','charts','optional'].includes(k)));
function typesSelected(){if(reportTypes===null)reportTypes=new Set(state.privacy.reportTypes??reportDefaults);return reportTypes;}
function reflectionText(r){return Object.entries(r.answers||{}).filter(([,v])=>v!==''&&v!=null).map(([k,v])=>`${answerLabel(r.tool,k)}: ${v}`).join('\n');}
function reportNotes(days){const inRange=day=>day>=reportRange.start&&day<=reportRange.end;return [
 ...questionnaireRows(reportRange.start,reportRange.end).map(({group,day})=>{const e=state[group][day],score=total(e.answers);return {id:'score/'+group+'/'+day,day,type:group,label:forms[group].name,text:`${score} / ${forms[group].prompts.length*3} · ${severity(group,score)}`};}),
 ...Object.entries(state.events).filter(([,e])=>inRange(e.day)).map(([id,e])=>({id:'event/'+id,day:e.day,type:'event:'+e.category,label:e.category+' event',text:e.title+(e.notes?'\n'+e.notes:'')})),
 ...Object.entries(state.reflections).filter(([,r])=>inRange(reflectionDay(r))).map(([id,r])=>({id:'reflection/'+id,day:reflectionDay(r),type:r.tool,label:tools[r.tool]?.title||'Reflection',text:reflectionText(r)})),
 ...days.flatMap(day=>['notes','motivation'].flatMap(field=>{const text=state.daily[day][field];return text?[{id:day+'/'+field,day,type:field,label:field==='notes'?'Daily note':'Motivation',text}]:[]})),
 ...Object.entries(state.behaviour).filter(([day])=>inRange(day)).flatMap(([day,r])=>[{id:'count/'+day,day,type:'behaviourCount',label:'Behaviour frequency',text:String(r.count)},...(r.notes?[{id:'behaviour-note/'+day,day,type:'behaviourNotes',label:'Behaviour note',text:r.notes}]:[])]),
 ...Object.entries(state.topics).filter(([,t])=>!t.discussedAt||inRange(dateKey(new Date(t.discussedAt)))).map(([id,t])=>({id:'topic/'+id,day:dateKey(new Date(t.discussedAt||t.createdAt)),type:t.discussedAt?'closedTopics':'openTopics',label:t.discussedAt?'Discussed':'Outstanding',text:t.text}))
 ].filter(n=>n.text!=='').sort((a,b)=>a.day.localeCompare(b.day)||a.id.localeCompare(b.id));}
function includedNote(n){return reportOverrides.has(n.id)?reportOverrides.get(n.id):typesSelected().has(n.type);}
function setReportType(type,on,notes){if(on)typesSelected().add(type);else typesSelected().delete(type);for(const n of notes)if(n.type===type)reportOverrides.delete(n.id);}
function reportControls(){const notes=reportNotes(reportRows(reportRange.start,reportRange.end)),selected=typesSelected();return reportGroups.map((g,i)=>{const groupNotes=notes.filter(n=>g.types.some(([k])=>k===n.type));return `<section class="report-group" data-group-index="${i}"><label class="report-choice"><input type="checkbox" data-report-group="${i}"><span><strong>${escapeHtml(g.label)}</strong> <span class="hint" id="report-group-count-${i}"></span></span></label><details class="report-customize"><summary aria-label="Customize ${escapeHtml(g.label.toLowerCase())}">Choose details</summary>${g.types.map(([k,l])=>{const list=notes.filter(n=>n.type===k);return `<div class="report-type"><label class="report-choice"><input type="checkbox" data-report-type="${escapeHtml(k)}" ${selected.has(k)?'checked':''}><span>${escapeHtml(l)}${recordTypes.has(k)?` <span class="hint" data-type-count="${escapeHtml(k)}"></span>`:''}</span></label>${recordTypes.has(k)&&list.length?`<details class="report-entries"><summary>Choose individual entries (${list.length})</summary>${list.map(n=>`<label class="report-choice report-entry-choice"><input type="checkbox" data-report-note value="${escapeHtml(n.id)}" ${includedNote(n)?'checked':''}><span><strong>${displayDate(n.day)} · ${escapeHtml(n.label)}</strong><span class="entry-notes">${escapeHtml(n.text)}</span></span></label>`).join('')}</details>`:''}</div>`;}).join('')}</details></section>`;}).join('');}
function syncReportControls(){if(!document.getElementById('report-options'))return;const notes=reportNotes(reportRows(reportRange.start,reportRange.end));const statuses=new Map();for(const k of reportTypeKeys){const list=notes.filter(n=>n.type===k);const count=list.filter(includedNote).length;const status=list.length?{all:count===list.length,any:count>0}:{all:typesSelected().has(k),any:typesSelected().has(k)};statuses.set(k,status);const el=[...screen.querySelectorAll('[data-report-type]')].find(x=>x.dataset.reportType===k);if(el){el.checked=status.all;el.indeterminate=status.any&&!status.all;}const label=[...screen.querySelectorAll('[data-type-count]')].find(x=>x.dataset.typeCount===k);if(label)label.textContent=`· ${count}/${list.length}`;}
 for(const input of screen.querySelectorAll('[data-report-note]')){const n=notes.find(n=>n.id===input.value);if(n)input.checked=includedNote(n);}
 reportGroups.forEach((g,i)=>{const st=g.types.map(([k])=>statuses.get(k)),all=st.every(x=>x.all),any=st.some(x=>x.any);const input=screen.querySelector(`[data-report-group="${i}"]`);if(input){input.checked=all;input.indeterminate=any&&!all;}const label=document.getElementById('report-group-count-'+i);if(label){const rows=notes.filter(n=>g.types.some(([k])=>k===n.type));label.textContent=(all?'All':any?'Partial':'Excluded')+(rows.length?` · ${rows.filter(includedNote).length}/${rows.length} entries`:'');}});}
function updateReport(){syncReportControls();document.getElementById('summary-preview').innerHTML=reportContent();}
function reportChart(days,metricList,max){const {start,end}=reportRange,span=Math.max(1,(Date.parse(end)-Date.parse(start))/86400000);const x=d=>35+(Date.parse(d)-Date.parse(start))/86400000/span*479,y=v=>142-v/max*126;const lines=[0,.25,.5,.75,1].map(r=>`<line x1="35" x2="514" y1="${y(r*max)}" y2="${y(r*max)}" stroke="#ece7f3"/><text x="27" y="${y(r*max)+4}" text-anchor="end">${r*max}</text>`).join('');const paths=metricList.map(m=>{let last=null,p='';const dots=[...days].reverse().filter(d=>Number.isFinite(state.daily[d][m.key])).map(d=>{const v=state.daily[d][m.key];p+=`${last&&dateAdd(last,1)===d?'L':'M'}${x(d)},${y(v)} `;last=d;return `<circle cx="${x(d)}" cy="${y(v)}" r="2.5" fill="${m.color}"/>`;}).join('');return `<path d="${p}" stroke="${m.color}" stroke-width="2" fill="none"/>${dots}`;}).join('');return legend(metricList)+`<div class="chart-wrap"><svg class="plot" viewBox="0 0 529 175" role="img" aria-label="Daily ratings, ${escapeHtml(displayDate(start))} to ${escapeHtml(displayDate(end))}">${lines}${paths}<text x="35" y="166">${displayDate(start,{month:'short',day:'numeric'})}</text><text x="514" y="166" text-anchor="end">${displayDate(end,{month:'short',day:'numeric'})}</text></svg></div>`;}
function reportContent(){const {start,end}=reportRange,days=reportRows(start,end),selected=typesSelected(),notes=reportNotes(days).filter(includedNote),scores=questionnaireRows(start,end).filter(({group,day})=>includedNote({id:'score/'+group+'/'+day,type:group})).reverse(),ms=metrics.filter(m=>selected.has('optional')||!['sleep','overwhelm'].includes(m.key));const averages=ds=>ms.map(m=>{const vals=ds.map(d=>state.daily[d][m.key]).filter(Number.isFinite);return vals.length?`${(vals.reduce((a,b)=>a+b,0)/vals.length).toFixed(1)}${m.unit||'/10'} (n=${vals.length})`:'—';});const weeks=new Map();for(const d of [...days].reverse()){const w=dateAdd(start,Math.floor((Date.parse(d)-Date.parse(start))/86400000/7)*7);if(!weeks.has(w))weeks.set(w,[]);weeks.get(w).push(d);}
 const sections=[];
 if(selected.has('dailyAvg')||selected.has('weeklyAvg')||selected.has('charts'))sections.push(`<section><h3>Daily check-ins</h3><p>${days.length} days logged. Averages use available ratings; n is the observation count.</p>${selected.has('dailyAvg')?`<div class="metrics">${ms.map((m,i)=>`<div><strong>${averages(days)[i]}</strong>${m.label}</div>`).join('')}</div>`:''}${selected.has('weeklyAvg')&&days.length?`<div class="report-table"><table><caption>Weekly averages</caption><thead><tr><th scope="col">Dates</th><th scope="col">Days logged</th>${ms.map(m=>`<th scope="col">${m.label}</th>`).join('')}</tr></thead><tbody>${Array.from(weeks,([w,ds])=>`<tr><th scope="row">${displayDate(w,{month:'short',day:'numeric'})} – ${displayDate([dateAdd(w,6),end].sort()[0],{month:'short',day:'numeric'})}</th><td>${ds.length}</td>${averages(ds).map(v=>`<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:''}${selected.has('charts')&&days.length?`<h4>Daily symptom ratings</h4>${reportChart(days,ms.filter(m=>m.key!=='sleep'),10)}${selected.has('optional')?`<h4>Sleep duration</h4>${reportChart(days,metrics.filter(m=>m.key==='sleep'),24)}`:''}`:''}${!days.length?'<p>No check-ins in this range.</p>':''}</section>`);
 if(selected.has('phq')||selected.has('gad')||scores.length)sections.push(`<section><h3>Questionnaire scores</h3>${scores.length?`<div class="report-table"><table><thead><tr><th scope="col">Date</th><th scope="col">Questionnaire</th><th scope="col">Score</th><th scope="col">Difficulty</th></tr></thead><tbody>${scores.map(({group,day})=>{const e=state[group][day],score=total(e.answers);return `<tr><th scope="row">${displayDate(day)}</th><td>${forms[group].name}</td><td>${score} / ${forms[group].prompts.length*3} · ${severity(group,score)}</td><td>${difficulty[e.difficulty]||'—'}</td></tr>`;}).join('')}</tbody></table></div>`:'<p>No selected questionnaire scores in this range.</p>'}</section>`);
 for(const g of reportGroups.slice(2)){const list=notes.filter(n=>g.types.some(([k])=>k===n.type));if(list.length)sections.push(`<section><h3>${escapeHtml(g.label)}</h3>${list.map(n=>`<div class="report-note"><strong>${displayDate(n.day)} · ${escapeHtml(n.label)}</strong><p class="entry-notes">${escapeHtml(n.text)}</p></div>`).join('')}</section>`);}
 return `<article class="card report-preview" aria-labelledby="report-title"><h2 id="report-title">Stillpoint appointment summary</h2><p>${displayDate(start)} – ${displayDate(end)}</p>${sections.join('')||'<p>No information selected for this report.</p>'}</article>`;}
function summary(){const {start,end}=reportRange;return intro('Appointment summary','Choose a reporting period and exactly what you want to share.')+`<div class="stack"><section class="card summary-controls"><form id="summary-range"><div class="summary-dates"><label class="field">From<input type="date" name="start" min="1900-01-01" max="${dateKey()}" value="${start}" required></label><label class="field">Through<input type="date" name="end" min="1900-01-01" max="${dateKey()}" value="${end}" required></label><button class="button secondary">Apply dates</button></div><div class="actions">${[7,14,30,90].map(n=>`<button type="button" class="text-button" data-report-days="${n}">Last ${n} days</button>`).join('')}</div><p class="notice support" id="summary-error" role="status"></p></form><h2>Information to include</h2><p class="hint">Choose whole categories or expand one to select entries. Changing dates resets individual choices. Outstanding topics include all dates.</p><div class="actions"><button id="report-first" class="button secondary" data-report-action="all">Select all</button><button class="button secondary" data-report-action="none">Clear all</button><button class="text-button" data-report-action="defaults">Reset defaults</button></div><div id="report-options">${reportControls()}</div><div class="actions"><button class="button" data-report-action="preview" type="button">Review summary</button><button class="text-button" data-report-action="remember">Remember type choices</button></div><p class="hint">Remembering types includes sensitive categories you choose. Individual entry selections last for this session only.</p></section><div id="summary-preview" tabindex="-1">${reportContent()}</div><section class="summary-controls share-actions"><p class="hint">Check the selected information before sharing. Printed and PDF copies are unencrypted.</p><div class="actions"><button class="button" id="print-report" type="button">Print / Save as PDF</button><button class="text-button" data-report-action="adjust">Edit selections</button></div></section></div>`;}

function openPrint() {
  const range = document.querySelector('#summary-range');
  if (range.elements.start.value!==reportRange.start || range.elements.end.value!==reportRange.end) {
    document.querySelector('#summary-error').textContent = 'Apply the edited dates before printing.';
    range.elements.start.focus();
    return;
  }
  window.print();
}
function applyReportDates(form) {
  const data = new FormData(form);
  const start = data.get('start');
  const end = data.get('end');
  if (!validDay(start) || !validDay(end) || start > end) {
    document.querySelector('#summary-error').textContent = 'Choose a start date on or before the end date.';
    return;
  }
  reportRange = {start,end};
  reportOverrides.clear();
  render(false,'report-first');
  announce('Summary updated.');
}
function backupCounts(backup, current = {}) {
  const counts = {added:0, kept:0};
  for (const group of groups) { const rows=backup[group]||{};
    for (const day of Object.keys(rows)) {
      counts[Object.hasOwn(current[group] || {},day)?'kept':'added']++;
    }
  }
  return counts;
}
const openSettings = new Set();
function backupPage() {
  const counts = pendingBackup && backupCounts(pendingBackup,state), p=state.privacy;
  const opts=(values,selected)=>values.map(([v,label])=>`<option value="${v}" ${v===selected?'selected':''}>${label}</option>`).join('');
  const fold=(id,name,body,expand=false)=>`<details class="settings-fold card" id="panel-${id}" ${expand||openSettings.has(id)?'open':''}>
    <summary>${name}</summary><div class="settings-content">${body}</div></details>`;
  return intro('Settings','')+`<div class="stack settings-stack">
    <section class="card"><div class="card-head"><h2>Encrypted backup</h2></div>
      <p class="hint">Last export · ${escapeHtml(backupDateLabel())}</p>
      <p>Keep a copy outside your site folder. You’ll need the passphrase used when you made it.</p>
      <button type="button" class="button" id="download-backup" ${storageError?'disabled':''}>Download backup</button>
      <p class="hint backup-note">An export date records when the download started. Verify the saved file below.</p>
    </section>
    ${fold('restore','Verify or restore a backup',`
    <p>Verify a file to see its records. Restoring adds missing entries and keeps existing records and privacy preferences.</p>
    <label class="field"><span>Stillpoint JSON backup</span><input type="file" id="backup-file" accept=".json,application/json"></label>
    ${pendingEncrypted?`<form id="backup-unlock-form">${passField('backupPass','Original backup passphrase')}<div class="actions"><button type="submit" class="button">Verify backup</button><button type="button" class="button secondary" id="cancel-restore">Cancel</button></div></form>`:''}
    <p class="notice support" id="backup-error" role="status">${escapeHtml(backupMessage)}</p>
    ${counts?`<div class="notice" id="restore-preview" tabindex="-1"><strong>Backup verified</strong><p>${counts.added} missing entries · ${counts.kept} matching entries will be kept.</p><div class="metrics">${groups.map(g=>`<div><strong>${Object.keys(pendingBackup[g]).length}</strong>${({daily:'Daily check-ins',phq:'PHQ-9',gad:'GAD-7',reflections:'Reflections',drafts:'Drafts',behaviour:'Behaviour logs',events:'Significant events',topics:'Discussion topics'})[g]}</div>`).join('')}</div>
    <div class="actions"><button type="button" class="button" id="restore-backup" ${!counts.added||storageError?'disabled':''}>Restore missing entries</button><button type="button" class="button secondary" id="cancel-restore">Close preview</button></div></div>`:''}`,!!(pendingEncrypted||counts||backupMessage))}
    ${fold('privacy','Privacy and reminders',`
    <form id="privacy-form">
    <label class="field">Lock after inactivity<select name="idleMinutes">${opts([[0,'Never automatically'],[1,'1 minute'],[5,'5 minutes'],[10,'10 minutes'],[15,'15 minutes'],[30,'30 minutes']],p.idleMinutes)}</select></label>
    <label class="privacy-check"><input type="checkbox" name="backgroundLock" ${p.backgroundLock?'checked':''}> Lock when the app goes into the background</label>
    <p class="hint">Locking discards sessions and unsaved forms. The app tries to save encrypted drafts before locking.</p>
    <label class="field">Backup reminders on Home<select name="backupDays">${opts([[0,'Off'],[7,'Every 7 days'],[14,'Every 14 days'],[30,'Every 30 days'],[60,'Every 60 days'],[90,'Every 90 days']],p.backupDays)}</select></label>
    <button type="submit" class="button">Save preferences</button></form>`)}
    ${fold('pass','Change passphrase',`
    <p>Make a backup first. Older backups will still require their original passphrase.</p>
    <form id="change-pass-form">${passField('current','Current passphrase')}${passField('newpass','New passphrase (12 characters minimum)',true)}${passField('confirmnew','Confirm new passphrase',true)}<button type="submit" class="button">Change passphrase</button><p id="change-pass-error" class="notice support" role="alert"></p></form>`)}
    ${fold('csv','Export CSV files',`
    <p>These files contain readable, unencrypted data. Keep them private. Use a JSON backup if you need to restore entries.</p>
    <div class="actions"><button class="button secondary" data-export="daily">Daily check-ins</button><button class="button secondary" data-export="scores">Questionnaire scores</button><button class="button secondary" data-export="events">Events</button><button class="button secondary" data-tool-action="export-reflections">Reflections</button><button class="button secondary" data-tool-action="export-behaviour">Behaviour logs</button></div>`)}
    <section class="card"><h2>Stillpoint 2.8</h2><p id="settings-pwa-status" role="status">Checking offline files…</p><button class="button secondary" type="button" data-pwa-check>Check for updates</button>
    <details class="dbt-details"><summary>About and installation</summary>
      <p>Stillpoint is a self-help companion. It cannot provide clinical or emergency care.</p><p>Entries live in your browser on this device. Clearing site data removes your vault. Keep an encrypted backup somewhere separate.</p>
      <p>To install, use your browser’s Install app or Add to Home screen option if available.</p>
    </details></section>
  </div>`;
}

function confirmOtherEdits(form=null){const edited=[...screen.querySelectorAll('form[data-edited="true"]')].some(f=>f!==form);return !edited||confirm('This action refreshes the page. Discard other unsaved changes?');}
async function makeBackup() {
  if(!confirmOtherEdits())return;
  if(!unlocked||busy||storageError)return announce('Please wait or unlock your vault before exporting.');
  busy=true;let exported=false;
  try {const snapshot=structuredClone(state), now=new Date().toISOString();snapshot.privacy.lastBackup=now;const contents={format:'stillpoint-backup',version:1,exportedAt:now,entries:snapshot};const record=await seal(contents);verifiedBackup(await unseal(record,secret));if(!unlocked||localStorage.getItem(vaultKey)!==vaultSnapshot)throw Error();downloadFile(JSON.stringify(record,null,2),'application/json','stillpoint-backup-'+dateKey()+'.json');exported=true;busy=false;if(await commit(snapshot)){render();announce('Encrypted backup download initiated. Keep the file somewhere safe.');}else announce('Backup download initiated, but its reminder date could not be saved.');}
  catch {announce(exported?'Backup download initiated, but its reminder date could not be saved.':'Backup could not be created. Your saved data has not changed.');}finally{busy=false;}
}
async function savePrivacy(form){if(!confirmOtherEdits(form))return;const next=structuredClone(state);const idleMinutes=Number(form.elements.idleMinutes.value),backupDays=Number(form.elements.backupDays.value);if(![0,1,5,10,15,30].includes(idleMinutes)||![0,7,14,30,60,90].includes(backupDays))return;Object.assign(next.privacy,{idleMinutes,backupDays,backgroundLock:form.elements.backgroundLock.checked});if(await commit(next)){lastActivity=Date.now();scheduleLock();render();announce('Privacy preferences saved.');}}
async function changePassphrase(form){
 if(!confirmOtherEdits(form))return;
 if(!unlocked||busy)return;const err=form.querySelector('#change-pass-error'),button=form.querySelector('button[type=submit]');const current=form.elements.current.value, pass=form.elements.newpass.value;
 if(pass.length<12||pass!==form.elements.confirmnew.value){err.textContent='New passphrases must match and contain at least 12 characters.';return;}
 if(!confirm('Change the vault passphrase? Older backup files will still require their original passphrase.'))return;
 busy=true;button.disabled=true;err.textContent='';let stage='current';try{const raw=vaultSnapshot,record=envelope(JSON.parse(raw)),oldKey=await derive(current,bytes(record.salt));await unseal(record,oldKey);stage='write';const newSalt=crypto.getRandomValues(new Uint8Array(16)),newKey=await derive(pass,newSalt),next=structuredClone(state),encrypted=await seal(next,newKey,newSalt),encoded=JSON.stringify(encrypted);if(JSON.stringify(await unseal(encrypted,newKey))!==JSON.stringify(next))throw Error();if(!unlocked||localStorage.getItem(vaultKey)!==raw)throw Error();localStorage.setItem(vaultKey,encoded);vaultSnapshot=encoded;secret=newKey;salt=newSalt;form.reset();render();announce('Passphrase changed. Create a new backup with your new passphrase.');}catch{err.textContent=stage==='current'?'Current passphrase is incorrect, or the vault could not be authenticated.':'Passphrase change failed. Check storage and unlock again if necessary.';}finally{busy=false;button.disabled=false;}
}
function verifiedBackup(backup) {
  const object = value => value !== null && typeof value==='object' && !Array.isArray(value);
  const numberIn = (value,min,max) => Number.isFinite(value) && value>=min && value<=max;
  const assert = condition => {
    if (!condition) throw new Error('Invalid Stillpoint backup');
  };
  assert(object(backup) && backup.format==='stillpoint-backup' && backup.version===1 && object(backup.entries));
  const entries = {daily:{},phq:{},gad:{}};
  for (const group of Object.keys(entries)) {
    const rows = backup.entries[group];
    assert(object(rows));
    for (const [day,entry] of Object.entries(rows)) {
      assert(/^\d{4}-\d{2}-\d{2}$/.test(day) && day>='1900-01-01' && dateKey(parseDay(day))===day && object(entry));
      if (group==='daily') {
        const allowedRatings = metrics.slice(0,4).every(({key,optional}) =>
          (optional && entry[key]==null) || (Number.isInteger(entry[key]) && numberIn(entry[key],0,10)));
        assert(allowedRatings && numberIn(entry.sleep,0,24));
        assert(['notes','motivation'].every(field => entry[field]==null || typeof entry[field]==='string'));
        entries.daily[day] = {
          ...Object.fromEntries(metrics.map(metric=>[metric.key,entry[metric.key] ?? null])),
          notes:entry.notes ?? '',motivation:entry.motivation ?? ''
        };
      } else {
        assert(Array.isArray(entry.answers) && entry.answers.length===forms[group].prompts.length &&
          entry.answers.every(value=>Number.isInteger(value) && numberIn(value,0,3)));
        assert(entry.difficulty==null || (Number.isInteger(entry.difficulty) && numberIn(entry.difficulty,0,3)));
        entries[group][day] = {answers:entry.answers,difficulty:entry.difficulty ?? null};
      }
    }
  }
  // New groups are optional in backups from earlier versions.
  const validDate = d => typeof d==='string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && d>='1900-01-01' && dateKey(parseDay(d))===d;
  const validId = id => /^[a-zA-Z0-9-]{1,100}$/.test(id) && !['constructor','prototype'].includes(id);
  const answersFor = (id,answers) => {
    assert(Object.hasOwn(tools,id) && object(answers));
    const allowed = new Set(['before','after',...tools[id].steps.flatMap(step=>step.fields.map(f=>f[0]))]);
    const out = {};
    for(const [k,v] of Object.entries(answers)) {
      assert(allowed.has(k));
      if(['before','after','beliefBefore','beliefAfter'].includes(k)) {assert(v==='' || v==null || (typeof v==='string'||typeof v==='number') && /^([0-9]|10)$/.test(String(v)));out[k]=v==null?'':String(v);}
      else {assert(typeof v==='string');out[k]=v;}
    }
    return out;
  };
  for(const group of ['reflections','drafts','behaviour']) {
    entries[group]={};
    const rows=backup.entries[group];
    if(rows===undefined)continue;
    assert(object(rows));
    for(const [id,r] of Object.entries(rows)) {
      assert(validId(id) && object(r));
      if(group==='reflections') {
        assert(typeof r.createdAt==='string' && Number.isFinite(Date.parse(r.createdAt)));
        entries[group][id]={tool:r.tool,createdAt:new Date(r.createdAt).toISOString(),answers:answersFor(r.tool,r.answers)};if(r.tool==='dbt'&&r.flow===2)entries[group][id].flow=2;if(r.modifiedAt!==undefined){assert(typeof r.modifiedAt==='string'&&Number.isFinite(Date.parse(r.modifiedAt)));entries[group][id].modifiedAt=new Date(r.modifiedAt).toISOString();}
      } else if(group==='drafts') {
        assert(Object.hasOwn(tools,id) && Number.isInteger(r.step) && r.step>=0 && r.step<tools[id].steps.length);
        entries[group][id]={step:r.step,answers:answersFor(id,r.answers)};
        if(r.review===true)entries[group][id].review=true;
        if(id==='dbt'&&r.step>=6&&r.editStep!==undefined){
          assert(Number.isInteger(r.editStep)&&r.editStep>=6&&r.editStep<tools.dbt.steps.length);
          entries[group][id].editStep=r.editStep;
        }
        if(id==='dbt'&&r.step>=6&&r.trail!==undefined){assert(Array.isArray(r.trail)&&r.trail.length<=100&&r.trail.every(v=>Number.isInteger(v)&&v>=6&&v<tools.dbt.steps.length));entries[group][id].trail=r.trail.slice();}
        if(id==='urge'&&r.timer!==undefined){const t=r.timer;assert(object(t)&&[5,10,15].includes(t.minutes)&&Number.isInteger(t.remaining)&&t.remaining>=0&&t.remaining<=t.minutes*60000&&(t.endAt===null||(Number.isSafeInteger(t.endAt)&&t.endAt>=0)));entries[group][id].timer={minutes:t.minutes,remaining:t.remaining,endAt:t.endAt};}
      } else {
        assert(validDate(id) && Number.isSafeInteger(r.count) && r.count>=0 && (r.notes==null||typeof r.notes==='string'));
        entries[group][id]={count:r.count,notes:r.notes??''};
      }
    }
  }
  entries.events={};
  if(backup.entries.events!==undefined){assert(object(backup.entries.events));for(const [id,e] of Object.entries(backup.entries.events)){assert(validId(id)&&object(e)&&validDate(e.day)&&eventCategories.includes(e.category)&&typeof e.title==='string'&&e.title.trim().length>0&&e.title.length<=120&&typeof e.notes==='string'&&e.notes.length<=3000);entries.events[id]={day:e.day,category:e.category,title:e.title,notes:e.notes};}}
  entries.topics={};
  if(backup.entries.topics!==undefined){assert(object(backup.entries.topics));for(const [id,t] of Object.entries(backup.entries.topics)){assert(validId(id)&&object(t)&&typeof t.text==='string'&&t.text.trim().length>0&&t.text.length<=3000&&typeof t.createdAt==='string'&&Number.isFinite(Date.parse(t.createdAt))&&(t.discussedAt===null||typeof t.discussedAt==='string'&&Number.isFinite(Date.parse(t.discussedAt))));entries.topics[id]={text:t.text,createdAt:new Date(t.createdAt).toISOString(),discussedAt:t.discussedAt===null?null:new Date(t.discussedAt).toISOString()};}}
  entries.privacy=defaultPrivacy();
  const pref=backup.entries.privacy;
  if(object(pref)){if([0,1,5,10,15,30].includes(pref.idleMinutes))entries.privacy.idleMinutes=pref.idleMinutes;if(typeof pref.backgroundLock==='boolean')entries.privacy.backgroundLock=pref.backgroundLock;if([0,7,14,30,60,90].includes(pref.backupDays))entries.privacy.backupDays=pref.backupDays;if(typeof pref.lastBackup==='string'&&Number.isFinite(Date.parse(pref.lastBackup)))entries.privacy.lastBackup=pref.lastBackup;if(Array.isArray(pref.reportTypes)&&pref.reportTypes.every(t=>reportTypeKeys.includes(t)))entries.privacy.reportTypes=[...new Set(pref.reportTypes)];}
  return entries;
}
function backupActive(read){return unlocked&&read===backupRead&&route().page==='backup';}
function backupStatus(message){backupMessage=message;const node=document.querySelector('#backup-error');if(node)node.textContent=message;}
async function readBackup(file) {
 if(file&&!confirmOtherEdits()){const el=document.getElementById('backup-file');if(el)el.value='';return;}
 const read=++backupRead;pendingBackup=null;pendingEncrypted=null;backupMessage='';render();if(!file)return;backupStatus('Reading backup…');
 try{const raw=JSON.parse(await file.text());if(!backupActive(read))return;if(raw?.format==='stillpoint-encrypted'){pendingEncrypted=envelope(raw);backupMessage='Enter the passphrase used when this backup was created.';render(false,'pass-backupPass');}else{pendingBackup=verifiedBackup(raw);backupMessage='Legacy unencrypted backup. Handle the file privately.';render(false,'restore-preview');}}
 catch(e){if(backupActive(read))backupStatus(e.message.startsWith('Malformed')||e.message.startsWith('Unsupported')?e.message:'Invalid or unsupported Stillpoint JSON backup. Choose a file exported from Stillpoint.');}
}
async function verifyEncryptedBackup(form){if(!pendingEncrypted||busy)return;const read=backupRead,record=pendingEncrypted,button=form.querySelector('button[type=submit]');button.disabled=true;backupStatus('Verifying backup…');try{let raw;try{raw=await unseal(record,await derive(form.elements.backupPass.value,bytes(record.salt)));}catch{if(backupActive(read))backupStatus('Unable to decrypt. The passphrase may be incorrect or the file may be damaged.');return;}if(!backupActive(read))return;try{pendingBackup=verifiedBackup(raw);}catch{backupStatus('Decryption succeeded, but the backup contents are invalid or unsupported.');return;}pendingEncrypted=null;backupMessage='';render(false,'restore-preview');}finally{button.disabled=false;}}
async function restoreBackup() {
 if(!confirmOtherEdits())return;
  if (!pendingBackup) return;
  try {
    const current = structuredClone(state);
    const counts = backupCounts(pendingBackup,current);
    if (counts.added) {
      for (const group of groups) current[group] = {...pendingBackup[group],...current[group]};
      if(!await commit(current)) throw Error("Save failed");
    }
    pendingBackup = null; pendingEncrypted=null; backupMessage='';
    load();
    render(false,'backup-file');
    announce(`Restored ${counts.added} ${counts.added===1?'entry':'entries'}. Existing entries were kept.`);
  } catch {
    const error=document.querySelector('#backup-error');if(error)error.textContent = 'Could not save the restored entries. Check that this browser allows site storage and has enough space.';
  }
}


function route() {
  const [section,detail,assessmentDate] = location.hash.slice(1).split('/');
  const page = section==='settings'?'backup':Object.hasOwn(titles,section) ? section : 'overview';
  const group = Object.hasOwn(forms,detail) && ['questionnaires','results'].includes(page) ? detail : null;
  const value = group ? assessmentDate : detail;
  return {page,group,day:validDay(value)?value:dateKey()};
}
function sectionNav(section,page) {
  if(section==='monitor'&&page!=='monitor'){
    const questionnaire=(page==='questionnaires'&&route().group)||page==='results';
    return `<nav class="section-nav" aria-label="Return to section"><a href="${questionnaire?'#questionnaires':'#monitor'}">← ${questionnaire?'Questionnaires':'Monitor'}</a></nav>`;
  }
  if(section==='reflect'&&page!=='reflect'&&page!=='reflection-edit')
    return '<nav class="section-nav" aria-label="Return to section"><a href="#reflect">← Reflect</a></nav>';
  return '';
}
function render(navigate = false, focusId = '') {
  if(!unlocked)return;
  const {page,group,day} = route();
  if(page==='backup'&&screen.querySelector('.settings-stack')){
    openSettings.clear();
    for(const item of screen.querySelectorAll('.settings-fold[open]'))openSettings.add(item.id.slice(6));
  }else if(page!=='backup'){openSettings.clear();}
  document.querySelector('#today').innerHTML = icon('calendar')+displayDate(dateKey(),{weekday:'long',month:'long',day:'numeric'});
  const crumb=document.querySelector('#crumb');
  crumb.innerHTML = exercise?escapeHtml(tools[exercise.id].title):icon('flower')+'Stillpoint';
  const section = ['checkin','questionnaires','monitor','results','events','behaviour'].includes(page)?'monitor':page==='reflect'||page==='trends'||page==='history'||page==='summary'||page==='discussion'||page==='reflection-edit'||(page==='respond'&&location.hash==='#respond/history')?'reflect':page==='backup'?'settings':page;
  for (const link of document.querySelectorAll('#primary-nav a')) {
    if (link.hash==='#'+section) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  }
  const pages = {overview,monitor,reflect,behaviour:()=>behaviourPage(day),checkin:()=>daily(day),questionnaires:()=>group?assessment(group,day):questionnaires(),trends,history:historyPage,summary,discussion:discussionPage,'reflection-edit':reflectionEdit,backup:backupPage,respond,events:eventsPage,results:()=>questionnaireResult(group,day)};
  screen.innerHTML = (storageError?'<p class="notice support" role="alert">Saved entries could not be read. Check that this browser allows site storage, then reload.</p>':'') + sectionNav(section,page) + pages[page]();
  document.body.classList.toggle('exercise-focus',page==='respond'&&!!exercise&&exercise.focus);
  updateExerciseWidgets();
  const behaviourForm=document.getElementById('behaviour-form');if(behaviourForm)loadBehaviour(behaviourForm,behaviourForm.elements.day.value);
  updateAssessment();
  syncReportControls();
  if(navigate){
    const pageHeading=screen.querySelector('.exercise-card h2');
    if(pageHeading)pageHeading.tabIndex=-1;
    window.scrollTo(0,0);
    (screen.querySelector('.exercise-card h2')||screen.querySelector('h1'))?.focus({preventScroll:true});
  }
  if (focusId) {const target=document.getElementById(focusId);const panel=target?.closest('details');if(panel)panel.open=true;target?.focus();}
  activeHash = location.hash;
  renderedDay = dateKey();
  document.dispatchEvent(new Event('stillpoint-render'));
}
function updateAssessment() {
  const form = screen.querySelector('form[data-group="phq"],form[data-group="gad"]');
  if (!form) return;
  const count=Array.from(form.querySelectorAll('input[type=radio]:checked')).length;const max=forms[form.dataset.group].prompts.length;form.querySelector('#assessment-progress').textContent=`${count} of ${max} questions answered`;form.querySelector('#assessment-bar').value=count;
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
  if(input.form?.id==='tool-form'){
    if(dbtNew(exercise))dbtLiveField(input);
    captureExercise(input.form);return;
  }
  if (input.id==='backup-file') {
    readBackup(input.files[0]);
  } else if(input.matches('[data-report-note],[data-report-type],[data-report-group]')){
    const notes=reportNotes(reportRows(reportRange.start,reportRange.end));
    if(input.hasAttribute('data-report-note'))reportOverrides.set(input.value,input.checked);
    else if(input.dataset.reportType)setReportType(input.dataset.reportType,input.checked,notes);
    else for(const [k] of reportGroups[Number(input.dataset.reportGroup)].types)setReportType(k,input.checked,notes);
    updateReport();
  } else if(input.id==='trend-mode'||input.id==='show-events'){if(input.id==='trend-mode')trendMode=input.value;else showEvents=input.checked;render(false,input.id);
  } else if(input.form?.id==='behaviour-form'&&input.name==='day'&&input.checkValidity()){const form=input.form,prior=form.dataset.loadedDay;if(form.dataset.edited==='true'&&prior!==input.value&&!confirm('Switch dates and discard unsaved log changes?')){input.value=prior;return;}window.history.replaceState(null,'','#behaviour/'+input.value);activeHash=location.hash;loadBehaviour(form,input.value);
  } else if (input.name==='date'  && input.checkValidity()) {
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
  if(event.target.form?.id==='tool-form'){captureExercise(event.target.form);if(dbtNew(exercise))dbtLiveField(event.target);return;}
  if(event.target.form?.id==='behaviour-form'&&event.target.name!=='day')event.target.form.dataset.edited='true';
  if(['reflection-edit-form','topic-form'].includes(event.target.form?.id))event.target.form.dataset.edited='true';
  if(['event-form','summary-range'].includes(event.target.form?.id))event.target.form.dataset.edited='true';
  if(['privacy-form','change-pass-form','backup-unlock-form'].includes(event.target.form?.id))event.target.form.dataset.edited='true';
  if (event.target.form?.dataset.group && event.target.name!=='date') event.target.form.dataset.edited = 'true';
});
screen.addEventListener('click', async event => {
  const button = event.target.closest('button');
  if (!button) return;
  if(button.dataset.dbtClear&&dbtNew(exercise)){
    const field=button.closest('fieldset'),radio=field.querySelector('input:checked');
    if(radio){radio.checked=false;exercise.data.answers[radio.name]='';dbtLiveField(radio);dirtyExercise();field.querySelector('input').focus();}
    return;
  }
  if(button.dataset.dateJump){const {group,day}=route(),d=button.dataset.dateJump==='today'?dateKey():dateAdd(day,button.dataset.dateJump==='previous'?-1:1);if(!validDay(d)||d===day)return;location.hash=group?`questionnaires/${group}/${d}`:`checkin/${d}`;return;}
  if(button.dataset.reportDays){if(!confirmOtherEdits())return;const n=Number(button.dataset.reportDays);reportRange={start:dateAdd(dateKey(),1-n),end:dateKey()};reportOverrides.clear();render(false);return;}
  if(button.dataset.reportAction){const a=button.dataset.reportAction;
    if(a==='preview'||a==='adjust'){
      const range=document.getElementById('summary-range');
      if(a==='preview'&&(range.elements.start.value!==reportRange.start||range.elements.end.value!==reportRange.end)){
        document.getElementById('summary-error').textContent='Apply the edited dates before reviewing.';range.elements.start.focus();return;
      }
      const target=a==='adjust'?range.elements.start:document.getElementById('summary-preview');
      target.focus({preventScroll:true});target.scrollIntoView({block:'start'});return;
    }
    if(a==='remember'){const next=structuredClone(state);next.privacy.reportTypes=[...typesSelected()];if(await commit(next))announce('Report type choices saved. Individual overrides are not saved.');}else{reportTypes=new Set(a==='all'?reportTypeKeys:a==='defaults'?reportDefaults:[]);reportOverrides.clear();updateReport();}return;}
  if(button.dataset.history){const a=button.dataset.history;if(a==='clear'){historyFilter={q:'',type:'all',start:'',end:'',page:1};render();}else{historyFilter.page+=a==='next'?1:-1;refreshHistory();document.getElementById('history-results')?.scrollIntoView({block:'start'});}return;}
  if(button.dataset.topicAction)return topicAction(button);
  if(button.dataset.showPass){const input=document.getElementById(button.dataset.showPass);if(input){const visible=input.type==='password';input.type=visible?'text':'password';button.textContent=visible?'Hide':'Show';button.setAttribute('aria-pressed',String(visible));}return;}
  if(button.dataset.exerciseAction)return exerciseAction(button);
  if(button.dataset.toolAction)return toolAction(button);
  if (button.id==='print-report') {if(confirm('Printed or PDF summaries are unencrypted. Continue?'))openPrint();return;}
  if (button.id==='download-backup') return makeBackup();
  if (button.id==='restore-backup') return restoreBackup();
  if (button.id==='cancel-restore') {
    if(!confirmOtherEdits(document.querySelector('#backup-unlock-form')))return;
    backupRead++;
    pendingBackup = null; pendingEncrypted=null; backupMessage='';
    render(false,'backup-file');
    return;
  }
  const {clear,export:exportType,delete:remove} = button.dataset;
  if(remove?.startsWith('events/')&&screen.querySelector('form[data-edited="true"]')&&!confirm('Discard unsaved event changes?'))return;
  if (clear) {
    const input = button.form.querySelector(`input[name="${clear}"]:checked`);
    if (input) {
      input.checked = false;
      button.form.dataset.edited = 'true';
    }
  }
  if (exportType && confirm('CSV exports are unencrypted. Continue?')) download(exportType);
  if (remove && confirm('Delete this saved entry?')) {
    const [group,day] = remove.split('/');
    if (!await persist(group,day,null)) return;
    if(group==='events'&&route().page==='events')window.history.replaceState(null,'','#events');
    render();
    screen.querySelector('h1')?.focus();
    announce('Entry deleted.');
  }
});
screen.addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.target;
  if(form.id==='history-filter')return applyHistory(form);
  if(form.id==='reflection-edit-form')return saveReflectionEdit(form);
  if(form.id==='topic-form')return saveTopic(form);
  if(form.id==='vault-form')return unlock(form);
  if(form.id==='privacy-form')return savePrivacy(form);
  if(form.id==='change-pass-form')return changePassphrase(form);
  if(form.id==='backup-unlock-form')return verifyEncryptedBackup(form);
  if(form.id==='tool-form')return toolSubmit(form,event.submitter);
  if(form.id==='behaviour-form')return saveBehaviour(form);
  if(form.id==='event-form')return saveEvent(form);
  if (form.id==='summary-range') return applyReportDates(form);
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
  if(!['daily','phq','gad'].includes(group))return;
  const entry=group==='daily'?dailyEntry():assessmentEntry();
  const validRating=(v,max)=>Number.isInteger(v)&&v>=0&&v<=max;
  if(group==='daily'?(!metrics.slice(0,4).every(m=>m.optional&&entry[m.key]===null||validRating(entry[m.key],10))||!Number.isFinite(entry.sleep)||entry.sleep<0||entry.sleep>24):(!entry.answers.every(v=>validRating(v,3))||entry.difficulty!==null&&!validRating(entry.difficulty,3))){announce('Complete the required ratings before saving.');return;}
  if (!await persist(group,day,entry)) return;
  form.dataset.edited = 'false';
  const message = group==='daily'?'Check-in saved.':`${forms[group].name} saved. Score ${total(state[group][day].answers)} / ${forms[group].prompts.length*3}.`;
  location.hash = group==='daily'?'overview':`results/${group}/${day}`;
  announce(message);
});
window.addEventListener('hashchange', async () => {
  if (!unlocked || location.hash === activeHash) return;
  if(exercise){const target=location.hash;window.history.replaceState(null,'',activeHash || '#respond');if(await leaveExercise()){location.hash=target;}return;}
  completion=null;
  if (busy) { window.history.replaceState(null,'',activeHash || '#overview'); announce('A save is in progress. Please try again.'); return; }
  const form = screen.querySelector('form[data-edited="true"]');
  if (form && !confirm('Leave this page and discard unsaved changes?')) {
    window.history.replaceState(null,'',activeHash || '#overview');
    return;
  }
  if(route().page!=='backup'){
    pendingBackup = null; pendingEncrypted=null; backupMessage='';
    backupRead++;
  }
  render(true);
});
window.addEventListener('storage', event => {
  if((event.key===vaultKey||event.key===null) && unlocked){lockVault(true);}
});
function lockVault(external=false,automatic=false,message='') {
  if(!unlocked)return;
  if(!external && busy){announce('A save is in progress. Please try again.');return;}
  if(!external && !automatic && screen.querySelector('form[data-edited="true"]') && !confirm('Lock and discard unsaved changes?'))return;
  clearTimeout(idleTimer);clearExercise();completion=null;document.body.classList.remove('exercise-focus');unlocked=false;secret=null;salt=null;vaultSnapshot=null;pendingBackup=null;pendingEncrypted=null;backupMessage='';backupRead++;openSettings.clear();reportTypes=null;reportOverrides.clear();historyFilter={q:'',type:'all',start:'',end:'',page:1};reportRange={start:dateAdd(dateKey(),-29),end:dateKey()};
  for(const group of groups)state[group]={};state.privacy=defaultPrivacy();
  clearTimeout(announcementTimeout);document.querySelector('#announcement').textContent='';
  gate(external?'Vault changed in another tab. Unlock again to see the latest data.':message);screen.querySelector('input[name=pass]')?.focus();
}
function scheduleLock(){clearTimeout(idleTimer);if(!unlocked||!state.privacy.idleMinutes)return;const remaining=state.privacy.idleMinutes*60000-(Date.now()-lastActivity);idleTimer=setTimeout(checkAutoLock,Math.max(0,remaining));}
async function checkAutoLock(){if(!unlocked||autoLocking)return;const p=state.privacy,background=p.backgroundLock&&hiddenAt!==null,expired=p.idleMinutes>0&&Date.now()-lastActivity>=p.idleMinutes*60000;if(!background&&!expired){scheduleLock();return;}if(busy||exerciseTransition){clearTimeout(idleTimer);idleTimer=setTimeout(checkAutoLock,250);return;}autoLocking=true;try{await lockWithExercise(true);}finally{autoLocking=false;}}
async function lockWithExercise(automatic=false){if(!unlocked)return;if(!exercise){if(automatic){const edited=screen.querySelector('form[data-edited="true"]');lockVault(false,true,edited?'Vault locked automatically. Unsubmitted changes were discarded; saved entries are unchanged.':'Vault locked automatically.');}else lockVault();return;}if(exerciseTransition)return;const x=exercise;if(x.mode==='session'&&!automatic&&!confirm('Lock and discard this session-only exercise?'))return;exerciseTransition=true;try{let ok=true;if(x.mode==='draft')ok=await flushExercise();if(!unlocked||exercise!==x)return;if(!ok&&!automatic){announce('Unable to save the draft. Retry before locking.');return;}const msg=x.mode==='session'?'Vault locked. Session-only responses were discarded.':ok?'Vault locked. Any saved exercise draft is encrypted.':'Vault locked. Latest exercise edits could not be saved; previous draft retained.';lockVault(false,true,msg);}finally{exerciseTransition=false;}}
function activity(){if(!unlocked||document.hidden)return;const p=state.privacy;if((p.backgroundLock&&hiddenAt!==null)||(p.idleMinutes&&Date.now()-lastActivity>=p.idleMinutes*60000)){checkAutoLock();return;}lastActivity=Date.now();scheduleLock();}
for(const name of ['pointerdown','keydown','input','wheel','touchstart'])document.addEventListener(name,activity,{passive:true});
document.getElementById('lock-app').addEventListener('click',()=>lockWithExercise());
window.addEventListener('beforeunload',event=>{if(unlocked && (busy || (exercise&&(exercise.mode==='session'&&hasAnswers(exercise.data.answers)||exercise.rev!==exercise.savedRev)) || screen.querySelector('form[data-edited="true"]'))){event.preventDefault();event.returnValue='';}});
function refreshReminderDate() {
  if(!unlocked||busy||autoLocking)return;
  const {page,group} = route();
  if (renderedDay!==dateKey() && (page==='overview' || page==='monitor' || (page==='questionnaires' && !group))) render();
}
window.addEventListener('focus',()=>{checkAutoLock();if(unlocked&&!autoLocking)refreshReminderDate();});
document.addEventListener('visibilitychange',() => {
  if(!unlocked)return;
  if(document.hidden){hiddenAt=Date.now();checkAutoLock();}
  else {const mustLock=state.privacy.backgroundLock&&hiddenAt!==null;checkAutoLock();if(!mustLock)hiddenAt=null;if(unlocked&&!autoLocking&&!mustLock)refreshReminderDate();}
});
const urgeStages=[{name:'Relabel',desc:'Notice and name what you’re experiencing. An urge can feel powerful, but experiencing an urge doesn’t mean you have to act on it. You can acknowledge what you’re feeling without judging yourself.',example:'“I’m noticing an urge to engage in an addictive behaviour. This is an urge, not something I have to act on. I can acknowledge this feeling and choose what happens next.”'},{name:'Reattribute',desc:'Urges can arise from learned patterns in the brain and may be influenced by emotions, stress, habits, physical sensations, or unmet needs. Consider what might be contributing to this urge, without blaming or judging yourself.',example:'“My brain may have learned to associate this behaviour with relief or reward. I can explore what might have triggered this urge without needing to act on it.”'},{name:'Refocus',desc:'Urges often change in intensity over time. Rather than fighting the urge or criticizing yourself for experiencing it, consider what you need right now. You can choose an activity that supports that need or helps you redirect your attention for the next 10–15 minutes.'},{name:'Revalue',desc:'Addictive behaviours can offer a sense of immediate relief, comfort, or reward. At the same time, they may have consequences that conflict with what matters to you. Consider both the short-term appeal of acting on the urge and its possible longer-term effects on your life.'},{name:'Recreate',desc:'Whatever happened with this urge, you can choose what comes next. Consider the kind of life you want to create and the values that matter most to you. Every small action aligned with those values is an opportunity to move in that direction.'}];
const tools = {
 urge:{title:'4 Steps + 1',desc:'Respond to an urge with compassion.',steps:urgeStages.map((s,i)=>({...s,fields:[[['urge','Describe the urge and how it feels mentally and physically.']],[['trigger','What might have caused this urge?']],[['need','What do you need right now?'],['activity','What could you do for 10–15 minutes to meet that need?']],[['impact','What impact does acting on the urge have on your life?']],[['values','What values matter to you?'],['actions','What action aligns with those values?']]][i]}))},
 cbt:{title:'CBT thought record',desc:'Explore a thought and develop a balanced perspective.',steps:[['Situation','What happened?'],['Emotions','What emotions are you experiencing?'],['Automatic thoughts','What is going through your mind?'],['Evidence for','What facts support this thought?'],['Evidence against','What facts contradict this thought?'],['Balanced perspective','What is a more balanced interpretation?'],['Reassessment','What might help you move forward?']].map(([name,q],i)=>({name,fields:[['q'+i,q]]}))},
 dbt:{title:'DBT skills guide',desc:'Manage distress, a feeling or a difficult conversation.',steps:[['Identify','Name the emotion and notice where you feel it in your body.'],['Understand','What prompted it? Consider sleep, hunger, stress or exhaustion.'],['Check the facts','What are the observable facts? What assumptions are you making? Does the emotion and intensity fit the facts?'],['Action urges','What does the emotion prompt you to do? Would that be effective?'],['Choose a response','If the emotion fits the facts, consider problem-solving or acceptance. If it does not fit, or acting on it would be ineffective, consider a safe opposite action. Sadness: connect or engage; anxiety: approach a safe situation gradually; anger: disengage gently; shame: open up to someone safe. Do not approach genuine danger.'],['Reassess','What do you need moving forward? Regulation does not require the emotion to disappear.']].map(([name,q],i)=>({name,fields:[['q'+i,q]]}))}
};
// v2.3: retain all original answer identifiers; additional optional fields are additive.
const addGuidance=(id,rows)=>rows.forEach(([desc,example],i)=>Object.assign(tools[id].steps[i],{desc,example}));
addGuidance('cbt',[
 ['Describe the situation as if a camera had recorded it. Separate observable events from your interpretation. You can work with one specific moment.','During a meeting, a colleague asked me to revise a document.'],
 ['Name the emotions that came up, including any mixed feelings. Use the optional rating to describe their intensity at the time.','I felt embarrassed and anxious; I also felt disappointed.'],
 ['Notice the automatic thought or image that appeared. What did you tell yourself the situation meant? You may rate how strongly you believed the thought.','I thought, “Everyone thinks I am incompetent.”'],
 ['Look for observable evidence that supports the thought. A feeling can be important without being proof that an interpretation is true.','My colleague pointed out a real error in the document.'],
 ['Look for information that does not fit the thought, and consider other plausible explanations. Do not dismiss genuine difficulties.','They have praised my other work. Revising a document is part of our normal process.'],
 ['Develop an alternative thought that acknowledges the evidence on both sides. Aim for a realistic, compassionate interpretation rather than forced positivity.','I made a mistake, but it does not mean I am incompetent. I can correct it and learn from it.'],
 ['Notice how you feel now and whether your belief in the original thought has changed. Choose a small next action if helpful. It is okay if the feelings have not changed.','I still feel uneasy, but I can revise the document and ask for clarification if needed.']
]);
addGuidance('dbt',[
 ['Notice and name the emotion without judging it. Several emotions may be present. Choose one to explore, and notice any sensations or changes in your body.','I feel sadness and tension in my chest after a difficult conversation.'],
 ['Identify the prompting event and any factors that may make the emotion more intense, such as exhaustion, hunger, stress or physical discomfort.','A friend cancelled our plans. I slept poorly and have had a stressful week.'],
 ['Separate what you observed from your interpretations. Consider whether the emotion and its intensity fit the facts. If you are unsure, gather more information; an emotion can be valid even when an assumption is uncertain.','My friend cancelled. I do not know why. I am interpreting it as rejection, but other explanations are possible.'],
 ['Notice what the emotion urges you to do. Consider whether acting on that urge would support your safety, needs and longer-term goals.','I want to stop contacting my friend. That might leave me feeling more isolated.'],
 ['Check your interpretation and think about the effect of following the urge. Choose a safe response that serves your goal. If there is danger, protect yourself and seek support first.','I could check in with my friend, or make another manageable plan for connection.'],
 ['Notice how the emotion feels now and what you need next. Regulation means understanding and responding effectively, not necessarily feeling better immediately.','I still feel sad, but I can acknowledge that feeling and reach out to someone supportive.']
]);
// Existing q0–q6 and q0–q5 values remain readable in older records.
tools.cbt.steps[2].fields.push(['beliefBefore','How strongly did you believe the original thought?']);
tools.cbt.steps[6].fields.push(['beliefAfter','How strongly do you believe the original thought now?']);
tools.dbt.steps[0].fields.unshift(['emotion','Emotion to explore']);
tools.dbt.steps[2].fields.push(['fit','Does the emotion and its intensity fit the facts?']);
tools.dbt.steps[3].fields.push(['effective','Would acting on the urge be effective and safe?']);
// Legacy field names and indices remain available to the vault reader.
tools.dbt.steps.push(...dbtStages);
tools.urge.steps[2].example='I might need connection or rest. I can try texting someone supportive or taking a short break instead of acting immediately.';
tools.urge.steps[3].example='This behaviour might offer relief for a moment, but it can also leave me feeling disconnected from what matters to me.';
tools.urge.steps[4].example='I value kindness and connection. I can choose one small action that supports those values, even if the urge is still here.';
const needsGuidance={Connection:['Message someone you trust','Spend time with someone supportive','Arrange a conversation'],Comfort:['Take a warm shower','Listen to comforting music','Make a warm drink'],Rest:['Rest somewhere comfortable','Reduce sensory stimulation','Postpone a nonessential task'],Stimulation:['Go for a walk','Try a creative activity','Engage in an enjoyable hobby'],'Emotional expression':['Write about your feelings','Record a private voice note','Speak to someone supportive'],'Stress relief':['Step away from a stressor','Try gentle movement','Break a task into smaller steps']};
const emotionGuidance={Sadness:['Withdraw or become inactive','Gently engage in a meaningful activity or connect with someone.'],Anxiety:['Avoid or escape','Gradually approach a genuinely safe situation, at a manageable pace.'],Anger:['Attack or confront','Disengage gently, soften your posture or respond calmly.'],Shame:['Hide or isolate','If safe and appropriate, consider openness with someone trustworthy.'],Guilt:['Apologize or seek reassurance repeatedly','If guilt is unjustified, avoid unnecessary apologies. If you caused harm, consider repair.'],Loneliness:['Withdraw further','Consider a manageable social connection.'],Fear:['Escape or protect yourself','If the situation is genuinely safe, consider a small approach step.'],Other:['Notice your own action urge','Consider what action would be safe, effective and consistent with your values.']};
let exercise=null,completion=null,exerciseTransition=false,saveDelay,timerTick,saveFlight=null;
const rating=(name,label,value)=>`<label class="field">${escapeHtml(label)}<select name="${name}"><option value="">Not rated</option>${Array.from({length:11},(_,i)=>`<option value="${i}" ${String(value)===String(i)?'selected':''}>${i}/10</option>`).join('')}</select></label>`;
const choice=(name,label,value,options)=>`<label class="field">${escapeHtml(label)}<select name="${name}"><option value="">Not selected</option>${[...new Set([...options,...(value?[value]:[])])].map(v=>`<option value="${escapeHtml(v)}" ${v===value?'selected':''}>${escapeHtml(v)}</option>`).join('')}</select></label>`;
const hasAnswers=a=>Object.values(a).some(v=>String(v??'').trim()!=='');
function clearExercise(){clearTimeout(saveDelay);clearInterval(timerTick);exercise=null;document.body.classList.remove('exercise-focus');}
function beginExercise(id,mode,quick=false){clearTimeout(announcementTimeout);document.querySelector('#announcement').textContent='';clearExercise();completion=null;const prior=mode==='draft'?state.drafts[id]:null;exercise={id,mode,data:structuredClone(prior||(id==='dbt'?{step:quick?DBT.STABILIZE:DBT.NOTICE,answers:{},trail:quick?[DBT.NOTICE]:[]}:{step:0,answers:{}})),rev:0,savedRev:0,focus:true,returnReview:false,error:false};window.history.replaceState(null,'','#respond/'+id);render(true);}
function saveStatus(){
 const x=exercise,node=document.getElementById('exercise-save-status');if(!node||!x)return;
 const message=x.mode==='session'?'Session only':x.error?'Save failed. Keep this screen open.':x.rev!==x.savedRev?'Saving draft…':state.drafts[x.id]?'Draft saved':'Autosave on';
 if(node.textContent!==message)node.textContent=message;
 const retry=screen.querySelector('[data-exercise-action="retry"]');if(retry)retry.hidden=!x.error;
  node.classList.toggle('save-error',x.error);
}
function dirtyExercise(){const x=exercise;if(!x)return;x.rev++;x.error=false;if(x.mode==='draft'){clearTimeout(saveDelay);saveDelay=setTimeout(()=>{if(exercise===x&&!exerciseTransition&&!autoLocking)flushExercise();},500);}saveStatus();}
function captureExercise(form){const x=exercise;if(!x||!form)return;const answers=Object.fromEntries(new FormData(form));if(Object.entries(answers).some(([k,v])=>String(x.data.answers[k]??'')!==v)){Object.assign(x.data.answers,answers);dirtyExercise();}}
async function flushExercise(){const x=exercise;if(!x||x.mode==='session')return true;clearTimeout(saveDelay);if(saveFlight){await saveFlight;if(exercise!==x)return false;}if(x.rev===x.savedRev){saveStatus();return true;}if(!unlocked)return false;if(busy){x.error=true;saveStatus();return false;}const task=(async()=>{while(exercise===x&&unlocked&&x.rev!==x.savedRev){const rev=x.rev;const d=structuredClone(x.data);if(!await persist('drafts',x.id,d)){x.error=true;saveStatus();return false;}if(exercise!==x||!unlocked)return false;x.savedRev=rev;x.error=false;saveStatus();}return exercise===x&&unlocked;})();saveFlight=task;try{return await task;}finally{if(saveFlight===task)saveFlight=null;}}
async function leaveExercise(){const x=exercise;if(!x||exerciseTransition||autoLocking)return false;if(x.mode==='session'&&!confirm('Exit this session-only exercise? Its responses will not be retained.'))return false;exerciseTransition=true;try{if(!await flushExercise()||exercise!==x||!unlocked)return false;clearExercise();return true;}finally{exerciseTransition=false;}}
function timerRemaining(t){return t?Math.max(0,Math.min(t.minutes*60000,t.endAt===null?t.remaining:t.endAt-Date.now())):0;}
function timerText(t){const seconds=Math.ceil(timerRemaining(t)/1000);return `${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;}
function timerMarkup(t){const left=timerRemaining(t);return `<details class="exercise-guide timer-guide" ${t?'open':''}><summary>Optional refocusing timer</summary><p class="hint">Choose a short period for an activity. No alarm or background notification is required. If your vault locks, an encrypted draft retains the timer; a session-only timer is discarded.</p>${t?`<div class="timer-readout" id="timer-readout" role="timer" aria-label="Time remaining">${timerText(t)}</div><p id="timer-message" role="status">${!left?'Time is up. Continue whenever you are ready.':t.endAt===null?'Paused':'Running'}</p>`:''}<div class="actions timer-actions">${!t||!left?[5,10,15].map(n=>`<button type="button" class="button secondary" data-exercise-action="timer-start" data-minutes="${n}">${n} min</button>`).join(''): `<button type="button" class="button secondary" data-exercise-action="${t.endAt===null?'timer-resume':'timer-pause'}">${t.endAt===null?'Resume':'Pause'}</button>`}${t?'<button type="button" class="text-button" data-exercise-action="timer-reset">Clear timer</button>':''}</div></details>`;}
function updateExerciseWidgets(){clearInterval(timerTick);const x=exercise;if(!x)return;saveStatus();if(x.id==='urge'&&x.data.timer&&document.getElementById('timer-readout')){const tick=()=>{if(exercise!==x)return;const el=document.getElementById('timer-readout');if(!el)return;const t=x.data.timer;el.textContent=timerText(t);if(timerRemaining(t)===0&&t.endAt!==null){t.endAt=null;t.remaining=0;dirtyExercise();const msg=document.getElementById('timer-message');if(msg)msg.textContent='Time is up. Continue whenever you are ready.';const area=document.querySelector('.timer-actions');if(area)area.innerHTML=[5,10,15].map(n=>`<button type="button" class="button secondary" data-exercise-action="timer-start" data-minutes="${n}">${n} min</button>`).join('')+'<button type="button" class="text-button" data-exercise-action="timer-reset">Clear timer</button>';clearInterval(timerTick);}};timerTick=setInterval(tick,250);tick();}}
function needsMarkup(){return `<details class="exercise-guide"><summary>Ideas for meeting a need</summary><div class="needs-grid">${Object.entries(needsGuidance).map(([n,items])=>`<details><summary>${escapeHtml(n)}</summary><ul>${items.map(a=>`<li>${escapeHtml(a)}</li>`).join('')}</ul></details>`).join('')}</div><p class="hint">Choose what fits, or write your own idea. These are suggestions, not requirements.</p></details>`;}
function dbtMarkup(a){const g=Object.hasOwn(emotionGuidance,a.emotion)?emotionGuidance[a.emotion]:null;const msg=dbtRecommendation({dbtFit:a.fit,dbtEffective:a.effective}).why||'Check your assumptions and consider what action would be safe and effective.';return `<div class="exercise-guide"><h3>Choosing a response</h3><p>${msg}</p>${g&&a.effective==='No'?`<p><strong>Common urge (${escapeHtml(a.emotion)}):</strong> ${escapeHtml(g[0])}</p><p><strong>Possible opposite action, if appropriate:</strong> ${escapeHtml(g[1])}</p>`:'<p class="hint">Keep your next action safe and consistent with your values.</p>'}<p class="hint">These are optional ideas. Do not approach genuine danger or ignore valid boundaries. If an emotion fits the facts, it may be helpful to address the situation directly.</p></div>`;}
function fieldMarkup(id,k,q,v){if(Object.hasOwn(dbtChoices,k))return choice(k,q,v,dbtChoices[k]);if(['beliefBefore','beliefAfter'].includes(k))return rating(k,q,v);if(k==='emotion')return choice(k,q,v,Object.keys(emotionGuidance));if(['fit','effective'].includes(k))return choice(k,q,v,['Yes','No','Unsure']);return `<label class="field">${escapeHtml(q)}<textarea name="${k}" rows="3">${escapeHtml(v)}</textarea></label>`;}
function exerciseTop(x,detail){
 const sub=dbtNew(x)||x.data.review?'':detail.split(' · ')[0];
 return `<h1 class="sr-only" tabindex="-1">${tools[x.id].title}</h1>
   <div class="exercise-toolbar"><span id="exercise-save-status" role="status" class="hint"></span>
   <div class="actions">
   ${x.mode==='draft'?'<button type="button" class="text-button" data-exercise-action="retry" hidden>Retry save</button>':''}
   <button type="button" class="text-button" data-exercise-action="focus" aria-pressed="${x.focus}">${x.focus?'Show navigation':'Focus mode'}</button>
   <button type="button" class="text-button" data-exercise-action="exit">${x.mode==='draft'?'Save & exit':'Exit session'}</button>
   </div></div>${sub?`<p class="hint">${escapeHtml(sub)}</p>`:''}`;
}
function reviewMarkup(x){const t=x.id==='dbt'?{...tools.dbt,steps:tools.dbt.steps.slice(0,6)}:tools[x.id],a=x.data.answers;return exerciseTop(x,'Review your reflection')+`<section class="card form-card exercise-card"><h2 tabindex="-1">Review your responses</h2><p>Review or change anything before finishing. Saving is always optional.</p>${t.steps.map((st,i)=>{const fields=[...(i===0||x.id==='cbt'&&i===1?((x.id==='cbt'&&i===0)?[]:[['before','Intensity before']]):[]),...st.fields,...(i===t.steps.length-1?[['after','Intensity after']]:[])];return `<div class="review-step"><div class="card-head"><h3>${i+1}. ${escapeHtml(st.name)}</h3><button class="text-button" type="button" data-exercise-action="edit" data-step="${i}" aria-label="Edit ${escapeHtml(st.name)}">Edit</button></div>${fields.filter(([k])=>dbtNotBlank(a[k])).map(([k,q])=>`<p class="entry-notes"><strong>${escapeHtml(q)}</strong><br>${escapeHtml(a[k])}</p>`).join('')}</div>`;}).join('')}<div class="actions">${hasAnswers(a)?'<button class="button" type="button" data-exercise-action="save">Save reflection</button>':''}<button class="button secondary" type="button" data-exercise-action="finish">Finish without saving</button></div></section>`;}
function exerciseMarkup(x){if(dbtNew(x))return dbtExerciseMarkup(x);if(x.data.review)return reviewMarkup(x);const t=x.id==='dbt'?{...tools.dbt,steps:tools.dbt.steps.slice(0,6)}:tools[x.id],d=x.data,i=d.step,st=t.steps[i],a=d.answers;return exerciseTop(x,`Step ${i+1} of ${t.steps.length} · ${st.name}`)+`<section class="card form-card exercise-card"><progress aria-label="Exercise progress" max="${t.steps.length}" value="${i+1}"></progress><h2 tabindex="-1">${escapeHtml(st.name)}</h2><p>${escapeHtml(st.desc||'')}</p>${st.example?`<details class="dbt-details"><summary>See an example</summary><p>${escapeHtml(st.example)}</p></details>`:''}<form id="tool-form">${(x.id==='cbt'?i===1:i===0)?rating('before',x.id==='urge'?'Urge intensity before':x.id==='dbt'?'Emotion intensity before':'Emotional intensity before',a.before):''}${st.fields.map(([k,q])=>fieldMarkup(x.id,k,q,a[k])).join('')}${x.id==='urge'&&i===2?needsMarkup()+timerMarkup(d.timer):''}${x.id==='dbt'&&i===4?dbtMarkup(a):''}${i===t.steps.length-1?rating('after','Intensity now',a.after):''}<div class="actions exercise-actions">${i?'<button class="button secondary" value="back">Back</button>':''}<button class="button" value="${i===t.steps.length-1||x.returnReview?'review':'next'}">${i===t.steps.length-1||x.returnReview?'Review reflection':'Continue'}</button></div></form></section>`;}
function completionMarkup(){const c=completion;return intro(c.saved?'Reflection saved':'Exercise complete',tools[c.id].title)+`<section class="card form-card"><p>${c.saved?'You can find this reflection in History.':'This exercise was not saved. Other existing drafts and saved reflections remain unchanged.'}</p>${c.before!==''&&c.after!==''?`<div class="metrics"><div><strong>${escapeHtml(c.before)}/10</strong>Before</div><div><strong>${escapeHtml(c.after)}/10</strong>After</div></div><p class="hint">A change in intensity is not a measure of success or failure.</p>`:''}<div class="actions"><button class="button" data-exercise-action="done">Back to Respond</button>${c.saved?'<a class="button secondary" href="#respond/history">View reflection history</a>':''}</div></section>`;}
function startButtons(id){
  const draft=state.drafts[id],legacy=id==='dbt'&&draft?.step<DBT.NOTICE;
  return `${legacy?'<p class="notice">Your earlier emotion regulation draft opens in its original six steps. You can use the new guide in a separate session.</p>':''}
  <div class="mode-list">
    <button type="button" class="dbt-path" data-tool-action="start" data-id="${id}"><span><strong>${draft?'Resume draft':'Start with a draft'}</strong><small>Autosaves to your encrypted vault on this device.</small></span>${icon('arrow')}</button>
    <button type="button" class="dbt-path" data-tool-action="session" data-id="${id}"><span><strong>Session only</strong><small>Lost on exit, reload or lock unless you save a reflection.${draft?' Your draft stays separate.':''}</small></span>${icon('arrow')}</button>
  </div>
  ${draft?`<details class="draft-settings"><summary>Manage draft</summary><button class="text-button danger" data-tool-action="discard-draft" data-id="${id}">Delete draft</button></details>`:''}`;
}
function respond(){
  if(location.hash==='#respond/history')return historyPage(true);
  if(exercise)return exerciseMarkup(exercise);
  if(completion)return completionMarkup();
  const selected=location.hash.split('/')[1];
  if(Object.hasOwn(tools,selected)){
    const t=tools[selected],dbt=selected==='dbt';
    return `<div class="section-nav"><a class="text-button" href="#respond">← All exercises</a></div>`+
      intro(t.title,dbt?'Find a skill for this moment or work through a situation.':t.desc)+
      `<section class="card form-card tool-start">
      ${dbt?`<button class="dbt-path calm-now" type="button" data-tool-action="calm" data-id="dbt"><span><strong>I’m overwhelmed</strong><small>Start with a pause · Session only</small></span>${icon('waves')}</button>
      <h2>Start the guide</h2>`:`<h2>Choose how to start</h2><p class="hint">${t.steps.length} steps · All responses are optional.</p>`}
      ${startButtons(selected)}
      </section>`;
  }
  return intro('Respond','Choose an exercise. You can leave any prompt blank.')+`<div class="stack">
    <section class="card"><div class="destination-list">${toolLinks()}</div></section>
    <div class="quiet-row"><a href="#behaviour" class="text-button">Log a behaviour</a><a href="#respond/history" class="text-button">Reflections and logs ${icon('arrow')}</a></div>
  </div>`;
}

async function toolSubmit(form,button){
  const x=exercise;
  if(!x||exerciseTransition||autoLocking)return;
  captureExercise(form);
  const a=button?.value||'next';

  exerciseTransition=true;
  try{
    if(dbtNew(x))dbtNavigate(x,a);
    else if(a==='review'){x.data.review=true;x.returnReview=false;}
    else{x.data.step=Math.max(0,Math.min((x.id==='dbt'?6:tools[x.id].steps.length)-1,x.data.step+(a==='back'?-1:1)));delete x.data.review;}
    dirtyExercise();await flushExercise();if(exercise!==x||!unlocked)return;
    render(true);
  }finally{exerciseTransition=false;}
}
async function exerciseAction(b){const a=b.dataset.exerciseAction;if(a==='done'){completion=null;window.history.replaceState(null,'','#respond');render(true);return;}const x=exercise;if(!x||exerciseTransition||autoLocking)return;captureExercise(document.getElementById('tool-form'));if(a==='exit'){if(await leaveExercise()){window.history.replaceState(null,'','#respond/'+x.id);render(true);}return;}exerciseTransition=true;try{if(a==='retry'){await flushExercise();return;}if(a==='focus'){x.focus=!x.focus;document.body.classList.toggle('exercise-focus',x.focus);b.textContent=x.focus?'Show navigation':'Focus mode';b.setAttribute('aria-pressed',String(x.focus));return;}if(dbtNew(x)&&(a==='edit'||a==='dbt-return')){
  if(a==='edit')x.data.editStep=Number(b.dataset.step);
  delete x.data.review;dirtyExercise();await flushExercise();if(exercise===x&&unlocked)render(true);return;
}if(a==='edit'){x.data.step=Number(b.dataset.step);delete x.data.review;x.returnReview=true;dirtyExercise();await flushExercise();if(exercise===x&&unlocked)render(true);return;}if(a.startsWith('timer-')){const t=x.data.timer;if(a==='timer-start'){const n=Number(b.dataset.minutes);if(![5,10,15].includes(n))return;x.data.timer={minutes:n,remaining:n*60000,endAt:Date.now()+n*60000};}else if(a==='timer-pause'&&t){t.remaining=timerRemaining(t);t.endAt=null;}else if(a==='timer-resume'&&t){t.endAt=Date.now()+timerRemaining(t);}else if(a==='timer-reset')delete x.data.timer;else return;dirtyExercise();render(false);document.querySelector('.timer-actions button')?.focus({preventScroll:true});await flushExercise();return;}if(a!=='save'&&a!=='finish')return;if(a==='save'&&!hasAnswers(x.data.answers)){announce('No responses entered. You can finish without saving or edit your reflection.');return;}if(a==='finish'&&(x.mode==='draft'||hasAnswers(x.data.answers))&&!confirm(x.mode==='draft'?'Finish without saving and delete this exercise draft?':'Discard this session without saving a reflection?'))return;if(saveFlight)await saveFlight;if(exercise!==x||!unlocked)return;clearTimeout(saveDelay);const next=structuredClone(state);if(a==='save')next.reflections[crypto.randomUUID()]={tool:x.id,createdAt:new Date().toISOString(),answers:structuredClone(x.data.answers),...(dbtNew(x)?{flow:2}:{})};if(x.mode==='draft')delete next.drafts[x.id];if(a==='save'||(x.mode==='draft'&&state.drafts[x.id])){if(!await commit(next))return;}if(exercise!==x||!unlocked)return;completion={id:x.id,saved:a==='save',before:String(x.data.answers.before??''),after:String(x.data.answers.after??'')};clearExercise();render(true);}finally{exerciseTransition=false;}}

function reflectionEntry(id,r){return `<details class="reflection-entry"><summary>${escapeHtml(tools[r.tool]?.title||'Reflection')} · ${escapeHtml(new Date(r.createdAt).toLocaleString())}</summary>${r.modifiedAt?`<p class="hint">Edited ${escapeHtml(new Date(r.modifiedAt).toLocaleString())}</p>`:''}${Object.entries(r.answers||{}).filter(([,v])=>v!==''&&v!=null).map(([k,v])=>`<p class="entry-notes"><strong>${escapeHtml(answerLabel(r.tool,k))}</strong><br>${escapeHtml(v)}</p>`).join('')}<div class="actions"><a class="button secondary" href="#reflection-edit/${escapeHtml(id)}${location.hash==='#history'?'/all':''}">Edit</a><button class="button secondary" data-tool-action="copy" data-id="${escapeHtml(id)}">Copy</button><button class="text-button danger" data-tool-action="delete" data-id="${escapeHtml(id)}">Delete</button></div></details>`;}
function reflectionHistory(){const pairs=Object.values(state.reflections).filter(r=>r.tool==='urge'&&r.answers?.before!=null&&r.answers?.after!=null&&r.answers.before!==''&&r.answers.after!=='');const avg=k=>pairs.length?(pairs.reduce((n,r)=>n+Number(r.answers[k]),0)/pairs.length).toFixed(1):'—';return (pairs.length?`<details class="card reflection-paired"><summary>Urge intensity · ${pairs.length} paired ratings</summary><p class="hint">All saved urge reflections with both ratings (${pairs.length}): ${avg('before')} before · ${avg('after')} after. Changes do not measure success or failure.</p></details>`:'')+historyControls(true);}
function historyReturn(){return location.hash.split('/')[2]==='all'?'#history':'#respond/history';}
function reflectionEdit(){const id=location.hash.split('/')[1],r=state.reflections[id];if(!Object.hasOwn(state.reflections,id)||!r)return intro('Edit reflection','Reflection not found.')+'<a href="#respond/history">Return to history</a>';const a=r.answers,t=r.tool==='dbt'?{...tools.dbt,steps:r.flow===2?tools.dbt.steps.slice(6).filter((st,i)=>i===0||st.fields.some(([k])=>Object.hasOwn(a,k))):tools.dbt.steps.slice(0,6)}:tools[r.tool];return intro('Edit reflection',t.title)+`<section class="card form-card"><p>Original date: ${escapeHtml(new Date(r.createdAt).toLocaleString())}. Changes do not affect any unfinished draft.</p><form id="reflection-edit-form" data-id="${escapeHtml(id)}">${rating('before','Intensity before',a.before)}${t.steps.map(st=>`<h3 class="section-heading">${escapeHtml(st.name)}</h3>${st.fields.map(([k,q])=>fieldMarkup(r.tool,k,q,a[k])).join('')}`).join('')}${rating('after','Intensity after',a.after)}<div class="actions"><button class="button">Save changes</button><a class="button secondary" href="${historyReturn()}">Cancel</a></div></form></section>`;}
async function saveReflectionEdit(form){const id=form.dataset.id,r=state.reflections[id];if(!r)return;const answers={...r.answers,...Object.fromEntries(new FormData(form))};if(!hasAnswers(answers))return announce('Enter a response before saving.');if(await persist('reflections',id,{...r,answers,modifiedAt:new Date().toISOString()})){form.dataset.edited='false';location.hash=historyReturn();announce('Reflection updated.');}}
async function copyReflection(id){const r=state.reflections[id];if(!r||!confirm('Copy this private reflection to your device clipboard? Other apps may be able to access it.'))return;const text=tools[r.tool].title+'\n'+new Date(r.createdAt).toLocaleString()+'\n\n'+reflectionText(r);try{await navigator.clipboard.writeText(text);announce('Reflection copied.');}catch{const t=document.createElement('textarea');t.value=text;t.readOnly=true;t.className='field';t.setAttribute('aria-label','Reflection text to copy manually');const entry=[...screen.querySelectorAll('[data-tool-action="copy"]')].find(b=>b.dataset.id===id)?.closest('details');if(entry){entry.append(t);t.focus();t.select();announce('Clipboard unavailable. Select and copy the displayed text manually.');}}}
function discussionPage(){const id=location.hash.split('/')[1],r=Object.hasOwn(state.topics,id)?state.topics[id]:null;const list=(closed)=>Object.entries(state.topics).filter(([,t])=>!!t.discussedAt===closed).sort((a,b)=>(b[1].discussedAt||b[1].createdAt).localeCompare(a[1].discussedAt||a[1].createdAt)).map(([k,t])=>`<article class="history-item"><p class="entry-notes">${escapeHtml(t.text)}</p><p class="hint">${closed?'Discussed '+displayDate(dateKey(new Date(t.discussedAt))):'Added '+displayDate(dateKey(new Date(t.createdAt)))}</p><div class="actions"><button class="button secondary" data-topic-action="toggle" data-id="${escapeHtml(k)}">${closed?'Mark outstanding':'Mark discussed'}</button><a class="text-button" href="#discussion/${escapeHtml(k)}">Edit</a><button class="text-button danger" data-topic-action="delete" data-id="${escapeHtml(k)}">Delete</button></div></article>`).join('');return intro('Discussion list','Keep track of topics you want to bring to your next appointment.')+`<div class="stack"><section class="card"><h2>${r?'Edit topic':'Add a topic'}</h2><form id="topic-form" data-id="${r?escapeHtml(id):''}"><label class="field">Topic<textarea name="text" maxlength="3000" required rows="3">${escapeHtml(r?.text||'')}</textarea></label><div class="actions"><button class="button">${r?'Save changes':'Add topic'}</button>${r?'<a class="button secondary" href="#discussion">Cancel</a>':''}</div></form></section><section class="card"><h2>Outstanding</h2>${list(false)||'<p>No outstanding topics.</p>'}</section><section class="card"><h2>Previously discussed</h2>${list(true)||'<p>No discussed topics.</p>'}</section><section class="card"><a class="button secondary" href="#summary">Build appointment summary</a></section></div>`;}
async function saveTopic(form){const text=form.elements.text.value.trim(),id=form.dataset.id||crypto.randomUUID(),r=state.topics[id];if(!text||text.length>3000)return announce('Enter a topic up to 3000 characters.');if(await persist('topics',id,{text,createdAt:r?.createdAt||new Date().toISOString(),discussedAt:r?.discussedAt||null})){form.dataset.edited='false';window.history.replaceState(null,'','#discussion');render();announce('Topic saved.');}}
async function topicAction(b){const id=b.dataset.id,r=state.topics[id];if(!r||busy)return;if(screen.querySelector('form[data-edited="true"]')&&!confirm('Discard unsaved topic changes?'))return;const a=b.dataset.topicAction;if(a==='delete'&&!confirm('Delete this discussion topic?'))return;if(await persist('topics',id,a==='delete'?null:{...r,discussedAt:r.discussedAt?null:new Date().toISOString()})){window.history.replaceState(null,'','#discussion');render();announce(a==='delete'?'Topic deleted.':'Topic updated.');}}

async function toolAction(b){const id=b.dataset.id,a=b.dataset.toolAction;if(exerciseTransition||busy)return;if(a==='copy')return copyReflection(id);if(a==='export-reflections'||a==='export-behaviour'){if(!confirm('CSV files are unencrypted. Continue?'))return;const rows=a==='export-reflections'?[['ID','Created at','Modified at','Tool','Field','Value'],...Object.entries(state.reflections).flatMap(([id,r])=>Object.entries(r.answers).map(([k,v])=>[id,r.createdAt,r.modifiedAt||'',r.tool,k,v]))]:[['Date','Count','Notes'],...Object.entries(state.behaviour).map(([d,r])=>[d,r.count,r.notes])];downloadFile(rows.map(r=>r.map(csvCell).join(',')).join('\r\n'),'text/csv','stillpoint-'+(a==='export-reflections'?'reflections':'behaviour')+'.csv');return;}if((a==='start'||a==='session'||(id==='dbt'&&a==='calm'))&&Object.hasOwn(tools,id)){if(screen.querySelector('form[data-edited="true"]')&&!confirm('Discard unsaved behaviour log changes?'))return;beginExercise(id,a==='start'?'draft':'session',a==='calm');}else if(a==='discard-draft'&&Object.hasOwn(tools,id)&&confirm('Delete this unfinished draft?')&&(!screen.querySelector('form[data-edited="true"]')||confirm('Discard unsaved behaviour log changes?'))){if(await persist('drafts',id,null))render();}else if(a==='delete'&&confirmOtherEdits()&&confirm('Delete this reflection?')){if(await persist('reflections',id,null))render();}else if(a==='delete-behaviour'&&confirmOtherEdits()&&confirm('Delete this log?')){if(await persist('behaviour',id,null))render();}else if(a==='export'&&confirm('CSV files are unencrypted. Continue?')){const rows=[['Date','Tool','Field','Value'],...Object.values(state.reflections).flatMap(r=>Object.entries(r.answers).map(([k,v])=>[r.createdAt,r.tool,k,v])),...Object.entries(state.behaviour).flatMap(([day,r])=>Object.entries(r).map(([k,v])=>[day,'behaviour',k,v]))];downloadFile(rows.map(r=>r.map(csvCell).join(',')).join('\r\n'),'text/csv','stillpoint-reflections.csv');}}
function loadBehaviour(form,day){const e=state.behaviour[day];form.elements.day.value=day;form.elements.count.value=e?.count??'';form.elements.notes.value=e?.notes??'';form.dataset.loadedDay=day;form.dataset.edited='false';form.querySelector('button[type=submit]').textContent=e?'Update daily log':'Save daily log';}
async function saveBehaviour(form){const d=new FormData(form),day=d.get('day');if(!validDay(day)||d.get('count')===''||!Number.isSafeInteger(Number(d.get('count')))||Number(d.get('count'))<0){announce('Choose a valid date and nonnegative whole number.');return;}if(state.behaviour[day]&&!confirm('Replace the existing log for this day?'))return;if(await persist('behaviour',day,{count:Number(d.get('count')),notes:d.get('notes')})){form.dataset.edited='false';window.history.replaceState(null,'','#behaviour/'+day);render();const updated=document.getElementById('behaviour-form');if(updated)loadBehaviour(updated,day);announce('Behaviour log saved.');}}

gate();


// v2.6: an app-shell update must not interrupt work or a cryptographic operation.
function stillpointCanReload(){return !busy&&!autoLocking&&!exerciseTransition&&!exercise&&!screen.querySelector('form[data-edited="true"]')&&!pendingEncrypted&&!pendingBackup;}
