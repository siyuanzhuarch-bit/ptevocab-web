/* Per-skill evidence. Sessions stay on their issuing device; full backups retain them. */
(function(root){
'use strict';
const key='pte-special-memory', sessionKey='pte-special-session';
const groups=['111050 111195 111260','111009 111059 111123','111107 111024 111135','111110 111096 111126','111053 111184 111202','111093 111136 111189','111114 111131 111043'];
const shuffle=list=>{const a=list.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const words=s=>s.trim()?s.trim().split(/\s+/).length:0;
const pair=a=>a.zh+' · '+a.en;
function validate(w,s){
 const cards=s.cards,ids=new Set(cards.map(c=>c.id)),ext=cards.filter(c=>c.tier==='extreme');
 if(cards.length!==59||ids.size!==59||ext.length!==37||cards.filter(c=>c.tier==='weekly_extra').length!==22)throw Error('SST 题库数量不符');
 for(const c of cards){if(c.id!=='sst:'+c.sourceId||!c.source||!c.storyZh||!c.cue||!c.titleZh||c.facts.map(f=>f.id).join('')!=='ABC'||c.facts.some(f=>!f.en))throw Error(c.id);
  if(c.tier==='extreme'?(words(c.answer)!==c.wordCount||c.wordCount<50||c.wordCount>70):c.answer!=null)throw Error('全文 '+c.id)}
 if(w.families.length!==8||new Set(w.families.map(f=>f.id)).size!==8||w.legacyTopicIndex.length!==37||w.legacyTopicIndex.some(t=>t.sourceId==='101130')||w.activation.frozenTopicCards!==false)throw Error('WE 内容状态不符');
}
function makeDeck(w,s){
 validate(w,s);const deck=[];
 function add(topic,dim,layer,prompt,answer,extra){
  deck.push(Object.assign({id:topic.id+'/'+dim,topic:topic.id,section:topic.id.startsWith('we:')?'WE':'SST',tier:topic.tier||'',title:topic.titleZh||pair(topic),dim,layer,prompt,answer,version:topic.tier?s.version:w.version},extra))
 }
 for(const f of w.families){
  const climate=f.id==='we:family:climate',detail='第一段：'+pair(f.p1)+'\n第二段：'+pair(f.p2)+(f.exception?'\n'+f.exception:'');
  add(f,'recognise',1,climate?'问题与解决方案要按设问顺序展开。属于哪个家族？':'第二段用「'+pair(f.p2)+'」作锚点。属于哪个家族？',pair(f),{detail});
  add(f,'p1',2,pair(f)+'家族 · 回忆第一段'+(climate?'（问题→方案题）':''),pair(f.p1),{detail});
  add(f,'p2',2,pair(f)+'家族 · 回忆第二段'+(climate?'（根据题目要求）':''),pair(f.p2),{detail});
 }
 for(const c of s.cards){
  const meta={cue:c.cue,story:c.storyZh,source:c.source};
  add(c,'recognise',1,'根据识别词选择讲座题目',c.titleZh,meta);
  add(c,'zh',2,c.titleZh+' · 回忆中文事实链',c.storyZh,meta);
  for(const f of c.facts)add(c,'en'+f.id,3,c.titleZh+' · 回忆英文信息 '+f.id,f.en,meta);
  if(c.answer)add(c,'full',4,c.titleZh+' · 用自己的话还原摘要',c.answer,meta);
 }
 for(const c of deck)c.semantic=JSON.stringify([c.prompt,c.answer,c.cue,c.story,c.detail]);
 return deck;
}
function issue(card,deck){
 const q=Object.assign({},card,{op:crypto.randomUUID(),face:0});
 if(card.layer===1){
  const others=shuffle(deck.filter(c=>c.section===card.section&&c.layer===1&&c.answer!==card.answer));
  const group=groups.find(g=>g.split(' ').includes(card.topic.split(':')[1]));
  if(group)others.sort((a,b)=>Number(group.includes(b.topic.slice(4)))-Number(group.includes(a.topic.slice(4))));
  q.opts=shuffle([card.answer,...Array.from(new Set(others.map(c=>c.answer))).slice(0,3)]);
 }
 return q;
}
function schedule(deck,records,opts,session,now){
 const available=deck.filter(c=>c.section===opts.section&&(!opts.tier||opts.tier==='all'||opts.tier===c.tier)&&(!opts.topic||opts.topic===c.topic)&&(!opts.layer||opts.layer===c.layer));
 const score=c=>{
  const r=records[c.id],intro=records[c.topic+'/recognise'];
  if(c.layer===4&&opts.layer!==4)return 99;
  if(opts.early&&!(r&&r.fs))return 99;
  if(opts.wrong&&!(r&&r.weak))return 99;
  if(c.layer>1&&!(intro&&intro.fs&&intro.fs.c>0))return 99;
  if(r&&r.fs&&(r.fs.due<=now||r.semantic&&r.semantic!==c.semantic))return 0;
  if(r&&r.weak&&!session.recent.includes(c.id))return 1;
  if(!r||!r.fs)return c.layer>1?2:3;
  return opts.early&&!session.recent.includes(c.id)?4:99;
 };
 const pool=shuffle(available).filter(c=>score(c)<99&&(!session.recent.includes(c.id)||score(c)===0));
 pool.sort((a,b)=>score(a)-score(b)||(score(a)===0?records[a.id].fs.due-records[b.id].fs.due:a.layer-b.layer));
 return pool[0];
}
function submit(state,q,grade,now,early,gradeFn){
 const rec=state.cards[q.id]||(state.cards[q.id]={events:{}});
 if(rec.events[q.op])return rec.events[q.op];
 const revised=!!(rec.semantic&&rec.semantic!==q.semantic);
 const formal=!early&&!q.hinted&&(!rec.fs||revised||rec.fs.due<=now);
 const e={at:now,grade,formal,kind:q.method||(q.layer===1?'choice':'self'),version:q.version};
 rec.events[q.op]=e;
 if(formal){rec.fs=gradeFn(revised?null:rec.fs,grade,now).card;rec.semantic=q.semantic;rec.formalOp=q.op;rec.weak=grade===1}
 else if(grade===1)rec.weak=true;
 rec.updated=now;return e;
}
const api={key,sessionKey,words,makeDeck,validate,issue,schedule,submit,shuffle};
if(typeof module!=='undefined')module.exports=api;else root.StudyCore=api;
})(typeof window!=='undefined'?window:globalThis);
