// Deck import: validate a JSON deck and write it with deterministic ids so re-importing never duplicates.
import {get,put} from './db.js';
export const slug=s=>String(s).toLowerCase().normalize('NFKD').replace(/[^\w]+/g,'-').replace(/^-|-$/g,'').slice(0,60)||'x';
const COLORS=['#d8c8b8','#9bd1c0','#e3a8a0','#a9b8e8','#e6cf8a','#c7a6e0','#8fd0e0','#e8b27c'];

export function validate(d){
  const e=[];
  if(!d||typeof d!=='object') return ['Deck must be a JSON object'];
  const isBrain=Array.isArray(d.facts);
  if(!isBrain){
    for(const k of ['subject','book','chapter']) if(!d[k]||typeof d[k]!=='string') e.push(`Missing "${k}"`);
  }
  if(!isBrain&&!d.cards&&!d.questions&&!d.notes) e.push('Deck has no cards, questions, notes or facts');
  (d.cards||[]).forEach((c,i)=>{if(!c.front||!c.back) e.push(`Card ${i+1} needs front and back`)});
  (d.questions||[]).forEach((q,i)=>{
    if(!q.prompt||!q.answer) e.push(`Question ${i+1} needs prompt and answer`);
    if(q.type==='mcq'&&(!Array.isArray(q.options)||q.options.length<2)) e.push(`Question ${i+1}: mcq needs options`);
  });
  (d.facts||[]).forEach((f,i)=>{if(!f.text) e.push(`Fact ${i+1} needs text`)});
  return e;
}

export async function importDeck(d){
  const err=validate(d); if(err.length) throw new Error(err.join('\n'));
  const out={cards:0,questions:0,notes:0,facts:0,fresh:0};
  const keep=async(t,rec)=>{const cur=await get(t,rec.id);if(cur){rec={...cur,...rec,...pickState(t,cur)}}else out.fresh++;await put(t,rec)};
  const pickState=(t,cur)=>t==='cards'?{ease:cur.ease,due:cur.due,streak:cur.streak,lapses:cur.lapses,seen:cur.seen}:t==='facts'?{shown_on:cur.shown_on,state:cur.state}:{};
  if(Array.isArray(d.facts)){
    const cat={id:'cat-brain',name:'Brain',kind:'brain',order:1};await keep('categories',cat);
    const base=Date.now();
    let i=0;for(const f of d.facts){i++;await keep('facts',{id:'f-'+slug(d.source||'brain')+'-'+(f.id||slug(f.text.slice(0,40))),text:f.text,source:f.source||d.source||'',recall:f.recall||'',order:f.order??i,state:'new',shown_on:null});out.facts++}
    return out;
  }
  const catName=d.category||'Academics', catId='cat-'+slug(catName);
  await keep('categories',{id:catId,name:catName,kind:catName==='Brain'?'brain':'academics',order:catName==='Academics'?0:2});
  const subId='sub-'+slug(d.subject), bookId='book-'+slug(d.subject+'-'+d.book), chId='ch-'+slug(d.subject+'-'+d.book+'-'+d.chapter);
  const color=COLORS[[...d.subject].reduce((a,c)=>a+c.charCodeAt(0),0)%COLORS.length];
  await keep('subjects',{id:subId,categoryId:catId,name:d.subject,colour:color});
  await keep('books',{id:bookId,subjectId:subId,title:d.book,source:d.source||''});
  await keep('chapters',{id:chId,bookId,title:d.chapter,order:d.order??0,...(d.start?{start:true}:{})});
  let i=0;
  for(const c of d.cards||[]){i++;await keep('cards',{id:`${chId}-c${c.id||i}`,chapterId:chId,front:c.front,back:c.back,tags:c.tags||[],due:0,streak:0,lapses:0,seen:0});out.cards++}
  i=0;for(const q of d.questions||[]){i++;await keep('questions',{id:`${chId}-q${q.id||i}`,chapterId:chId,type:q.type||'short',prompt:q.prompt,options:q.options||[],answer:q.answer,explanation:q.explanation||'',marks:q.marks||1,tier:q.tier||'',obj:q.obj||''});out.questions++}
  i=0;for(const n of d.notes||[]){i++;const o=typeof n==='string'?{text:n}:n;await keep('notes',{...o,id:o.id?`${chId}-${o.id}`:`${chId}-n${i}`,parentId:chId,auto:true});out.notes++}
  return out;
}
