const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const labels={confident:'Solved confidently',struggled:'Solved, but struggled',hint:'Solved with a hint',failed:'Couldn’t solve'};let data=window.trackerInitial;let selectedDay='',reviewIds=[],quickSaveWindow=new URLSearchParams(location.search).has('url');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
window.trackerSnapshot=()=>data;
const save=(kind)=>window.syncTracker(data,kind);
const uid=()=>crypto.randomUUID();const success=a=>a.result!=='failed';const localDay=d=>{d=new Date(d);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};const fmt=d=>new Date(d).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});const attempts=p=>data.attempts.filter(a=>a.problemId===p.id).sort((a,b)=>new Date(b.date)-new Date(a.date));const problem=id=>data.problems.find(p=>p.id===id);const sourceOf=raw=>new URL(raw).hostname.replace(/^www\./i,'').toLowerCase()==='quantprof.org'?'quantprof':'quantguide';const sourceName=p=>p.source==='quantprof'?'QuantProf':'QuantGuide';const canonical=raw=>{let u=new URL(raw),host=u.hostname.replace(/^www\./i,'').toLowerCase();if(u.protocol!=='https:'&&u.protocol!=='http:')throw Error('Please use a QuantGuide or QuantProf problem URL.');if(host==='quantguide.io'&&/^\/questions\/[^/]+\/?$/i.test(u.pathname))return 'https://www.quantguide.io'+u.pathname.replace(/\/$/,'').toLowerCase();if(host==='quantprof.org'&&/^\/problems\/[A-Za-z0-9_-]+\/?$/.test(u.pathname))return 'https://quantprof.org'+u.pathname.replace(/\/$/,'');throw Error('Please use a QuantGuide question or QuantProf problem URL.')};const slugTitle=url=>{try{return decodeURIComponent(new URL(url).pathname.split('/').filter(Boolean).pop()).replace(/[-_]/g,' ').replace(/\b\w+/g,w=>/^(i|ii|iii|iv|v|vi|vii|viii|ix|x)$/i.test(w)?w.toUpperCase():w.charAt(0).toUpperCase()+w.slice(1).toLowerCase())}catch{return ''}};
const findProblem=url=>{let target;try{target=canonical(url)}catch{return undefined}return data.problems.find(p=>{try{return canonical(p.url)===target}catch{return false}})};
function view(name){$$('.view').forEach(x=>x.classList.toggle('hidden',x.id!==name));$$('.nav').forEach(x=>x.classList.toggle('active',x.dataset.view===name));$('#crumb').textContent=({dashboard:'OVERVIEW',library:'PROBLEM LIBRARY',review:'REVIEW QUEUE',zetamac:'ZETAMAC'})[name];window.scrollTo(0,0);render()}

const subtopics={Probability:['Combinatorics','Conditional Probability','Expected Value','Conditional Expectation','Continuous Distributions','Discrete Distributions','Variance & Covariance','Random Walks','Markov Chains','Stopping & Waiting Times','Recursive Probability','Geometric Probability','Symmetry & Invariants','Game Theory','Occupancy & Coupon Collector','Order Statistics & Extremes','Patterns & Runs'],'Pure Math':['Algebra & Equations','Sequences & Series','Limits & Continuity','Differentiation','Integration','Multivariable Calculus','Linear Algebra & Matrices','Eigenvalues & Eigenvectors','Number Theory & Modular Arithmetic','Optimization','Differential Equations','Geometry'],Statistics:['Descriptive Statistics','Sampling & Sampling Distributions','Estimation & Estimators','Maximum Likelihood Estimation','Hypothesis Testing & Confidence Intervals','Central Limit Theorem & LLN','Regression & Correlation','Joint Distributions','Transformations of Random Variables','Statistical Bias & Consistency']};
const techniques=['Linearity of Expectation / Indicators','Tail-Sum Formula','First-Step Recursion','Conditioning / Casework','Symmetry / Exchangeability','Complement Counting','Inclusion-Exclusion','Stars and Bars','Reflection Principle','Path Counting','Geometric Waiting Times','Martingales / Optional Stopping','State-Space Dynamic Programming'];
const renamedTopics={'Stopping Times':'Stopping & Waiting Times','Recurrence':'Recursive Probability','Symmetry Invariants':'Symmetry & Invariants'};
const displayTags=p=>p?.category==='Probability'?[...new Set((p.tags||[]).map(tag=>renamedTopics[tag]||tag))]:(p?.tags||[]);
function activeQuery(input){
  return input.value.split(',').pop().trim().toLowerCase()
}
function showChoices(name,input,choices){
  const list=$('#'+name+'-suggestions')
  const values=()=>input.value.split(',').map(x=>x.trim()).filter(Boolean)
  const selected=values().map(x=>x.toLowerCase())
  list.replaceChildren(...choices.map(choice=>{
    const button=document.createElement('button')
    button.type='button'
    button.className='tag-suggestion'
    button.textContent=choice
    button.setAttribute('aria-pressed',String(selected.includes(choice.toLowerCase())))
    button.onclick=()=>{
      const removing=button.getAttribute('aria-pressed')==='true'
      const items=values()
      if(!removing && activeQuery(input))items.pop()
      const next=removing?items.filter(x=>x.toLowerCase()!==choice.toLowerCase()):[...items,choice]
      input.value=next.length?next.join(', ')+', ':''
      button.setAttribute('aria-pressed',String(!removing))
      if(list.filtered)list.refresh()
      rememberDraft()
    }
    return button
  }))
  list.filtered=!!activeQuery(input)
}
function techniqueSuggestions(){let query=activeQuery($('#techniques'));let choices=[...new Set([...techniques,...data.problems.flatMap(p=>p.techniques||[])])].filter(x=>x.toLowerCase().includes(query));showChoices('technique', $('#techniques'), choices)}
function tagSuggestions(){let query=activeQuery($('#tags'));let choices=[...(subtopics[$('#category').value]||[]),...data.problems.filter(p=>p.category===$('#category').value).flatMap(p=>displayTags(p))];choices=[...new Set(choices)].filter(t=>t.toLowerCase().includes(query));showChoices('tag', $('#tags'), choices)}
const companyChoices=['SIG','Jane Street','Citadel','Goldman Sachs','Five Rings','IMC','Akuna','DRW','Virtu','Old Mission','HRT','Two Sigma','DE Shaw','CTC'];
function companySuggestions(){let query=activeQuery($('#companies'));let choices=[...companyChoices,...data.problems.flatMap(p=>p.companies||[])];choices=choices.filter((v,i)=>choices.findIndex(x=>x.toLowerCase()===v.toLowerCase())===i&&v.toLowerCase().includes(query));showChoices('company', $('#companies'), choices)}
for(const [name,field,refresh] of [['tag','tags',tagSuggestions],['technique','techniques',techniqueSuggestions],['company','companies',companySuggestions]]){
  $('#'+field).addEventListener('input',refresh)
  $('#'+name+'-suggestions').refresh=refresh
}
$('#category').addEventListener('change',tagSuggestions)
function listText(items){return items?.length?items.join(', ')+', ':''}
function openForm(p=null,a=null){$('#attemptForm').reset();$('#capture-status').textContent='';$('#use-captured-prompt').hidden=true;$('#level').value=p?.level||'';$('#attempt-id').value=a?.id||'';$('#form-title').textContent=a?'Edit attempt':'Log an attempt';$('#url').value=p?.url||'';$('#title').value=p?.title||'';$('#category').value=p?.category||'';$('#difficulty').value=p?.difficulty||'';$('#tags').value=listText(displayTags(p));$('#companies').value=listText(p?.companies);$('#techniques').value=listText(p?.techniques);$('#recognition').value=a?.recognition||'';$('#assistance').value=a?.diagnostics?.assistance||'';for(const input of $$('[name=error-code]'))input.checked=a?.diagnostics?.errors?.includes(input.value)||false;techniqueSuggestions();companySuggestions();$('#note').value=a?.note||'';$('#statement').value=p?.statement||'';$('#statement-fields').open=Boolean(p?.statement);if(a)$(`input[name="result"][value="${a.result}"]`).checked=true;tagSuggestions();$('#formDialog').showModal()}
function badge(result){return `<span class="pill ${esc(result)}">${esc(labels[result])}</span>`}function empty(title,text){return `<div class="empty"><strong>${title}</strong>${text}</div>`}
function render(){const as=data.attempts, solved=as.filter(success), unique=new Set(solved.map(a=>a.problemId)), revisit=data.problems.filter(p=>{let a=attempts(p)[0];return a&&a.result!=='confident'});$('#nav-count').textContent=data.problems.length;$('#today').textContent=new Date().toLocaleDateString(undefined,{weekday:'long',month:'short',day:'numeric'});$('#stats').innerHTML=[['Total solves',solved.length,'All successful attempts','↗'],['Unique solved',unique.size,'Problems solved at least once','◇'],['Total attempts',as.length,'Successful and unsuccessful','◷'],['To revisit',revisit.length,'Latest attempt needs work','↻']].map(x=>`<div class="stat"><div class="stat-top">${x[0]}<span class="stat-icon">${x[3]}</span></div><strong>${x[1]}</strong><small>${x[2]}</small></div>`).join('');renderHeat();renderZetamac();renderRecent();renderCategories();renderLibrary();renderReview()}
function classification(a){if(!success(a))return 'Unsuccessful attempt';let previous=data.attempts.some(x=>x.problemId===a.problemId&&success(x)&&(new Date(x.date)<new Date(a.date)||(x.date===a.date&&x.id<a.id)));return previous?'Re-solve':'First solve'}
let sessions=data.zetamac??[];
async function mergeSessions(incoming) {
  const known=new Set(sessions.map(session=>session.id));
  const added=[];
  for(const session of incoming) {
    if(!session||typeof session.id!=='string'||known.has(session.id)||!Number.isInteger(session.score)||session.score<0||session.duration!==120||session.source!=='zetamac'||!Number.isFinite(Date.parse(session.timestamp)))continue;
    added.push(session);
    known.add(session.id);
  }
  if(!added.length)return;
  const previous=sessions;
  sessions=[...sessions,...added];
  data.zetamac=sessions;
  try { await save(); render(); }
  catch(error) { sessions=previous; data.zetamac=previous; alert('Could not queue Zetamac results. '+error.message); }
}
window.addEventListener('message',e=>{if(e.source===window&&e.origin===location.origin&&e.data?.type==='quant-tracker-zetamac-sessions'&&Array.isArray(e.data.sessions))mergeSessions(e.data.sessions)});
window.postMessage({type:'quant-tracker-zetamac-request'},location.origin);
function renderZetamac(){let sorted=[...sessions].sort((a,b)=>new Date(a.timestamp)-new Date(b.timestamp)),last=sorted.slice(-10),avg=last.length?last.reduce((n,s)=>n+s.score,0)/last.length:0;$('#zetamac-stats').innerHTML=[['Personal best',sorted.length?Math.max(...sorted.map(s=>s.score)):'—','Highest score','↗'],['Last 10 average',last.length?avg.toFixed(1):'—','Most recent games','◷'],['Games played',sorted.length,'Completed sessions','◇'],['Total practice time',sorted.reduce((n,s)=>n+s.duration,0)/60+' min','Time playing Zetamac','◷']].map(x=>`<div class="stat"><div class="stat-top">${x[0]}<span class="stat-icon">${x[3]}</span></div><strong>${x[1]}</strong><small>${x[2]}</small></div>`).join('');if(!sorted.length){$('#zetamac-chart').innerHTML=empty('No games yet.','Play a game with the extension connected to see your progress.');return}let rolling=sorted.map((s,i)=>{let v=sorted.slice(Math.max(0,i-9),i+1);return v.reduce((n,x)=>n+x.score,0)/v.length}),max=Math.max(1,...sorted.map(s=>s.score)),x=i=>50+(sorted.length===1?0:i*850/(sorted.length-1)),y=v=>240-v*200/max,points=sorted.map((s,i)=>`${x(i)},${y(s.score)}`).join(' '),trend=rolling.map((v,i)=>`${x(i)},${y(v)}`).join(' ');$('#zetamac-chart').innerHTML=`<div class="chart-legend"><span>● Score</span><span>━ Rolling 10-game average</span></div><div class="chart-scroll"><svg viewBox="0 0 940 290" role="img" aria-label="Zetamac scores and rolling average, from ${esc(fmt(sorted[0].timestamp))} to ${esc(fmt(sorted.at(-1).timestamp))}"><line x1="50" y1="240" x2="900" y2="240" stroke="#49576c"/><text x="5" y="44">${max}</text><text x="25" y="245">0</text><polyline points="${points}" fill="none" stroke="#88aaf0" stroke-width="2"/><polyline points="${trend}" fill="none" stroke="#e7c485" stroke-width="2"/>${sorted.map((s,i)=>`<circle cx="${x(i)}" cy="${y(s.score)}" r="4" fill="#abc5ff"><title>${esc(new Date(s.timestamp).toLocaleString())}: ${s.score}</title></circle>`).join('')}<text x="50" y="275">${esc(fmt(sorted[0].timestamp))}</text><text x="900" y="275" text-anchor="end">${esc(fmt(sorted.at(-1).timestamp))}</text></svg></div>`}
function renderHeat(){let now=new Date(),year=now.getFullYear(),start=new Date(year,0,1),end=new Date(year,11,31);start.setDate(start.getDate()-start.getDay());end.setDate(end.getDate()+6-end.getDay());$('#activity-year').textContent=year;$('#year-attempts').textContent=data.attempts.filter(a=>new Date(a.date).getFullYear()===year).length+sessions.filter(s=>new Date(s.timestamp).getFullYear()===year).length;$('#months').innerHTML=Array.from({length:12},(_,i)=>`<span>${new Date(year,i,1).toLocaleString(undefined,{month:'short'})}</span>`).join('');let cells='';for(let d=new Date(start);d<=end;d.setDate(d.getDate()+1)){let key=localDay(d), q=data.attempts.filter(a=>localDay(a.date)===key).length,z=sessions.filter(s=>localDay(s.timestamp)===key).length,count=q+z,outside=d.getFullYear()!==year;cells+=`<button type="button" class="level${Math.min(count,4)}" data-day="${key}" title="${esc(fmt(d))}: ${q} problem attempts, ${z} Zetamac games" aria-label="${esc(fmt(d))}: ${q} problem attempts, ${z} Zetamac games" ${outside?'style="opacity:.25"':''}></button>`}$('#heatmap').innerHTML=cells;let dayAs=data.attempts.filter(a=>localDay(a.date)===selectedDay).sort((a,b)=>new Date(b.date)-new Date(a.date)),zs=sessions.filter(s=>localDay(s.timestamp)===selectedDay).sort((a,b)=>new Date(a.timestamp)-new Date(b.timestamp));$('#day-detail').innerHTML=selectedDay?`<h3>${esc(fmt(new Date(selectedDay+'T12:00:00')))}</h3><div class="day-groups"><div><h4>Problems</h4><p>${dayAs.filter(a=>classification(a)==='First solve').length} new solves · ${dayAs.filter(a=>classification(a)==='Re-solve').length} re-solves · ${dayAs.filter(a=>!success(a)).length} unsuccessful</p>${dayAs.map(a=>`<div class="activity-row"><div class="row-main"><strong>${esc(problem(a.problemId)?.title||'Problem')}</strong><small>${esc(sourceName(problem(a.problemId)||{}))} · ${classification(a)}${a.note?' · '+esc(a.note):''}</small></div>${badge(a.result)}</div>`).join('')}</div><div><h4>Zetamac</h4><p>${zs.length} games · ${zs.reduce((n,s)=>n+s.duration,0)/60} minutes${zs.length?' · Best: '+Math.max(...zs.map(s=>s.score)):''}</p><p>${zs.length?'Scores: '+zs.map(s=>s.score).join(', '):'No games recorded.'}</p></div></div>`:''}
function renderRecent(){let as=[...data.attempts].sort((a,b)=>new Date(b.date)-new Date(a.date)).slice(0,4);$('#recent-list').innerHTML=as.length?as.map(a=>{let p=problem(a.problemId);return `<div class="activity-row"><div class="row-icon">↗</div><div class="row-main"><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.title)}</a><small>${esc(p.category||'Uncategorized')} · ${esc(fmt(a.date))}</small></div>${badge(a.result)}</div>`}).join(''):empty('No attempts yet.','Log an attempt to see it here.')}
function renderCategories(){let counts={};data.problems.forEach(p=>counts[p.category||'Uncategorized']=(counts[p.category||'Uncategorized']||0)+1);let entries=Object.entries(counts).sort((a,b)=>b[1]-a[1]);$('#categories').innerHTML=entries.length?entries.map(([k,v])=>`<div class="category-row"><div><span>${esc(k)}</span><span>${v}</span></div><div class="bar"><i style="width:${100*v/data.problems.length}%"></i></div></div>`).join(''):empty('No categories yet.','They’ll appear as you save problems.')}
function options(id,values){let el=$(id),old=el.value;el.innerHTML=el.options[0].outerHTML+values.map(v=>`<option ${v===old?'selected':''}>${esc(v)}</option>`).join('')}
function renderLibrary(){options('#filter-category',[...new Set(data.problems.map(p=>p.category).filter(Boolean))].sort());options('#filter-tag',[...new Set(data.problems.flatMap(p=>displayTags(p)))].sort());let ft=$('#filter-technique'),selectedTech=[...ft.querySelectorAll('input:checked')].map(o=>o.value),availableTech=[...new Set(data.problems.flatMap(p=>p.techniques||[]))].sort();ft.innerHTML=availableTech.length?availableTech.map(t=>`<label><input type="checkbox" value="${esc(t)}" ${selectedTech.includes(t)?'checked':''}>${esc(t)}</label>`).join(''):'<span>No techniques saved yet</span>';$('#tech-filter-label').textContent=selectedTech.length?`Techniques (${selectedTech.length})`:'All techniques';options('#filter-company',[...new Set(data.problems.flatMap(p=>p.companies||[]))].sort());let q=$('#search').value.toLowerCase(),source=$('#filter-source').value,level=$('#filter-level').value,cat=$('#filter-category').value,diff=$('#filter-difficulty').value,tag=$('#filter-tag').value,company=$('#filter-company').value;let ps=data.problems.filter(p=>(!source||(p.source||'quantguide')===source)&&(!level||p.level===level)&&(!cat||p.category===cat)&&(!diff||p.difficulty===diff)&&(!tag||displayTags(p).includes(tag))&&(!company||(p.companies||[]).includes(company))&&selectedTech.every(t=>(p.techniques||[]).includes(t))&&[p.title,p.url,p.category,...displayTags(p),...(p.companies||[]),...(p.techniques||[]),...attempts(p).map(a=>a.note)].join(' ').toLowerCase().includes(q)).sort((a,b)=>new Date(attempts(b)[0]?.date||0)-new Date(attempts(a)[0]?.date||0));$('#library-list').innerHTML=ps.length?ps.map(p=>{let as=attempts(p),last=as[0];return `<div class="problem-row"><div class="row-icon">↗</div><div class="row-main"><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.title)} ↗</a><small>${esc([sourceName(p),p.level?'Level '+p.level:'',p.category||'Uncategorized',p.difficulty,...displayTags(p),...(p.companies||[])].filter(Boolean).join(' · '))} · ${as.length} attempt${as.length===1?'':'s'}${last?' · '+esc(fmt(last.date)):''}</small>${(p.techniques||[]).length?`<small>Techniques: ${esc(p.techniques.join(' · '))}</small>`:''}${last?.note?`<small>${esc(last.note)}</small>`:''}</div><div class="row-meta">${last?badge(last.result):''}</div><div class="row-actions"><button class="icon-button" data-history="${p.id}">History</button><button class="icon-button" data-log="${p.id}">＋ Log</button><button class="icon-button" data-remove-problem="${p.id}" aria-label="Remove ${esc(p.title)}">Remove</button></div></div>`}).join(''):empty('No matching problems.','Log an attempt or try another filter.')}
function companyPractice(shuffle) {
  const company = $('#filter-company').value
  const candidates = data.problems.filter(p => {
    if (company && !(p.companies || []).includes(company)) return false
    const history = attempts(p)
    return shuffle ? history.length > 0 : history.some(a => ['struggled', 'hint', 'failed'].includes(a.result))
  })
  if (shuffle) {
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[candidates[i], candidates[j]] = [candidates[j], candidates[i]]
    }
  }
  reviewIds = (shuffle ? candidates.slice(0, 5) : candidates).map(p => p.id)
  $('#review-category').value = ''
  $('#review-tag').value = ''
  view('review')
  $('#review-company').value = company
  $('#review h1').textContent = (company ? company + ' · ' : '') + (shuffle ? 'Practice shuffle' : 'Past struggles')
  if (!reviewIds.length) $('#review-list').textContent = shuffle ? 'No attempted problems for this selection.' : 'No past struggles for this selection.'
}
$('#review-struggles').onclick = () => companyPractice(false)
$('#shuffle-attempted').onclick = () => companyPractice(true)
function chooseReview(){$('#review h1').textContent='Review queue';let now=Date.now();reviewIds=data.problems.filter(p=>(!$('#review-category').value||p.category===$('#review-category').value)&&(!$('#review-tag').value||(p.tags||[]).includes($('#review-tag').value))&&(!$('#review-company').value||(p.companies||[]).includes($('#review-company').value))&&attempts(p).length).map(p=>{let as=attempts(p),latest=as[0],age=latest?Math.min((now-new Date(latest.date))/86400000,365):365,hard=as.some(a=>a.result==='failed')?3:as.some(a=>a.result==='hint'||a.result==='struggled')?2:0;return{id:p.id,score:hard+Math.max(0,age)/30+Math.random()*3}}).sort((a,b)=>b.score-a.score).slice(0,5).map(x=>x.id);view('review')}
function renderReview(){options('#review-category',[...new Set(data.problems.map(p=>p.category).filter(Boolean))].sort());options('#review-tag',[...new Set(data.problems.flatMap(p=>displayTags(p)))].sort());options('#review-company',[...new Set(data.problems.flatMap(p=>p.companies||[]))].sort());$('#review-list').innerHTML=reviewIds.length?reviewIds.map(id=>problem(id)).filter(Boolean).map((p,i)=>`<div class="panel review-item"><div class="problem-row"><div class="row-icon">${String(i+1).padStart(2,'0')}</div><div class="row-main"><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.title)} ↗</a><small>${esc([sourceName(p),p.level?'Level '+p.level:'',p.category||'Uncategorized',p.difficulty,...displayTags(p),...(p.companies||[])].filter(Boolean).join(' · '))} · Last attempted ${esc(fmt(attempts(p)[0].date))}</small></div><button class="button primary" data-log="${p.id}">Log attempt</button></div><details><summary>Reveal previous notes</summary><p>${attempts(p).filter(a=>a.note).map(a=>`${esc(fmt(a.date))}: ${esc(a.note)}`).join('<br>')||'No notes yet.'}</p></details></div>`).join(''):empty('No problems selected.','Choose filters and select “Pick five”.')}
function showAttemptHistory(id){let p=problem(id);$('#history-title').textContent=p.title;$('#history-list').innerHTML=attempts(p).map(a=>`<div class="history-row"><div class="row-main">${badge(a.result)}<small>${esc(new Date(a.date).toLocaleString())}${a.recognition?' · '+esc(a.recognition):''}${a.note?' · '+esc(a.note):''}</small></div><button class="icon-button" data-edit="${a.id}">Edit</button><button class="icon-button" data-delete="${a.id}">Delete</button></div>`).join('');$('#historyDialog').showModal()}
document.addEventListener('keydown', event => {
  if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.isComposing || !$('#formDialog').open) return
  event.preventDefault()
  const form = $('#attemptForm')
  const saveButton = form.querySelector('button[type="submit"]')
  if (!event.repeat && !saveButton.disabled) form.requestSubmit(saveButton)
})
$('#attemptForm').addEventListener('submit',async event=>{
  event.preventDefault();
  const submit=$('#attemptForm button[type=submit]');
  if(submit.disabled)return;
  const previous=data;
  let synced;
  const wasQuickSave=quickSaveWindow;
  submit.disabled=true;
  try {
    const url=canonical($('#url').value);
    const title=$('#title').value.trim();
    if(!title)throw Error('Please enter a title.');
    const id=$('#attempt-id').value;
    const attempt=data.attempts.find(row=>row.id===id);
    const existing=findProblem(url);
    if(attempt&&attempt.problemId!==existing?.id)throw Error('The problem URL cannot be changed while editing an attempt.');
    const readList=field=>[...new Set($('#'+field).value.split(',').map(item=>item.trim()).filter(Boolean))];
    const source=sourceOf(url);
    const digest=existing?null:await crypto.subtle.digest('SHA-256',new TextEncoder().encode(url));
    const questionId=existing?.id??'q-'+Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
    const question={
      ...existing,id:questionId,url:existing?.url??url,source,
      level:source==='quantprof'?$('#level').value:'',title,
      category:$('#category').value,difficulty:$('#difficulty').value,
      tags:existing&&JSON.stringify(displayTags(existing))===JSON.stringify(readList('tags'))?existing.tags:readList('tags'),companies:readList('companies'),techniques:readList('techniques')
    };
    const statement=$('#statement').value.trim();
    const matchesCapture=wasQuickSave && selectedCapture?.url===url && selectedCapture?.text===statement;
    const automatic=matchesCapture && selectedCapture.method==='quantguide-prompt-v1' && $('#use-captured-prompt').hidden;
    const selected=matchesCapture && selectedCapture.method!=='quantguide-prompt-v1';
    if(statement!==(existing?.statement??'') || (automatic && existing?.statementCapture?.method!=='quantguide-prompt-v1')){
      question.statement=statement;
      question.statementCapture={
        method:automatic?'quantguide-prompt-v1':selected?'selected-text':'manual-paste',
        provenance:automatic?'observed-prompt':selected?'observed-selection':'user-reported',
        format:automatic?'text-with-latex':'plain-text',
        capturedAt:new Date().toISOString()
      };
    }
    const errors=$$('[name=error-code]:checked').map(input=>input.value);
    const recorded={
      ...(attempt??{id:uid(),problemId:question.id,date:new Date().toISOString(),
        activeTimeMs:null,observedHint:null,observedSolution:null,observedCorrectness:null}),
      result:$('input[name="result"]:checked').value,note:$('#note').value.trim(),
      recognition:$('#recognition').value,outcomeProvenance:'user-reported',
      diagnostics:{errors:errors.length?errors:null,assistance:$('#assistance').value||null,provenance:'user-reported'}
    };
    data={...data,
      problems:existing?data.problems.map(row=>row.id===question.id?question:row):[...data.problems,question],
      attempts:attempt?data.attempts.map(row=>row.id===recorded.id?recorded:row):[...data.attempts,recorded]
    };
    synced=await save();
  }catch(error){
    data=previous;
    alert('Could not queue this attempt. '+error.message);
    return;
  }finally{
    submit.disabled=false;
  }
  $('#formDialog').close();
  render();
  if(!synced||!wasQuickSave)return;
  try{if(window.opener)window.opener.focus()}catch{}
  window.close();
  const notice=document.createElement('div');
  notice.className='save-notice';
  notice.innerHTML='Attempt saved. You can close this tab and return to the problem. <button type="button" aria-label="Dismiss">×</button>';
  notice.querySelector('button').onclick=()=>notice.remove();
  document.body.appendChild(notice);
});
$('#url').addEventListener('change',()=>{try{let existing=findProblem($('#url').value);if(existing&&!$('#attempt-id').value){$('#title').value=existing.title;$('#level').value=existing.level||'';$('#category').value=existing.category||'';$('#difficulty').value=existing.difficulty||'';$('#companies').value=listText(existing.companies);$('#tags').value=listText(displayTags(existing));$('#techniques').value=listText(existing.techniques);techniqueSuggestions();companySuggestions();tagSuggestions()}}catch{}if(!$('#title').value){try{if(sourceOf($('#url').value)==='quantguide')$('#title').value=slugTitle($('#url').value)}catch{}}});$$('.nav').forEach(b=>b.onclick=()=>view(b.dataset.view));$$('[data-go]').forEach(b=>b.onclick=()=>view(b.dataset.go));$('#addTop').onclick=$('#addLibrary').onclick=()=>openForm();$('#setupOpen').onclick=()=>$('#setupDialog').showModal();$('#reviewButton').onclick=$('#reshuffle').onclick=chooseReview;$$('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());['#search','#filter-source','#filter-level','#filter-category','#filter-difficulty','#filter-tag','#filter-technique','#filter-company'].forEach(s=>$(s).addEventListener('input',renderLibrary));document.addEventListener('click',e=>{let b=e.target.closest('button');if(!b)return;if(b.dataset.day){selectedDay=b.dataset.day;renderHeat()}if(b.dataset.log)openForm(problem(b.dataset.log));if(b.dataset.history)showAttemptHistory(b.dataset.history);if(b.dataset.removeProblem){let p=problem(b.dataset.removeProblem);if(p&&confirm(`Remove “${p.title}” and all ${attempts(p).length} of its attempts? This cannot be undone.`)){removeRecords(p.id,null)}}if(b.dataset.edit){let a=data.attempts.find(x=>x.id===b.dataset.edit);$('#historyDialog').close();openForm(problem(a.problemId),a)}if(b.dataset.delete){let a=data.attempts.find(x=>x.id===b.dataset.delete);if(confirm('Delete this attempt?')){removeRecords(null,a)}}});
async function removeRecords(problemId, attempt) {
  const previous=data;
  data={...data,problems:data.problems.filter(row=>row.id!==problemId),
    attempts:data.attempts.filter(row=>row.problemId!==problemId&&row.id!==attempt?.id)};
  try{
    await save();
    if(problemId)reviewIds=reviewIds.filter(id=>id!==problemId);
    render();
    if(attempt){$('#historyDialog').close();showAttemptHistory(attempt.problemId);}
  }catch(error){
    data=previous;
    alert('Could not queue the deletion. '+error.message);
  }
}
function normalizeQuestionTitle(value){
  return value.toLowerCase().replace(/['’]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
}
function quickSaveTitle(url,capturedTitle,savedTitle){
  if(/^(?:https?:\/\/)?(?:www\.)?quantprof\.org\//i.test(url))return savedTitle||capturedTitle||''
  const fallback=slugTitle(url)
  const key=normalizeQuestionTitle(fallback)
  return [capturedTitle,savedTitle].map(value=>value?.trim()).find(value=>value&&normalizeQuestionTitle(value)===key)
    || fallback || savedTitle || ''
}
function questionAdapters(){
  return [
    {source:'quantguide', hostname:'quantguide.io', path:/^\/questions\/([^/]+)\/?$/i},
    {source:'quantprof', hostname:'quantprof.org', path:/^\/problems\/([A-Za-z0-9_-]+)\/?$/}
  ]
}
function extractQuantGuidePrompt(doc, key, normalize, getStyle){
  const selected=doc.querySelectorAll('[role="tab"][aria-selected="true"]')
  if(selected.length!==1 || normalize(selected[0].textContent)!=='prompt')return ''
  const tab=selected[0]
  const panel=doc.getElementById(tab.getAttribute('aria-controls'))
  const list=tab.closest('[role="tablist"]')
  if(!tab.id || !panel || !list?.parentElement.contains(panel) || panel.getAttribute('role')!=='tabpanel' ||
      panel.getAttribute('aria-labelledby')!==tab.id)return ''
  const excluded='[hidden], [aria-hidden="true"], [inert], nav, aside, footer, script, style, template, form, button, input, details, [data-hint], [data-solution], [data-explanation], [data-answer-feedback], [data-correct-answer], [data-correct], [data-answer-key], .hint, .solution'
  const visible=node=>!node.closest(excluded) && node.getClientRects().length>0 &&
    !['hidden','collapse'].includes(getStyle(node).visibility)
  // Only trust the title row owned by this tab list, never the browser title.
  const titleRow=list.nextElementSibling
  const titles=titleRow?.querySelectorAll('.text-xl, h1, h2, [role="heading"]')
  if(!key || !titles || [...titles].filter(node=>visible(node) && normalize(node.innerText)===key).length!==1 ||
      titleRow.contains(panel) || !visible(panel))return ''
  const statements=[...panel.querySelectorAll('.mb-8 > .__Latex__, [data-question-statement]')].filter(visible)
  if(statements.length!==1)return ''
  const statement=statements[0]
  const choices=[...panel.querySelectorAll('[data-answer-choices], [role="radiogroup"][aria-label]')]
    .filter(node=>!statement.contains(node) && visible(node) &&
      (node.hasAttribute('data-answer-choices') || /^(answer )?(choices|options)$/i.test(node.getAttribute('aria-label')?.trim())))
  const graded='[aria-checked="true"], [aria-selected="true"], [checked], [data-correct], [data-correct-answer], [data-answer-key], [data-answer-feedback]'
  if(choices.length>1 || [statement, ...choices].some(node=>node.querySelector(graded)))return ''
  const forbidden=/^(?:(?:show|hide|view|reveal)\s+)?(?:hints?(?:\s+\d+)?|solutions?|explanations?|answer\s*key|correct\s+answers?|related\s+questions|discussion)(?:\s*[:.\-–—]|\s*$)/i
  let unsafe=false
  function serialize(node){
    if(node.nodeType===3)return node.nodeValue.replace(/\r\n?/g,'\n').replace(/[\t ]+/g,' ')
    if(node.nodeType!==1 || node.matches(excluded))return ''
    const tag=node.localName
    const style=getStyle(node)
    if(style.display==='none' || ['hidden','collapse'].includes(style.visibility))return ''
    if(node.matches('.katex, mjx-container, math')){
      const tex=node.querySelector('annotation[encoding="application/x-tex"]')?.textContent.trim() || node.getAttribute('data-tex')
      if(!tex){unsafe=true;return ''}
      const display=node.closest('.katex-display, mjx-container[display="true"], math[display="block"]')
      return display?'\n\\['+tex+'\\]\n':'\\('+tex+'\\)'
    }
    if(tag==='br')return '\n'
    if(['img','svg','canvas','iframe'].includes(tag)){unsafe=true;return ''}
    const inner=[...node.childNodes].map(serialize).join('')
    if(tag==='sup' || tag==='sub')return (tag==='sup'?'^':'_')+'{'+inner.trim()+'}'
    if(tag==='li' || node.getAttribute('role')==='radio'){
      const parent=node.parentElement
      const marker=parent.localName==='ol'?(Number(parent.getAttribute('start')||1)+[...parent.children].indexOf(node))+'. ':'- '
      return '\n'+marker+inner.trim()+'\n'
    }
    if(tag==='th' || tag==='td')return inner.trim()+'\t'
    if(tag==='tr')return '\n'+inner.trimEnd()+'\n'
    if(['p','div','section','blockquote','ul','ol','table','h2','h3','h4'].includes(tag))return '\n'+inner+'\n'
    return inner
  }
  const prompt=serialize(statement)
  const options=choices[0]?serialize(choices[0]):''
  const result=(prompt+(options.trim()?'\n\nAnswer choices\n'+options:''))
    .split('\n').map(line=>line.trim()).join('\n').replace(/\n{3,}/g,'\n\n').trim()
  if(unsafe || !prompt.trim() || result.split('\n').some(line=>forbidden.test(line.trim().replace(/^(?:[-*]|\d+\.) /,''))))return ''
  return result
}
function saveSourceQuestion(base,normalize,adapters,extractPrompt){
  const host=location.hostname.toLowerCase().replace(/^www\./,'')
  const adapter=adapters.find(source=>source.hostname===host && source.path.test(location.pathname))
  if(!adapter){
    alert('Open a QuantGuide question or QuantProf problem first.')
    return
  }
  const path=location.pathname.match(adapter.path)
  const quantprof=adapter.source==='quantprof'

  let slug=path[1]
  try{slug=decodeURIComponent(slug)}catch{}
  const key=normalize(slug)
  const pageTitle=document.title.match(/^(.+?)\s*[-–—|]\s*Quant\s*Guide\s*$/i)?.[1].trim()
  const headings=Array.from(document.querySelectorAll('h1, h2, [role="heading"]'),element=>element.innerText.trim())
  const bodyLines=document.body.innerText.split('\n')
  const title=quantprof?(headings.find(value=>value&&value!=='QuantProf'&&value!=='Problems')||''):[pageTitle,...headings,...bodyLines].find(value=>value&&normalize(value)===key)?.trim()||''
  const categories=new Map([
    ['probability','Probability'],['statistics','Statistics'],['brainteaser','Brainteasers'],
    ['brainteasers','Brainteasers'],['brain teaser','Brainteasers'],['brain teasers','Brainteasers'],
    ['pure math','Pure Math'],['finance','Finance']
  ])
  const difficulties=new Map([['easy','Easy'],['medium','Medium'],['hard','Hard']])
  const labels=/^(?:(?:topic|category|difficulty) )?(brain teasers?|brainteasers?|pure math|probability|statistics|finance|easy|medium|hard)(?= |$)/
  const lines=bodyLines.map(normalize).filter(Boolean)
  let category='',difficulty=''
  for(const [index,line] of lines.entries()){
    if(!key||(line!==key&&!line.startsWith(key+' ')))continue

    let foundCategory='',foundDifficulty=''
    const tail=line.slice(key.length).trim()
    const metadata=[tail,...lines.slice(index+1,index+4)].filter(Boolean)
    for(let row of metadata){
      const rowLabels=[]
      while(row){
        const match=row.match(labels)
        if(!match)break
        rowLabels.push(match[1])
        row=row.slice(match[0].length).trim()
      }
      if(row||!rowLabels.length)break
      for(const label of rowLabels){
        foundCategory ||= categories.get(label)||''
        foundDifficulty ||= difficulties.get(label)||''
      }
      if(foundCategory&&foundDifficulty)break
    }
    if(foundCategory&&foundDifficulty){
      category=foundCategory
      difficulty=foundDifficulty
      break
    }
    if(!category&&!difficulty){
      category=foundCategory
      difficulty=foundDifficulty
    }
  }

  const url=new URL(base)
  const sourceUrl=new URL(location.href)
  sourceUrl.search=''
  sourceUrl.hash=''
  url.searchParams.set('url',sourceUrl.href)
  url.searchParams.set('title',title)
  url.searchParams.set('category',category)
  url.searchParams.set('difficulty',difficulty)
  if(quantprof)url.searchParams.set('level',document.body.innerText.match(/\bLvl\s*(10|[1-9])\s*\/\s*10\b/i)?.[1]||'')
  // Transport only an explicit selection. Display it in the form for review.
  const selection=window.getSelection?.()
  const text=selection?.toString().trim()
  if(text && selection.rangeCount===1 && !/^(?:hint|solution|answer|explanation|discussion|related questions)\b/im.test(text)){
    const excluded='nav, aside, footer, button, [role="navigation"], [hidden], [aria-hidden="true"], [data-hint], [data-solution]'
    const fragment=selection.getRangeAt(0).cloneContents()
    const insideExcluded=[selection.anchorNode,selection.focusNode].some(node=>
      (node?.nodeType===1?node:node?.parentElement)?.closest(excluded))
    const encoded=encodeURIComponent(text)
    if(!insideExcluded&&!fragment.querySelector(excluded)&&encoded.length<=3500)url.hash='selection='+encoded
  }
  if(!quantprof && !url.hash && typeof window.getComputedStyle==='function'){
    try{
      const prompt=extractPrompt(document,key,normalize,window.getComputedStyle.bind(window))
      const encoded=encodeURIComponent(prompt)
      if(prompt && encoded.length<=12000)url.hash='prompt-v1='+encoded
      else url.searchParams.set('capture','manual')
    }catch{url.searchParams.set('capture','manual')}
  }
  window.open(url.toString(),'_blank','noopener')
}
const base=location.origin+location.pathname
$('#bookmarklet').href='javascript:'+encodeURIComponent(`(${saveSourceQuestion.toString()})(${JSON.stringify(base)},${normalizeQuestionTitle.toString()},(${questionAdapters.toString()})(),(${extractQuantGuidePrompt.toString()}))`)
const draftKey='quick-save-draft:'+document.querySelector('meta[name=tracker-account]').content
let selectedCapture=null
const fields=['url','title','level','category','difficulty','tags','techniques','companies','recognition','note','statement','assistance']
const dialog=$('#formDialog')
const autoPromptStatus='Review the captured prompt before saving. Private tutors can retrieve this saved prompt.'
$('#use-captured-prompt').onclick=()=>{
  if(selectedCapture?.method!=='quantguide-prompt-v1')return
  $('#statement').value=selectedCapture.text
  $('#capture-status').textContent=autoPromptStatus
  $('#use-captured-prompt').hidden=true
  rememberDraft()
}
function rememberDraft(){
  if(!quickSaveWindow||!dialog.open)return
  const draft=Object.fromEntries(fields.map(id=>[id,$('#'+id).value]))
  draft.offerCapturedPrompt=!$('#use-captured-prompt').hidden
  draft.captureStatus=$('#capture-status').textContent
  draft.errors=$$('[name=error-code]:checked').map(input=>input.value)
  draft.result=$('input[name=result]:checked')?.value
  draft.scroll=dialog.scrollTop
  draft.selectedCapture=selectedCapture
  try{sessionStorage.setItem(draftKey,JSON.stringify(draft))}catch{}
}
$('#attemptForm').addEventListener('input',rememberDraft)
$('#attemptForm').addEventListener('change',rememberDraft)
window.addEventListener('pagehide',rememberDraft)
document.addEventListener('visibilitychange',()=>{if(document.hidden)rememberDraft()})
dialog.addEventListener('close',()=>{
  if(!window.history.state?.quickSave)return
  try{sessionStorage.removeItem(draftKey)}catch{}
  window.history.replaceState(null,'',location.pathname)
  quickSaveWindow=false
  document.body.classList.remove('quick-mode')
  render()
})
let params=new URLSearchParams(location.search)
if(params.has('url')){
  let existing=findProblem(params.get('url'))
  let selected
  try{
    const captureUrl=canonical(params.get('url'))
    const encoded=location.hash.slice(1)
    if(encoded.startsWith('selection=')&&encoded.length<=3510){
      const text=decodeURIComponent(encoded.slice('selection='.length)).trim()
      if(text)selected={url:captureUrl,text}
    }else if(encoded.startsWith('prompt-v1=') && encoded.length<=12010 && sourceOf(captureUrl)==='quantguide'){
      const text=decodeURIComponent(encoded.slice('prompt-v1='.length)).trim()
      if(text)selected={url:captureUrl,text,method:'quantguide-prompt-v1'}
    }
  }catch{}
  selectedCapture=selected??null
  const automatic=selected?.method==='quantguide-prompt-v1'
  const offerReplacement=Boolean(automatic && existing?.statement)
  openForm({...existing,statement:offerReplacement?existing.statement:selected?.text??existing?.statement,url:params.get('url'),title:quickSaveTitle(params.get('url'),params.get('title'),existing?.title),category:existing?.category||params.get('category'),difficulty:existing?.difficulty||params.get('difficulty'),level:existing?.level||params.get('level')})
  window.history.replaceState({quickSave:true},'',location.pathname)
  $('#use-captured-prompt').hidden=!offerReplacement
  $('#capture-status').textContent=offerReplacement
    ? 'Your saved statement is still in the editor. You can preview the new capture before replacing it.'
    : automatic ? autoPromptStatus
    : params.get('capture')==='manual' && !existing?.statement
      ? 'Automatic capture was unavailable. Select the prompt on QuantGuide and run Quick Save again, or paste it here.'
      : ''
  if($('#capture-status').textContent)$('#statement-fields').open=true
  rememberDraft()
}else if(window.history.state?.quickSave){
  let draft
  try{draft=JSON.parse(sessionStorage.getItem(draftKey))}catch{}
  if(draft){
    quickSaveWindow=true
    selectedCapture=draft.selectedCapture??null
    openForm()
    for(const id of fields)$('#'+id).value=draft[id]||''
    $('#use-captured-prompt').hidden=!draft.offerCapturedPrompt
    $('#capture-status').textContent=draft.captureStatus||''
    $('#statement-fields').open=Boolean(draft.statement||draft.captureStatus)
    for(const input of $$('[name=error-code]'))input.checked=draft.errors?.includes(input.value)||false
    for(const radio of $$('input[name=result]'))radio.checked=radio.value===draft.result
    tagSuggestions();techniqueSuggestions();companySuggestions()
    dialog.scrollTop=draft.scroll||0
  }
}
if(quickSaveWindow)document.body.classList.add('quick-mode')
else render()


$('#exportOpen').onclick=async()=>{
  try{await window.exportTracker()}
  catch(error){alert('Could not download the latest account backup. '+error.message)}
};
$('#importOpen').onclick=()=>$('#importFile').click();
$('#importFile').onchange=async event=>{
  const previous=data;
  try{
    const file=event.target.files[0];
    if(!file)return;
    if(file.size>2000000)throw Error('Backup exceeds the import limit.');
    const incoming=JSON.parse(await file.text());
    const next=window.trackerModel.mergeImport(data,incoming);
    data=next;
    sessions=data.zetamac;
    const synced=await save('import');
    render();
    alert(synced?'Backup imported.':'Import is queued. See the sync status.');
  }catch(error){
    data=previous;
    sessions=data.zetamac??[];
    alert('Could not import this file. '+error.message);
  }finally{
    event.target.value='';
  }
};
