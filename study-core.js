/* Per-skill evidence. Sessions stay on their issuing device; full backups retain them.
   3.8.0: 37 confirmed WE topics and model answers learned sentence by sentence with fading cues. The SST and WE family
   cards keep their ids and texts, so earlier records carry on. Everything shown as progress (level, weak blanks, known)
   is worked out from the answer events, which two devices merge by union. */
(function(root){
'use strict';
const key='pte-special-memory', sessionKey='pte-special-session', cfgKey='pte-special-cfg';
const groups=['111050 111195 111260','111009 111059 111123','111107 111024 111135','111110 111096 111126','111053 111184 111202','111093 111136 111189','111114 111131 111043'];
// SST: lectures that are easy to mix up come first, so they are told apart early (the content review's order)
const sstFirst='111050 111195 111260 111107 111110 111111 111114 111143'.split(' ');
const DAY=86400000,CAPS={SST:4,WE:2};
const shuffle=list=>{const a=list.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const words=s=>s.trim()?s.trim().split(/\s+/).length:0;
const pair=a=>a.zh+' · '+a.en;
const plain=s=>s.replace(/[{}]/g,'');
const usable=t=>t.contentStatus==='confirmed'||t.contentStatus==='frozen_verified';
function validate(w,s,t){
 const cards=s.cards,ids=new Set(cards.map(c=>c.id)),ext=cards.filter(c=>c.tier==='extreme');
 if(cards.length!==59||ids.size!==59||ext.length!==37||cards.filter(c=>c.tier==='weekly_extra').length!==22)throw Error('SST 题库数量不符');
 for(const c of cards){if(c.id!=='sst:'+c.sourceId||!c.source||!c.storyZh||!c.cue||!c.titleZh||!/^ABCD?$/.test(c.facts.map(f=>f.id).join(''))||c.facts.some(f=>!f.en))throw Error(c.id);
  if(c.tier==='extreme'?(words(c.answer)!==c.wordCount||c.wordCount<50||c.wordCount>70):c.answer!=null)throw Error('全文 '+c.id);
  if(c.answerParts&&c.answerParts.map(p=>plain(p[1])).join(' ')!==c.answer)throw Error('分句 '+c.id)}
 if(w.families.length!==8||new Set(w.families.map(f=>f.id)).size!==8)throw Error('WE 内容状态不符');
 if(t)for(const x of t.topics.filter(usable)){if(x.essay.length!==10||x.body.length!==2||!w.families.some(f=>f.id===x.familyId)||x.essay.some(r=>(r[1].match(/\{/g)||[]).length!==r[2].length))throw Error('WE '+x.id)}
}
// one sentence as [fixed text | {n: blank number, en, zh}]
function sentence(role,text,zh,no,note){
 let n=0;const segs=text.split(/(\{[^}]*\})/).filter(x=>x!=='').map(x=>x[0]==='{'?{n:no+'.'+(++n),en:x.slice(1,-1),zh:zh&&zh[n-1]?zh[n-1]:''}:x);
 return {role,segs,note:note||''};
}
function makeDeck(w,s,t){
 validate(w,s,t);const deck=[];let order=0;
 function add(topic,dim,layer,prompt,answer,extra){
  deck.push(Object.assign({id:topic.id+'/'+dim,topic:topic.id,section:topic.id.startsWith('we:')?'WE':'SST',tier:topic.tier||'',title:topic.titleZh||pair(topic),dim,layer,prompt,answer,version:topic.tier?s.version:w.version,order},extra))
 }
 for(const f of w.families){
  order++;
  const climate=f.id==='we:family:climate',detail='第一段：'+pair(f.p1)+'\n第二段：'+pair(f.p2)+(f.exception?'\n'+f.exception:'');
  add(f,'recognise',1,climate?'问题与解决方案要按设问顺序展开。属于哪个家族？':'第二段用「'+pair(f.p2)+'」作锚点。属于哪个家族？',pair(f),{detail,family:true});
  add(f,'p1',2,pair(f)+'家族 · 回忆第一段'+(climate?'（问题→方案题）':''),pair(f.p1),{detail,family:true});
  add(f,'p2',2,pair(f)+'家族 · 回忆第二段'+(climate?'（根据题目要求）':''),pair(f.p2),{detail,family:true});
 }
 for(const x of t?t.topics.filter(usable):[]){
  order++;
  const topic={id:'we:'+x.id,titleZh:x.titleZh},fam=w.families.find(f=>f.id===x.familyId),
   S=x.essay.map((r,i)=>sentence(r[0],r[1],r[2].map(y=>y[1]),i+1)),en=ns=>ns.map(n=>plain(x.essay[n-1][1])).join(' '),
   anchors=x.body.map(p=>p.anchorZh),own=x.body.map((p,i)=>p.anchorOverride?fam['p'+(i+1)].zh:'');
  const put=(dim,layer,label,ns,o)=>add(topic,dim,layer,x.titleZh+' · '+label,en(ns),Object.assign({parts:ns.map(n=>S[n-1]),label,family:fam.zh,anchors,own,version:t.version},o));
  put('stance',3,'话题和立场',[1,2,9]);
  put('p1',4,'第 1 段 · 论点和因果',[3,4],{at:0});put('ex1',5,'第 1 段 · 例子',[5],{at:0});
  put('p2',4,'第 2 段 · 论点和因果',[6,7],{at:1});put('ex2',5,'第 2 段 · 例子',[8],{at:1});
  put('all',6,'整篇',[1,2,3,4,5,6,7,8,9,10]);
 }
 const rank=c=>{const i=sstFirst.indexOf(c.sourceId);return c.tier==='extreme'?(i<0?100:i):1000};
 for(const c of s.cards.slice().sort((a,b)=>rank(a)-rank(b))){
  order++;
  const meta={cue:c.cue,story:c.storyZh,source:c.source,similar:c.similar||[]};
  add(c,'recognise',1,'根据识别词选择讲座题目',c.titleZh,meta);
  add(c,'zh',2,c.titleZh+' · 回忆中文事实链',c.storyZh,meta);
  for(const f of c.facts)add(c,'en'+f.id,3,c.titleZh+' · 回忆英文信息 '+f.id,f.en,Object.assign({zh:f.zh||''},meta));
  if(c.answer)add(c,'full',4,c.titleZh+' · 用自己的话还原摘要',c.answer,Object.assign({label:'整篇摘要',keywords:c.keywords||[]},meta,
   c.answerParts?{parts:c.answerParts.map((p,i)=>sentence(p[0],p[1],null,i+1,p[2].map(id=>(c.facts.find(f=>f.id===id)||{}).zh).filter(Boolean).join('；')))}:{}));
 }
 for(const c of deck)c.semantic=JSON.stringify([c.prompt,c.answer,c.cue,c.story,c.detail]);
 return deck;
}
/* ---------- what the events say ---------- */
const events=r=>Object.values(r&&r.events||{}).sort((a,b)=>a.at-b.at);
// cue level of a card with blanks: 1 Chinese + first letters, 2 Chinese only, 3 the sentence frame only
function levelOf(r){let v=1;for(const e of events(r))if(e.formal)v=e.grade>=3?Math.min(3,v+1):e.grade===1?Math.max(1,v-1):v;return v}
// blanks missed the last time each was asked
function weakSlots(r){const m={};for(const e of events(r))if(e.asked){for(const n of e.asked)delete m[n];for(const n of e.miss||[])m[n]=1}return Object.keys(m)}
const dayOf=t=>{const d=new Date(t-4*3600000);return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate()}; // a study day ends at 4 am
// 已熟: right with no cue on two different study days, and not missed since
function known(r){const d=new Set();for(const e of events(r)){if(e.grade===1){d.clear();continue}if(e.formal&&e.grade>=3&&(e.lv==null||e.lv>=3))d.add(dayOf(e.at))}return d.size>=2}
const begun=r=>!!(r&&r.events&&Object.keys(r.events).length);
function stats(deck,records,now){const o={n:deck.length,seen:0,known:0,due:0,weak:0,topics:0,started:0,done:0},T={};
 for(const c of deck){const r=records[c.id],t=T[c.topic]||(T[c.topic]={n:0,s:0,k:0});t.n++;if(!begun(r))continue;o.seen++;t.s++;if(known(r)){o.known++;t.k++}if(r.fs&&r.fs.due<=now)o.due++;if(r.weak)o.weak++}
 for(const t of Object.values(T)){o.topics++;if(t.s)o.started++;if(t.k===t.n)o.done++}
 return o}
// topics (not families) first practised today, for the daily limit on new ones
function newToday(deck,records,section,now){const first={},k=dayOf(now);
 for(const c of deck)if(c.section===section&&!(c.section==='WE'&&c.family===true))for(const e of events(records[c.id]))first[c.topic]=Math.min(first[c.topic]||Infinity,e.at);
 return Object.values(first).filter(t=>dayOf(t)===k).length}
/* ---------- asking ---------- */
function issue(card,deck,rec){
 const q=Object.assign({},card,{op:crypto.randomUUID(),face:0});
 if(card.parts){q.lv=levelOf(rec);q.intro=!begun(rec);q.weak=weakSlots(rec);q.miss=[];q.peek=[]}
 if(card.layer===1){
  const others=shuffle(deck.filter(c=>c.section===card.section&&c.layer===1&&c.answer!==card.answer));
  const group=groups.find(g=>g.split(' ').includes(card.topic.split(':')[1])),near=card.similar||[];
  if(group||near.length)others.sort((a,b)=>{const v=c=>{const id=c.topic.slice(4);return Number(!!group&&group.includes(id))+Number(near.includes(id))};return v(b)-v(a)});
  q.opts=shuffle([card.answer,...Array.from(new Set(others.map(c=>c.answer))).slice(0,3)]);
 }
 return q;
}
/* due first, then what was missed today, then new. A new topic is learned step by step (WE: stance → paragraph 1 →
   example 1 → paragraph 2 → example 2 → whole essay; SST: recognise → Chinese → three facts → whole summary), a started
   topic is finished before the next one opens, and opts.cap limits how many new topics open per day. */
const WEDIMS=['stance','p1','ex1','p2','ex2'];
function schedule(deck,records,opts,session,now){
 const has=c=>{const r=records[c.id];return !!(r&&r.fs)},rec=id=>records[id];
 const available=deck.filter(c=>c.section===opts.section&&(!opts.tier||opts.tier==='all'||opts.tier===c.tier)&&(!opts.topic||opts.topic===c.topic)&&(!opts.layer||opts.layer===c.layer));
 const recent=session.recent||[],started=new Set(deck.filter(has).map(c=>c.topic));
 const left=opts.cap==null||opts.topic?Infinity:Math.max(0,opts.cap-newToday(deck,records,opts.section,now));
 function open(c){
  const pass=d=>{const r=rec(c.topic+'/'+d);return !!(r&&r.fs&&r.fs.c>0)},seen=d=>{const r=rec(c.topic+'/'+d);return !!(r&&r.fs)};
  if(c.dim==='recognise')return true;
  if(c.section==='SST'||c.family===true){
   if(!pass('recognise'))return false;
   return c.dim!=='full'||opts.layer===4||deck.filter(x=>x.topic===c.topic&&x.layer===3).every(x=>pass(x.dim));
  }
  if(c.dim==='all')return opts.layer===6||WEDIMS.every(d=>seen(d)&&levelOf(rec(c.topic+'/'+d))>=2);
  const i=WEDIMS.indexOf(c.dim);return i<=0||seen(WEDIMS[i-1])||opts.layer===c.layer;
 }
 const score=c=>{
  const r=records[c.id];
  if(opts.early&&!(r&&r.fs))return 99;
  if(opts.wrong&&!(r&&r.weak))return 99;
  if(r&&r.fs&&(r.fs.due<=now||r.semantic&&r.semantic!==c.semantic))return 0;
  if(r&&r.weak&&!recent.includes(c.id))return 1;
  if(!r||!r.fs){
   if(!open(c))return 99;
   if(started.has(c.topic))return 2;
   // the family's anchors come up just before its topics only when asked for; they are not counted as new topics
   if(c.family===true)return opts.layer===1||opts.layer===2||opts.topic?3:99;
   return left>0?3:99;
  }
  return opts.early&&!recent.includes(c.id)?4:99;
 };
 const pool=available.map(c=>[score(c),c]).filter(([v,c])=>v<99&&(!recent.includes(c.id)||v===0));
 // a due card just answered waits its turn when something else is due
 pool.sort((a,b)=>a[0]-b[0]||(a[0]===0?Number(recent.includes(a[1].id))-Number(recent.includes(b[1].id))||records[a[1].id].fs.due-records[b[1].id].fs.due:a[1].order-b[1].order||deck.indexOf(a[1])-deck.indexOf(b[1])));
 return pool[0]&&pool[0][1];
}
function submit(state,q,grade,now,early,gradeFn){
 const rec=state.cards[q.id]||(state.cards[q.id]={events:{}});
 if(rec.events[q.op])return rec.events[q.op];
 const revised=!!(rec.semantic&&rec.semantic!==q.semantic);
 const formal=!early&&!q.hinted&&(!rec.fs||revised||rec.fs.due<=now);
 const e={at:now,grade,formal,kind:q.method||(q.layer===1?'choice':'self'),version:q.version};
 if(q.parts){e.lv=q.lv;e.asked=q.parts.flatMap(p=>p.segs).filter(x=>x.n).map(x=>x.n);if(q.miss.length)e.miss=q.miss.slice()}
 rec.events[q.op]=e;
 // recalled with Chinese or first letters still showing: moves through the steps but earns less stability
 if(formal){rec.fs=gradeFn(revised?null:rec.fs,grade,now,q.parts&&q.lv<3?{easy:true}:undefined).card;rec.semantic=q.semantic;rec.formalOp=q.op;rec.weak=grade===1}
 else if(grade===1)rec.weak=true;
 rec.updated=now;return e;
}
const api={key,sessionKey,cfgKey,CAPS,DAY,words,plain,makeDeck,validate,issue,schedule,submit,shuffle,levelOf,weakSlots,known,begun,stats,newToday};
if(typeof module!=='undefined')module.exports=api;else root.StudyCore=api;
})(typeof window!=='undefined'?window:globalThis);
