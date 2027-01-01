/* 主页面：打开 App 先到这里。闯关、词灵世界、远征、单词表、词书、随身听、计时都从这里进。
   它是最底层的一页：单词表在它下面；从单词表按返回会回到这里。其他面板（闯关、词灵…）照常叠在上面。 */
(function(){
'use strict';
const $=id=>document.getElementById(id);
let A=null;
const gi=(n,st)=>window.CL_WORLD?CL_WORLD.icon(n,'',st):'';
const SECS=[['ra','RA','fire','#e8613c','朗读'],['fib','FIB','water','#3a8fd8','填空'],['wfd','WFD','wind','#3fb08a','听写'],['sst','SST','thunder','#8a6be0','概括'],['drag','DRAG','earth','#a5753f','拖拽']];
const CSS=`
#home{position:fixed;top:0;left:0;right:0;bottom:0;z-index:25;background:var(--bg);overflow-y:auto;-webkit-overflow-scrolling:touch;padding-bottom:calc(96px + env(safe-area-inset-bottom));touch-action:pan-y}
#home[hidden]{display:none}
.pbar{z-index:26}
.hm-prog{display:block;width:100%;text-align:left;border:none;border-radius:16px;margin-top:10px;padding:12px 14px 14px;background:linear-gradient(135deg,#1f5fd1,#5a3fc4);color:#fff;font-family:"Noto Sans SC",sans-serif}
.hm-prog .hd{font:700 14px "Noto Sans SC",sans-serif}.hm-prog .hd small{margin-left:8px;font-weight:400;opacity:.8;font-size:12px}
.hm-prog .two{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:6px}.hm-prog b{display:block;font:800 40px/1.05 Inter,sans-serif;color:#fff}.hm-prog b i{font-style:normal;font-size:20px;margin-left:2px}.hm-prog b.g{color:#9ff0b8}
.hm-prog .lv3{display:flex;flex-wrap:wrap;gap:6px 12px;margin-top:10px;font:600 12px/1.4 "Noto Sans SC",sans-serif;opacity:.95}.hm-prog .lv3 span{background:rgba(255,255,255,.14);border-radius:8px;padding:3px 8px}.hm-prog .lv3 b{display:inline;font:800 12px "Noto Sans SC",sans-serif;margin:0 2px 0 0}
.hm-prog span{font:700 14px "Noto Sans SC",sans-serif}.hm-prog small{margin-left:6px;font-size:12px;opacity:.85}
.hm-prog .pb{height:8px;border-radius:4px;background:rgba(255,255,255,.25);margin-top:6px;overflow:hidden}.hm-prog .pb i{display:block;height:100%;background:#fff}.hm-prog .pb.g i{background:#7de0a0}
.hm-plan{display:flex;align-items:center;width:100%;border:0;border-radius:14px;background:var(--card);padding:10px 12px;margin-top:10px;text-align:left;font:700 13px 'Noto Sans SC',sans-serif;color:var(--ink)}.hm-plan span{margin-left:auto;color:var(--sub);font-size:18px}
.hm-hero{position:relative;height:250px;background-size:cover;background-position:center 65%;color:#fff;padding:calc(12px + env(safe-area-inset-top)) 14px 0;overflow:hidden}
.hm-hero::after{content:'';position:absolute;left:0;right:0;bottom:0;height:90px;background:linear-gradient(transparent,var(--bg))}
.hm-top{display:flex;align-items:center;gap:8px;position:relative;z-index:1}
.hm-title{font:900 26px "Noto Sans SC",sans-serif;text-shadow:0 2px 8px rgba(0,0,0,.35);flex:1;letter-spacing:1px}
.hm-title small{font:600 12px "Noto Sans SC",sans-serif;opacity:.9;margin-left:6px;letter-spacing:0}
.hm-res{display:flex;gap:5px}
.hm-res span{background:rgba(0,0,0,.32);border-radius:12px;padding:3px 8px;font:700 12.5px Inter,"Noto Sans SC",sans-serif;display:flex;align-items:center;gap:3px;backdrop-filter:blur(4px)}
.hm-greet{position:relative;z-index:1;margin-top:6px;font:600 14px "Noto Sans SC",sans-serif;text-shadow:0 1px 4px rgba(0,0,0,.5)}
.hm-parade{position:absolute;left:0;right:0;bottom:34px;height:86px;z-index:1;display:flex;justify-content:center;align-items:flex-end;gap:2px}
.hm-parade div{width:64px;text-align:center;animation:hmHop 2.4s var(--d) ease-in-out infinite}
.hm-parade img{width:64px;height:64px;filter:drop-shadow(0 5px 4px rgba(0,0,0,.35))}
.hm-parade b{display:block;font:800 10px Inter,sans-serif;color:#fff;text-shadow:0 1px 2px #000}
.hm-parade .egg{font:600 13px "Noto Sans SC",sans-serif;color:#fff;text-shadow:0 1px 4px #000;width:auto;animation:none;padding-bottom:20px}
.hm-wrap{padding:0 12px;position:relative;z-index:2;margin-top:-26px}
.hm-big{width:100%;border:none;border-radius:22px;padding:16px 16px 14px;color:#fff;text-align:left;background:linear-gradient(135deg,#6a3fd0,#b8429e 60%,#f0754a);box-shadow:0 10px 24px rgba(106,63,208,.35);display:block;position:relative;overflow:hidden}
.hm-big .t{font:900 26px "Noto Sans SC",sans-serif;display:flex;align-items:center;gap:8px}
.hm-big .t .gi{font-size:30px}
.hm-big .s{font:600 13.5px "Noto Sans SC",sans-serif;opacity:.95;margin-top:4px}
.hm-big .go{position:absolute;right:14px;top:16px;background:#fff;color:#6a3fd0;border-radius:18px;padding:7px 14px;font:800 15px "Noto Sans SC",sans-serif;box-shadow:0 3px 8px rgba(0,0,0,.2);animation:hmPulse 1.8s infinite}
.hm-bars{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px;font:600 11.5px "Noto Sans SC",sans-serif}
.hm-bar{height:7px;border-radius:4px;background:rgba(255,255,255,.3);overflow:hidden;margin-top:3px}.hm-bar i{display:block;height:100%;background:#fff}
.hm-big::before{content:'';position:absolute;right:-40px;bottom:-60px;width:180px;height:180px;border-radius:50%;background:rgba(255,255,255,.12)}
.hm-g2{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px}
.hm-card{border:none;border-radius:18px;min-height:120px;padding:12px;color:#fff;text-align:left;background-size:cover;background-position:center;position:relative;overflow:hidden;box-shadow:0 6px 16px rgba(0,0,0,.15);display:flex;flex-direction:column;justify-content:flex-end}
.hm-card::before{content:'';position:absolute;top:0;left:0;right:0;bottom:0;background:linear-gradient(rgba(0,0,0,0) 20%,rgba(0,0,0,.62))}
.hm-card>*{position:relative}
.hm-card .t{font:900 19px "Noto Sans SC",sans-serif;display:flex;align-items:center;gap:6px}
.hm-card .s{font:600 12px "Noto Sans SC",sans-serif;opacity:.95;margin-top:2px;line-height:1.4}
.hm-card .dot{position:absolute;top:10px;right:10px;background:#e0412f;color:#fff;border-radius:10px;padding:1px 7px;font:800 11px "Noto Sans SC",sans-serif}
.hm-h{font:800 16px "Noto Sans SC",sans-serif;margin:18px 2px 8px;display:flex;align-items:center;gap:6px}.hm-h small{font-weight:500;color:var(--sub);font-size:12px}
.hm-secs{display:grid;grid-template-columns:repeat(5,1fr);gap:6px}
.hm-sec{border:none;border-radius:16px;padding:10px 2px 8px;color:#fff;text-align:center;box-shadow:0 4px 10px rgba(0,0,0,.12)}
.hm-sec .gi{font-size:24px}
.hm-sec b{display:block;font:900 15px Inter,sans-serif;margin-top:2px}
.hm-sec small{display:block;font:600 10.5px "Noto Sans SC",sans-serif;opacity:.95}
.hm-sec .pg{height:4px;border-radius:2px;background:rgba(255,255,255,.35);margin:5px 8px 0;overflow:hidden}.hm-sec .pg i{display:block;height:100%;background:#fff}
.hm-g4{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.hm-t{border:none;border-radius:16px;background:var(--card);color:var(--ink);padding:12px 2px 10px;text-align:center;font:700 13px "Noto Sans SC",sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.06);position:relative}
.hm-t .gi{font-size:28px;display:block;margin:0 auto 4px}
.hm-t small{display:block;font:500 10.5px "Noto Sans SC",sans-serif;color:var(--sub);margin-top:1px}
.hm-t .dot{position:absolute;top:6px;right:8px;width:8px;height:8px;border-radius:4px;background:#e0412f}
.hm-strip{margin-top:10px;border-radius:16px;background:var(--card);padding:12px;display:flex;align-items:center;gap:10px;border:none;width:100%;text-align:left;color:var(--ink);font:500 13.5px/1.5 "Noto Sans SC",sans-serif}
.hm-strip .gi{font-size:30px;flex:none}
.hm-strip b{font-size:15px}
.hm-foot{text-align:center;color:var(--sub);font-size:11.5px;margin:18px 0 6px}
.hb.hm-btn{padding:0 10px}
.hm-help{border:1px solid rgba(255,255,255,.6);background:rgba(0,0,0,.25);color:#fff;border-radius:16px;height:32px;padding:0 12px;font:700 13px "Noto Sans SC",sans-serif}
.hm-tt{margin:12px 2px 0;font:700 14px "Noto Sans SC",sans-serif;color:var(--sub)}.hm-tb{border-radius:14px;background:var(--card);padding:2px 12px}.hm-tr{display:flex;justify-content:space-between;gap:12px;margin:0;padding:9px 0;font:500 15px "Noto Sans SC",sans-serif}.hm-tr+.hm-tr{border-top:1px solid var(--line)}.hm-tr b{text-align:right}
.hm-greet b{color:#ffe38a}.hm-clk{border:0;background:rgba(0,0,0,.28);color:inherit;font:inherit;border-radius:12px;padding:3px 10px;text-shadow:inherit}
.hm-step{display:flex;align-items:center;gap:10px;width:100%;border:none;border-radius:18px;background:var(--card);color:var(--ink);padding:12px;margin-bottom:8px;text-align:left;box-shadow:0 2px 8px rgba(0,0,0,.06);position:relative}
.hm-step.hot{box-shadow:0 0 0 2px #e0a21b,0 4px 12px rgba(224,162,27,.25)}
.hm-step .no{position:absolute;left:8px;top:6px;font:800 10px Inter,sans-serif;color:var(--sub)}
.hm-step .ic{font-size:30px;width:44px;text-align:center}
.hm-step .tx{flex:1;display:flex;flex-direction:column}.hm-step b{font:800 17px "Noto Sans SC",sans-serif}.hm-step small{font-size:12.5px;color:var(--sub);margin-top:1px}.hm-step em{font-style:normal;font:700 12px "Noto Sans SC",sans-serif;color:#c07a10;margin-top:3px}
.hm-step .ar{font-size:24px;color:var(--sub)}
.hm-more{width:100%;border:1px dashed var(--line);background:none;color:var(--sub);border-radius:14px;height:42px;font:600 14px "Noto Sans SC",sans-serif;margin:4px 0 10px}
.hm-guide{position:fixed;top:0;left:0;right:0;bottom:0;z-index:9400;background:rgba(15,10,30,.6);display:flex;align-items:center;justify-content:center;padding:20px}
.hm-gbox{background:var(--card);color:var(--ink);border-radius:22px;padding:22px 18px 16px;width:min(340px,100%);text-align:center;animation:hmPulse .4s 1}
.hm-gi{font-size:54px}.hm-gt{font:900 22px "Noto Sans SC",sans-serif;margin-top:4px}.hm-gd{font-size:14.5px;line-height:1.65;color:var(--sub);margin-top:8px;text-align:left}.hm-gd b{color:var(--ink)}
.hm-gdots{margin:12px 0}.hm-gdots i{display:inline-block;width:7px;height:7px;border-radius:4px;background:var(--line);margin:0 3px}.hm-gdots i.on{background:var(--blue);width:18px}
.hm-grow{display:flex;gap:8px}.hm-grow button{flex:1;height:44px;border-radius:12px;border:1px solid var(--line);background:var(--bg);color:var(--ink);font:700 15px "Noto Sans SC",sans-serif}.hm-grow button.pri{background:var(--blue);color:#fff;border-color:var(--blue)}
@keyframes hmHop{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}
@keyframes hmPulse{0%,100%{transform:scale(1)}50%{transform:scale(1.07)}}
`;
function greet(){const h=new Date().getHours();return h<5?'夜深了':h<11?'早上好':h<14?'中午好':h<18?'下午好':'晚上好'}
/* ---------- automatic study timer (3.6.0) ----------
   Counts while the app is on screen and one of these holds:
   - a touch, key, scroll or typed character in the last 2 minutes (5 minutes on a study page: 闯关, 研习阁, 背模板,
     a word page or another sheet, where reading or thinking without touching is normal);
   - a word, sentence or the 随身听 is playing (listening counts);
   - a battle is on screen.
   Nothing counts while the app is in the background or the screen is off. A study day ends at 4 am, like the goal.
   Time is kept as seconds per minute of the day (pte-study-time) and saved once a minute; it syncs, and a minute
   counted on two devices at once counts once, so the total is phone + web without double counting.
   3.11.9: the part spent in 研习阁 (the page itself, or 随身听 reading its sentences) is kept beside it, day.h and toth, in the
   same form. The day's total is as before; 单词 is what is left. Days before this version were not split. */
const IDLE=120000,IDLE_STUDY=300000,HOUR=3600000;let lastAct=Date.now(),tickAt=Date.now(),PEND={},PENDH={},flushAt=Date.now();
const dayOf=t=>{const d=new Date(t-4*HOUR);return{k:d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate(),start:new Date(d.getFullYear(),d.getMonth(),d.getDate(),4).getTime()}};
const timeGet=()=>A.LS.get('pte-study-time',null)||{v:1,days:{},tot:{}};
// today's total: saved minutes (all devices, already merged) + what this device has not saved yet
const minutes=(m,p)=>{const o=Object.assign({},m||{});for(const i in p||{})o[i]=Math.min(60000,(o[i]||0)+p[i]);return o};
const sumOf=m=>{let t=0;for(const i in m||{})t+=m[i];return t};
function dayMs(hall){const D=dayOf(Date.now()),d=timeGet().days[D.k]||{},m=minutes(hall?d.h:d.m,(hall?PENDH:PEND)[D.k]),z=d.z&&d.z.i>=0?d.z:null;let ms=z||hall?0:d.base||0;
  for(const i in m)if(!z||+i>z.i)ms+=m[i];else if(+i===z.i)ms+=Math.max(0,m[i]-(hall?z.ph||0:z.p));return ms}
const studyMs=()=>dayMs(false),hallMs=()=>Math.min(dayMs(true),studyMs()),wordMs=()=>Math.max(0,studyMs()-hallMs());
// since the first day on record, cleared clocks included. A day kept as minutes here may already be a total from the other
// device, so each day counts once, at its larger figure. Before 3.6.0 only the hand-started timer left a record (pte-tlog).
function allTime(){const v=timeGet(),T={},H={},put=(o,k,x)=>{if(x>0)o[k]=Math.max(o[k]||0,x)};
  for(const k in v.tot||{})put(T,k,v.tot[k]);for(const k in v.toth||{})put(H,k,v.toth[k]);
  const ks=new Set([...Object.keys(v.days),...Object.keys(PEND)]);for(const k of ks){const d=v.days[k]||{};put(T,k,(d.base||0)+sumOf(minutes(d.m,PEND[k])));put(H,k,sumOf(minutes(d.h,PENDH[k])))}
  const at=k=>{const [y,m,d]=k.split('-').map(Number);return new Date(y,m-1,d).getTime()},first=Math.min(...Object.keys(T).map(at),Infinity),old=A.LS.get('pte-tlog',{})||{};
  for(const k in old)if(at(k)<first)put(T,k.split('-').map(Number).join('-'),old[k]);
  const days=Object.keys(T).sort((a,b)=>at(a)-at(b)),hd=Object.keys(H).sort((a,b)=>at(a)-at(b));return{ms:sumOf(T),hall:sumOf(H),days:days.length,since:days[0]||'',hallSince:hd[0]||''}}
// 3.11.0 reset by hand: minutes up to now no longer count today (they are kept, so it can be undone); z = {i: minute, p: ms of
// that minute already counted, at}. It syncs: the later reset or undo wins
const zNow=()=>(timeGet().days[dayOf(Date.now()).k]||{}).z;
function resetClock(undo){studyTick();flushTime();const now=Date.now(),D=dayOf(now),i=Math.floor((now-D.start)/60000);
  CilingStore.atomic(()=>{const v=timeGet(),d=v.days[D.k]||(v.days[D.k]={m:{},base:0});d.z=undo?{i:-1,p:0,at:now}:{i,p:d.m[i]||0,ph:(d.h||{})[i]||0,at:now};A.LS.set('pte-study-time',v)});drawClock()}
function clockSheet(){const m=document.createElement('div');m.className='qz-pick';m.style.zIndex=20000; // above 研习阁, which opens it too
  const row=(a,b,k)=>`<p class="hm-tr"><span>${a}</span><b${k?` data-studyclock="${k}"`:''}>${b}</b></p>`,dt=k=>k.split('-').map(Number).join('.');
  const qn=(n,c)=>n?`${n} 题 · 对 ${Math.round(c/n*100)}%`:'0 题';
  const draw=()=>{const T=TALLY.today(),TT=TALLY.total(),z=zNow(),q=allTime(),on=z&&z.i>=0,h=new Date().getHours();m.innerHTML=`<div class="qz-pk"><div class="qz-pkh">⏱ 学习时间和题数<button data-x>✕</button></div>
    <h4 class="hm-tt">今天</h4><p style="font:900 34px Inter,'Noto Sans SC',sans-serif;margin:2px 0 8px" data-studyclock>${fmtMin(studyMs())}</p>
    <div class="hm-tb">${row('单词',fmtMin(wordMs()),'w')}${row('研习阁',fmtMin(hallMs()),'h')}</div>
    <h4 class="hm-tt">今天做了多少题</h4><p style="font:900 34px Inter,'Noto Sans SC',sans-serif;margin:2px 0 8px">${T.n} <small style="font:700 16px 'Noto Sans SC',sans-serif">题</small></p>
    <div class="hm-tb">${row('单词',qn(T.w,T.wc))}${row('研习阁',qn(T.h,T.hc))}</div>
    <h4 class="hm-tt">到现在一共</h4><p style="font:900 28px Inter,'Noto Sans SC',sans-serif;margin:2px 0 8px">${fmtMin(q.ms)}</p>
    <div class="hm-tb">${q.since?row('有记录的日子',`${q.days} 天，从 ${dt(q.since)} 起`):''}${q.days?row('平均每天',fmtMin(q.ms/q.days)):''}${row('做过的题',`${TT.n} 题（单词 ${TT.w}，研习阁 ${TT.h}）`)}${row('其中研习阁',fmtMin(q.hall)+(q.hallSince&&q.hallSince!==q.since?`，从 ${dt(q.hallSince)} 起单独记`:''))}</div>
    <p class="note2">每天凌晨 4 点自动清零。${h<4?'现在还没到 4 点，算前一天的学习时间。':'4 点以前学的算前一天。'}手动清零只清今天的时间，题数、“到现在一共”、学习记录和今日目标都不变。</p>
    <div style="display:flex;gap:8px;margin-top:12px"><button class="ib pri" data-z>现在清零</button>${on?'<button class="ib" data-u>撤销清零</button>':''}</div></div>`};
  draw();m.onclick=e=>{if(e.target===m||e.target.closest('[data-x]')){m.remove();return}if(e.target.closest('[data-z]')){resetClock();draw()}else if(e.target.closest('[data-u]')){resetClock(true);draw()}};document.body.appendChild(m)}
function studyGet(){return{ms:studyMs()}}
function flushTime(){const ks=Object.keys(PEND);if(!ks.length)return;const P0=PEND,H0=PENDH;PEND={};PENDH={};flushAt=Date.now();
  try{CilingStore.atomic(()=>{const v=timeGet();for(const k of ks){const d=v.days[k]||(v.days[k]={m:{},base:0});for(const i in P0[k])d.m[i]=Math.min(60000,(d.m[i]||0)+P0[k][i]);if(H0[k]){d.h=d.h||{};for(const i in H0[k])d.h[i]=Math.min(60000,(d.h[i]||0)+H0[k][i])}}
    // keep the minutes of the last 3 study days; older days keep only their total
    const dk=Object.keys(v.days).sort((a,b)=>new Date(a)-new Date(b));while(dk.length>3){const k=dk.shift(),d=v.days[k];let t=d.base||0;for(const i in d.m)t+=d.m[i];v.tot[k]=Math.max(v.tot[k]||0,t);const th=sumOf(d.h);if(th){v.toth=v.toth||{};v.toth[k]=Math.max(v.toth[k]||0,th)}delete v.days[k]}
    A.LS.set('pte-study-time',v)})}catch(e){for(const k of ks){const p=PEND[k]||(PEND[k]={});for(const i in P0[k])p[i]=(p[i]||0)+P0[k][i]}for(const k in H0){const p=PENDH[k]||(PENDH[k]={});for(const i in H0[k])p[i]=(p[i]||0)+H0[k][i]}}}
// 研习阁 is open, or 随身听 is reading its sentences while no question of 闯关 is on screen
const inHall=()=>!!document.getElementById('studyHall')||!!(A.P&&A.P.on&&A.P.cur&&A.listenItem&&A.listenItem(A.P.cur)&&!document.querySelector('#qz.open'));
function studying(now){if(document.visibilityState!=='visible')return false;
  if(document.querySelector('.gm-combat,.gm-arena'))return true;
  if(A.sounding&&A.sounding())return true;
  const page=document.querySelector('#studyHall,.tp-card,.sheet.open,#qz.open,.qz-pick,.gm-modal,.lq');
  return now-lastAct<=(page?IDLE_STUDY:IDLE)}
let clockDay='';
function studyTick(){const now=Date.now(),dt=now-tickAt;tickAt=now;
  // a new study day: the clock on screen goes back to 0 even if nobody is studying
  {const k=dayOf(now).k;if(clockDay&&clockDay!==k)drawClock();clockDay=k}
  if(dt>0&&dt<=30000&&studying(now)){const mid=now-dt/2,D=dayOf(mid),i=Math.floor((mid-D.start)/60000),p=PEND[D.k]||(PEND[D.k]={});p[i]=(p[i]||0)+dt;if(inHall()){const h=PENDH[D.k]||(PENDH[D.k]={});h[i]=(h[i]||0)+dt}drawClock()}
  if(now-flushAt>=60000)flushTime()}
// the timer before 3.6.0 (this device only, calendar day): today's figure is carried over once
function migrateTime(){const old=A.LS.get('pte-study-auto',null);if(!old||!old.ms)return;const D=dayOf(Date.now()),c=new Date(),cal=c.getFullYear()+'-'+(c.getMonth()+1)+'-'+c.getDate();
  if(old.d!==cal&&old.d!==D.k)return;CilingStore.atomic(()=>{const v=timeGet(),d=v.days[D.k]||(v.days[D.k]={m:{},base:0});if(!d.base&&!Object.keys(d.m).length)d.base=old.ms;A.LS.set('pte-study-time',v);A.LS.set('pte-study-auto',null)})}
const fmtMin=ms=>{const m=Math.floor(ms/60000);return m<60?`${m} 分钟`:`${Math.floor(m/60)} 小时 ${m%60} 分`};
const fmtSh=ms=>{const m=Math.floor(ms/60000);return m<60?m+'分':Math.floor(m/60)+'时'+m%60+'分'};
// '' the day's total · w 单词 · h 研习阁 · ws, hs the same in short form
function drawClock(){document.querySelectorAll('[data-studyclock]').forEach(e=>{const k=e.dataset.studyclock,ms=k[0]==='w'?wordMs():k[0]==='h'?hallMs():studyMs();e.textContent=k[1]==='s'?fmtSh(ms):fmtMin(ms)})}
/* ---------- first-run guide ---------- */
const GUIDE=[
  ['⚔️','闯关 = 做题','每题看英文选中文（偶尔换成听音、拼字母、填空）。答对就攻击词魔，10 题过一关，开宝箱。<br><b>这是主要的学习方式，每天从这里开始。</b>'],
  ['🐾','答题养词灵','答对会给你的词灵加经验，每 8 题抓一只新词灵，每 4 题得 1 把钥匙。练哪个板块，就抓哪种属性。'],
  ['🗺️','用钥匙去远征','远征是 12 步的冒险：打小怪时每波先答一题，打首领时每回合答题拿灵力再选招式。打赢首领通关。'],
  ['🎧','随身听挂机','底部的随身听会把单词读给你听。听的时间会让词灵自动推进主线关卡。'],
];
function guide(i){
  i=i||0;const old=document.getElementById('hmGuide');if(old)old.remove();
  if(i>=GUIDE.length){A.LS.set('pte-home-guide',1);return}
  const g=GUIDE[i],d=document.createElement('div');d.id='hmGuide';d.className='hm-guide';
  d.innerHTML=`<div class="hm-gbox"><div class="hm-gi">${g[0]}</div><div class="hm-gt">${g[1]}</div><div class="hm-gd">${g[2]}</div>
    <div class="hm-gdots">${GUIDE.map((_,k)=>`<i class="${k===i?'on':''}"></i>`).join('')}</div>
    <div class="hm-grow"><button data-gskip>跳过</button><button class="pri" data-gnext>${i===GUIDE.length-1?'开始闯关':'下一步'}</button></div></div>`;
  document.body.appendChild(d);
  d.querySelector('[data-gnext]').onclick=()=>{if(i===GUIDE.length-1){guide(99);QUIZ.open()}else guide(i+1)};
  d.querySelector('[data-gskip]').onclick=()=>guide(99);
}
let moreOpen=false;
function render(){
  if(!$('home')||$('home').hidden)return;
  if(window.PLAN&&window.GAME&&GAME.ready)PLAN.tick(); // pays a goal reward that could not be paid earlier
  const G=window.GAME&&GAME.homeInfo?GAME.homeInfo():null,Q=window.QUIZ,day=Q&&Q.day?Q.day():{n:0,c:0},st=Q&&Q.stage?Q.stage():{n:1,h:0};
  const team=window.GAME&&GAME.teamInfo?GAME.teamInfo():[],due=Q&&Q.dueCount?Q.dueCount():0,wrong=Q&&Q.wrongCount?Q.wrongCount():0;
  const scene=G?G.scene:(window.CL_WORLD?CL_WORLD.sceneURL('fire',1):'none');
  const D=A.D,known=A.known,chest=(st.chests||[]).length,T=window.PLAN?PLAN.todayInfo():null;
  const step=(n,ic,t,d,state,key,hot)=>`<button class="hm-step${hot?' hot':''}" data-h="${key}"><span class="ic">${ic}</span><span class="tx"><b>${t}</b><small>${d}</small>${state?`<em>${state}</em>`:''}</span><span class="ar">›</span></button>`;
  let h=`<div class="hm-hero" style="background-image:${scene}">
    <div class="hm-top"><div class="hm-title">词灵<small>PTE 生词本</small></div><button class="hm-help" data-h="guide">？ 玩法</button></div>
    <div class="hm-greet">${greet()} · <button data-h="clock" class="hm-clk">今天学了 <b data-studyclock>${fmtMin(studyGet().ms)}</b> · <b data-tally>${TALLY.today().n}</b> 题 ›</button></div>
    <div class="hm-parade" data-h="team">${team.length?team.map((u,i)=>`<div style="--d:${i*0.25}s"><img src="${u.img}" alt=""><b>Lv${u.lv}</b></div>`).join(''):'<div class="egg">答对第一题，就会有词灵来到这里</div>'}</div>
  </div><div class="hm-wrap">
  <button class="hm-plan" data-h="team">调整阵容 · 换位 / 换队员<span>›</span></button>
  <button class="hm-plan" data-h="sync">本机存档 · ${G?'钥匙 '+G.keys+' · 已有 '+G.owned+' 只词灵':'读取中…'}<span>›</span></button>
  <button class="hm-big" data-h="quiz"><div class="t">${gi('crossed-swords')}${day.n?'继续闯关':'开始闯关'}</div>
    <div class="s">${`第 ${st.n} 关 · 再答对 ${10-st.h} 题打倒词魔`}${chest?` · 🎁×${chest}`:''}${due?` · 会穿插 ${due} 个复习词`:''}</div><span class="go">GO ›</span>
    ${T?`<div class="hm-bars"><div>🎯 今日完成 ${T.n}/${T.target}${T.reached?' ✓':''}${T.going?`<small style="opacity:.8;font-weight:600"> · ${T.going} 进行中</small>`:''}<div class="hm-bar"><i style="width:${Math.min(100,T.n/T.target*100)}%"></i></div></div><div>本关 ${st.h}/10<div class="hm-bar"><i style="width:${st.h*10}%"></i></div></div></div>`:''}
  </button>
  ${(()=>{const P=window.VOCAB&&VOCAB.ready&&VOCAB.progress?VOCAB.progress():null;if(!P||!P.n)return '';const ps=Math.round(P.seen/P.n*1000)/10,pk=Math.round(P.ok/P.n*1000)/10;
    return `<button class="hm-prog" data-h="books"><div class="hd">📈 词库进度<small>全部 ${P.n} 词 · 点开看每个模块</small></div>
      <div class="two"><div><b>${ps}<i>%</i></b><span>已接触</span><small>${P.seen} 词</small><div class="pb"><i style="width:${ps}%"></i></div></div>
      <div><b class="g">${pk}<i>%</i></b><span>熟（拼写词要拼对过）</span><small>${P.ok} 词</small><div class="pb g"><i style="width:${pk}%"></i></div></div></div>
      ${P.by?`<div class="lv3">${[[3,'拼写'],[2,'听读'],[1,'看懂']].filter(([l])=>P.by[l].n).map(([l,nm])=>`<span><b>${nm}</b> 熟 ${P.by[l].ok}/${P.by[l].n} · ${Math.round(P.by[l].ok/P.by[l].n*100)}%</span>`).join('')}</div>`:''}</button>`})()}
  ${window.TPL&&TPL.ready?(()=>{const c=TPL.counts();return `<button class="hm-plan" data-h="tpl">🗣 背模板：${c.due?`待复习 ${c.due} 句 · `:''}今天还可新学 ${c.newLeft} 句 · 已背到 ${c.done}/${c.total}<span>›</span></button>`})():''}
  ${T?`<button class="hm-plan" data-h="plan">📅 计划：每天 ${T.goal} 词 · 到期 ${T.due+T.learn} · 新词 ${T.nw}/${T.quota}${T.streak?` · 连续 ${T.streak} 天`:''}<span>›</span></button>`:''}
  ${(()=>{const S=window.StudyHall&&StudyHall.summary?StudyHall.summary():null,p=(a,b)=>Math.round(a/b*1000)/10,row=(n,g,l)=>g?`<div style="display:block">${n}　认得 <b>${g.kn+g.say+g.ok}</b> · 说得出 <b>${g.say+g.ok}</b> / ${g.n}${g.due?` · 该复习 ${g.due}`:''}</div>`:'';
    return `<button class="hm-plan" data-h="study"><div>研习阁 · 点开就刷 SST 和 WE${S?`<small style="display:block;font-weight:500;line-height:1.6">${row('SST',S.go.SST,S.learnt.SST)}${row('WE',S.go.WE,S.learnt.WE)}</small>`:''}</div><span>›</span></button>`})()}
  <button class="hm-plan" data-h="check">能力自测 · 单词听写与新语境填空<span>›</span></button>
  <button class="hm-plan" data-h="dict">📖 词典：查任何单词，看词根，一键加入模块<span>›</span></button>
  ${window.PTEApp&&PTEApp.vpInfo?`<button class="hm-plan" data-h="voice">🔊 离线语音包：${(()=>{try{const i=JSON.parse(PTEApp.vpInfo());return i.installed?'已安装 · 新词书自动配音':'下载后，新词书和词典都能离线朗读'}catch(e){return ''}})()}<span>›</span></button>`:''}
  <div class="hm-h">接下来可以做</div>
  ${step(2,'🗺️','远征',G&&G.exp?`进行中：${A.esc(G.exp.region)} 第 ${G.exp.row}/12 步`:'用钥匙出发，边答题边战斗，打首领',G?`钥匙 ${G.keys} 把${G.exp&&G.exp.pending?' · 有选择等你做':''}`:'','exp',G&&(G.keys>=1||G.exp))}
  ${step(3,'🐾','词灵世界',G?`第 ${G.chapter} 章 ${A.esc(G.region)} · 第 ${G.stage} 关`:'你的词灵、队伍和主线','升级、编队、看图鉴','world',G&&G.attention)}
  ${step(4,'📖','单词表',`所有模块的单词，可以遮中文/遮英文自测`,`${wrong?wrong+' 个错题 · ':''}随身听在底部`,'list')}
  <button class="hm-more" data-h="more">${moreOpen?'收起更多功能 ▴':'更多功能 ▾'}</button>
  ${moreOpen?`<div class="hm-secs">${SECS.filter(([t,k])=>!(window.VOCAB&&VOCAB.ready&&(VOCAB.modById(k)||{}).hidden)).map(([t,k,el,c,n])=>{const ws=(D&&D.L[k])||[],kn=ws.filter(w=>known[w]).length,nm=window.VOCAB&&VOCAB.ready?VOCAB.modName(k):(k==='DRAG'?'拖拽':k);return `<button class="hm-sec" data-tab="${t}" style="background:${c}"><b>${A.esc(nm)}</b><small>${ws.length} 词</small><div class="pg"><i style="width:${ws.length?kn/ws.length*100:0}%"></i></div></button>`}).join('')}</div>
  <div class="hm-g4" style="margin-top:8px">
    <button class="hm-t" data-h="wrong">${gi('heart-drop','color:#e0574a')}错题本<small>${wrong} 个</small></button>
    <button class="hm-t" data-h="ins">${gi('rune-stone','color:#6d7a86')}铭刻词<small>${G?G.ins+' 个':''}</small></button>
    <button class="hm-t" data-h="books">${gi('bookshelf','color:#2f8a5b')}词书·模块<small>新建 改名 增删</small></button>
    <button class="hm-t" data-h="dict">📖 词典<small>查词 加入模块</small></button>
    <button class="hm-t" data-tab="roots">${gi('spell-book','color:#9a5fd6')}词根<small>按词根记</small></button>
    <button class="hm-t" data-h="timer">${gi('hourglass','color:#a5753f')}番茄钟<small>计时提醒</small></button>
    <button class="hm-t" data-h="team">${gi('guards','color:#3a8fd8')}队伍<small>编队</small></button>
    <button class="hm-t" data-h="grow">${gi('upgrade','color:#2f9e47')}养成<small>天赋进化</small></button>
    <button class="hm-t" data-h="settings">${gi('cog-lock','color:#888')}设置<small>播放</small></button>
    <button class="hm-t" data-h="sync">存档备份与恢复<small>${(()=>{try{return JSON.parse(localStorage.getItem('ciling-sync')||'{}').token?'已开启':'手机平板同步'}catch(e){return ''}})()}</small></button>
  </div>`:''}
  <div class="hm-foot">词灵 · PTE 生词本 ${window.APP_VER||''} · 学习时长：App 在前台、最近有操作或正在播放读音时自动计算，手机和网页合计</div></div>`;
  $('home').innerHTML=h;
}
function show(){const el=$('home');el.hidden=false;render();el.scrollTop=0}
function toList(tab){
  $('home').hidden=true;if(tab)A.setTab(tab);
  try{history.pushState({sh:'list'},'')}catch(e){}
}
function onClick(e){
  const t=e.target.closest('[data-tab],[data-h]');if(!t)return;
  if(t.dataset.tab){toList(t.dataset.tab);return}
  const k=t.dataset.h,G=window.GAME;
  if(k==='study'){StudyHall.open();return}
  if(k==='clock'){clockSheet();return}
  if(k==='essay'){QUIZ.open('book:m-essay-38');return}
  if(k==='check'){PTECheck.open();return}
  if(k==='guide'){guide(0);return}
  if(k==='plan'){if(window.PLAN)PLAN.openSheet(render);return}
  if(k==='more'){moreOpen=!moreOpen;render();return}
  if(k==='list'){toList('ra');return}
  if(k==='quiz')QUIZ.open();
  else if(k==='wrong')QUIZ.open('WRONG');
  else if(k==='ins')QUIZ.open('INS');
  else if(k==='books')window.VOCAB&&VOCAB.openManager();
  else if(k==='dict')window.DICT&&DICT.open('');
  else if(k==='voice')PTE.openVoice&&PTE.openVoice();
  else if(k==='tpl')window.TPL&&TPL.open();
  else if(k==='timer')A.tOpen();
  else if(k==='settings')A.openSettings();
  else if(k==='sync'){if(window.SYNC)SYNC.open();return}
  else if(k==='play'){const b=$('pPlay');if(b)b.click();setTimeout(render,300)}
  else if(G&&G.open)G.open(k==='exp'?'exp':k==='team'?'team':k==='dex'?'dex':k==='grow'?'grow':k==='lab'?'lab':'world');
}
function init(){
  A=window.PTE;
  const st=document.createElement('style');st.textContent=CSS;document.head.appendChild(st);
  const d=document.createElement('div');d.id='home';document.body.appendChild(d);
  d.addEventListener('click',onClick);
  // header button on the word list
  const hb=document.createElement('button');hb.className='hb hm-btn';hb.id='hmOpen';hb.textContent='🏠';hb.setAttribute('aria-label','主页');
  const hbs=document.querySelector('header .hbs');if(hbs)hbs.insertBefore(hb,hbs.firstChild);
  hb.onclick=()=>{if(history.state&&history.state.sh==='list'){try{history.back();return}catch(e){}}show()};
  // both boards' progress on the 研习阁 button: the materials load once, then after each visit
  const hall=()=>{if($('home')&&!$('home').hidden)render()};if(window.StudyHall&&StudyHall.load)StudyHall.load().then(hall).catch(()=>{});window.addEventListener('study-close',hall);
  window.addEventListener('popstate',e=>{const s=e.state||{};if(!s.sh){if($('home').hidden)show();else render()}});
  for(const ev of ['pte-game-change','pte-answer','vocab-ready','vocab-mods','tpl-change'])window.addEventListener(ev,()=>setTimeout(render,50));
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')render()});
  // start on the home page unless the app was opened on a specific list (#tab)
  if(history.state&&history.state.sh==='list'){d.hidden=true}else show();
  for(const ev of ['pointerdown','keydown','scroll','touchstart','input','wheel'])document.addEventListener(ev,()=>{lastAct=Date.now()},{passive:true,capture:true});
  try{migrateTime()}catch(e){}
  setInterval(studyTick,5000);document.addEventListener('visibilitychange',()=>{studyTick();if(document.visibilityState!=='visible')flushTime();tickAt=Date.now()});
  window.addEventListener('pagehide',()=>{studyTick();flushTime()});
  if(!A.LS.get('pte-home-guide',0))setTimeout(()=>guide(0),600);
}
window.HOME={clockSheet,show,render,studyMs,wordMs,hallMs,allTime,fmtMin,fmtSh,tick:()=>{studyTick()},guide};
if(window.__pteReady)init();else window.addEventListener('pte-ready',init,{once:true});
})();
