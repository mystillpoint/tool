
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
const titles = {overview:'Home',monitor:'Monitor',reflect:'Reflect',checkin:'Daily check-in',questionnaires:'Questionnaires',trends:'Trends',history:'History',summary:'Appointment summary',backup:'Settings',respond:'Respond'};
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
const groups = ['daily','phq','gad','reflections','drafts','behaviour'];
const defaultPrivacy = () => ({idleMinutes:5,backgroundLock:false,backupDays:30,lastBackup:null});
const state = {daily:{}, phq:{}, gad:{}, reflections:{}, drafts:{}, behaviour:{}, privacy:defaultPrivacy()};
let idleTimer, lastActivity=0, hiddenAt=null, autoLocking=false, pendingEncrypted=null, backupMessage='';
let storageError = false;
let activeHash;
let renderedDay;
let period = 30;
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
function gate(message='') { unlocked=false; document.querySelector('.sidebar').hidden=true; document.querySelector('.topbar').hidden=true; const exists=!!localStorage.getItem(vaultKey); screen.innerHTML=intro('Stillpoint','Your private mental health companion.')+`<section class="card"><h2>${exists?'Unlock your vault':'Create your private vault'}</h2><p>${exists?'Enter your existing vault passphrase.':'Use a passphrase of at least 12 characters. It cannot be recovered. Existing Stillpoint entries will be encrypted on this device.'}</p>${message?`<p class="notice">${escapeHtml(message)}</p>`:''}<form id="vault-form">${passField('pass','Passphrase',!exists)}${exists?'':passField('confirm','Confirm passphrase',true)}<button class="button" type="submit">Continue</button><p id="vault-error" role="alert"></p></form></section>`; }
async function unlock(form) {
 if(busy)return; busy=true; const button=form.querySelector('button[type=submit]');button.disabled=true;button.textContent='Working…';
 try {const pass=form.elements.pass.value; const raw=localStorage.getItem(vaultKey); let loaded,k,sa,encoded=raw;
 if(raw){const record=envelope(JSON.parse(raw));sa=bytes(record.salt);k=await derive(pass,sa);loaded=verifiedBackup({format:'stillpoint-backup',version:1,entries:await unseal(record,k)});if(localStorage.getItem(vaultKey)!==raw)throw Error('Vault changed.');}
 else {if(pass.length<12||pass!==form.elements.confirm.value)throw Error('Passphrases must match and contain at least 12 characters.');sa=crypto.getRandomValues(new Uint8Array(16));k=await derive(pass,sa);const legacy=localStorage.getItem(key);const old=JSON.parse(legacy||'{}');loaded=verifiedBackup({format:'stillpoint-backup',version:1,entries:{daily:{},phq:{},gad:{},...old}});const record=await seal(loaded,k,sa);encoded=JSON.stringify(record);await unseal(JSON.parse(encoded),k);if(localStorage.getItem(vaultKey)!==null||localStorage.getItem(key)!==legacy)throw Error('Vault changed.');localStorage.setItem(vaultKey,encoded);if(localStorage.getItem(vaultKey)!==encoded)throw Error('Vault write failed.');try{localStorage.removeItem(key);}catch{announce('Vault created, but the old unencrypted copy could not be removed.');}}
 Object.assign(state,loaded);salt=sa;secret=k;vaultSnapshot=encoded;unlocked=true;document.querySelector('.sidebar').hidden=false;document.querySelector('.topbar').hidden=false;lastActivity=Date.now();hiddenAt=document.hidden?lastActivity:null;scheduleLock();render(true);
 }catch(e){form.querySelector('#vault-error').textContent=e.message.startsWith('Passphrases must')?e.message:'Unable to unlock or create vault. Check your passphrase and browser storage.';secret=null;salt=null;for(const group of groups)state[group]={};state.privacy=defaultPrivacy();}finally{busy=false;button.disabled=false;button.textContent='Continue';}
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
function questionnaireDue(group) {
  const last = sortDays(state[group])[0];
  return last ? dateAdd(last,14) : null;
}
function questionnaireStatus(group) {
  const due = questionnaireDue(group);
  if (!due) return 'Ready to start';
  if (due===dateKey()) return 'Due today';
  const label = displayDate(due,{month:'short',day:'numeric'});
  return due<dateKey() ? 'Due since '+label : 'Next suggested '+label;
}
const toolPresentation = {urge:{icon:'heart',label:'Urge response'},cbt:{icon:'brain',label:'Thought record'},dbt:{icon:'waves',label:'Emotion regulation'}};
function destination(href, pictogram, title, description, extra='') {
  return `<a class="destination" href="${href}"><span class="tile-icon">${icon(pictogram)}</span><span class="destination-copy"><strong>${title}</strong><small>${description}</small>${extra}</span>${icon('arrow')}</a>`;
}
function questionnaireLinks() {
  return Object.entries(forms).map(([group,form])=>{
    const last=sortDays(state[group])[0], result=last&&state[group][last];
    return destination('#questionnaires/'+group,'list',form.name+' · '+form.type,questionnaireStatus(group),result?`<small>Latest score: ${total(result.answers)} / ${form.prompts.length*3}</small>`:'');
  }).join('');
}
function toolLinks() {
  return Object.entries(tools).map(([id,t])=>destination('#respond/'+id,toolPresentation[id].icon,toolPresentation[id].label,t.desc,state.drafts[id]?'<small class="draft-label">Unfinished draft · Resume</small>':'')).join('');
}
function overview() {
  const saved=state.daily[dateKey()], latest=sortDays(state.daily)[0];
  const due=Object.keys(forms).some(group=>questionnaireDue(group)&&questionnaireDue(group)<=dateKey());
  const days=Object.keys(state.daily).filter(day=>day>=dateAdd(dateKey(),-6)&&day<=dateKey());
  const snapshot=metrics.slice(0,3).map(m=>{const values=days.map(d=>state.daily[d][m.key]).filter(v=>typeof v==='number'&&Number.isFinite(v));return `<div><strong>${values.length?(values.reduce((a,b)=>a+b,0)/values.length).toFixed(1):'—'}</strong>${m.label}<br><small>${values.length} of 7 days</small></div>`;}).join('');
  return intro('Your overview','A space to monitor, respond and reflect.')+`<div class="home-stack">
    <section class="hero"><div><div class="kicker">${icon('moon')} Daily check-in</div><h2>${saved?'Today’s check-in is saved':'How are you feeling today?'}</h2><p>${saved?'You can revisit or update your entry at any time.':'Take a moment to record how you’re doing.'}</p><a class="button" href="#checkin">${saved?'Edit today’s check-in':'Check in'} ${icon('arrow')}</a></div></section>
    <section class="card"><div class="card-head"><div><h2>Take a moment for yourself</h2><p>Explore an urge, thought or emotion.</p></div></div><div class="destination-list tool-links">${toolLinks()}</div></section>
    <section class="card ${due?'home-due':''}"><div class="card-head"><div><h2>${due?'Questionnaire reminder':'Questionnaires'}</h2><p>Suggested every two weeks.</p></div><a class="text-button" href="#questionnaires">View all</a></div><div class="destination-list">${questionnaireLinks()}</div></section>
    <section class="card"><div class="card-head"><div><h2>Recent wellbeing</h2><p>Average ratings over the last 7 calendar days.</p></div><a class="text-button" href="#trends">View trends ${icon('arrow')}</a></div>${days.length?`<div class="metrics">${snapshot}</div>`:'<p class="empty-state">Your weekly snapshot will appear after your first check-in.</p>'}<p class="hint snapshot-note">${latest?'Last check-in · '+displayDate(latest):'No check-ins yet.'}</p></section>
    ${backupDue()?`<section class="card backup-reminder"><h2>Backup reminder</h2><p>Keep an encrypted copy of your history somewhere safe.</p><a class="button secondary" href="#settings">Manage backup ${icon('arrow')}</a></section>`:''}
  </div>`;
}
function monitor() {
  return intro('Monitor','Check in with yourself and track your mental health over time.')+`<div class="stack"><section class="card"><h2>Daily check-in</h2><p>${state.daily[dateKey()]?'Today’s entry is saved. You can update it if needed.':'Record your symptoms, sleep and everyday functioning.'}</p><a class="button" href="#checkin">${state.daily[dateKey()]?'Edit today’s check-in':'Start check-in'} ${icon('arrow')}</a></section><section class="card"><h2>Questionnaires</h2><p>PHQ-9 and GAD-7 are suggested every two weeks.</p><div class="destination-list">${questionnaireLinks()}</div><div class="actions"><a class="button secondary" href="#questionnaires">All questionnaires</a></div></section></div>`;
}
function reflect() {
  return intro('Reflect','Revisit your experiences and prepare for conversations with your care team.')+`<section class="card"><div class="destination-list">${destination('#trends','chart','Trends','Explore symptom and questionnaire patterns.')}${destination('#history','clock','History','Review saved check-ins and questionnaire results.')}${destination('#respond/history','book','Reflection history','Review saved exercises and behaviour logs.')}${destination('#summary','list','Appointment summary','Prepare a report for your care team.')}</div></section>`;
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
    <div class="grid questionnaire-charts">${assessments.join('')}</div>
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
function historyPage() {
  const checkins = sortDays(state.daily);
  const assessments = Object.keys(forms).flatMap(group=>sortDays(state[group]).map(day=>({group,day}))).sort((a,b)=>b.day.localeCompare(a.day));
  return intro('History','Review and edit your entries, or download a copy to share with your care team.') + `
  <div class="stack"><section class="card"><div class="card-head"><h2>Daily entries</h2>${checkins.length?'<button class="text-button" data-export="daily">Download CSV</button>':''}</div>
  ${checkins.length ? checkins.map(day=>historyRow('daily',day)).join('') : '<p>No daily check-ins yet.</p>'}</section>
  <section class="card"><div class="card-head"><h2>Questionnaire scores</h2>${assessments.length?'<button class="text-button" data-export="scores">Download CSV</button>':''}</div>
  ${assessments.length?assessments.map(({group,day})=>historyRow(group,day)).join(''):'<p>No questionnaire scores yet.</p>'}</section><section class="card"><h2>Therapeutic reflections</h2><p>Review saved exercises and daily behaviour logs.</p><a class="button secondary" href="#respond/history">View reflection history ${icon('arrow')}</a></section></div>`;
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
const selectedReportNotes = new Set();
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
function reportNotes(days) {
  return [...Object.entries(state.reflections).filter(([,r])=>reflectionDay(r)>=reportRange.start&&reflectionDay(r)<=reportRange.end).map(([id,r])=>({id:'reflection/'+id,day:reflectionDay(r),label:tools[r.tool]?.title||'Reflection',text:Object.entries(r.answers).filter(([,v])=>v!==''&&v!=null).map(([k,v])=>`${answerLabel(r.tool,k)}: ${v}`).join('\n')})).filter(note=>note.text),...days.flatMap(day => ['notes','motivation'].flatMap(field => {
    const text = state.daily[day][field];
    return text ? [{id:`${day}/${field}`, day, label:field==='notes'?'Daily note':'Motivation', text}] : [];
  }))];
}
function reportContent() {
  const {start,end} = reportRange;
  const days = reportRows(start,end);
  const scores = questionnaireRows(start,end);
  const notes = reportNotes(days).filter(note => selectedReportNotes.has(note.id));
  const averages = reportAverages(days);
  const weekGroups = new Map();
  for (const day of [...days].reverse()) {
    const daysFromStart = (Date.parse(day)-Date.parse(start))/86400000;
    const week = dateAdd(start,Math.floor(daysFromStart/7)*7);
    if (!weekGroups.has(week)) weekGroups.set(week,[]);
    weekGroups.get(week).push(day);
  }
  return `<article class="card report-preview" aria-labelledby="report-title"><h2 id="report-title">Stillpoint appointment summary</h2>
    <p>${displayDate(start)} – ${displayDate(end)}</p>
    <section><h3>Daily check-ins</h3>
    <p>${days.length} ${days.length===1?'day':'days'} logged. Averages use available ratings.</p>
    ${days.length?`<div class="metrics">${metrics.map((metric,index)=>`<div><strong>${averages[index]}</strong>${metric.label}</div>`).join('')}</div>
      <div class="report-table"><table><caption>Weekly averages</caption><thead><tr><th scope="col">Dates</th><th scope="col">Days logged</th>
      ${metrics.map(metric=>`<th scope="col">${metric.label}</th>`).join('')}</tr></thead><tbody>
      ${Array.from(weekGroups,([week,logged])=>`<tr><th scope="row">${displayDate(week,{month:'short',day:'numeric'})} – ${displayDate([dateAdd(week,6),end].sort()[0],{month:'short',day:'numeric'})}</th>
        <td>${logged.length}</td>${reportAverages(logged).map(value=>`<td>${value}</td>`).join('')}</tr>`).join('')}
      </tbody></table></div>`:'<p>No daily check-ins in this range.</p>'}</section>
    <section><h3>Questionnaire scores</h3>
    ${scores.length?`<div class="report-table"><table><thead><tr><th scope="col">Date</th><th scope="col">Questionnaire</th><th scope="col">Score</th><th scope="col">Functioning difficulty</th></tr></thead>
    <tbody>${scores.map(({group,day})=>{
      const entry = state[group][day];
      return `<tr><th scope="row">${displayDate(day)}</th><td>${forms[group].name}</td><td>${total(entry.answers)} / ${forms[group].prompts.length*3}</td><td>${difficulty[entry.difficulty] || '—'}</td></tr>`;
    }).join('')}</tbody></table></div>`:'<p>No questionnaire scores in this range.</p>'}</section>
    ${notes.length?`<section><h3>Selected notes</h3>${notes.map(note=>`<div class="report-note"><strong>${displayDate(note.day)} · ${note.label}</strong>
    <p class="entry-notes">${escapeHtml(note.text)}</p></div>`).join('')}</section>`:''}</article>`;
}
function summary() {
  const {start,end} = reportRange;
  const notes = reportNotes(reportRows(start,end));
  return intro('Appointment summary','Choose a date range and the notes you want to share.')+`
  <div class="stack">
    <section class="card summary-controls">
      <form id="summary-range">
        <div class="summary-dates">
          <label class="field"><span>From</span><input type="date" name="start" min="1900-01-01" max="${dateKey()}" value="${start}" required></label>
          <label class="field"><span>Through</span><input type="date" name="end" min="1900-01-01" max="${dateKey()}" value="${end}" required></label>
          <button class="button secondary">Apply dates</button>
        </div>
        <p class="notice support" id="summary-error" role="status"></p>
      </form>
      <details class="report-notes" ${notes.some(note=>selectedReportNotes.has(note.id))?'open':''}>
        <summary>Choose notes, motivation examples and reflections</summary>
        ${notes.length ? `<div class="note-selection">${notes.map(note=>`<label><input type="checkbox" value="${escapeHtml(note.id)}" data-report-note ${selectedReportNotes.has(note.id)?'checked':''}>
          <span><strong>${displayDate(note.day)} · ${note.label}</strong><span class="entry-notes">${escapeHtml(note.text)}</span></span></label>`).join('')}</div>` : '<p class="hint">No notes or reflections in this date range.</p>'}
      </details>
      <div class="actions"><button class="button" id="print-report" type="button">Print / Save as PDF</button></div>
    </section>
    <div id="summary-preview">${reportContent()}</div>
  </div>`;
}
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
  selectedReportNotes.clear();
  render(false,'print-report');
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
function backupPage() {
  const counts = pendingBackup && backupCounts(pendingBackup,state), p=state.privacy;
  const opts=(values,selected)=>values.map(([v,label])=>`<option value="${v}" ${v===selected?'selected':''}>${label}</option>`).join('');
  return intro('Settings','Manage your privacy, backups and data.')+`
  <div class="stack">
    <section class="card"><h2>Privacy preferences</h2><form id="privacy-form">
    <label class="field">Lock after inactivity<select name="idleMinutes">${opts([[0,'Never automatically'],[1,'1 minute'],[5,'5 minutes'],[10,'10 minutes'],[15,'15 minutes'],[30,'30 minutes']],p.idleMinutes)}</select></label>
    <label class="privacy-check"><input type="checkbox" name="backgroundLock" ${p.backgroundLock?'checked':''}> Lock when the app goes into the background</label>
    <p class="hint">Automatic locking clears the unlocked screen. Saved entries and drafts remain encrypted. Current exercise answers are saved if possible; unsubmitted daily check-ins, questionnaires and behaviour logs may be lost. Save your work before leaving.</p>
    <label class="field">Backup reminders<select name="backupDays">${opts([[0,'Off'],[7,'Every 7 days'],[14,'Every 14 days'],[30,'Every 30 days'],[60,'Every 60 days'],[90,'Every 90 days']],p.backupDays)}</select></label>
    <p class="hint">Reminders appear on Home only, not as phone notifications.</p><button type="submit" class="button">Save preferences</button></form></section>
    <section class="card"><h2>Change passphrase</h2><p>Re-encrypt your current vault with a new passphrase. Older backups still require their original passphrase. Make a backup first.</p>
    <form id="change-pass-form">${passField('current','Current passphrase')}${passField('newpass','New passphrase (12 characters minimum)',true)}${passField('confirmnew','Confirm new passphrase',true)}<button type="submit" class="button">Change passphrase</button><p id="change-pass-error" class="notice support" role="alert"></p></form></section>
    <section class="card"><h2>Download encrypted backup</h2><p>Includes all six record groups, drafts and privacy preferences. Keep the file outside your GitHub repository and remember the passphrase used when it was created.</p><p><strong>Last backup export:</strong> ${escapeHtml(backupDateLabel())}</p><p class="hint">This records when a download was initiated, not whether the file was saved successfully. Verify the downloaded file below.</p>
    <button type="button" class="button" id="download-backup" ${storageError?'disabled':''}>Download backup</button></section>
    <section class="card"><h2>Verify or restore backup</h2><p>Choose a backup to check its integrity and preview its records. Verification does not change your vault. Restoring adds missing records only; matching entries and current privacy settings are kept.</p>
    <label class="field"><span>Select a Stillpoint JSON backup</span><input type="file" id="backup-file" accept=".json,application/json"></label>
    ${pendingEncrypted?`<form id="backup-unlock-form">${passField('backupPass','Original backup passphrase')}<div class="actions"><button type="submit" class="button">Verify backup</button><button type="button" class="button secondary" id="cancel-restore">Cancel</button></div></form>`:''}
    <p class="notice support" id="backup-error" role="status">${escapeHtml(backupMessage)}</p>
    ${counts?`<div class="notice" id="restore-preview" tabindex="-1"><strong>Backup verified</strong><p>${counts.added} missing entries · ${counts.kept} matching entries will be kept.</p><div class="metrics">${groups.map(g=>`<div><strong>${Object.keys(pendingBackup[g]).length}</strong>${({daily:'Daily check-ins',phq:'PHQ-9',gad:'GAD-7',reflections:'Reflections',drafts:'Drafts',behaviour:'Behaviour logs'})[g]}</div>`).join('')}</div>
    <div class="actions"><button type="button" class="button" id="restore-backup" ${!counts.added||storageError?'disabled':''}>Restore missing entries</button><button type="button" class="button secondary" id="cancel-restore">Done / cancel</button></div></div>`:''}
    </section><section class="card"><h2>Export data</h2><p>CSV files are not encrypted. Only export information you want to share or analyze.</p><div class="actions"><button class="button secondary" data-export="daily">Daily check-ins CSV</button><button class="button secondary" data-export="scores">Questionnaire scores CSV</button><button class="button secondary" data-tool-action="export">Reflections and behaviour CSV</button></div></section><section class="card"><h2>About Stillpoint</h2><p>Version 2.2 · Interface and design</p><p>Stillpoint stores your encrypted data on this device. It is a self-help companion, not a replacement for professional care. Clearing site data removes your vault. Keep encrypted backups outside your GitHub repository.</p><p class="hint">To install on your device, open your browser menu and choose Install app or Add to Home screen if available.</p></section></div>`;
}
async function makeBackup() {
  if(!unlocked||busy||storageError)return announce('Please wait or unlock your vault before exporting.');
  busy=true;let exported=false;
  try {const snapshot=structuredClone(state), now=new Date().toISOString();snapshot.privacy.lastBackup=now;const contents={format:'stillpoint-backup',version:1,exportedAt:now,entries:snapshot};const record=await seal(contents);verifiedBackup(await unseal(record,secret));if(!unlocked||localStorage.getItem(vaultKey)!==vaultSnapshot)throw Error();downloadFile(JSON.stringify(record,null,2),'application/json','stillpoint-backup-'+dateKey()+'.json');exported=true;busy=false;if(await commit(snapshot)){render();announce('Encrypted backup download initiated. Keep the file somewhere safe.');}else announce('Backup download initiated, but its reminder date could not be saved.');}
  catch {announce(exported?'Backup download initiated, but its reminder date could not be saved.':'Backup could not be created. Your saved data has not changed.');}finally{busy=false;}
}
async function savePrivacy(form){const next=structuredClone(state);const idleMinutes=Number(form.elements.idleMinutes.value),backupDays=Number(form.elements.backupDays.value);if(![0,1,5,10,15,30].includes(idleMinutes)||![0,7,14,30,60,90].includes(backupDays))return;Object.assign(next.privacy,{idleMinutes,backupDays,backgroundLock:form.elements.backgroundLock.checked});if(await commit(next)){lastActivity=Date.now();scheduleLock();render();announce('Privacy preferences saved.');}}
async function changePassphrase(form){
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
      if(k==='before'||k==='after') {assert(v==='' || v==null || (typeof v==='string'||typeof v==='number') && /^([0-9]|10)$/.test(String(v)));out[k]=v==null?'':String(v);}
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
        entries[group][id]={tool:r.tool,createdAt:new Date(r.createdAt).toISOString(),answers:answersFor(r.tool,r.answers)};
      } else if(group==='drafts') {
        assert(Object.hasOwn(tools,id) && Number.isInteger(r.step) && r.step>=0 && r.step<tools[id].steps.length);
        entries[group][id]={step:r.step,answers:answersFor(id,r.answers)};
      } else {
        assert(validDate(id) && Number.isSafeInteger(r.count) && r.count>=0 && (r.notes==null||typeof r.notes==='string'));
        entries[group][id]={count:r.count,notes:r.notes??''};
      }
    }
  }
  entries.privacy=defaultPrivacy();
  const pref=backup.entries.privacy;
  if(object(pref)){if([0,1,5,10,15,30].includes(pref.idleMinutes))entries.privacy.idleMinutes=pref.idleMinutes;if(typeof pref.backgroundLock==='boolean')entries.privacy.backgroundLock=pref.backgroundLock;if([0,7,14,30,60,90].includes(pref.backupDays))entries.privacy.backupDays=pref.backupDays;if(typeof pref.lastBackup==='string'&&Number.isFinite(Date.parse(pref.lastBackup)))entries.privacy.lastBackup=pref.lastBackup;}
  return entries;
}
function backupActive(read){return unlocked&&read===backupRead&&route().page==='backup';}
function backupStatus(message){backupMessage=message;const node=document.querySelector('#backup-error');if(node)node.textContent=message;}
async function readBackup(file) {
 const read=++backupRead;pendingBackup=null;pendingEncrypted=null;backupMessage='';render();if(!file)return;backupStatus('Reading backup…');
 try{const raw=JSON.parse(await file.text());if(!backupActive(read))return;if(raw?.format==='stillpoint-encrypted'){pendingEncrypted=envelope(raw);backupMessage='Enter the passphrase used when this backup was created.';render(false,'pass-backupPass');}else{pendingBackup=verifiedBackup(raw);backupMessage='Legacy unencrypted backup. Handle the file privately.';render(false,'restore-preview');}}
 catch(e){if(backupActive(read))backupStatus(e.message.startsWith('Malformed')||e.message.startsWith('Unsupported')?e.message:'Invalid or unsupported Stillpoint JSON backup. Choose a file exported from Stillpoint.');}
}
async function verifyEncryptedBackup(form){if(!pendingEncrypted||busy)return;const read=backupRead,record=pendingEncrypted,button=form.querySelector('button[type=submit]');button.disabled=true;backupStatus('Verifying backup…');try{let raw;try{raw=await unseal(record,await derive(form.elements.backupPass.value,bytes(record.salt)));}catch{if(backupActive(read))backupStatus('Unable to decrypt. The passphrase may be incorrect or the file may be damaged.');return;}if(!backupActive(read))return;try{pendingBackup=verifiedBackup(raw);}catch{backupStatus('Decryption succeeded, but the backup contents are invalid or unsupported.');return;}pendingEncrypted=null;backupMessage='';render(false,'restore-preview');}finally{button.disabled=false;}}
async function restoreBackup() {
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
  const group = Object.hasOwn(forms,detail) && page==='questionnaires' ? detail : null;
  const value = group ? assessmentDate : detail;
  return {page,group,day:validDay(value)?value:dateKey()};
}
function sectionNav(section,page) {
  if(section==='monitor'&&page!=='monitor')return `<div class="section-nav" aria-label="Monitor pages"><a href="#monitor" class="text-button">← Monitor</a><a href="#checkin" ${page==='checkin'?'aria-current="page"':''}>Daily check-in</a><a href="#questionnaires" ${page==='questionnaires'?'aria-current="page"':''}>Questionnaires</a></div>`;
  if(section==='reflect'&&page!=='reflect')return `<div class="section-nav" aria-label="Reflect pages"><a href="#reflect" class="text-button">← Reflect</a>${[['trends','Trends'],['history','History'],['respond/history','Reflections'],['summary','Summary']].map(([href,label])=>`<a href="#${href}" ${location.hash==='#'+href?'aria-current="page"':''}>${label}</a>`).join('')}</div>`;
  return '';
}
function render(navigate = false, focusId = '') {
  if(!unlocked)return;
  const {page,group,day} = route();
  document.querySelector('#today').innerHTML = icon('calendar')+displayDate(dateKey(),{weekday:'long',month:'long',day:'numeric'});
  document.querySelector('#crumb').textContent = titles[page];
  const section = page==='checkin'||page==='questionnaires'||page==='monitor'?'monitor':page==='reflect'||page==='trends'||page==='history'||page==='summary'||(page==='respond'&&location.hash==='#respond/history')?'reflect':page==='backup'?'settings':page;
  for (const link of document.querySelectorAll('#primary-nav a')) {
    if (link.hash==='#'+section) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  }
  const pages = {overview,monitor,reflect,checkin:()=>daily(day),questionnaires:()=>group?assessment(group,day):questionnaires(),trends,history:historyPage,summary,backup:backupPage,respond};
  screen.innerHTML = (storageError?'<p class="notice support" role="alert">Saved entries could not be read. Check that this browser allows site storage, then reload.</p>':'') + sectionNav(section,page) + pages[page]();
  updateAssessment();
  if (navigate) {
    window.scrollTo(0,0);
    screen.querySelector('h1')?.focus({preventScroll:true});
  }
  if (focusId) document.getElementById(focusId)?.focus();
  activeHash = location.hash;
  renderedDay = dateKey();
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
  if (input.id==='backup-file') {
    readBackup(input.files[0]);
  } else if (input.hasAttribute('data-report-note')) {
    if (input.checked) selectedReportNotes.add(input.value);
    else selectedReportNotes.delete(input.value);
    document.querySelector('#summary-preview').innerHTML = reportContent();
  } else if (input.name==='date' && input.checkValidity()) {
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
  if(['tool-form','behaviour-form'].includes(event.target.form?.id))event.target.form.dataset.edited='true';
  if(event.target.form?.id==='privacy-form')event.target.form.dataset.edited='true';
  if (event.target.form?.dataset.group && event.target.name!=='date') event.target.form.dataset.edited = 'true';
});
document.querySelector('nav a[href="#respond"]').addEventListener('click',event=>{if(location.hash==='#respond'&&toolId){event.preventDefault();if(busy)return;if(screen.querySelector('form[data-edited="true"]')&&!confirm('Leave this exercise and discard unsaved changes?'))return;toolId=null;render(true);}});
screen.addEventListener('click', async event => {
  const button = event.target.closest('button');
  if (!button) return;
  if(button.dataset.showPass){const input=document.getElementById(button.dataset.showPass);if(input){const visible=input.type==='password';input.type=visible?'text':'password';button.textContent=visible?'Hide':'Show';button.setAttribute('aria-pressed',String(visible));}return;}
  if(button.dataset.toolAction)return toolAction(button);
  if (button.id==='print-report') {if(confirm('Printed or PDF summaries are unencrypted. Continue?'))openPrint();return;}
  if (button.id==='download-backup') return makeBackup();
  if (button.id==='restore-backup') return restoreBackup();
  if (button.id==='cancel-restore') {
    backupRead++;
    pendingBackup = null; pendingEncrypted=null; backupMessage='';
    render(false,'backup-file');
    return;
  }
  const {clear,export:exportType,delete:remove} = button.dataset;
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
    render();
    screen.querySelector('h1')?.focus();
    announce('Entry deleted.');
  }
});
screen.addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.target;
  if(form.id==='vault-form')return unlock(form);
  if(form.id==='privacy-form')return savePrivacy(form);
  if(form.id==='change-pass-form')return changePassphrase(form);
  if(form.id==='backup-unlock-form')return verifyEncryptedBackup(form);
  if(form.id==='tool-form')return toolSubmit(form,event.submitter);
  if(form.id==='behaviour-form')return saveBehaviour(form);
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
  if (!await persist(group,day,group==='daily'?dailyEntry():assessmentEntry())) return;
  form.dataset.edited = 'false';
  const message = group==='daily'?'Check-in saved.':`${forms[group].name} saved. Score ${total(state[group][day].answers)} / ${forms[group].prompts.length*3}.`;
  location.hash = group==='daily'?'overview':'questionnaires';
  announce(message);
});
window.addEventListener('hashchange', () => {
  if (!unlocked || location.hash === activeHash) return;
  if (busy) { window.history.replaceState(null,'',activeHash || '#overview'); announce('A save is in progress. Please try again.'); return; }
  const form = screen.querySelector('form[data-edited="true"]');
  if (form && !confirm('Leave this page and discard unsaved changes?')) {
    window.history.replaceState(null,'',activeHash || '#overview');
    return;
  }
  toolId=null;
  if (route().page!=='backup') {
    pendingBackup = null; pendingEncrypted=null; backupMessage='';
    backupRead++;
  }
  render(true);
});
window.addEventListener('storage', event => {
  if(event.key===vaultKey && unlocked){lockVault(true);}
});
function lockVault(external=false,automatic=false,message='') {
  if(!unlocked)return;
  if(!external && busy){announce('A save is in progress. Please try again.');return;}
  if(!external && !automatic && screen.querySelector('form[data-edited="true"]') && !confirm('Lock and discard unsaved changes?'))return;
  clearTimeout(idleTimer);unlocked=false;secret=null;salt=null;vaultSnapshot=null;toolId=null;pendingBackup=null;pendingEncrypted=null;backupMessage='';backupRead++;selectedReportNotes.clear();reportRange={start:dateAdd(dateKey(),-29),end:dateKey()};
  for(const group of groups)state[group]={};state.privacy=defaultPrivacy();
  clearTimeout(announcementTimeout);document.querySelector('#announcement').textContent='';
  gate(external?'Vault changed in another tab. Unlock again to see the latest data.':message);screen.querySelector('input[name=pass]')?.focus();
}
function scheduleLock(){clearTimeout(idleTimer);if(!unlocked||!state.privacy.idleMinutes)return;const remaining=state.privacy.idleMinutes*60000-(Date.now()-lastActivity);idleTimer=setTimeout(checkAutoLock,Math.max(0,remaining));}
async function checkAutoLock(){if(!unlocked||autoLocking)return;const p=state.privacy,background=p.backgroundLock&&hiddenAt!==null,expired=p.idleMinutes>0&&Date.now()-lastActivity>=p.idleMinutes*60000;if(!background&&!expired){scheduleLock();return;}if(busy){clearTimeout(idleTimer);idleTimer=setTimeout(checkAutoLock,250);return;}autoLocking=true;let message='Vault locked automatically.';try{const form=screen.querySelector('form[data-edited="true"]');if(form?.id==='tool-form'&&toolId&&state.drafts[toolId]){const d=structuredClone(state.drafts[toolId]);Object.assign(d.answers,Object.fromEntries(new FormData(form)));message=await persist('drafts',toolId,d)?'Vault locked automatically. Your current exercise draft was saved.':'Vault locked automatically. Latest exercise edits could not be saved; previous draft is retained.';}else if(form)message='Vault locked automatically. Unsubmitted changes were discarded; saved entries are unchanged.';if(unlocked)lockVault(false,true,message);}finally{autoLocking=false;}}
function activity(){if(!unlocked||document.hidden)return;const p=state.privacy;if((p.backgroundLock&&hiddenAt!==null)||(p.idleMinutes&&Date.now()-lastActivity>=p.idleMinutes*60000)){checkAutoLock();return;}lastActivity=Date.now();scheduleLock();}
for(const name of ['pointerdown','keydown','input','wheel','touchstart'])document.addEventListener(name,activity,{passive:true});
document.getElementById('lock-app').addEventListener('click',()=>lockVault());
window.addEventListener('beforeunload',event=>{if(unlocked && (busy || screen.querySelector('form[data-edited="true"]'))){event.preventDefault();event.returnValue='';}});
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
 dbt:{title:'DBT emotion regulation',desc:'Understand an emotion and choose an effective response.',steps:[['Identify','Name the emotion and notice where you feel it in your body.'],['Understand','What prompted it? Consider sleep, hunger, stress or exhaustion.'],['Check the facts','What are the observable facts? What assumptions are you making? Does the emotion and intensity fit the facts?'],['Action urges','What does the emotion prompt you to do? Would that be effective?'],['Choose a response','If the emotion fits the facts, consider problem-solving or acceptance. If it does not fit, or acting on it would be ineffective, consider a safe opposite action. Sadness: connect or engage; anxiety: approach a safe situation gradually; anger: disengage gently; shame: open up to someone safe. Do not approach genuine danger.'],['Reassess','What do you need moving forward? Regulation does not require the emotion to disappear.']].map(([name,q],i)=>({name,fields:[['q'+i,q]]}))}
};
let toolId=null;
const rating=(name,label,value)=>`<label class="field">${label}<select name="${name}"><option value="">Not rated</option>${Array.from({length:11},(_,i)=>`<option value="${i}" ${String(value)===String(i)?'selected':''}>${i}/10</option>`).join('')}</select></label>`;
function respond(){if(location.hash==='#respond/history')return intro('Reflection history','Review your saved exercises and optional behaviour logs.')+`<div class="stack">${reflectionHistory()}<div><a class="button secondary" href="#reflect">Back to Reflect</a></div></div>`;if(toolId && tools[toolId] && state.drafts[toolId]){const t=tools[toolId],d=state.drafts[toolId],i=d.step,st=t.steps[i];return intro(t.title,`Step ${i+1} of ${t.steps.length}`)+`<section class="card form-card"><progress aria-label="Exercise progress" max="${t.steps.length}" value="${i+1}"></progress><h2>${st.name}</h2><p>${st.desc||''}</p>${st.example?`<p class="notice">${escapeHtml(st.example)}</p>`:''}<form id="tool-form">${i===0?rating('before','Intensity before',d.answers.before):''}${st.fields.map(([k,q])=>`<label class="field">${q}<textarea name="${k}" rows="3">${escapeHtml(d.answers[k])}</textarea></label>`).join('')}${i===t.steps.length-1?rating('after','Intensity now',d.answers.after):''}<p class="hint">All responses are optional. Drafts save when you navigate using these buttons.</p><div class="actions">${i?'<button class="button secondary" value="back">Back</button>':''}<button class="button secondary" value="pause">Save draft & exit</button>${i===t.steps.length-1?'<button class="button" value="save">Save reflection</button><button class="button secondary" value="discard">Finish without saving</button>':'<button class="button" value="next">Continue</button>'}</div></form></section>`;}
const selected=location.hash.split('/')[1];if(Object.hasOwn(tools,selected)){const t=tools[selected],draft=state.drafts[selected];return `<div class="section-nav"><a class="text-button" href="#respond">← All tools</a></div>`+intro(t.title,t.desc)+`<section class="card form-card"><div class="tool-heading"><span class="tile-icon">${icon(toolPresentation[selected].icon)}</span><h2>${toolPresentation[selected].label}</h2></div><p>${t.steps.length} guided stages. All responses are optional. ${draft?'An unfinished draft is available.':'You can save a reflection or finish without saving.'}</p><div class="actions"><button class="button" data-tool-action="start" data-id="${selected}">${draft?'Resume draft':'Begin exercise'}</button>${draft?`<button class="text-button danger" data-tool-action="discard-draft" data-id="${selected}">Delete draft</button>`:''}</div></section>`;}return intro('Respond','Choose a guided exercise. You can skip any question.')+`<div class="stack">${Object.entries(tools).map(([id,t])=>`<section class="card"><div class="tool-heading"><span class="tile-icon">${icon(toolPresentation[id].icon)}</span><h2>${t.title}</h2></div><p>${t.desc}</p><div class="actions"><button class="button" data-tool-action="start" data-id="${id}">${state.drafts[id]?'Resume draft':'Begin'}</button>${state.drafts[id]?`<button class="text-button danger" data-tool-action="discard-draft" data-id="${id}">Delete draft</button>`:''}</div></section>`).join('')}<section class="card"><h2>Optional daily behaviour log</h2><form id="behaviour-form"><label class="field">Date<input type="date" name="day" value="${dateKey()}" max="${dateKey()}" required></label><label class="field">Number of times acted on an urge<input type="number" name="count" min="0" step="1" required></label><label class="field">Type or notes (optional)<textarea name="notes"></textarea></label><button class="button">Save daily log</button></form></section><section class="card"><h2>Reflection history</h2><p>Review saved reflections, behaviour logs and intensity ratings.</p><a class="button secondary" href="#respond/history">View history ${icon('arrow')}</a></section></div>`;}
function reflectionHistory(){const rows=Object.entries(state.reflections).sort((a,b)=>String(b[1].createdAt).localeCompare(String(a[1].createdAt)));const pairs=rows.filter(([,r])=>r.tool==='urge'&&r.answers&&r.answers.before!==''&&r.answers.after!==''&&r.answers.before!=null&&r.answers.after!=null);const avg=k=>pairs.length?(pairs.reduce((n,[,r])=>n+Number(r.answers[k]),0)/pairs.length).toFixed(1):'—';return `<section class="card"><h2>Reflection history</h2><p>Urge intensity averages (paired ratings, ${pairs.length} exercises): ${avg('before')} before · ${avg('after')} after.</p><button class="button secondary" data-tool-action="export">Export reflections and behaviour CSV</button>${rows.length?'':'<p class="empty-state">No saved reflections yet.</p>'}${rows.map(([id,r])=>`<details class="reflection-entry"><summary>${escapeHtml(tools[r.tool]?.title||'Reflection')} · ${escapeHtml(displayDate(reflectionDay(r)))}</summary>${Object.entries(r.answers||{}).filter(([,v])=>v!==''&&v!=null).map(([k,v])=>`<p class="entry-notes"><strong>${escapeHtml(answerLabel(r.tool,k))}</strong><br>${escapeHtml(v)}</p>`).join('')}<button class="button secondary" data-tool-action="delete" data-id="${escapeHtml(id)}">Delete</button></details>`).join('')}<h3 class="section-heading">Behaviour logs</h3>${Object.keys(state.behaviour).length?'':'<p>No behaviour logs yet.</p>'}${Object.entries(state.behaviour).sort().reverse().map(([day,r])=>`<p class="entry-notes">${escapeHtml(displayDate(day))} · ${escapeHtml(r.count)} · ${escapeHtml(r.notes)} <button class="text-button" data-tool-action="delete-behaviour" data-id="${escapeHtml(day)}">Delete</button></p>`).join('')}</section>`;}
async function toolAction(b){const id=b.dataset.id,a=b.dataset.toolAction;if(a==='start'&&tools[id]){if(screen.querySelector('form[data-edited="true"]')&&!confirm('Discard unsaved behaviour log changes?'))return;if(!state.drafts[id]&&!await persist('drafts',id,{step:0,answers:{}}))return;toolId=id;render(true);}else if(a==='discard-draft'&&confirm('Delete this unfinished draft?')&&(!screen.querySelector('form[data-edited="true"]')||confirm('Discard unsaved behaviour log changes?'))){if(await persist('drafts',id,null))render();}else if(a==='delete'&&confirm('Delete this reflection?')){if(await persist('reflections',id,null))render();}else if(a==='delete-behaviour'&&confirm('Delete this log?')){if(await persist('behaviour',id,null))render();}else if(a==='export'&&confirm('CSV files are unencrypted. Continue?')){const rows=[['Date','Tool','Field','Value'],...Object.values(state.reflections).flatMap(r=>Object.entries(r.answers).map(([k,v])=>[r.createdAt,r.tool,k,v])),...Object.entries(state.behaviour).flatMap(([day,r])=>Object.entries(r).map(([k,v])=>[day,'behaviour',k,v]))];downloadFile(rows.map(r=>r.map(csvCell).join(',')).join('\r\n'),'text/csv','stillpoint-reflections.csv');}}
async function toolSubmit(form,button){const a=button?.value||'next',id=toolId,d=structuredClone(state.drafts[id]);Object.assign(d.answers,Object.fromEntries(new FormData(form)));const next=structuredClone(state);if(a==='save'){next.reflections[crypto.randomUUID()]={tool:id,createdAt:new Date().toISOString(),answers:d.answers};delete next.drafts[id];}else if(a==='discard'){if(!confirm('Discard this reflection and its draft?'))return;delete next.drafts[id];}else{d.step=Math.max(0,Math.min(tools[id].steps.length-1,d.step+(a==='next'?1:a==='back'?-1:0)));next.drafts[id]=d;}if(!await commit(next))return;form.dataset.edited='false';if(['save','discard','pause'].includes(a))toolId=null;render(true);if(a==='save')announce('Reflection saved.');else if(a==='discard')announce('Reflection discarded.');else if(a==='pause')announce('Draft saved.');}
async function saveBehaviour(form){const d=new FormData(form),day=d.get('day');if(!validDay(day)||!Number.isSafeInteger(Number(d.get('count')))||Number(d.get('count'))<0){announce('Choose a valid date and nonnegative whole number.');return;}if(state.behaviour[day]&&!confirm('Replace the existing log for this day?'))return;if(await persist('behaviour',day,{count:Number(d.get('count')),notes:d.get('notes')})){form.dataset.edited='false';render();announce('Behaviour log saved.');}}

gate();

