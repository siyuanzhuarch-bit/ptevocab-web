/* 3.13.0
   TALLY 今天做了多少题: every answered word question (闯关、远征、宝箱、对战) adds one to pte-done, per study day (it ends at
   4 am, like the goal and the clock) and per device, so phone and web add up when they sync. 研习阁 needs no counter of its own:
   its answers are kept with their time (pte-special-memory), so today's are counted from there, earlier days included.

   KNOWN 标熟: marking a word 熟 counts as one word done today and takes it out of every question. After CHECK days it is asked
   once more; right → it never comes back, wrong → the mark is taken off and it is learnt again.
   pte-known {word:1} stays what the rest of the app reads; pte-known-ck {word:{at,on,due,fin}} holds the dates. */
(function(){
'use strict';
const HOUR=3600000,DAY=24*HOUR,CHECK=30,GAP=12;
const now=()=>window.PLAN&&PLAN._clock?PLAN._clock():Date.now(),ls=()=>CilingStore.ls;
const dayStart=t=>{const d=new Date((t||now())-4*HOUR);return new Date(d.getFullYear(),d.getMonth(),d.getDate(),4).getTime()};
const dayKey=t=>{const d=new Date((t||now())-4*HOUR);return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate()};
/* ---------- 今天做了多少题 ---------- */
const get=()=>{const v=ls().get('pte-done',null);return v&&v.days?v:{v:1,days:{}}};
function dev(){let d=ls().get('pte-dev',null);if(!d){d=Math.random().toString(36).slice(2,8);ls().set('pte-dev',d)}return d}
// inside the caller's transaction: saved together with the answer
function add(ok){const v=get(),k=dayKey(),id=dev(),d=v.days[k]||(v.days[k]={}),a=d[id]||(d[id]=[0,0]);a[0]++;if(ok)a[1]++;ls().set('pte-done',v)}
const sum=d=>{let n=0,c=0;for(const i in d||{}){n+=d[i][0];c+=d[i][1]}return{n,c}};
const words=()=>sum(get().days[dayKey()]);
function hallAll(){const m=ls().get('pte-special-memory',null)||{},from=dayStart();
  let n=0,c=0,all=0;for(const k in m.cards||{}){const E=m.cards[k].events||{};for(const o in E){all++;if(E[o].at>=from){n++;if(E[o].grade>1)c++}}}
  return{n,c,all}}
const hall=()=>{const h=hallAll();return{n:h.n,c:h.c}};
// since the beginning: right and wrong answers kept with each word, or the daily figures when they say more
function total(){const r=ls().get('pte-quiz-rec',{})||{};let a=0,b=0;for(const w in r)a+=(r[w].c||0)+(r[w].x||0);const D=get().days;for(const k in D)b+=sum(D[k]).n;const h=hallAll().all;return{w:Math.max(a,b),h,n:Math.max(a,b)+h}}
function today(){const w=words(),h=hall();return{w:w.n,wc:w.c,h:h.n,hc:h.c,n:w.n+h.n}}
// '' both · w 单词 · h 研习阁
function draw(){const e=document.querySelectorAll('[data-tally]');if(!e.length)return;const t=today();e.forEach(x=>{const k=x.dataset.tally;x.textContent=k==='w'?t.w:k==='h'?t.h:t.n})}
// the day this version is installed: take over what 闯关 already counted today
function seed(){if(ls().get('pte-done',null))return;const s=ls().get('pte-quiz-day',null),d=new Date(),k=d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate();const v={v:1,days:{}};
  if(s&&s.n&&s.d===k&&dayKey()===k)v.days[k]={[dev()]:[s.n,s.c||0]};ls().set('pte-done',v)}

/* ---------- 标熟 ---------- */
const ck=()=>ls().get('pte-known-ck',null)||{},hash=w=>{let h=7;for(const c of w)h=(h*31+c.codePointAt(0))>>>0;return h};
let map=null; // the word → 1 object index.html keeps
const known=()=>map||(map=window.PTE&&PTE.known||ls().get('pte-known',{}));
// marks made before 3.13.0 have no date: their one check is spread over the coming 20–40 days
function init(m){map=m;const c=ck(),t=now();let n=0;for(const w in m)if(m[w]&&!(c[w]&&c[w].on)){c[w]={at:1,on:1,due:t+(20+hash(w)%21)*DAY};n++}if(n)ls().set('pte-known-ck',c)}
function mark(w,on){const k=known();CilingStore.atomic(()=>{const c=ck(),t=now();if(on){k[w]=1;c[w]={at:t,on:1,due:t+CHECK*DAY}}else{delete k[w];c[w]={at:t,on:0}}
  ls().set('pte-known',k);ls().set('pte-known-ck',c);if(window.PLAN)PLAN.markKnown(w,on)});
  if(window.CustomEvent)window.dispatchEvent(new CustomEvent('pte-known-change',{detail:{w,on}}))}
const due=(w,t)=>{const c=ck()[w];return !!(known()[w]&&c&&c.on&&!c.fin&&c.due<=(t||now()))};
const done=w=>{const c=ck()[w];return !!(known()[w]&&c&&c.fin)};
// a word whose check is due, oldest first; at most one in GAP questions unless there is nothing else to ask
let since=GAP;
function take(ws,recent,force){const k=known(),c=ck(),t=now();since++;if(since<=GAP&&!force)return null;let b=null;
  for(const w of ws){const x=k[w]&&c[w];if(x&&x.on&&!x.fin&&x.due<=t&&!recent.includes(w)&&(!b||x.due<c[b].due))b=w}
  if(b)since=0;return b}
// the answer to a check, inside the settlement. ok: right without help
function checked(w,ok){const c=ck(),k=known(),t=now();if(ok)c[w]=Object.assign({},c[w],{at:t,on:1,fin:t});else{delete k[w];c[w]={at:t,on:0};ls().set('pte-known',k)}ls().set('pte-known-ck',c)}
const state=w=>{const c=ck()[w];return known()[w]?c&&c.fin?{fin:1}:{days:c?Math.max(0,Math.ceil((c.due-now())/DAY)):CHECK}:null};
window.TALLY={add,words,hall,today,total,draw,seed,dayStart};
// a settlement that could not be saved: the marks on screen go back to what is stored
window.addEventListener('ciling-rollback',()=>{if(!map)return;const k=ls().get('pte-known',{});for(const w in map)if(!k[w])delete map[w];Object.assign(map,k)});
window.KNOWN={init,mark,due,done,take,checked,state,CHECK};
})();
