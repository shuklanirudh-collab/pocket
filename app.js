import {all,get,put,del,dump,merge,wipe} from './db.js';
import {importDeck,validate} from './deck.js';
import {grade,isDue,isKnown,dayKey} from './srs.js';
import {getCfg,setCfg,syncNow,pageImage} from './sync.js';

const $=s=>document.querySelector(s), app=$('#app');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ico={today:'<path d="M12 3v2M12 19v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M3 12h2M19 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4"/><circle cx="12" cy="12" r="4"/>',
 acad:'<path d="M3 8l9-4 9 4-9 4-9-4z"/><path d="M7 10.5V15c0 1.5 2.2 3 5 3s5-1.5 5-3v-4.5"/>',
 brain:'<path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1V4a3 3 0 0 0-3 0zM15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1"/>',
 notes:'<path d="M6 3h9l4 4v14H6z"/><path d="M9 12h7M9 16h5"/>',
 set:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>'};
const NAV=[['today','Today','today'],['courses','Courses','acad'],['brain','Brain','brain'],['notes','Notes','notes'],['settings','More','set']];
$('#nav').innerHTML=NAV.map(([h,l,i])=>`<a href="#/${h}" data-n="${h}"><svg viewBox="0 0 24 24">${ico[i]}</svg><span>${l}</span></a>`).join('');

let S={}; // transient session state
const chartSvg=raw=>{let d;try{d=JSON.parse(raw.replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&'))}catch(e){return ''}
  const xs=d.x||[],ys=d.y||[];if(!xs.length||xs.length!==ys.length)return '';
  const W=340,H=210,L=46,R=12,T=30,B=46,pw=W-L-R,ph=H-T-B,mx0=Math.max(...ys),mn=Math.min(0,...ys),mx=(mx0>0?mx0*1.1:1),n=xs.length;
  const yv=v=>T+ph-(v-mn)/(mx-mn)*ph,xc=k=>L+pw*(k+.5)/n,fm=v=>Math.abs(v)>=100?String(Math.round(v)):String(+v.toPrecision(2));
  let g=`<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(d.title||'chart')}"><text x="${W/2}" y="16" class="ct">${esc(d.title||'')}</text>`;
  for(let k=0;k<=4;k++){const v=mn+(mx-mn)*k/4,y=yv(v);g+=`<line x1="${L}" x2="${W-R}" y1="${y}" y2="${y}" class="gl"/><text x="${L-6}" y="${y+4}" class="ay">${fm(v)}</text>`}
  if(d.type==='line'){g+=`<polyline class="ln" points="${ys.map((v,k)=>xc(k)+','+yv(v)).join(' ')}"/>`+ys.map((v,k)=>`<circle class="pt" cx="${xc(k)}" cy="${yv(v)}" r="3.5"/>`).join('')}
  else{const bw=Math.min(40,pw/n*.62);g+=ys.map((v,k)=>{const y=yv(Math.max(v,0)),h=Math.abs(yv(v)-yv(0));return `<rect class="bar" x="${xc(k)-bw/2}" y="${v>=0?y:yv(0)}" width="${bw}" height="${Math.max(h,1)}" rx="3"/><text x="${xc(k)}" y="${(v>=0?y:yv(0))-4}" class="bv">${fm(v)}</text>`}).join('')}
  g+=xs.map((v,k)=>`<text x="${xc(k)}" y="${H-B+16}" class="ax">${esc(String(v).length>11?String(v).slice(0,10)+'…':v)}</text>`).join('');
  if(d.xlabel)g+=`<text x="${L+pw/2}" y="${H-6}" class="al">${esc(d.xlabel)}</text>`;
  if(d.ylabel)g+=`<text transform="translate(11 ${T+ph/2}) rotate(-90)" class="al">${esc(d.ylabel)}</text>`;
  return `<figure class="figc">${g}</svg>${d.note?`<figcaption>${esc(d.note)}</figcaption>`:''}</figure>`};
const tblHtml=blk=>{const ls=blk.trim().split('\n').map(l=>l.trim()),hasSep=ls[1]&&/^\|[\s:|-]+\|$/.test(ls[1]);
  const cells=l=>l.replace(/^\||\|$/g,'').split('|').map(c=>c.trim());
  const body=ls.filter((l,k)=>!(hasSep&&k===1)),head=hasSep?body.shift():null;
  return `<div class="tblw"><table class="tbl">${head?`<thead><tr>${cells(head).map(c=>`<th>${c}</th>`).join('')}</tr></thead>`:''}<tbody>${body.map(l=>`<tr>${cells(l).map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`};
const fmt=t=>{const bl=[];let r=esc(t).replace(/```(\w+)?\n([\s\S]*?)```/g,(m,lang,c)=>{bl.push(lang==='chart'?chartSvg(c):'<pre class="cb"><code>'+c.replace(/\n$/,'')+'</code></pre>');return '\u0002'+(bl.length-1)+'\u0002'});r=r.replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/`([^`]+)`/g,'<code>$1</code>').replace(/(https?:\/\/[^\s)\]<]+)/g,'<a href="$1" target="_blank" rel="noopener">$1</a>');r=r.replace(/(?:^|\n)((?:\|[^\n]*\|[ \t]*(?:\n|$))+)/g,(m,b)=>'\n\u0003'+tblHtml(b)+'\u0003\n');r=r.replace(/\n/g,'<br>').replace(/<br>?\u0003/g,'').replace(/\u0003<br>?/g,'').replace(/\u0003/g,'');return r.replace(/\u0002(\d+)\u0002/g,(m,k)=>bl[k])};
/* display-only cleanup of course text: no sources, no [check] tags, second person */
const clean=t=>{const x=String(t);if(/^\s*(?:\d+\.\s|Exam-style:)/.test(x))return x;
  return x.replace(/\s*\*\*\[[^\]]*\]\*\*/g,'').replace(/\s*\[[^\]]*(?:check|source|found by search|not opened)[^\]]*\]/gi,'')
   .replace(/\((?:[A-Z][\w.\- ]+ et al\.? ?\d{4}):\s*([^()]*)\)/g,'($1)')
   .replace(/\s*\((?:[^()]*?(?:et al\.?|OpenStax|Khan Academy|PubMed|PMC|checked)[^()]*)\)/g,'')
   .replace(/\bhis\b/g,'your').replace(/\bHis\b/g,'Your')};
const msg=(el,t,k='')=>{el.className='msg '+k;el.textContent=t};
const day=()=>dayKey();

async function route(){
  const [,r='today',a,b]=location.hash.split('/');
  document.querySelectorAll('#nav a').forEach(x=>x.toggleAttribute('aria-current',x.dataset.n===r)||x.removeAttribute('aria-current'));
  document.querySelectorAll('#nav a').forEach(x=>{if(x.dataset.n===r)x.setAttribute('aria-current','page')});
  const V={today,courses,academics,subject,chapter,review,quiz,brain,notes,settings,doc,mistake};
  app.innerHTML='<div class="view">'+await (V[r]||today)(decodeURIComponent(a||''),b)+'</div>';
  scrollTo(0,0);
}
addEventListener('hashchange',route);

/* ---------- Today ---------- */
async function dailyFact(){
  const facts=(await all('facts')).sort((x,y)=>x.order-y.order);
  let f=facts.find(x=>x.shown_on===day());
  if(!f){f=facts.find(x=>x.state==='new')||facts.sort((x,y)=>(x.shown_on||'').localeCompare(y.shown_on||''))[0];if(f){f.shown_on=day();if(f.state==='new')f.state='seen';await put('facts',f)}}
  return f;
}
async function today(){
  const f=await dailyFact(), cards=await all("cards"), cnext=await courseNext();
  const dueN=cards.filter(c=>(c.seen>0)&&isDue(c)).length, fresh=cards.filter(c=>!c.seen).length, known=cards.filter(isKnown).length;
  const h=new Date().getHours(), greet=h<5?'Late night':h<12?'Good morning':h<18?'Good afternoon':'Good evening';
  return `<p class="eyebrow">${new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'})}</p><h1>${greet}</h1><p class="lede">One fact, then your cards.</p>
  <section class="card hero"><p class="eyebrow">Brain fact of the day</p>
  ${f?`<p class="fact">${esc(f.text)}</p>${f.source?`<span class="src">${esc(f.source)}</span>`:''}
   <div id="rc">${f.recall?`<div class="recall"><b>Recall:</b> <span id="rq">${esc(f.recall)}</span></div>`:''}</div>
   <div class="row" style="margin-top:16px"><a class="btn pri" href="#/brain" style="text-decoration:none">All facts</a></div>`
  :`<p class="fact">No facts yet.</p><p class="src">Import a Brain deck in More.</p>`}</section>
  ${cnext.length?`<section class="card"><p class="eyebrow">Courses · do whenever you want</p><div class="list">${cnext.map(x=>`<a class="item" href="#/chapter/${encodeURIComponent(x.c.id)}" style="--c:${x.s.colour};text-decoration:none;color:inherit"><i class="dot"></i><span class="t"><b>${esc(x.s.name)}</b><small>${esc(x.c.title.replace(/\s*\(about[^)]*\)\s*$/,''))} · ${x.done}/${x.n} done</small></span><span class="chev">›</span></a>`).join('')}</div></section>`:''}
  <div class="stats"><div class="stat"><b>${dueN}</b><span>Due</span></div><div class="stat"><b>${fresh}</b><span>New</span></div><div class="stat"><b>${known}</b><span>Known</span></div></div>
  <div class="row"><a class="btn pri" href="#/review/all" style="text-decoration:none">${dueN+fresh?`Review ${Math.min(dueN+fresh,20)} cards`:'Nothing due'}</a><a class="btn" href="#/mistake" style="text-decoration:none">Add a mistake</a></div>`;
}

/* ---------- Courses ---------- */
async function courses(){
  const cid=(await all('categories')).filter(c=>c.name==='Courses').map(c=>c.id);
  const showAll=localStorage.getItem('pocket-all-courses')==='1', MAINC=['Neurology','Python','Computational neuroscience'];
  const subs=(await all('subjects')).filter(x=>cid.includes(x.categoryId)&&(showAll||MAINC.includes(x.name))).sort((a,b)=>MAINC.indexOf(a.name)-MAINC.indexOf(b.name)||a.name.localeCompare(b.name)), books=await all('books'), chs=await all('chapters');
  const cards=subs.map(s=>{const bk=books.filter(b=>b.subjectId===s.id).map(b=>b.id),cs=chs.filter(c=>bk.includes(c.bookId)),dn=cs.filter(c=>c.done_on).length,nx=cs.filter(c=>!c.done_on).sort((a,b)=>(a.order-b.order))[0];
    return `<a class="item course" href="#/subject/${encodeURIComponent(s.id)}" style="--c:${s.colour};text-decoration:none;color:inherit"><i class="dot"></i><span class="t"><b>${esc(s.name)}</b><small>${dn} of ${cs.length} units done</small><span class="prog thin"><i style="width:${cs.length?dn/cs.length*100:0}%"></i></span></span><span class="chev">›</span></a>`}).join('');
  return `<p class="eyebrow">Skill stack</p><h1>Courses</h1><p class="lede">Pick a course, then a unit. Each unit is a short lesson with a quiz at the end.</p><div class="list">${cards||empty('No courses synced yet. Press Sync now in More.')}</div><p class="src" style="margin-top:18px"><a href="#" data-act="togcourses" style="color:var(--dim)">${showAll?'Show only my three main courses':'Show other courses'}</a></p>`;
}
/* ---------- Academics (hidden from the menu; still opens by link) ---------- */
async function academics(){
  const cats=await all('categories'),acad=new Set(cats.filter(c=>c.kind==='academics').map(c=>c.id));
  const showAll=localStorage.getItem('pocket-all-subjects')==='1', MAIN=['Biology','Chemistry','Add Maths'];
  const subs=(await all('subjects')).filter(x=>acad.has(x.categoryId)&&(showAll||MAIN.includes(x.name))), cards=await all('cards'), chs=await all('chapters'), books=await all('books');
  if(!subs.length) return `<p class="eyebrow">Academics</p><h1>Subjects</h1>${empty('No subjects yet. Import a deck in More and your subjects appear here.')}`;
  const rows=subs.sort((a,b)=>a.name.localeCompare(b.name)).map(s=>{
    const bk=books.filter(b=>b.subjectId===s.id).map(b=>b.id), cs=chs.filter(c=>bk.includes(c.bookId)).map(c=>c.id), n=cards.filter(c=>cs.includes(c.chapterId)).length;
    return `<a class="item" href="#/subject/${encodeURIComponent(s.id)}" style="--c:${s.colour};text-decoration:none;color:inherit"><i class="dot"></i><span class="t"><b>${esc(s.name)}</b><small>${cs.length} chapter${cs.length===1?"":"s"} · ${n} card${n===1?"":"s"}</small></span><span class="chev">›</span></a>`}).join('');
  return `<p class="eyebrow">Academics</p><h1>Subjects</h1><p class="lede">Pick a subject, then a chapter.</p><div class="list">${rows}</div><p class="src" style="margin-top:18px"><a href="#" data-act="togsubj" style="color:var(--dim)">${showAll?'Show only Biology, Chemistry and Add Maths':'Show other subjects'}</a></p>`;
}
async function subject(id){
  const s=await get('subjects',id); if(!s) return empty('Subject not found');
  const books=(await all('books')).filter(b=>b.subjectId===id), chs=await all('chapters'), cards=await all('cards');
  const mo=b=>Math.min(999,...chs.filter(c=>c.bookId===b.id).map(c=>c.order??0));books.sort((x,y)=>mo(x)-mo(y));
  const blocks=books.map(b=>`<h2>${esc(b.title)}</h2><div class="list">${chs.filter(c=>c.bookId===b.id).sort((x,y)=>(x.order-y.order)||x.title.localeCompare(y.title,undefined,{numeric:true})).map(c=>{
    const cc=cards.filter(x=>x.chapterId===c.id), dn=cc.filter(x=>x.seen&&isDue(x)||!x.seen).length;
    return `<a class="item" href="#/chapter/${encodeURIComponent(c.id)}" style="--c:${s.colour};text-decoration:none;color:inherit"><i class="dot"></i><span class="t"><b>${c.done_on?'✓ ':''}${esc(c.title.replace(/\s*\(about[^)]*\)\s*$/,''))}</b><small>${(b.source||'').startsWith('Skill-Courses')?(c.done_on?'Done '+esc(c.done_on):c.start?'Start here':'Not done yet'):`${cc.length} cards${dn?` · ${dn} to do`:''}`}</small></span><span class="chev">›</span></a>`}).join('')}</div>`).join('');
  const docs=(await all('docs')).filter(d=>d.subjectId===id).sort((a,b)=>a.title.localeCompare(b.title,undefined,{numeric:true}));
  const lib=docs.length?['notes','paper'].map(k=>{const ds=docs.filter(d=>d.kind===k);return ds.length?`<h2>${k==='notes'?'Library: notes':'Library: past papers'}</h2><div class="list">${ds.map(d=>`<a class="item" href="#/doc/${encodeURIComponent(d.id)}" style="--c:${s.colour};text-decoration:none;color:inherit"><i class="dot"></i><span class="t"><b>${esc(d.title)}</b><small>${d.pages.length} pages${d.ms?.length?` · mark scheme ${d.ms.length}`:''}</small></span><span class="chev">›</span></a>`).join('')}</div>`:''}).join(''):'';
  const isCourse=(await all('categories')).some(c=>c.id===s.categoryId&&c.name==='Courses');
  return `<a class="back" href="#/${isCourse?'courses':'academics'}">‹ ${isCourse?'Courses':'Subjects'}</a><h1>${esc(s.name)}</h1>${blocks}${lib}${!blocks&&!lib?empty('Nothing here yet.'):''}`;
}
async function chapter(id,tab){
  const c=await get('chapters',id); if(!c) return empty('Chapter not found');
  const b=await get('books',c.bookId), s=await get('subjects',b.subjectId);
  const cards=(await all('cards')).filter(x=>x.chapterId===id), qs=(await all('questions')).filter(x=>x.chapterId===id), ns=(await all('notes')).filter(x=>x.parentId===id);
  const syl=ns.filter(n=>n.kind==='obj'||n.kind==='key'), plain=ns.filter(n=>!n.kind), course=(b.source||'').startsWith('Skill-Courses');
  tab=tab||(course?'learn':syl.length?'read':'cards');
  const T=(k,l)=>`<button role="tab" aria-selected="${tab===k}" onclick="location.hash='#/chapter/${encodeURIComponent(id)}/${k}'">${l}</button>`;
  let body='';
  if(tab==='read') body=await readBlock(id,c,s,syl,qs);
  if(tab==='cards') body=cards.length?`<div class="card"><p class="eyebrow">${cards.length} cards · ${cards.filter(x=>isDue(x)||!x.seen).length} to do</p><div class="row"><a class="btn pri" href="#/review/${encodeURIComponent(id)}" style="text-decoration:none">Study this chapter</a></div></div>`+cards.map(x=>`<div class="note qa"><b>${esc(x.front)}</b><span>${esc(x.back)}</span></div>`).join(''):empty('No cards in this chapter.');
  if(tab==='quiz') body=qs.length?`<div class="card"><p class="eyebrow">${qs.length} questions</p><div class="row"><a class="btn pri" href="#/quiz/${encodeURIComponent(id)}/all" style="text-decoration:none">Start quiz</a><a class="btn" href="#/quiz/${encodeURIComponent(id)}/weak" style="text-decoration:none">Weak ones only</a></div></div>`:empty('No questions in this chapter.');
  if(tab==='learn') body=lessonBlock(c,plain,qs);
  if(tab==='notes') body=notesBlock(id,course?plain.filter(n=>!n.auto):plain);
  return `<a class="back" href="#/subject/${encodeURIComponent(s.id)}">‹ ${esc(s.name)}</a><p class="eyebrow">${esc(b.title)}</p><h1>${esc(c.title.replace(/\s*\(about[^)]*\)\s*$/,''))}</h1><div class="tabs" role="tablist">${course?T('learn','Learn')+T('notes','My notes'):`${syl.length?T('read','Read'):''}${T('cards','Cards')}${T('quiz','Quiz')}${T('notes','Notes')}`}</div>${body}`;
}
const noteNo=n=>parseInt(String(n.id).replace(/^.*-t/,''))||0;
const mins=t=>(String(t).match(/about (\d+(?:-\d+)?) min/)||[])[1];
const lab=t=>{const m=String(t).match(/^\*\*([^*]+?):?\*\*:?\s*([\s\S]*)$/);return m?[m[1].toLowerCase().replace(/:$/,''),m[2]]:['',String(t)]};
const items=b=>b.split(/\n(?=•|\d+\.\s)/).map(x=>x.replace(/^•\s*|^\d+\.\s*/,'').trim()).filter(Boolean);
const code=t=>fmt(t).replace(/<br>/g,'<br>');
const heads=t=>{const m=String(t).match(/^\*\*([^*]+?):?\*\*:?\s*([\s\S]*)$/);return m?[m[1].replace(/:$/,''),m[2]]:['',String(t)]};
const linkLine=t=>{const m=String(t).match(/^([\s\S]*?)\s*(https?:\/\/[^\s)\]]+)\s*(\[[^\]]*\])?\s*$/);if(!m)return `<li>${fmt(t)}</li>`;const ok=m[3]?`<span class="chk-tag">${esc(m[3].slice(1,-1))}</span>`:'';return `<li class="res"><a class="reslink" href="${esc(m[2])}" target="_blank" rel="noopener">${esc(m[1].replace(/[:\-–\s]+$/,'')||'Open')}<span aria-hidden="true"> ↗</span></a>${ok}</li>`};
const quizItems=ps=>ps.flatMap(x=>/\n(•|\d+\.\s)/.test(x)?items(x):[x.replace(/^\d+\.\s*/,'')]).map(x=>{const m=x.match(/^(?:([A-Za-z][A-Za-z \-]*?):\s*)?([\s\S]*?)\s*\[([\s\S]*)\]\s*$/);return m?{kind:m[1]||'',q:m[2],a:m[3]}:{kind:'',q:x,a:''}});
const secKey=k=>k.toLowerCase().replace(/:$/,'').split(' (')[0].trim();
const headOf=t=>{const m=String(t).match(/^\*\*([^*]+?):?\*\*:?\s*([\s\S]*)$/);if(m)return[m[1].replace(/:$/,''),m[2]];const c=String(t).match(/^([^:\n]{3,70}):\s+([\s\S]+)$/);if(c)return[c[1].replace(/\s*\([^)]*\)\s*/g,' ').trim(),c[2]];const w=String(t).split(/\s+/);return[w.slice(0,5).join(' ')+'…',t]};
function sections(ns){const out=[];let cur=null;
  for(const n of ns){const t=String(n.text).trim(),m=t.match(/^\*\*([^*]+?):?\*\*:?\s*([\s\S]*)$/);
    if(m&&/^(goal|pre-check|teach plan|resources|extra resources|practice|extra exercises|quiz|terms for the word bank|misconception|worked example)\b/i.test(m[1])&&!/^(misconception|worked example)/i.test(m[1])){cur={k:secKey(m[1]),parts:[]};out.push(cur);if(m[2].trim())cur.parts.push(...items(m[2].trim()))}
    else if(/^exam-style:/i.test(t)){let q=out.find(x=>x.k==='quiz');if(!q){q={k:'quiz',parts:[]};out.push(q)}q.parts.push(t)}
    else if(cur)cur.parts.push(t);else{cur={k:'',parts:[t]};out.push(cur)}}
  const M={};out.forEach(x=>{(M[x.k]=M[x.k]||[]).push(...x.parts)});return M}
const lessonBlock=(c,ns,mq=[])=>{
  const ds=ns.filter(n=>n.auto).sort((a,b)=>noteNo(a)-noteNo(b)).map(n=>({...n,text:clean(n.text)})), S2=sections(ds);
  const m=mins(c.title), done=!!c.done_on; let sc=0; const sn=()=>++sc;
  const hd=`<div class="lhead">${m?`<span class="chip">${esc(m)} min</span>`:''}${done?`<span class="chip ok">Done ${esc(c.done_on)}</span>`:''}</div>`;
  const known=S2.goal||S2['teach plan']||S2.quiz;
  if(!known) return hd+(S2['']||[]).map(x=>`<div class="practice">${fmt(x)}</div>`).join('')+(ds.length?'':empty('This unit has no text yet.'))+doneBtn(c,done);
  const goal=S2.goal?`<div class="goal"><p class="lab">Goal</p><p>${fmt(S2.goal.join(' '))}</p></div>`:'';
  const pre=S2['pre-check']?`<section class="step"><h2><span class="sn">${sn()}</span>Try first</h2><p class="hint">Answer these from memory before you read. Wrong guesses are fine: they make the reading stick.</p><ol class="pre">${S2['pre-check'].flatMap(v=>v.split(/\s*\(\d+\)\s*/).filter(Boolean)).map(x=>`<li>${fmt(x)}</li>`).join('')}</ol></section>`:'';
  const teach=S2['teach plan']?.length?`<section class="step"><h2><span class="sn">${sn()}</span>Learn it</h2><p class="hint">Tap a heading to open it. Read one at a time.</p>${S2['teach plan'].map((x,i)=>{const [h,b]=headOf(x),mis=/^misconception/i.test(h),ex=/^worked example/i.test(h);return `<details class="acc ${mis?'warn':''} ${ex?'ex':''}" ${i===0?'open':''}><summary>${mis?'<span class="ic">!</span>':ex?'<span class="ic">▶</span>':''}${esc((h||'Note').replace(/\*\*/g,''))}</summary><div class="ab">${fmt(b||x)}</div></details>`}).join('')}</section>`:'';
  const rl=[...(S2.resources||[]),...(S2['extra resources']||[])];
  const res=false&&rl.length?`<section class="step"><h2><span class="sn">${sn()}</span>Go deeper</h2><ul class="resl">${rl.flatMap(x=>/\n(•|\d+\.\s)/.test(x)?items(x):[x]).map(linkLine).join('')}</ul></section>`:'';
  const ex=S2['extra exercises']||[];
  const prac=S2.practice||ex.length?`<section class="step"><h2><span class="sn">${sn()}</span>Practice</h2>${S2.practice?`<div class="practice">${fmt(S2.practice.join('\n'))}</div>`:''}${ex.length?`<details class="acc"><summary>Extra exercises: predict first, then run</summary><div class="ab"><ol class="ex">${ex.flatMap(x=>/\n(•|\d+\.\s)/.test(x)?items(x):[x]).map(x=>`<li>${fmt(x.replace(/^\d+\.\s*/,''))}</li>`).join('')}</ol></div></details>`:''}</section>`:'';
  const terms=S2['terms for the word bank']?`<p class="terms"><b>Words to remember:</b> ${esc(S2['terms for the word bank'].join(', ').replace(/\.$/,''))}</p>`:'';
  const qz=S2.quiz?quizItems(S2.quiz):[];
  S.lq={id:c.id,qs:qz,i:0,right:0,show:false,fin:false};
  const mcq=mq.length?`<section class="step"><h2><span class="sn">${sn()}</span>Quiz</h2><p class="hint">${mq.length} questions, marked for you. Wrong answers come back tomorrow as review cards.</p><div class="row"><a class="btn pri" href="#/quiz/${encodeURIComponent(c.id)}/all" style="text-decoration:none">Start quiz</a></div></section>`:'';
  const quiz=mq.length?mcq:qz.length?`<section class="step"><h2><span class="sn">${sn()}</span>Quiz</h2><div id="lq">${renderLQ()}</div></section>`:'';
  return hd+goal+pre+teach+res+prac+terms+quiz+doneBtn(c,done);
};
const doneBtn=(c,done)=>`<div class="row" style="margin:22px 0"><button class="btn ${done?'':'pri'}" data-act="unitdone" data-id="${esc(c.id)}">${done?'Done on '+esc(c.done_on)+' (tap to undo)':'Mark this unit done'}</button></div>`;
function renderLQ(){const z=S.lq;if(!z||!z.qs.length)return '';
  if(z.fin){const pct=Math.round(z.right/z.qs.length*100),pass=pct>=80;return `<div class="lqres ${pass?'pass':''}"><p class="score">${z.right}/${z.qs.length}</p><p>${pass?'Passed. You can mark the unit done.':'Under 80%. Re-read the ones you missed, then try again.'}</p><div class="row"><button class="btn" data-act="lqagain">Try again</button></div></div>`}
  const q=z.qs[z.i];return `<div class="prog"><i style="width:${z.i/z.qs.length*100}%"></i></div><p class="eyebrow">Question ${z.i+1} of ${z.qs.length}${q.kind?' · '+esc(q.kind):''}</p><p class="q">${fmt(q.q)}</p>`+
   (z.show?`<div class="expl"><b style="color:var(--ink)">Answer:</b> ${fmt(q.a||'Check your notes.')}</div><div class="row"><button class="btn bad" data-act="lqgot" data-k="0">I missed it</button><button class="btn good" data-act="lqgot" data-k="1">I got it</button></div>`:`<p class="hint">Say or write your answer first, then check.</p><button class="btn pri" data-act="lqshow">Show answer</button>`)}
async function courseNext(){
  const cid=(await all('categories')).filter(c=>c.name==='Courses').map(c=>c.id); if(!cid.length) return [];
  const subs=(await all('subjects')).filter(s=>cid.includes(s.categoryId)),books=await all('books'),chs=await all('chapters');
  return subs.sort((a,b)=>a.name.localeCompare(b.name)).map(s=>{const bk=books.filter(b=>b.subjectId===s.id).map(b=>b.id),cs=chs.filter(c=>bk.includes(c.bookId)).sort((x,y)=>x.order-y.order);
    const st=cs.find(c=>c.start)?.order??0,nx=cs.find(c=>!c.done_on&&c.order>=st)||cs.find(c=>!c.done_on);
    return nx?{s,c:nx,done:cs.filter(c=>c.done_on).length,n:cs.length}:null}).filter(Boolean);
}
const words=t=>new Set(String(t).toLowerCase().replace(/^\d+\s*/,'').split(/[^a-z]+/).filter(w=>w.length>3));
const ticks=()=>{try{return JSON.parse(localStorage.getItem('pocket-ticks')||'{}')}catch{return{}}};
const cmdWord=t=>{const m=String(t).match(/^(\S+)([\s\S]*)$/);return m?`<b>${esc(m[1])}</b>${esc(m[2])}`:esc(t)};
const points=t=>String(t).replace(/([.!?])\s+(?=[A-Z0-9])/g,(m,p,o,all)=>/\b(e\.g|i\.e|vs|approx|Fig|No)\.$/.test(all.slice(0,o+1))?m:p+'\u0001').split('\u0001').map(x=>x.trim()).filter(Boolean);
const SUBS='₀₁₂₃₄₅₆₇₈₉₊₋ₐₑₙₓᵣₚ', SUBN='0123456789+-aenxrp', SUPS='⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿᵇⁱ', SUPN='0123456789+-nbi';
const scripts=t=>t.replace(new RegExp('['+SUBS+']+','g'),m=>'<sub>'+[...m].map(c=>SUBN[SUBS.indexOf(c)]).join('')+'</sub>').replace(new RegExp('['+SUPS+']+','g'),m=>'<sup>'+[...m].map(c=>SUPN[SUPS.indexOf(c)]).join('')+'</sup>');
const inl=t=>scripts(esc(t).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>'));
const rich=t=>{const L=String(t).includes('\n')?String(t).split('\n'):points(t).map(x=>'- '+x);let h='',open=false;const cl=()=>{if(open){h+='</ul>';open=false}};
  for(const l of L){if(l.startsWith('## ')){cl();h+=`<h3 class="rh">${inl(l.slice(3))}</h3>`}else if(l.startsWith('- ')){if(!open){h+='<ul class="pts">';open=true}h+=`<li>${inl(l.slice(2))}</li>`}else if(l.trim()){cl();h+=`<p class="rp">${inl(l)}</p>`}}cl();return h};
const obText=t=>{const p=String(t).split(/\s*\(([a-z])\)\s+/);if(p.length<4)return cmdWord(t);let h=cmdWord(p[0].replace(/:\s*$/,'')),l='';for(let i=1;i<p.length;i+=2)l+=`<li>${esc(p[i+1].replace(/[;,]\s*(and|or)?\s*$/,''))}</li>`;return h+`<ul class="parts">${l}</ul>`};
const obRow=(n,tk)=>`<label class="ob"><input type="checkbox" data-tick="${esc(n.id)}" ${tk[n.id]?'checked':''}><span class="bx" aria-hidden="true"></span><span class="tx">${obText(n.text)}</span></label>`;
async function readBlock(id,c,s,syl,qs){
  const objs=syl.filter(n=>n.kind==='obj'), subs=[...new Set(objs.map(n=>n.sub))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true})), tk=ticks();
  const nC=objs.filter(n=>n.tier==='Core').length, nS=objs.filter(n=>n.tier==='Supplement').length, got=objs.filter(n=>tk[n.id]).length;
  const cw=words(c.title), lib=(await all('docs')).filter(d=>d.subjectId===s.id&&d.kind==='notes'&&(()=>{const w=words(d.title.replace(/\(PMT notes\)/,''));if(!w.size||!cw.size)return false;let k=0;w.forEach(x=>{if(cw.has(x))k++});return k/Math.min(w.size,cw.size)>=0.6})());
  const go=qs.length?`<div class="row" style="margin:18px 0"><a class="btn pri" href="#/quiz/${encodeURIComponent(id)}/all" style="text-decoration:none">Quiz me: ${qs.length} questions, ${qs.reduce((a,q)=>a+(q.marks||1),0)} marks</a></div>`:`<p class="src">Questions for this chapter are not added yet.</p>`;
  return `<div class="readhead"><p class="lede">Read the summary under each heading. Open the checklist to tick what you could explain without looking.</p><p class="tally"><b id="tkn">${got}</b> of ${objs.length} ticked${nS?` · ${nC} Core, ${nS} Supplement`:''}</p><div class="prog"><i id="tkb" style="width:${objs.length?got/objs.length*100:0}%"></i></div></div>${go}`+
   (lib.length?`<h2>Your library notes</h2><div class="list">${lib.map(d=>`<a class="item" href="#/doc/${encodeURIComponent(d.id)}" style="--c:${s.colour};text-decoration:none;color:inherit"><i class="dot"></i><span class="t"><b>${esc(d.title)}</b><small>${d.pages.length} pages</small></span><span class="chev">›</span></a>`).join('')}</div>`:'')+
   subs.map(sb=>{const key=syl.filter(n=>n.kind==='key'&&n.sub===sb).sort((a,b)=>a.order-b.order), ob=objs.filter(n=>n.sub===sb).sort((a,b)=>a.order-b.order), m=sb.match(/^([\d.]+)\s+(.*)$/), core=ob.filter(n=>n.tier!=='Supplement'), sup=ob.filter(n=>n.tier==='Supplement');
     return `<section class="sub"><h2 class="subh">${m?`<span class="num">${esc(m[1])}</span>${esc(m[2])}`:esc(sb)}</h2>`+
       (key.length?`<div class="sum">${key.map(n=>rich(n.text)).join('')}</div>`:'')+
       `<details class="chk"><summary>Syllabus checklist (${ob.length})</summary>${core.length?`${sup.length?'<p class="lab">Core</p>':'<p class="lab">You should be able to</p>'}${core.map(n=>obRow(n,tk)).join('')}`:''}${sup.length?`<p class="lab supp">Supplement (extended only)</p>${sup.map(n=>obRow(n,tk)).join('')}`:''}</details></section>`}).join('')+go;
}
const notesBlock=(pid,ns)=>`<div class="card"><textarea id="nt" rows="3" placeholder="Write a note…"></textarea><div class="row" style="margin-top:10px"><button class="btn pri" data-act="addnote" data-p="${esc(pid)}">Save note</button></div></div>`+
  (ns.length?ns.sort((a,b)=>(b.updated||0)-(a.updated||0)).map(n=>`<div class="note">${esc(n.text)}<small>${n.auto?'From deck':new Date(n.updated).toLocaleDateString('en-GB')} ${n.auto?'':`· <a href="#" data-act="delnote" data-id="${esc(n.id)}" style="color:var(--dim)">delete</a>`}</small></div>`).join(''):empty('No notes yet.'));

/* ---------- Library viewer ---------- */
async function doc(id,tab='q'){
  const d=await get('docs',id); if(!d) return empty('Document not found');
  const keys=tab==='ms'&&d.ms?.length?d.ms:d.pages;
  S.lazy=keys;
  const T=(k,l)=>`<button role="tab" aria-selected="${tab===k}" onclick="location.hash='#/doc/${encodeURIComponent(id)}/${k}'">${l}</button>`;
  setTimeout(lazyLoad,0);
  return `<a class="back" href="#/subject/${encodeURIComponent(d.subjectId)}">‹ Back</a><h1 style="font-size:1.6rem">${esc(d.title)}</h1>
  ${d.ms?.length?`<div class="tabs" role="tablist">${T('q',d.kind==='paper'?'Question paper':'Notes')}${T('ms','Mark scheme')}</div>`:''}
  ${keys.map((k,i)=>`<div class="pg" data-k="${esc(k)}"><span>Page ${i+1}</span></div>`).join('')}
  <p class="src">${esc(d.source||'')}${d.license?' · '+esc(d.license):''}. Private copy for personal study.</p>`;
}
function lazyLoad(){
  const io=new IntersectionObserver(es=>es.forEach(async e=>{if(!e.isIntersecting)return;io.unobserve(e.target);
    const u=await pageImage(e.target.dataset.k);
    e.target.innerHTML=u?`<img alt="" src="${u}">`:'<span>Could not load this page (offline?)</span>'}),{rootMargin:'600px'});
  document.querySelectorAll('.pg').forEach(x=>io.observe(x));
}

/* ---------- Review (flashcards) ---------- */
async function review(scope){
  const cards=await all('cards'), chs=scope==='all'?null:scope;
  let pool=cards.filter(c=>(!chs||c.chapterId===chs)&&(!c.seen||isDue(c)));
  pool.sort((a,b)=>(a.seen?0:1)-(b.seen?0:1)||a.due-b.due); pool=pool.slice(0,20);
  S.rev={pool,i:0,right:0,flipped:false,scope};
  return renderCard();
}
function renderCard(){
  const r=S.rev; if(!r.pool.length) return `<a class="back" href="#/today">‹ Today</a>${empty('Nothing due. Come back tomorrow.')}`;
  if(r.i>=r.pool.length) return `<p class="eyebrow">Done</p><h1>${r.right} of ${r.pool.length}</h1><p class="lede">Cards you missed come back tomorrow.</p><div class="row"><a class="btn pri" href="#/today" style="text-decoration:none">Back to Today</a></div>`;
  const c=r.pool[r.i];
  return `<a class="back" href="#/today">‹ Today</a><div class="prog"><i style="width:${r.i/r.pool.length*100}%"></i></div>
  <div class="flip"><div class="card face ${r.flipped?'back':''}" data-act="flip" tabindex="0" role="button" aria-label="Flip card"><div><small>${r.flipped?'Answer':'Question'} · ${r.i+1}/${r.pool.length}</small>${esc(r.flipped?c.back:c.front)}</div></div></div>
  ${r.flipped?`<div class="row" style="justify-content:center"><button class="btn bad" data-act="grade" data-k="0">Again</button><button class="btn good" data-act="grade" data-k="1">Got it</button></div>`:`<div class="row" style="justify-content:center"><button class="btn pri" data-act="flip">Show answer</button></div>`}`;
}

/* ---------- Quiz ---------- */
async function quiz(ch,mode='all'){
  let qs=(await all('questions')).filter(q=>q.chapterId===ch);
  if(mode==='weak'){const at=await all('attempts'),last={};at.sort((a,b)=>a.updated-b.updated).forEach(a=>last[a.questionId]=a.correct);qs=qs.filter(q=>last[q.id]===false)}
  const c0=await get('chapters',ch),b0=c0?await get('books',c0.bookId):null;
  S.qz={qs,i:0,score:0,max:0,got:false,ch,back:'#/chapter/'+encodeURIComponent(ch)+((b0&&(b0.source||'').startsWith('Skill-Courses'))?'':'/quiz')};
  return renderQ();
}
function renderQ(){
  const z=S.qz;
  if(!z.qs.length) return `<a class="back" href="${z.back}">‹ Chapter</a>${empty('No questions to show. Nothing weak yet.')}`;
  if(z.i>=z.qs.length) return `<p class="eyebrow">Quiz done</p><div class="score">${z.score}<span style="color:var(--dim)"> / ${z.max}</span></div><p class="lede">Questions you missed are saved under “Weak ones only” and come back tomorrow as review cards.</p><div class="row"><a class="btn pri" href="${z.back}" style="text-decoration:none">Back to chapter</a></div>`;
  const q=z.qs[z.i];
  const opts=q.type==='mcq'?q.options.map((o,k)=>`<button class="opt ${z.got?(o===q.answer?'right':(z.pick===o?'wrong':'')):''}" ${z.got?'disabled':''} data-act="pick" data-o="${esc(o)}">${esc(o)}</button>`).join(''):
    (z.got?`<div class="expl"><b style="color:var(--ink)">Answer:</b> ${esc(q.answer)}</div><div class="row"><button class="btn bad" data-act="selfmark" data-k="0">I missed it</button><button class="btn good" data-act="selfmark" data-k="1">I got it</button></div>`:`<button class="btn pri" data-act="reveal">Show answer</button>`);
  return `<a class="back" href="${z.back}">‹ Chapter</a><div class="prog"><i style="width:${z.i/z.qs.length*100}%"></i></div><p class="eyebrow">Question ${z.i+1}/${z.qs.length} · [${q.marks}]${q.tier?' · '+esc(q.tier):''}${z.i===0?` · ${z.qs.length} questions, ${z.qs.reduce((a,x)=>a+x.marks,0)} marks in total`:''}</p><p class="q">${esc(q.prompt)}</p>${opts}
  ${z.got&&q.explanation?`<div class="expl">${esc(q.explanation)}</div>`:''}${z.got&&q.type==='mcq'?`<div class="row"><button class="btn pri" data-act="nextq">Next</button></div>`:''}`;
}
async function answerQ(ok){
  const z=S.qz,q=z.qs[z.i];z.max+=q.marks;if(ok)z.score+=q.marks;
  await put('attempts',{id:q.id+'@'+Date.now(),questionId:q.id,correct:!!ok});
  if(!ok){const cid=q.id+'-card';if(!await get('cards',cid))await put('cards',grade({id:cid,chapterId:z.ch,front:q.prompt,back:q.answer+(q.explanation?'\n\n'+q.explanation:''),tags:['missed in quiz'],due:0,streak:0,lapses:0,seen:0},false))}
}

/* ---------- Add a mistake: becomes a review card (Again tomorrow, then 3, 7, 14, 30 days) ---------- */
async function mistake(){
  const subs=(await all('subjects')).map(x=>x.name).sort();
  return `<a class="back" href="#/today">‹ Today</a><p class="eyebrow">Mistakes</p><h1>Add a mistake</h1><p class="lede">It becomes a card that comes back tomorrow, then later.</p>
  <section class="card"><input type="text" id="ms" list="msl" placeholder="Subject (e.g. Chemistry)"><datalist id="msl">${subs.map(n=>`<option value="${esc(n)}">`).join('')}</datalist>
  <input type="text" id="mt" placeholder="Topic (e.g. Group VII halogens)" style="margin-top:8px">
  <textarea id="mq" rows="2" placeholder="What I got wrong or forgot (becomes the question)" style="margin-top:8px"></textarea>
  <textarea id="ma" rows="3" placeholder="The right answer" style="margin-top:8px"></textarea>
  <textarea id="mw" rows="2" placeholder="Why it happened (optional: forgot, misread, mixed up...)" style="margin-top:8px"></textarea>
  <div class="row" style="margin-top:10px"><button class="btn pri" data-act="addmistake">Save mistake</button></div><div id="mm" class="msg"></div></section>`;
}

/* ---------- Brain ---------- */
async function brain(){
  const fs=(await all('facts')).sort((a,b)=>a.order-b.order), seen=fs.filter(f=>f.shown_on);
  const cats=await all('categories'),bc=new Set(cats.filter(c=>c.kind==='brain').map(c=>c.id)),subs=(await all('subjects')).filter(x=>bc.has(x.categoryId));
  const course=subs.length?`<h2>Courses</h2><div class="list">`+subs.map(x=>`<a class="item" href="#/subject/${encodeURIComponent(x.id)}" style="--c:${x.colour};text-decoration:none;color:inherit"><i class="dot"></i><span class="t"><b>${esc(x.name)}</b><small>Notes by chapter</small></span><span class="chev">›</span></a>`).join('')+`</div><h2>Facts</h2>`:'';
  return `<p class="eyebrow">Brain</p><h1>Brain</h1>${course}<p class="lede">${seen.length} facts seen · ${fs.length-seen.length} still to come.</p>`+
   (seen.length?seen.sort((a,b)=>b.shown_on.localeCompare(a.shown_on)).map(f=>`<div class="card"><p class="eyebrow">${esc(f.shown_on)}</p><p class="fact" style="font-size:1.1rem;margin:0 0 8px">${esc(f.text)}</p>${f.recall?`<div class="recall"><b>Recall:</b> ${esc(f.recall)}</div>`:''}${f.source?`<p class="src" style="margin:8px 0 0">${esc(f.source)}</p>`:''}</div>`).join(''):empty('No facts yet. Import a Brain deck in More.'));
}

/* ---------- Notes ---------- */
async function notes(){
  const ns=(await all('notes')).filter(n=>n.parentId==='inbox');
  return `<p class="eyebrow">Notes</p><h1>Quick notes</h1>${notesBlock('inbox',ns)}`;
}

/* ---------- Settings ---------- */
async function settings(){
  const c=getCfg()||{};
  return `<p class="eyebrow">More</p><h1>Settings</h1>
  <section class="card"><h2 style="margin-top:0">Add a deck</h2><p class="lede">Choose a deck file Claude made for you, or paste its JSON.</p>
   <input type="file" id="df" accept=".json,application/json" multiple><textarea id="dt" rows="4" placeholder='or paste deck JSON here' style="margin-top:10px"></textarea>
   <div class="row" style="margin-top:10px"><button class="btn pri" data-act="imp">Import</button></div><div id="im" class="msg"></div></section>
  <section class="card"><h2 style="margin-top:0">Sync phone and laptop</h2><p class="lede">Your private Google Sheet. The link and token stay on this device only.</p>
   <input type="url" id="su" placeholder="Apps Script web app URL" value="${esc(c.url||'')}"><input type="password" id="st" placeholder="Token" value="${esc(c.token||'')}" style="margin-top:8px">
   <div class="row" style="margin-top:10px"><button class="btn" data-act="savesync">Save</button><button class="btn pri" data-act="sync">Sync now</button></div><div id="sm" class="msg"></div></section>
  <section class="card"><h2 style="margin-top:0">Backup</h2><div class="row"><button class="btn" data-act="export">Download backup</button><label class="btn" style="cursor:pointer">Restore backup<input type="file" id="bf" accept=".json" hidden></label><button class="btn bad" data-act="wipe">Erase this device</button></div><div id="bm" class="msg"></div></section>`;
}

const empty=t=>`<div class="empty">${esc(t)}</div>`;
async function readFiles(files){const o=[];for(const f of files){const j=JSON.parse(await f.text());Array.isArray(j)?o.push(...j):o.push(j)}return o}

/* ---------- events ---------- */
document.addEventListener('change',e=>{const t=e.target.closest?.('[data-tick]');if(!t)return;const k=ticks();if(t.checked)k[t.dataset.tick]=1;else delete k[t.dataset.tick];localStorage.setItem('pocket-ticks',JSON.stringify(k));
  const all_=[...document.querySelectorAll('[data-tick]')],n=all_.filter(x=>x.checked).length;const a=document.getElementById('tkn'),b=document.getElementById('tkb');if(a)a.textContent=n;if(b)b.style.width=(all_.length?n/all_.length*100:0)+'%'});
document.addEventListener('click',async e=>{
  const t=e.target.closest('[data-act]'); if(!t) return;
  const a=t.dataset.act;
  if(a==='flip'){S.rev.flipped=!S.rev.flipped;draw(renderCard())}
  else if(a==='grade'){const r=S.rev,c=r.pool[r.i],k=t.dataset.k==='1';if(k)r.right++;await put('cards',grade(c,k));r.i++;r.flipped=false;draw(renderCard())}
  else if(a==='pick'){const z=S.qz,q=z.qs[z.i];z.got=true;z.pick=t.dataset.o;await answerQ(z.pick===q.answer);draw(renderQ())}
  else if(a==='reveal'){S.qz.got=true;draw(renderQ())}
  else if(a==='selfmark'){await answerQ(t.dataset.k==='1');S.qz.i++;S.qz.got=false;draw(renderQ())}
  else if(a==='nextq'){S.qz.i++;S.qz.got=false;S.qz.pick=null;draw(renderQ())}
  else if(a==='togsubj'){e.preventDefault();localStorage.setItem('pocket-all-subjects',localStorage.getItem('pocket-all-subjects')==='1'?'0':'1');route()}
  else if(a==='togcourses'){e.preventDefault();localStorage.setItem('pocket-all-courses',localStorage.getItem('pocket-all-courses')==='1'?'0':'1');route()}
  else if(a==='lqshow'){S.lq.show=true;document.getElementById('lq').innerHTML=renderLQ()}
  else if(a==='lqgot'){const z=S.lq;if(t.dataset.k==='1')z.right++;z.i++;z.show=false;if(z.i>=z.qs.length)z.fin=true;document.getElementById('lq').innerHTML=renderLQ()}
  else if(a==='lqagain'){const z=S.lq;z.i=0;z.right=0;z.show=false;z.fin=false;document.getElementById('lq').innerHTML=renderLQ()}
  else if(a==='unitdone'){const c=await get('chapters',t.dataset.id);if(c){c.done_on=c.done_on?null:day();await put('chapters',c);route()}}
  else if(a==='addnote'){const v=$('#nt').value.trim();if(!v)return;await put('notes',{id:'n-'+Date.now(),parentId:t.dataset.p,text:v});route()}
  else if(a==='addmistake'){const m=$('#mm'),g=i=>$(i).value.trim(),sub=g('#ms'),top=g('#mt'),q=g('#mq'),an=g('#ma'),w=g('#mw');
    if(!sub||!top||!q||!an)return msg(m,'Fill subject, topic, what went wrong and the right answer.','err');
    try{await importDeck({subject:sub,book:'My mistakes',chapter:top,cards:[{id:'m'+Date.now(),front:q,back:an+(w?'\n\nWhy: '+w:''),tags:['mistake']}]});
      ['#mq','#ma','#mw'].forEach(i=>$(i).value='');msg(m,'Saved. It comes back tomorrow.','ok')}catch(x){msg(m,'Could not save: '+x.message,'err')}}
  else if(a==='delnote'){e.preventDefault();await del('notes',t.dataset.id);route()}
  else if(a==='imp'){const m=$('#im');try{
      const objs=[...await readFiles($('#df').files)];if($('#dt').value.trim()){const j=JSON.parse($('#dt').value);Array.isArray(j)?objs.push(...j):objs.push(j)}
      if(!objs.length)return msg(m,'Choose a file or paste a deck first.','err');
      const tot={cards:0,questions:0,notes:0,facts:0,fresh:0};
      for(const d of objs){const r=await importDeck(d);for(const k in tot)tot[k]+=r[k]}
      msg(m,`Imported ${tot.cards} cards, ${tot.questions} questions, ${tot.notes} notes, ${tot.facts} facts (${tot.fresh} new records).`,'ok');
    }catch(x){msg(m,'Could not import:\n'+x.message,'err')}}
  else if(a==='savesync'){const u=$('#su').value.trim(),k=$('#st').value.trim();setCfg(u&&k?{url:u,token:k}:null);msg($('#sm'),u&&k?'Saved on this device.':'Sync turned off.','ok')}
  else if(a==='sync'){const m=$('#sm');msg(m,'Syncing…');const r=await syncNow();msg(m,r.msg,r.ok?'ok':'err')}
  else if(a==='export'){const b=new Blob([JSON.stringify(await dump())],{type:'application/json'}),l=document.createElement('a');l.href=URL.createObjectURL(b);l.download=`pocket-backup-${day()}.json`;l.click()}
  else if(a==='wipe'){if(confirm('Erase everything on this device? (Your sheet is not touched.)')){await wipe();msg($('#bm'),'Erased.','ok')}}
});
document.addEventListener('change',async e=>{if(e.target.id==='bf'){try{const n=await merge(JSON.parse(await e.target.files[0].text()));msg($('#bm'),`Restored ${n} records.`,'ok')}catch(x){msg($('#bm'),'Not a valid backup.','err')}}});
document.addEventListener('keydown',e=>{
  if(S.rev&&location.hash.startsWith('#/review')&&S.rev.i<S.rev.pool.length){
    if(e.key===' '||e.key==='Enter'){if(e.target.tagName!=='BUTTON'){e.preventDefault();if(!S.rev.flipped){S.rev.flipped=true;draw(renderCard())}}}
    else if(S.rev.flipped&&(e.key==='1'||e.key==='2'))document.querySelector(`[data-act=grade][data-k="${e.key==='2'?1:0}"]`)?.click();
  }});
const draw=h=>{app.firstElementChild.innerHTML=h};

// one-time setup link: #cfg=<base64 json {url,token}>. Fragment never reaches the server; it is removed after saving.
{const m=location.hash.match(/^#cfg=(.+)$/);if(m){try{const c=JSON.parse(atob(m[1].replace(/-/g,'+').replace(/_/g,'/')));if(c.url&&c.token)setCfg({url:c.url,token:c.token})}catch{}history.replaceState(null,'',location.pathname+'#/today')}}
if('serviceWorker' in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('sw.js').catch(()=>{});
route();
// background sync when configured
if(getCfg())syncNow().then(()=>{if(['','#/today'].includes(location.hash))route()});
