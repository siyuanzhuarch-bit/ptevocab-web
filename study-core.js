/* Per-skill evidence. Sessions stay on their issuing device; full backups retain them.
   3.8.0: 37 confirmed WE topics and model answers learned sentence by sentence with fading cues. The SST and WE family
   cards keep their ids and texts, so earlier records carry on. Everything shown as progress (level, weak blanks, known)
   is worked out from the answer events, which two devices merge by union.
   3.9.0: a topic is read and understood first, then practised with tapped exercises the app can mark (pick what was heard,
   pick the points that belong, build the sentence, fill from a word bank, spell the key words). Turning a card over and
   judging yourself is left for one step only: recalling the whole text. */
(function(root){
'use strict';
const key='pte-special-memory', sessionKey='pte-special-session', cfgKey='pte-special-cfg';
// SST: lectures that are easy to mix up come first, so they are told apart early (the content review's order)
const sstFirst='111050 111195 111260 111107 111110 111111 111114 111143'.split(' ');
// SST lectures by subject, for the overview table
const themes=[['生物与动物','111050 111195 111260 111009 111123 111059 111100'],['健康','111013 111054 111049 111092'],['环境与资源','111046 111072 111134 111128'],['科学与数学','111047 111026 111199'],
 ['心理与行为','111143 111114 111131 111185 111103 111043'],['儿童与教育','111093 111136 111189 111206 111194 111021'],['商业与品牌','111184 111053 111202 111129'],['管理与领导','111112 111147 111186'],
 ['经济','111062 111064 111183 111146 111121'],['科技','111116 111196 111097 111126'],['传媒与全球化','111107 111024 111135 111110 111096'],['社会与文化','111111 111181 111219 111122 111130 111127 111266 111139']];
const themeOf=id=>(themes.find(t=>t[1].includes(id))||['其他'])[0];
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
  if(c.answer==null?c.tier==='extreme':(words(c.answer)!==c.wordCount||c.wordCount<50||c.wordCount>70))throw Error('全文 '+c.id);
  if(c.answerParts&&c.answerParts.map(p=>plain(p[1])).join(' ')!==c.answer)throw Error('分句 '+c.id)}
 if(w.families.length!==8||new Set(w.families.map(f=>f.id)).size!==8)throw Error('WE 内容状态不符');
 if(t)for(const x of t.topics.filter(usable)){if(x.essay.length!==10||x.body.length!==2||!w.families.some(f=>f.id===x.familyId)||x.essay.some(r=>(r[1].match(/\{/g)||[]).length!==r[2].length))throw Error('WE '+x.id)}
}
// one sentence as [fixed text | {n: blank number, en, zh}]
// kinds: what each WE blank is; wording that never changes, and a cause chain already asked in the next sentence, is shown
function sentence(role,text,zh,no,note,kinds,skip){
 let n=0;const segs=text.split(/(\{[^}]*\})/).filter(x=>x!=='').map(x=>x[0]==='{'?{n:no+'.'+(++n),en:x.slice(1,-1),zh:zh&&zh[n-1]?zh[n-1]:'',free:!!(kinds&&(/^(固定|类型词)$/.test(kinds[n-1])||(skip||[]).includes(kinds[n-1])))}:x);
 return {role,segs,note:note||''};
}
const cards0=s=>s.cards.filter(c=>c.tier==='extreme').map(c=>c.sourceId);
// is a card in the chosen range? week: on this week's list, hot: its 极限预测 part
const inRange=(c,tier)=>!tier||tier==='all'||(tier==='week'?c.band!=='gone':tier==='hot'?c.band==='hot':tier===c.tier);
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
   S=x.essay.map((r,i)=>sentence(r[0],r[1],r[2].map(y=>y[1]),i+1,'',r[2].map(y=>y[0]),i===2?['A1','C1','论点1']:i===5?['A2','C2','论点2']:[])),en=ns=>ns.map(n=>plain(x.essay[n-1][1])).join(' '),
   anchors=x.body.map(p=>p.anchorZh),own=x.body.map((p,i)=>p.anchorOverride?fam['p'+(i+1)].zh:'');
  const put=(dim,layer,label,ns,o)=>add(topic,dim,layer,x.titleZh+' · '+label,en(ns),Object.assign({parts:ns.map(n=>S[n-1]),label,family:fam.zh,anchors,own,version:t.version},o));
  put('stance',3,'话题和立场',[1,2,9]);
  put('p1',4,'第 1 段 · 论点和因果',[3,4],{at:0});put('ex1',5,'第 1 段 · 例子',[5],{at:0});
  put('p2',4,'第 2 段 · 论点和因果',[6,7],{at:1});put('ex2',5,'第 2 段 · 例子',[8],{at:1});
  put('all',6,'整篇',[1,2,3,4,5,6,7,8,9,10]);
  // the closing sentence repeats both anchors; they are asked with the stance, not again in the whole essay
  const last=deck[deck.length-1];last.parts=last.parts.map((p,i)=>i!==8?p:Object.assign({},p,{segs:p.segs.map((g,j)=>g.n&&g.n!=='9.1'?Object.assign({},g,{free:true}):g)}));
 }
 // 3.11.10: this week's list decides the range and the order: the user's own first ones, then 极限预测 in list order, the other
 // 极高频, 降频区, and last what the list no longer has
 const K=s.week||{ids:cards0(s),hot:cards0(s),low:[]},at=id=>K.ids.indexOf(id),band=id=>at(id)<0?'gone':K.hot.includes(id)?'hot':K.low.includes(id)?'low':'high';
 const rank=c=>{const i=sstFirst.indexOf(c.sourceId),b=band(c.sourceId);return i>=0&&b!=='gone'?i:{hot:100,high:300,low:500,gone:700}[b]+Math.max(0,at(c.sourceId))};
 for(const c of s.cards.slice().sort((a,b)=>rank(a)-rank(b))){
  order++;
  const meta={cue:c.cue,story:c.storyZh,source:c.source,similar:c.similar||[],band:band(c.sourceId),theme:themeOf(c.sourceId)};
  add(c,'recognise',1,'根据识别词选择讲座题目',c.titleZh,meta);
  add(c,'zh',2,c.titleZh+' · 回忆中文事实链',c.storyZh,meta);
  for(const f of c.facts)add(c,'en'+f.id,3,c.titleZh+' · 回忆英文信息 '+f.id,f.en,Object.assign({zh:f.zh||''},meta));
  if(c.keywords&&c.keywords.length)add(c,'kw',5,c.titleZh+' · 拼关键词',c.keywords.map(k=>k.en).join(', '),Object.assign({label:'拼关键词',words:c.keywords},meta));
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
// a sentence cut into short tappable pieces: at punctuation or before a linking word where it can be, never leaving a piece
// that ends in "the" or "is", and never inside a name or a key phrase
const LINK=new Set('of to in on for from with by and or but that which who because is are was were can could will would has have had than as into when if so at towards during before after more while where through between may must did do does'.split(' '));
const HANG=new Set('a an the to of in on for from with by and or but that which who because is are was were be been can could will would has have had than as into when if so not at do does did may must their its his her our this these no more most very such through between other new major own same'.split(' '));
function pieces(text,phrases){
 const w=text.replace(/[.]$/,'').split(/\s+/),n=w.length,low=x=>x.toLowerCase().replace(/[^a-z'-]/g,''),glue=new Array(n+1).fill(0);
 for(const p of phrases||[]){const k=p.toLowerCase().split(/\s+/);for(let i=0;i+k.length<=n;i++)if(k.every((x,j)=>low(w[i+j])===x.replace(/[^a-z'-]/g,'')))for(let j=1;j<k.length;j++)glue[i+j]=9}
 for(let i=1;i<n;i++){if(/^[A-Z]/.test(w[i])&&/^[A-Z]/.test(w[i-1])&&!/[,;]$/.test(w[i-1]))glue[i]=9;
  if(/[,;:]$/.test(w[i-1]))glue[i]=-4;else if(!glue[i])glue[i]=LINK.has(low(w[i]))&&!HANG.has(low(w[i-1]))?0:HANG.has(low(w[i-1]))?6:2}
 const best=[0],from=[0];
 for(let e=1;e<=n;e++){best[e]=Infinity;for(let b=Math.max(0,e-5);b<e;b++){const l=e-b,c=best[b]+(b?glue[b]:0)+[0,5,1,0,.6,2][l]+.8;if(c<best[e]){best[e]=c;from[e]=b}}}
 const out=[];for(let e=n;e>0;e=from[e])out.unshift(w.slice(from[e],e).join(' '));return out}
const uniq=a=>Array.from(new Set(a));
function near(card,deck){ // other lectures, the easily confused ones first, then the same subject
 const o=uniq(deck.filter(c=>c.section==='SST'&&c.topic!==card.topic).map(c=>c.topic)),v=t=>{const id=t.slice(4);return (card.similar||[]).includes(id)?0:themeOf(id)===card.theme?1:2};
 return shuffle(o).sort((a,b)=>v(a)-v(b))}
const tested=q=>q.parts.flatMap(p=>p.segs).filter(g=>g.n&&!g.free);
function options(right,others,n){return shuffle([right,...uniq(others).filter(x=>x&&x!==right).slice(0,n-1)])}
// word bank for one sentence: its own phrases plus a few that fill the same place elsewhere
function bank(card,deck,p,extra){const own=p.segs.filter(g=>g.n&&!g.free).map(g=>g.en),low=new Set(own.map(x=>x.toLowerCase())),pool=[];
 const others=card.section==='WE'?shuffle(deck.filter(c=>c.dim===card.dim&&c.section==='WE'&&c.topic!==card.topic&&c.parts)).sort((a,b)=>Number(b.family===card.family)-Number(a.family===card.family)):near(card,deck).map(t=>deck.find(c=>c.topic===t&&c.parts)).filter(Boolean);
 for(const c of others)for(const g of c.parts.flatMap(x=>x.segs))if(g.n&&!g.free&&(card.section==='SST'||own.length&&p.segs.some(y=>y.n===g.n&&!y.free))&&!low.has(g.en.toLowerCase())){low.add(g.en.toLowerCase());pool.push(g.en);if(pool.length>=extra*3)break}
 return shuffle([...own,...shuffle(pool.slice(0,extra*3)).slice(0,extra)])}
// tiles for producing one phrase word by word (long phrases in pairs of words)
function tiles(en,deck,card){const w=en.split(/\s+/),step=w.length>6?2:1,t=[];for(let i=0;i<w.length;i+=step)t.push(w.slice(i,i+step).join(' '));
 const have=new Set(w.map(x=>x.toLowerCase())),more=uniq(shuffle(deck.filter(c=>c.section==='WE'&&c.parts&&c.dim===card.dim&&c.topic!==card.topic)).slice(0,12).flatMap(c=>tested(c)).flatMap(g=>g.en.split(/\s+/)).filter(x=>x.length>3&&!have.has(x.toLowerCase())));
 return {t,pool:shuffle([...t,...shuffle(more).slice(0,t.length<3?3:2)])}}
// 3.11.6: most of the word is given and a few letters are missing, 2 to 5 as in 闯关 (learn.js tiles); spelling all of it was slow
function spelling(k,lv){const w=k.en.split(/\s+/).sort((a,b)=>b.length-a.length)[0],n=w.length,m=n<=4?Math.max(1,n-2):Math.min(5,Math.max(2,Math.round(n*0.4)));
 const blank=shuffle(w.split('').map((_,i)=>i).filter(i=>(n<=3||i>0)&&/[a-z]/i.test(w[i]))).slice(0,m).sort((a,b)=>a-b),letters=blank.map(i=>w[i]);const extra=lv>1?shuffle('aeioustrnl'.split('').filter(c=>!w.toLowerCase().includes(c))).slice(0,2):[];
 return {en:k.en,zh:k.zh,w,blank,pool:shuffle([...letters,...extra])}}
function exercise(q,card,deck,rec){
 const id=card.topic.split(':')[1],lv=q.lv,same=d=>c=>c.topic===card.topic&&c.dim.startsWith(d)&&c.id!==card.id;
 if(card.parts){
  if(lv===3&&(card.dim==='all'||card.dim==='full')||lv===2&&card.dim==='all')return {t:'say'};
  if(lv===3)return {t:'tiles',sets:Object.fromEntries(tested(card).map(g=>[g.n,tiles(g.en,deck,card)]))};
  return {t:'bank',zh:lv===1,banks:card.parts.map(p=>bank(card,deck,p,lv===1?2:3))};
 }
 if(card.dim==='recognise'&&card.section==='SST')return {t:'pick',ask:'听关键词，是哪一题？',hear:['snd','1sstc-'+id,card.cue],reveal:card.cue,opts:options(card.answer,[...near(card,deck).map(t=>deck.find(c=>c.topic===t).title)],4),right:card.answer};
 if(card.family===true&&card.layer===2)return {t:'pick',ask:card.prompt,opts:options(card.answer,shuffle(deck.filter(c=>c.family===true&&c.dim===card.dim).map(c=>c.answer)),4),right:card.answer};
 if(card.layer===1)return {t:'pick',ask:card.prompt,opts:options(card.answer,shuffle(deck.filter(c=>c.section===card.section&&c.layer===1).map(c=>c.answer)),4),right:card.answer};
 if(card.dim==='zh'){const own=deck.filter(c=>c.topic===card.topic&&c.layer===3).map(c=>c.zh),o=near(card,deck).slice(0,3).map(t=>shuffle(deck.filter(c=>c.topic===t&&c.layer===3))[0].zh);
  // 3.12.1: the order is asked for by rounds: 0 any order (each gets its number), 1 in order but a wrong turn is free, 2 in order
  return {t:'belong',ord:Math.min(2,events(rec).filter(e=>e.grade>=3).length),ask:'哪几条是这道题讲的？',need:own.length,items:shuffle([...own.map((s,i)=>[s,1,i]),...uniq(o).filter(s=>!own.includes(s)).map(s=>[s,0])])}}
 if(card.layer===3){const key='1sstf-'+id+'-'+card.dim.slice(2).toLowerCase(),hear=['snd',key,card.answer],o=near(card,deck).flatMap(t=>shuffle(deck.filter(c=>c.topic===t&&c.layer===3)).slice(0,1));
  if(lv===1)return {t:'pick',ask:'听这一句，选意思',hear,reveal:card.answer,opts:options(card.zh,[...shuffle(deck.filter(same('en'))).slice(0,1),...o].map(c=>c.zh),4),right:card.zh};
  let t;const keys=(deck.find(c=>c.id===card.topic+'/kw')||{words:[]}).words.map(k=>k.en),p3=pieces(card.answer,keys),ws=card.answer.replace(/[.]$/,'').split(/\s+/);
  // a short sentence is cut finer, or there would be nothing to build
  t=p3.length>2?p3:ws.length<8?ws:ws.reduce((o,x,i)=>{if(i%2)o[o.length-1]+=' '+x;else o.push(x);return o},[]);
  const have=new Set(t.map(x=>x.toLowerCase())),x=lv===3?shuffle(uniq(o.slice(0,3).flatMap(c=>pieces(c.answer).slice(1)).filter(p=>!have.has(p.toLowerCase())))).slice(0,2):[];
  return {t:'build',ask:card.zh,want:t,pool:shuffle([...t,...x]),hear}}
 if(card.dim==='kw'){const w=weakSlots(rec),last={};for(const e of events(rec))for(const n of e.asked||[])last[n]=e.at;
  const ix=card.words.map((k,i)=>String(i)).sort((a,b)=>Number(w.includes(b))-Number(w.includes(a))||(last[a]||0)-(last[b]||0)).slice(0,2);
  return {t:'spell',ix,items:ix.map(i=>spelling(card.words[i],lv))}}
 return {t:'say'};
}
function issue(card,deck,rec){
 const q=Object.assign({},card,{op:crypto.randomUUID(),lv:levelOf(rec),intro:!begun(rec),miss:[]});
 if(card.parts)q.weak=weakSlots(rec);
 q.ex=exercise(q,card,deck,rec);
 if(q.ex.t==='pick'){q.opts=q.ex.opts}
 return q;
}
// marks an exercise the app can check: wrong taps against how much was asked
const mark=(wrong,size)=>!wrong?3:wrong<=Math.max(1,Math.floor(size/3))?2:1;
/* due first, then what was missed today, then new. A new topic opens step by step (WE: stance → paragraph 1 → example 1 →
   paragraph 2 → example 2 → whole essay; SST: recognise → its points → each point → key words → whole summary). Two new
   topics are worked on in turn, and opts.cap limits how many new topics open per day. */
const WEDIMS=['stance','p1','ex1','p2','ex2'];
function schedule(deck,records,opts,session,now){
 const has=c=>{const r=records[c.id];return !!(r&&r.fs)},rec=id=>records[id];
 const available=deck.filter(c=>c.section===opts.section&&inRange(c,opts.tier)&&(!opts.topic||opts.topic===c.topic)&&(!opts.layer||opts.layer===c.layer));
 const recent=session.recent||[],started=new Set(deck.filter(has).map(c=>c.topic));
 const left=opts.cap==null||opts.topic?Infinity:Math.max(0,opts.cap-newToday(deck,records,opts.section,now));
 function open(c){
  const seen=d=>{const r=rec(c.topic+'/'+d);return !!(r&&r.fs)};
  if(c.dim==='recognise'||opts.layer===c.layer)return true;
  if(c.section==='SST'||c.family===true){
   if(!seen('recognise'))return false;
   if(c.dim==='zh'||c.family===true)return true;
   if(!seen('zh'))return false;
   const points=deck.filter(x=>x.topic===c.topic&&x.layer===3);
   return c.layer===3||points.every(x=>seen(x.dim))&&(c.dim==='kw'||seen('kw')||!deck.some(x=>x.id===c.topic+'/kw'));
  }
  if(c.dim==='all')return WEDIMS.every(d=>seen(d)&&levelOf(rec(c.topic+'/'+d))>=2);
  const i=WEDIMS.indexOf(c.dim);return i<=0||seen(WEDIMS[i-1]);
 }
 const score=c=>{
  const r=records[c.id];
  if(opts.skip&&opts.skip.has(c.id))return 99; // 一口气练: this one is finished for the run
  if(opts.early&&!(r&&r.fs))return 99;
  if(opts.wrong&&!(r&&r.weak))return 99;
  if(r&&r.fs&&(r.fs.due<=now||r.semantic&&r.semantic!==c.semantic))return 0;
  if(r&&r.weak&&!recent.includes(c.id))return 1;
  if(!r||!r.fs){
   if(!open(c))return 99;
   if(started.has(c.topic))return 2;
   // family anchors are practised only when asked for and are not counted as new topics
   if(c.family===true)return opts.layer===1||opts.layer===2||opts.topic?3:99;
   // 3.10.0: new topics come through a guided lesson first, so practice may be limited to the ones already taught
   if(opts.taught)return opts.taught.has(c.topic)?3:99;
   return left>0?3:99;
  }
  return opts.early&&!recent.includes(c.id)?4:99;
 };
 const pool=available.map(c=>[score(c),c]).filter(([v,c])=>v<99&&(!recent.includes(c.id)||v===0));
 // a due card just answered waits its turn when something else is due
 pool.sort((a,b)=>a[0]-b[0]||(a[0]===0?Number(recent.includes(a[1].id))-Number(recent.includes(b[1].id))||records[a[1].id].fs.due-records[b[1].id].fs.due:a[1].order-b[1].order||deck.indexOf(a[1])-deck.indexOf(b[1])));
 if(!pool.length)return undefined;
 // new material: two topics in turn, so one topic's steps are not drilled back to back
 if((pool[0][0]===2||pool[0][0]===3)&&!opts.topic&&recent.length){
  const last=recent[recent.length-1].replace(/\/[^/]*$/,''),going=uniq(pool.filter(p=>p[0]===2).map(p=>p[1].topic));
  const other=going.find(t=>t!==last)||(going.length<2&&left>0?(pool.find(p=>p[0]===3&&p[1].topic!==last)||[0,{}])[1].topic:null);
  if(going.includes(last)&&other){const p=pool.find(p=>p[1].topic===other);if(p)return p[1]}
 }
 return pool[0][1];
}
function submit(state,q,grade,now,early,gradeFn){
 const rec=state.cards[q.id]||(state.cards[q.id]={events:{}});
 if(rec.events[q.op])return rec.events[q.op];
 const revised=!!(rec.semantic&&rec.semantic!==q.semantic);
 const formal=!early&&!q.hinted&&(!rec.fs||revised||rec.fs.due<=now);
 const e={at:now,grade,formal,kind:q.method||(q.dim==='go'?'go':q.ex?q.ex.t:q.layer===1?'choice':'self'),version:q.version},levelled=!!(q.dim==='go'||q.dim==='ask'||q.parts||q.layer===3&&q.section==='SST'||q.dim==='kw');
 if(levelled&&q.lv)e.lv=q.lv;
 if(q.parts)e.asked=tested(q).map(x=>x.n);else if(q.dim==='kw'&&q.ex)e.asked=q.ex.ix;else if(q.dim==='go'){e.asked=q.asked;e.sc=q.sc;if(q.help&&q.help.length)e.help=q.help.slice();if(q.fast)e.fast=1}
 if(e.asked&&q.miss&&q.miss.length)e.miss=q.miss.slice();
 rec.events[q.op]=e;
 // done with support still showing (a word bank, Chinese, pieces): moves through the steps but earns less stability
 if(formal){rec.fs=gradeFn(revised?null:rec.fs,grade,now,levelled&&q.lv<(q.dim==='go'?5:3)?{easy:true}:undefined).card;rec.semantic=q.semantic;rec.formalOp=q.op;rec.weak=grade===1}
 else if(grade===1)rec.weak=true;
 rec.updated=now;return e;
}
const api={key,sessionKey,cfgKey,CAPS,DAY,words,plain,makeDeck,inRange,validate,issue,schedule,submit,shuffle,levelOf,weakSlots,known,begun,stats,newToday,dayOf,themes,themeOf,pieces,tested,mark};
if(typeof module!=='undefined')module.exports=api;else root.StudyCore=api;
})(typeof window!=='undefined'?window:globalThis);
