'use strict';

// Positions 0–5 are reserved for unfinished pre-2.7 exercises. Keep 6–16 stable
// for existing encrypted drafts. A path records navigation, never a diagnosis.
const DBT = Object.freeze({
  NOTICE:6, STABILIZE:7, FACTS:8, CHOOSE:9, OPPOSITE:10, SOLVE:11,
  ACCEPT:12, RELATE:13, FEEL:14, PREPARE:15, REASSESS:16
});
const dbtStages = [
  {name:'Notice and pause',module:'Mindfulness',fields:[
    ['dbtEmotion','Emotion'],['dbtEvent','What happened? What did you notice in your body?'],
    ['dbtUrge','What did you feel pulled to do?'],['dbtReady','Ready to reflect at the start?']]},
  {name:'Get through this moment',module:'Distress tolerance',fields:[
    ['dbtSurvivalSkill','Coping skill shown most recently'],['dbtSurvivalPlan','What could help you through the next few minutes?'],
    ['dbtStabilized','Ready to reflect after pausing?']]},
  {name:'Check the Facts',module:'Emotion regulation',fields:[
    ['dbtFacts','What did you see or hear?'],['dbtInterpretation','What meaning did you give it? What else could explain it?'],
    ['dbtFit','Do the emotion and its intensity fit the facts?'],
    ['dbtEffective','Would following this urge help you achieve your goal safely?'],
    ['dbtChangeable','Can you change the situation?']]},
  {name:'Choose a skill',module:'Wise Mind',fields:[['dbtSkill','Skills explored']]},
  {name:'Opposite Action',module:'Emotion regulation',fields:[
    ['dbtOppositeUrge','Which urge would get in your way?'],['dbtOppositeAction','What safe action would go against that urge?'],
    ['dbtOppositePractice','How could you follow through with your words, posture and actions?']]},
  {name:'Problem Solving',module:'Emotion regulation',fields:[
    ['dbtProblem','What can you change? What outcome do you want?'],['dbtOptions','What options could work? What would each cost or offer?'],
    ['dbtSolution','What step will you take, and how will you know if it helped?'],['dbtPeople','Does this involve a conversation?']]},
  {name:'Radical Acceptance',module:'Distress tolerance',fields:[
    ['dbtReality','What is true right now?'],['dbtResistance','What are you finding hard to accept?'],
    ['dbtWilling','What would willingness look like in your next action?']]},
  {name:'Plan a conversation',module:'Interpersonal effectiveness',fields:[
    ['dbtInterpersonalGoal','What matters most to you here?'],['dbtDear','DEAR MAN · What will you ask for or say no to?'],
    ['dbtGive','GIVE · How will you show that you are listening?'],['dbtFast','FAST · Which value or boundary will you honour?']]},
  {name:'Make room for the feeling',module:'Mindfulness of current emotions',fields:[
    ['dbtAllow','What changes as you observe the feeling?'],['dbtCompassion','What could you say to yourself with kindness?']]},
  {name:'Prepare for next time',module:'Emotion regulation',fields:[
    ['dbtVulnerability','What has been making things harder lately?'],['dbtPrevention','What small step could support you this week?'],
    ['dbtCope','What situation can you picture, and how will you handle it?']]},
  {name:'Check in again',module:'Wise Mind',fields:[
    ['dbtReflection','What did you notice? What helped, if anything?'],['dbtNext','What do you need next?'],
    ['dbtAgain','What did you want to try next?']]}
];
const dbtPick = [
  [DBT.STABILIZE,'Get through this moment','Distress Tolerance'],
  [DBT.FEEL,'Sit with a feeling','Mindfulness of Current Emotions'],
  [DBT.OPPOSITE,'Change an unhelpful urge','Opposite Action'],
  [DBT.SOLVE,'Change a situation','Problem Solving'],
  [DBT.ACCEPT,'Accept what I can’t change','Reality Acceptance'],
  [DBT.RELATE,'Ask, say no or set a boundary','Interpersonal Effectiveness'],
  [DBT.PREPARE,'Get ready for next time','ABC PLEASE / Cope Ahead']
];
const dbtSurvival = [
  ['STOP','Pause before acting','Stop for a moment. Step back if you can. Observe your thoughts, body and surroundings. Proceed with one action that fits your goal.'],
  ['TIPP (paced breathing / gentle relaxation)','Settle my body','Try one of two TIP skills. Let your breath out a little more slowly than you breathe in, or gently tense a comfortable muscle group as you breathe in and release it as you breathe out. Keep breathing normally if this feels uncomfortable.'],
  ['ACCEPTS','Shift my attention','Choose a brief distraction. Try a simple activity, do something kind, recall a time you coped, or focus on a different emotion. You can also set the issue aside briefly, count objects or notice a neutral sensation. Decide when to return to the issue.'],
  ['Self-Soothe','Find comfort','Choose one sense. Notice the texture of a blanket, listen to a familiar sound or look at something restful. Let your attention rest there for a few moments.'],
  ['IMPROVE','Make the moment easier','Picture a peaceful place, find a reason to get through this, pray if meaningful to you, or relax your shoulders. You could also focus on one thing, take a short break or offer yourself encouragement.'],
  ['Pros and Cons','Weigh an urge','Compare acting on the urge with resisting it. For each choice, consider what helps and what hurts, both now and later. Choose the safest response that supports your longer-term goal.'],
  ['Reach out for support','Ask someone for help','If it is safe, contact someone you trust. You might say “I’m having a hard time. Can you stay with me or talk for a few minutes?”']
];
const dbtChoices = {
  dbtEmotion:['Sadness','Anxiety','Anger','Shame','Guilt','Loneliness','Fear','Joy','Envy','Jealousy','Disgust','Love','Mixed emotions','Other'],
  dbtReady:['Yes','No','Unsure'],dbtStabilized:['Yes','Not yet','Unsure'],
  dbtSurvivalSkill:dbtSurvival.map(row=>row[0]),dbtFit:['Yes','No','Unsure'],
  dbtEffective:['Yes','No','Unsure','Unsafe'],dbtChangeable:['Yes','Partly','No','Unsure'],
  dbtPeople:['Yes','No','Unsure'],dbtInterpersonalGoal:['Getting a need met','Protecting the relationship','Maintaining self-respect','A combination'],
  dbtAgain:['Review and finish','Choose another skill','Return to distress tolerance','Check the facts again']
};
const dbtOpposites = {
  Anger:'If you want to lash out, uncurl your hands, step back and speak gently. You can still be firm.',
  Sadness:'If withdrawing is keeping you stuck, sit up, get ready and spend a little time with someone supportive.',
  Shame:'If shame is pushing you to hide in a safe situation, stay present or share only what you choose with someone trustworthy.',
  Guilt:'If you did no harm, let the urge to repeatedly apologize pass. If you did cause harm, consider making amends.',
  Anxiety:'If you are avoiding something safe, approach it in a manageable step and keep your attention on the task.',
  Fear:'If you have checked that the situation is safe, practise approaching it gradually. Protect yourself from real danger.',
  Loneliness:'If pulling away is making things worse, consider one small bid for connection.',
  Joy:'If excitement makes you want to commit to too much, slow down, check your calendar and decide later.',
  Love:'If you feel drawn back to someone who hurts you, keep your distance and connect with someone safe.',
  Envy:'If resentment makes you want to put someone down, acknowledge their effort and identify a step towards your own goal.',
  Jealousy:'If there is no threat to the relationship, try giving the person space instead of checking up on them.',
  Disgust:'If the situation is genuinely safe and harmless, try looking at it with curiosity and relaxing your face.'
};
const dbtSafety = '<p class="notice support">If you’re in immediate danger or can’t stay safe, seek emergency help now. Move to a safer place if you can and contact someone you trust.</p>';

// Consider effectiveness separately from fit. Missing ratings are never treated as a “no”.
function dbtRecommendation(a) {
  const {dbtFit:fit,dbtEffective:effective,dbtChangeable:change}=a;
  const suggest=(why,...steps)=>({why,steps});
  if(effective==='Unsafe')return suggest('Leave the unsafe urge alone. Protect yourself and reach out for help. You can come back to this later.',DBT.STABILIZE);
  if(effective==='Unsure'||fit==='Unsure')return suggest('Give yourself time to check assumptions. Keep protective boundaries in place while you gather information.',DBT.FEEL);
  if(effective==='No'){
    if(fit==='No')return suggest('See whether a different interpretation fits first. If the urge still gets in your way, consider a safe opposite action.',DBT.OPPOSITE);
    if(fit==='Yes')return suggest('Your feeling makes sense. You can change how you act on it and still address the situation.',DBT.OPPOSITE,...(change==='Yes'||change==='Partly'?[DBT.SOLVE]:change==='No'?[DBT.ACCEPT]:[]));
    return suggest('Pause before following the urge. If you know it is unhelpful and the alternative is safe, you could try the opposite.',DBT.OPPOSITE);
  }
  if(fit==='No'&&effective==='Yes')return suggest('Check your interpretation and weigh the consequences. A safe, useful action can still make sense even when the feeling is stronger than the facts suggest.',DBT.FEEL);
  if(fit==='No')return suggest('Check whether a different interpretation changes the feeling. Consider the effect of the urge before deciding what to do.',DBT.FEEL);
  const affirm=fit==='Yes'&&effective==='Yes'?'You can act on a helpful urge mindfully. ':'';
  if(change==='Partly')return suggest(affirm+'You can work on the part you control and acknowledge the rest.',DBT.SOLVE,DBT.ACCEPT);
  if(change==='No')return suggest(affirm+'You can acknowledge what you can’t change and make space for your response.',DBT.ACCEPT,DBT.FEEL);
  if(change==='Yes')return suggest(affirm+'Pick one part of the situation that you can influence.',DBT.SOLVE);
  if(affirm)return suggest('You can follow a helpful urge mindfully and check in afterward.',DBT.REASSESS);
  return suggest('');
}
function dbtNew(x){return x?.id==='dbt'&&x.data.step>=DBT.NOTICE;}
const dbtLabel = key => key==='before'?'Intensity before (0–10)':key==='after'?'Intensity now (0–10)':answerLabel('dbt',key);
const dbtNotBlank = v => String(v??'').trim()!=='';
const dbtNote = (key,a,rows=2) => '<label class="field">'+escapeHtml(dbtLabel(key))+'<textarea rows="'+rows+'" name="'+key+'">'+escapeHtml(a[key])+'</textarea></label>';
function dbtDetails(label,markup,open=false) {
  return '<details class="dbt-details"'+(open?' open':'')+'><summary>'+escapeHtml(label)+'</summary>'+markup+'</details>';
}
function dbtNotes(keys,a,title='Add a note (optional)') {
  return dbtDetails(title,keys.map(key=>dbtNote(key,a)).join(''),keys.some(k=>dbtNotBlank(a[k])));
}
function dbtAction(action,label,style='button',sub=''){
  return `<button type="submit" value="${action}" class="${style}">${sub?`<span><strong>${escapeHtml(label)}</strong><small>${escapeHtml(sub)}</small></span>${icon('arrow')}`:escapeHtml(label)}</button>`;
}
const dbtExample = text=>`<p class="dbt-example"><strong>Example</strong> ${escapeHtml(text)}</p>`;
const dbtPractice = (title,text) => `<div class="dbt-practice"><h3>${escapeHtml(title)}</h3><p>${escapeHtml(text)}</p></div>`;
function dbtRadios(key,a,labels,prompt=dbtLabel(key)){
  const current=a[key]??'';
  return `<fieldset class="dbt-question"><legend>${escapeHtml(prompt)}</legend><div class="dbt-options">${dbtChoices[key].map((v,i)=>`<label><input type="radio" name="${key}" value="${escapeHtml(v)}" ${v===current?'checked':''}><span>${escapeHtml(labels?.[i]||v)}</span></label>`).join('')}</div><button type="button" class="dbt-clear text-button" data-dbt-clear="${key}" aria-label="Clear answer to ${escapeHtml(dbtLabel(key))}" ${current?'':'hidden'}>Clear</button></fieldset>`;
}
function dbtSurvivalText(chosen){
  const row=dbtSurvival.find(([value])=>chosen===value)||dbtSurvival[0];
  return dbtPractice(row===dbtSurvival[1]?'TIP · Two gentle options':row[0],row[2]);
}
function dbtPicker(a,x) {
  const {why,steps}=dbtRecommendation(a);
  const item=i=>{
    if(i===DBT.REASSESS)return dbtAction('check','Check in again','button secondary');
    const [id,label,sub]=dbtPick.find(([s])=>s===i);
    return dbtAction('skill-'+id,label,'dbt-path',sub);
  };
  if(a.dbtEffective==='Unsafe'){
    return dbtSafety+'<p>Pause before acting. If possible, put some distance between you and the situation and ask for support.</p>'+item(DBT.STABILIZE)+
      '<div class="dbt-list">'+dbtAction('check','Check in again','button secondary')+'</div>';
  }
  const previous=x?.data.trail?.at(-1);
  const list=ids=>'<div class="dbt-list dbt-choices">'+ids.map(item).join('')+'</div>';
  const all=dbtPick.map(([id])=>id);
  if(!steps.length||(previous!==undefined&&previous!==DBT.FACTS)){
    return '<p>Choose what you need. You can switch skills at any time.</p>'+list(all);
  }
  return `<div class="dbt-recommend"><h3>Based on your answers</h3><p>${escapeHtml(why)}</p><div class="dbt-list">${steps.map(item).join('')}</div></div>`+
    dbtDetails('Browse other skills',list(all.filter(i=>!steps.includes(i))));
}
function dbtNotice(a) {
  const details=choice('dbtEmotion','Emotion',a.dbtEmotion,dbtChoices.dbtEmotion)+rating('before','Intensity before (0–10)',a.before)+dbtNote('dbtEvent',a)+dbtNote('dbtUrge',a);
  return '<p>Pause for a moment. Notice a feeling, thought or urge without judging it.</p>'+
    dbtDetails('Name what you notice (optional)',details,['before','dbtEvent','dbtUrge','dbtEmotion'].some(k=>dbtNotBlank(a[k])))+
    '<div class="dbt-list">'+
    dbtAction('steady','I’m overwhelmed','dbt-path','Start with a pause')+
    dbtAction('ready','I can think this through','dbt-path','Check the facts and the urge')+
    dbtAction('choose','I want to choose a skill','dbt-path','Browse by what I need')+'</div>'+
    dbtDetails('How to use Wise Mind','<p>Notice what your feelings and the facts are telling you. Ask what response serves your values here. Choose one thing to do and give it your attention.</p>');
}
function dbtStabilize(a,x) {
  const chosen=a.dbtSurvivalSkill||'STOP';
  const previous=x.data.trail?.at(-1);
  const interrupted=previous>=DBT.FACTS&&previous!==DBT.CHOOSE;
  const resume=interrupted?'Return to '+tools.dbt.steps[previous].name:'I’m ready to think it through';
  return `${a.dbtEffective==='Unsafe'?dbtSafety:''}<div id="dbt-coping" aria-live="polite">${dbtSurvivalText(chosen)}</div>
  <label class="field">Coping skill<select name="dbtSurvivalSkill">${dbtSurvival.map(([v,l])=>`<option value="${escapeHtml(v)}" ${v===chosen?'selected':''}>${escapeHtml(l)}</option>`).join('')}${chosen&&!dbtChoices.dbtSurvivalSkill.includes(chosen)?`<option selected>${escapeHtml(chosen)}</option>`:''}</select></label>
  ${dbtNotes(['dbtSurvivalPlan'],a)}
  <h3>What would help now?</h3><div class="dbt-list">
  ${dbtAction(interrupted?'back':'reflect',resume,'button')}
  ${previous!==DBT.REASSESS?dbtAction('check','Check in and wrap up','button secondary'):''}</div>
  ${a.dbtEffective==='Unsafe'?'':dbtSafety}`;
}
function dbtFacts(a) {
  return '<p>Notice the feeling and the urge. Which parts of the situation are facts, and which are guesses?</p>'+
    (a.dbtEmotion||a.dbtUrge?`<p class="dbt-context">${[a.dbtEmotion,a.dbtUrge].filter(Boolean).map(escapeHtml).join(' · ')}</p>`:'')+
    dbtDetails('Look at the evidence (optional)',dbtNote('dbtFacts',a)+dbtNote('dbtInterpretation',a)+
      '<p>What outcome do you fear? How likely is it? How could you cope if it happened?</p>'+
      dbtExample('“My friend cancelled” is what happened. “They don’t like me” is one possible interpretation. They might be unwell.'),!!(a.dbtFacts||a.dbtInterpretation))+
    dbtRadios('dbtFit',a)+dbtRadios('dbtEffective',a,['Helpful','Unhelpful','Unsure','Unsafe'],'Would acting on this urge help you reach your goal safely?')+
    '<div id="dbt-safety" role="status" '+(a.dbtEffective==='Unsafe'?'':'hidden')+'>'+dbtSafety+'</div>'+
    '<div id="dbt-change"'+(a.dbtEffective==='Unsafe'?' hidden':'')+'>'+dbtRadios('dbtChangeable',a)+'<p class="hint">Leave any answer blank if you prefer.</p></div>'+
    dbtAction('choose',a.dbtEffective==='Unsafe'?'Pause and get support':'See skill options','button dbt-main');
}
function dbtRelatePrompt(value) {
  const messages={
    'Getting a need met':'Start with DEAR MAN. What is one specific request or limit?',
    'Protecting the relationship':'Start with GIVE. Listen and acknowledge the other person’s perspective, even if you disagree.',
    'Maintaining self-respect':'Start with FAST. Decide what you need to stand by.',
    'A combination':'Try a clear request with DEAR MAN, a respectful tone with GIVE and a boundary with FAST.'
  };
  return Object.hasOwn(messages,value)?messages[value]:'Choose a priority or open any skill below. You can combine them.';
}
function dbtRelate(a) {
  const plan=(key,heading,how,example)=>dbtDetails(heading,'<p>'+how+'</p>'+dbtExample(example)+dbtNote(key,a),!!a[key]);
  return choice('dbtInterpersonalGoal',dbtLabel('dbtInterpersonalGoal'),a.dbtInterpersonalGoal,dbtChoices.dbtInterpersonalGoal)+
    '<p id="dbt-priority" role="status">'+dbtRelatePrompt(a.dbtInterpersonalGoal)+'</p>'+
    plan('dbtDear','DEAR MAN · Ask or say no','Describe the situation, express how you feel, assert what you need and explain the benefit. Stay mindful of the goal, speak with confidence and negotiate where appropriate.','“When plans change at the last minute, I feel unsettled. Could you text me as soon as you know? That would help me plan.”')+
    plan('dbtGive','GIVE · Care for the relationship','Be gentle, show interest, validate what makes sense and use an easy manner when it fits.','“I can see why this week has been hard. What’s been going on?”')+
    plan('dbtFast','FAST · Keep your self-respect','Be fair to both of you. Avoid apologizing for having needs, stick to your values and be truthful. Take responsibility for actual harm.','“I care about you. I can listen for ten minutes, then I need to rest.”')+
    '<p class="hint">If a conversation could put you at risk, prioritize safety and support.</p>';
}
function dbtPracticePage(i,a){
  let body='';
  switch(i){
    case DBT.OPPOSITE: {
      const tip=Object.hasOwn(dbtOpposites,a.dbtEmotion)?dbtOpposites[a.dbtEmotion]:'If shame is making you hide after a small mistake, try staying in the room and speaking to someone you trust.';
      body='<p>Use this when a feeling is out of proportion or its urge gets in the way. Respect danger and protective boundaries. Choose only a safe alternative.</p>'+
        dbtPractice('Act all the way','Name the urge. Do the safe opposite with your actions, voice and posture. Repeat it when the urge returns, then notice the effect.')+
        dbtExample(tip)+dbtNotes(['dbtOppositeUrge','dbtOppositeAction','dbtOppositePractice'],a,'Write my plan (optional)');
      break;
    }
    case DBT.SOLVE:
      body=dbtPractice('Choose one change','Define the problem and your goal. List a few options and weigh what each would cost or help. Try one step, check the result and adjust if needed.')+
        dbtExample('I found an error in a report. I can send a corrected copy today and check that it arrived.')+
        dbtNotes(['dbtProblem','dbtOptions','dbtSolution'],a,'Work through the problem (optional)')+
        dbtAction('conversation','Plan a conversation','dbt-path','If you need to ask, negotiate or set a limit')+
        (a.dbtChangeable==='Partly'?dbtAction('skill-12','Accept the part I can’t change','button secondary dbt-main'):'');
      break;
    case DBT.ACCEPT:
      body='<p>You can acknowledge what has happened, disagree with it and still work to change what happens next. You never have to stay in harm’s way.</p>'+
        dbtPractice('Turn your mind towards reality','Name one fact without judging it. Notice any “this shouldn’t be happening” thoughts. Gently choose to acknowledge that fact again. Ask what you are willing to do now.')+
        dbtExample('“The plan changed. I wish it hadn’t. I can be disappointed and decide what to do with my evening.”')+
        dbtNotes(['dbtReality','dbtResistance','dbtWilling'],a)+
        (a.dbtChangeable==='Partly'?dbtAction('skill-11','Work on what I can change','button secondary dbt-main'):'');
      break;
    case DBT.RELATE: body=dbtRelate(a);break;
    case DBT.FEEL:
      body=dbtPractice('Observe without judging','Name the feeling and where you notice it. Watch it rise, fall or stay the same. Allow it to be there without pushing it away, feeding it or acting on it automatically.')+
        dbtExample('“I notice sadness and a tightness in my throat. I can let the feeling be here while I make tea.”')+
        '<p>If this feels overwhelming, turn your attention to the room or try a pause.</p>'+
        dbtNotes(['dbtAllow','dbtCompassion'],a);
      break;
    case DBT.PREPARE:
      body='<p>Pick one small thing to practise before the next hard moment.</p>'+
        dbtDetails('ABC · Build positive experiences','<p>Accumulate positive experiences today and work towards a longer-term value. Build mastery with a doable challenge. Cope Ahead by rehearsing how you’ll handle a difficulty.</p>'+dbtExample('Set aside time with a friend this week. Practise one small part of a task you’ve been putting off.'))+
        dbtDetails('PLEASE · Care for your body','<p>Attend to illness, eat regularly, avoid mood-altering substances, support a steady sleep routine and choose movement that fits your health. Follow your care plan for prescribed medicines.</p>')+
        dbtDetails('Cope Ahead · Rehearse a situation','<p>Describe the situation, the likely feelings and the urges. Choose a skill. Imagine being there, using it and handling a setback. Relax after practising.</p>'+dbtExample('“If I feel defensive during feedback, I’ll pause and ask for one example before responding.”'))+
        dbtNotes(['dbtVulnerability','dbtPrevention','dbtCope'],a,'Make a plan (optional)');
      break;
    default: throw Error('Unknown skill');
  }
  return body+'<div class="dbt-list dbt-after">'+dbtAction('check','Check in again')+dbtAction('choose','Try another skill','button secondary')+'</div>';
}
function dbtCheck(a) {
  return '<p>What’s different now? A choice can help even when the feeling is just as strong.</p>'+
    (dbtNotBlank(a.before)?`<p class="hint">Starting intensity · ${escapeHtml(a.before)}/10</p>`:'')+
    rating('after','Intensity now (optional)',a.after)+dbtNotes(['dbtReflection','dbtNext'],a,'What helped? What next? (optional)')+
    '<div class="dbt-list">'+dbtAction('review','Review and finish')+(a.dbtEffective==='Unsafe'?dbtAction('pause','Return to support','button secondary'):dbtAction('choose','Try another skill','button secondary'))+
    dbtAction('facts','Check the facts again','text-button')+'</div>';
}
function dbtReviewSteps(x){
  const a=x.data.answers;
  const include=dbtStages.map((st,index)=>st.fields.some(([key])=>dbtNotBlank(a[key]))?index+DBT.NOTICE:null);
  return [...new Set([DBT.NOTICE,...(x.data.trail||[]),x.data.step,...include,...(dbtNotBlank(a.after)?[DBT.REASSESS]:[])])].filter(n=>Number.isInteger(n)&&n>=DBT.NOTICE&&n<=DBT.REASSESS);
}
function dbtReviewMarkup(x){
  const a=x.data.answers;
  const blocks=dbtReviewSteps(x).map(i=>{
    const st=tools.dbt.steps[i],fields=[...(i===DBT.NOTICE?[['before',dbtLabel('before')]]:[]),...st.fields,...(i===DBT.REASSESS?[['after',dbtLabel('after')]]:[])];
    const responses=fields.filter(([key])=>dbtNotBlank(a[key]));
    if(!responses.length)return '';
    return `<section class="review-step"><div class="card-head"><h3>${escapeHtml(st.name)}</h3><button type="button" class="text-button" data-exercise-action="edit" data-step="${i}" aria-label="Edit ${escapeHtml(st.name)}">Edit</button></div>
      ${responses.map(([key,label])=>`<p class="entry-notes"><strong>${escapeHtml(label)}</strong><br>${escapeHtml(a[key])}</p>`).join('')}</section>`;
  }).join('');
  return exerciseTop(x,'Review reflection')+`<section class="card form-card exercise-card dbt-card">
    <h2>Review reflection</h2>
    ${blocks?'<p class="hint">Check what you want to keep. Each skill has one set of notes. Going back lets you update them.</p>':'<p>There’s nothing written yet. You can finish here or return to add a note.</p>'}
    ${blocks}
    <div class="actions">${hasAnswers(a)?'<button class="button" type="button" data-exercise-action="save">Save reflection</button>':''}
    <button class="button ${hasAnswers(a)?'secondary':''}" type="button" data-exercise-action="finish">Finish without saving</button>
    <button class="text-button" type="button" data-exercise-action="dbt-return">Back to guide</button></div></section>`;
}
function dbtEdit(x){
  const a=x.data.answers,i=x.data.editStep,st=tools.dbt.steps[i];
  const fields=st.fields.map(([key,label])=>fieldMarkup('dbt',key,label,a[key])).join('');
  return exerciseTop(x,'Edit responses')+`<section class="card form-card exercise-card dbt-card"><h2>${escapeHtml(st.name)}</h2>
    <p class="hint">These edits update the reflection. To explore a different skill, go back to the guide from review.</p>
    <form id="tool-form">${i===DBT.NOTICE?rating('before',dbtLabel('before'),a.before):''}${fields}
    ${i===DBT.REASSESS?rating('after',dbtLabel('after'),a.after):''}
    ${dbtAction('review','Return to review')}</form></section>`;
}
function dbtExerciseMarkup(x) {
  if(x.data.editStep!==undefined)return dbtEdit(x);
  if(x.data.review)return dbtReviewMarkup(x);
  const i=x.data.step,st=tools.dbt.steps[i],a=x.data.answers;
  const pages={
    [DBT.NOTICE]:dbtNotice,[DBT.STABILIZE]:dbtStabilize,[DBT.FACTS]:dbtFacts,[DBT.CHOOSE]:dbtPicker,[DBT.REASSESS]:dbtCheck
  };
  const content=pages[i]?pages[i](a,x):dbtPracticePage(i,a);
  const canPause=i!==DBT.STABILIZE&&i!==DBT.NOTICE&&
    (i!==DBT.CHOOSE||(x.data.trail?.at(-1)===DBT.FACTS&&dbtRecommendation(a).steps.length>0&&a.dbtEffective!=='Unsafe'))&&
    !(i===DBT.REASSESS&&a.dbtEffective==='Unsafe');
  const title=i===DBT.NOTICE?'What would help right now?':i===DBT.CHOOSE&&a.dbtEffective==='Unsafe'?'Put safety first':st.name;
  return exerciseTop(x,st.module)+`<section class="card form-card exercise-card dbt-card">
    <div class="dbt-subhead"><span>${escapeHtml(st.module)}</span>${canPause?'<button type="submit" form="tool-form" value="pause" class="text-button pause-link">I need a pause</button>':''}</div>
    <h2 tabindex="-1">${escapeHtml(title)}</h2>
    <form id="tool-form" autocomplete="off">${content}
    <div class="dbt-bottom">${x.data.trail?.length&&!(i===DBT.STABILIZE&&x.data.trail.at(-1)>=DBT.FACTS&&x.data.trail.at(-1)!==DBT.CHOOSE)?dbtAction('back','← Back','text-button'):''}
    ${i!==DBT.REASSESS?dbtAction('review','Review and finish','text-button'):''}</div>
    </form></section>`;
}
// Navigation buttons express the actual choice. No blank answer dispatches a skill.
function dbtNavigate(x,action){
  const d=x.data,a=d.answers,at=d.step;
  d.trail??=[];
  if(action==='review'){delete d.editStep;d.review=true;return;}
  if(action==='back'){d.step=d.trail.pop()??DBT.NOTICE;return;}
  let next;
  if(action==='steady'){a.dbtReady='No';next=DBT.STABILIZE;}
  else if(action==='ready'){a.dbtReady='Yes';next=DBT.FACTS;}
  else if(action==='pause'){next=DBT.STABILIZE;}
  else if(action==='reflect'){a.dbtStabilized='Yes';next=DBT.FACTS;}
  else if(action==='facts'){next=DBT.FACTS;}
  else if(action==='choose'){next=at===DBT.FACTS&&a.dbtEffective==='Unsafe'?DBT.STABILIZE:DBT.CHOOSE;}
  else if(action==='conversation'){a.dbtPeople='Yes';next=DBT.RELATE;}
  else if(action==='check'){next=DBT.REASSESS;}
  else if(action.startsWith('skill-'))next=Number(action.slice(6));
  if(!Number.isInteger(next)||next<DBT.NOTICE||next>DBT.REASSESS||at===next)return;
  if(action.startsWith('skill-')||action==='conversation'||next===DBT.STABILIZE){
    const chosen=dbtPick.find(([i])=>next===i);
    if(!chosen)return;
    const skills=(a.dbtSkill||'').split(' · ').filter(Boolean);
    a.dbtSkill=[...new Set([...skills,chosen[2]])].join(' · ');
  }
  d.trail.push(at);
  d.trail=d.trail.slice(-100);
  d.step=next;
}
function dbtLiveField(input){
  if(input.name==='dbtSurvivalSkill'){
    const area=document.getElementById('dbt-coping');if(area)area.innerHTML=dbtSurvivalText(input.value);
  }
  if(input.name==='dbtInterpersonalGoal'){
    const area=document.getElementById('dbt-priority');if(area)area.textContent=dbtRelatePrompt(input.value);
  }
  if(input.name==='dbtEffective'){
    const unsafe=input.checked&&input.value==='Unsafe';
    const area=document.getElementById('dbt-safety');if(area)area.hidden=!unsafe;
    const change=document.getElementById('dbt-change');if(change)change.hidden=unsafe;
    const button=input.form?.querySelector('[value=choose]');
    if(button)button.textContent=unsafe?'Pause and get support':'See skill options';
  }
  if(input.type==='radio'){
    const clear=input.closest('fieldset')?.querySelector('[data-dbt-clear]');if(clear)clear.hidden=!input.checked;
  }
}
