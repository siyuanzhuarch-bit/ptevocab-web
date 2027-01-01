/* 学习计划（2.7）：每日目标 + FSRS 记忆模型
   - 每个词有记忆稳定性 S（天）和难度 D（1–10）。复习时按“现在还记得的概率”R 更新，下次复习定在 R 降到目标记忆率（默认 90%）的那天。
     公式和默认参数取自 FSRS-5（开源间隔重复算法，Anki 内置），学习/重学阶段走 5 分钟、30 分钟两步。
   - 每日目标 = 今天完成的不同单词数（3.6.0）：新词走完 5 分钟、30 分钟两步巩固，到期词答对，答错的重学通过，才算完成；
     只答过一次、还在巩固中的词算“进行中”。闯关、远征、宝箱、复习都算。到期复习优先；新词配额 = 目标减去今天到期数，
     最多占目标的 40%，到期负荷占满目标时暂停自动新增，复习少时新词也不会多到压垮以后的复习。
   - 达成目标：提示 + 每天一次的奖励；连续达成记为连续天数。
   - 旧的记忆盒记录第一次读到时换算成 S/D，盒号 b 继续由间隔推算，供“已学会”等旧逻辑使用。 */
(function(){
'use strict';
const MIN=60000,HOUR=60*MIN,DAY=24*HOUR;
const NOW=()=>window.PLAN&&window.PLAN._clock?window.PLAN._clock():Date.now(); // tests can freeze the clock
const A=()=>window.PTE;
/* ---------- FSRS-5 ---------- */
const W=[0.40255,1.18385,3.173,15.69105,7.1949,0.5345,1.4604,0.0046,1.54575,0.1192,1.01925,1.9395,0.11,0.29605,2.2698,0.2315,2.9898,0.51655,0.6621];
const DECAY=-0.5,FACTOR=19/81,STEPS=[5*MIN,30*MIN],RESTEPS=[10*MIN],MAX_IVL=180; // exam prep: no gap longer than about half a year
const clampD=d=>Math.min(10,Math.max(1,d));
const S0=g=>Math.max(0.1,W[g-1]);
const D0=g=>clampD(W[4]-Math.exp(W[5]*(g-1))+1);
const nextD=(d,g)=>{const dd=d+(-W[6]*(g-3))*(10-d)/9;return clampD(W[7]*D0(4)+(1-W[7])*dd)};
const ret=(tDays,s)=>Math.pow(1+FACTOR*tDays/s,DECAY);
const sRecall=(d,s,r,g)=>s*(1+Math.exp(W[8])*(11-d)*Math.pow(s,-W[9])*(Math.exp((1-r)*W[10])-1)*(g===2?W[15]:1)*(g===4?W[16]:1));
const sForget=(d,s,r)=>Math.min(s,W[11]*Math.pow(d,-W[12])*(Math.pow(s+1,W[13])-1)*Math.exp((1-r)*W[14]));
const sShort=(s,g)=>s*Math.exp(W[17]*(g-3+W[18]));
function ivlDays(s,r){let d=s/FACTOR*(Math.pow(r,1/DECAY)-1);
  if(d>2.5)d*=0.95+Math.random()*0.1; // ±5% spread so one day's words do not all come back on the same day
  return Math.min(MAX_IVL,Math.max(1,Math.round(d)))}
// box number kept for older code paths: 0–2 learning, 3 short, 4+ learned (about a day or more)
// review cards use the interval actually scheduled (due − last), not S, so the box follows the chosen retention
function boxOf(c){if(c.st==='new')return 0;if(c.st==='learn')return c.step?2:1;if(c.st==='relearn')return 0;const s=Math.max(0,((c.due||0)-(c.last||0))/DAY);return s<1?3:s<2.5?4:s<5?5:s<12?6:s<25?7:8}

// an old box record → FSRS card (first read after the update)
const OLD_GAP=[0,0.0035,0.02,0.5,1,3,7,16,35];
function migrate(r){if(!r||r.s)return r;const b=r.b||0,c=r.c||0,x=r.x||0,n=c+x;
  r.d=clampD(5+3*(n?x/n:0)-1.5*(n?c/n:0));r.reps=n;r.lapses=x;r.last=r.t||0;
  if(b===0){r.st=n?'relearn':'new';r.step=0;r.s=n?0.3:0}else if(b<3){r.st='learn';r.step=b-1;r.s=OLD_GAP[b]+0.2}else{r.st='review';r.s=Math.max(0.5,OLD_GAP[b])}
  return r}

/* review one word. g: 1 忘了/答错, 2 吃力（用了提示、很慢）, 3 记得, 4 很轻松. Returns {card,isNew,formal}
   2.7.2: only a formal review opportunity moves S/D — a new word, a learning step that is due, or a review due today.
   A correct answer before that (early practice, the expedition meeting the word again, a spot check, a retry) is kept as
   evidence (pr/prLast) but leaves S, D and the due date alone, so repeated answers cannot inflate the interval.
   A wrong answer is always taken seriously: a review card lapses into relearning, a learning card restarts its steps. */
// 3.6.0 opts.easy: a right answer that took little thinking (the word was read out before 中译英 / 填空, or a 连线 with
// misses on the other pairs) counts as 吃力 (g 2) for stability and difficulty, but still moves through the steps.
function grade(r,g,now,opts){const easy=!!(opts&&opts.easy)&&g>=3,gs=easy?2:g; // gs: the grade the formulas use
  const c=r?migrate(Object.assign({},r)):{st:'new',c:0,x:0,t:0,due:0,b:0,reps:0,lapses:0};const isNew=c.st==='new'||!c.reps;
  const tgt=(opts&&opts.ret)||cfg().ret,due=c.due||0;
  const formal=c.st==='new'||((c.st==='learn'||c.st==='relearn')?due<=now:due<dayEnd(now));
  if(g>1)c.c=(c.c||0)+1;else c.x=(c.x||0)+1;
  if(!formal&&g>1){c.pr=(c.pr||0)+1;c.prLast=now;c.t=now;return {card:c,isNew:false,formal:false}}
  if(c.st==='new'){c.s=S0(gs);c.d=D0(gs);c.reps=1;
    if(g===4&&!easy){c.st='review';c.due=now+ivlDays(c.s,tgt)*DAY}else{c.st='learn';c.step=g===3&&!easy?1:0;c.due=now+(g===3&&!easy?STEPS[1]:STEPS[0])}}
  else if(c.st==='learn'||c.st==='relearn'){const steps=c.st==='learn'?STEPS:RESTEPS,t=Math.max(0,(now-(c.last||now))/DAY);
    // a step answered a day or more late is a real long-term recall: use the long-term formulas
    if(t>=1&&c.s){const r0=ret(t,c.s);c.s=g===1?sForget(c.d||D0(3),c.s,r0):sRecall(c.d||D0(3),c.s,r0,gs)}else c.s=sShort(c.s||S0(3),gs);
    c.d=nextD(c.d||D0(3),gs);c.reps++;
    if(g===1){c.step=0;c.due=now+steps[0]}else if(g===2){c.due=now+steps[Math.min(c.step||0,steps.length-1)]}
    else{const nx=(c.step||0)+(g===4?steps.length:1);if(nx>=steps.length){c.st='review';c.step=0;c.due=now+ivlDays(c.s,tgt)*DAY}else{c.step=nx;c.due=now+steps[nx]}}}
  else{const t=Math.max(0,(now-(c.last||now))/DAY),r0=ret(t,c.s);c.reps++;
    if(g===1){c.lapses=(c.lapses||0)+1;c.s=t<1?sShort(c.s,1):sForget(c.d,c.s,r0);c.d=nextD(c.d,1);c.st='relearn';c.step=0;c.due=now+RESTEPS[0]}
    else{c.s=t<1?sShort(c.s,gs):sRecall(c.d,c.s,r0,gs);c.d=nextD(c.d,gs);c.due=now+ivlDays(c.s,tgt)*DAY}}
  c.last=now;c.t=now;c.b=boxOf(c);
  return {card:c,isNew,formal:true};
}
// probability of still knowing the word now (for ordering due reviews: lowest first)
function recall(r,now){if(!r)return 0;const c=r.s?r:migrate(Object.assign({},r));if(c.st!=='review'||!c.s)return 0;return ret(Math.max(0,(now-(c.last||now))/DAY),c.s)}

/* ---------- daily plan ---------- */
const GOALS=[50,80,100,150,200];
const dayKey=t=>{const d=new Date((t||NOW())-4*HOUR);return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate()}; // a study day ends at 4 am
const dayEnd=t=>{const d=new Date((t||NOW())-4*HOUR);d.setHours(28,0,0,0);return d.getTime()};
function state(){const v=A().LS.get('pte-plan',null)||{};v.cfg=Object.assign({goal:80,ret:0.9},v.cfg||{});v.log=v.log||{};v.streak=v.streak||{n:0,last:''};v.owed=v.owed||{};v.paid=v.paid||{};
  const k=dayKey();if(!v.day||v.day.d!==k){v.day={d:k,w:{},nw:{},ok:{},extra:0,reached:0,due0:null}}
  // a day started before 3.6.0 has no completion list yet: words of today whose card is now in long-term review count
  if(!v.day.ok){v.day.ok={};const rec=recs();for(const w in v.day.w){const r=rec[w];if(r&&r.st==='review')v.day.ok[w]=1}}
  return v}
const done=v=>Object.keys(v.day.ok).length; // words completed today: the count the goal is measured by
const cfg=()=>state().cfg;
const recs=()=>A().LS.get('pte-quiz-rec',{});
function save(v){A().LS.set('pte-plan',v)}
// snapshot at the start of the study day (first use that day): words due today and words already seen.
// It is kept when the goal changes, so the quota does not drift during the day.
// words of the retired 38-essay book (3.3.1) are not reviewed any more, so they do not take today's review room
// 3.7.0: nor words removed from every module (VOCAB.inStudy)
// 3.9.3: a word the quiz will actually ask — not retired, still in a module, not marked 熟 — is all that counts as due
// (现在到期 used to count words the quiz skips, so it showed 2 due while the quiz said everything was done)
function liveFn(){const RT=new Set(A().LS.get('pte-retired',[])),V=window.VOCAB&&VOCAB.ready&&VOCAB.inStudy?VOCAB:null,K=A().known||{};return w=>!RT.has(w)&&(!V||V.inStudy(w))&&!K[w]}
function dueToday(rec){const end=dayEnd(),live=liveFn();let n=0;for(const w in rec){const r=rec[w];if(r&&(r.st?r.st!=='new':true)&&(r.due||0)<end&&live(w))n++}return n}
function snap(v){if(v.day.due0==null||v.day.seen0==null){const rec=recs();if(v.day.due0==null)v.day.due0=dueToday(rec);if(v.day.seen0==null)v.day.seen0=Object.keys(rec).filter(w=>rec[w]&&rec[w].st!=='new'&&!v.day.nw[w]).length;save(v)}return v}
function quota(v){v=snap(v||state());
  const g=v.cfg.goal,hi=Math.round(g*0.4);
  return Math.max(0,Math.min(hi,g-Math.min(g,v.day.due0)))+(v.day.extra||0)}
function newLeft(){const v=state();return Math.max(0,quota(v)-Object.keys(v.day.nw).length)}
// 3.5.5: words still missing to reach today's goal once the new-word quota and today's reviews are done, and whether a
// word already counts for today. The quiz fills that gap with seen words due soonest (see VOCAB.schedule).
// (words already started count here too: they finish through their steps, so the gap is filled with others)
// 3.9.3: measured against words completed, not words started: words still in their steps need up to 30 minutes, and
// waiting for them used to end the quiz short of the goal (281 done + 24 in steps ≥ 300, so nothing was offered).
// The filler words complete at once; the ones in steps still come back and count, so the day may end a little over.
function fillLeft(){const v=state();return Math.max(0,target(v)-done(v))}
function completedToday(w){return !!state().day.ok[w]}
function countedToday(w){return !!state().day.w[w]}
// what can actually be done today: every seen word can be practised plus today's new-word quota. A brand-new profile
// with goal 80 can reach 32 (the quota); the goal for today is the smaller of the two, shown in the plan.
function target(v){v=snap(v||state());return Math.max(1,Math.min(v.cfg.goal,(v.day.seen0||0)+quota(v)))}
const streakNow=v=>(v.streak.last===v.day.d||v.streak.last===dayKey(NOW()-DAY))?v.streak.n:0;
function todayInfo(){const v=state(),rec=recs(),now=NOW(),live=liveFn();let due=0,learn=0;
  for(const w in rec){const r=rec[w];if(!r||(r.st&&r.st==='new')||!live(w))continue;if((r.due||0)<=now)(r.st==='learn'||r.st==='relearn'?learn++:due++)}
  const n=done(v),started=Object.keys(v.day.w).length,nw=Object.keys(v.day.nw).length,q=Math.max(nw,quota(v)),tg=target(v);
  return {goal:v.cfg.goal,target:tg,ret:v.cfg.ret,n,started,going:Math.max(0,started-n),nw,quota:q,due,learn,reached:!!v.day.reached,streak:streakNow(v),doneAll:n>=tg,
    rewardPending:!!v.owed[v.day.d],receipt:v.paid[v.day.d]||null,owedDays:Object.keys(v.owed)}}
function forecast(days){const rec=recs(),out=[],end=dayEnd(),live=liveFn();for(let i=0;i<days;i++)out.push(0);
  for(const w in rec){const r=rec[w];if(!r||!r.due||(r.st&&r.st==='new')||!live(w))continue;const i=Math.max(0,Math.floor((r.due-end)/DAY)+1);if(i<days)out[i]++}return out}
// check today's goal against the current count and goal; pay the reward once. If the game is not ready or the reward
// fails, the day keeps `pending` and the next check (next word studied, plan opened, app start) pays it.
// 2.7.3: reaching the goal writes an owed reward for that study day with the goal frozen at that moment
// (v.owed[day]). Every check pays all owed days, whatever today is, so a reward owed yesterday is paid after 04:00;
// GAME.dailyGoal is idempotent per day, and the paid receipt is kept in v.paid[day].
function settle(v,dirty){const n=done(v),before=dirty?'':JSON.stringify([v.day,v.streak,v.owed,v.paid]);let hit=false;
  if(v.day.pending&&v.day.reached&&!v.owed[v.day.d]&&!v.paid[v.day.d])v.owed[v.day.d]={goal:v.cfg.goal,n,at:NOW()};delete v.day.pending; // 2.7.2 days
  if(!v.day.reached&&n>=target(v)){v.day.reached=1;hit=true;const y=dayKey(NOW()-DAY);
    v.streak={n:v.streak.last===y?v.streak.n+1:(v.streak.last===v.day.d?v.streak.n:1),last:v.day.d};
    if(!v.paid[v.day.d])v.owed[v.day.d]={goal:v.cfg.goal,n,at:NOW()}}
  let msg='';
  for(const d of Object.keys(v.owed)){const o=v.owed[d];
    try{if(!(window.GAME&&GAME.dailyGoal&&GAME.ready))throw Error('game not ready');
      const m=GAME.dailyGoal(d,o.goal)||'（这天的奖励之前已发放）';v.paid[d]={goal:o.goal,n:o.n,msg:m,at:NOW()};delete v.owed[d];if(d===v.day.d)msg=m}catch(e){break}}
  const pk=Object.keys(v.paid);if(pk.length>14)delete v.paid[pk[0]];
  if(dirty||JSON.stringify([v.day,v.streak,v.owed,v.paid])!==before)save(v);
  if(hit){const st=v.streak.n,goal=target(v);CilingStore.after(()=>celebrate(goal,st,msg))}}
// record that a word was studied today (any place in the app)
// 3.6.0: complete = the answer was right and the card is now in long-term review (a new word through its steps, a due
// word answered right, a relearnt word through its step, or a seen word answered right early). A word completed
// today stays completed even if it is missed later the same day.
function study(w,isNew,complete){const v=state();let dirty=false;
  if(!(v.day.w[w]&&!(isNew&&!v.day.nw[w]))){v.day.w[w]=1;if(isNew)v.day.nw[w]=1;dirty=true}
  if(complete&&!v.day.ok[w]){v.day.ok[w]=1;dirty=true}
  if(dirty){v.log[v.day.d]=done(v);const ks=Object.keys(v.log);if(ks.length>90)delete v.log[ks[0]]}
  settle(v,dirty)}
// 3.13.0: marking a word 熟 is one word done today; taking the mark off again the same day takes it back. kn[w]: 1 the mark
// completed it, 2 it was not studied today before either
function markKnown(w,on){const v=state(),kn=v.day.kn||(v.day.kn={});let dirty=false;
  if(on&&!v.day.ok[w]){kn[w]=v.day.w[w]?1:2;v.day.ok[w]=1;v.day.w[w]=1;dirty=true}
  else if(!on&&kn[w]){delete v.day.ok[w];if(kn[w]===2)delete v.day.w[w];delete kn[w];dirty=true}
  if(dirty)v.log[v.day.d]=done(v);settle(v,dirty)}
function tick(){try{CilingStore.atomic(()=>settle(state()))}catch(e){}}
// one review from anywhere: updates the card in the shared record and counts the word for today
// 3.7.0: the retention a word is scheduled for follows its requirement level (VOCAB.levelOf): 拼写 +5 points over the
// plan's setting (95 % by default, so it comes back sooner), 听读 the setting, 看懂 −5 points (85 %, longer gaps)
function retFor(w){const b=cfg().ret,V=window.VOCAB&&VOCAB.ready&&VOCAB.levelOf?VOCAB:null;if(!V)return b;const l=V.levelOf(w);return l===3?Math.min(0.97,b+0.05):l===1?Math.max(0.75,b-0.05):b}
function review(rec,w,g,now,opts){opts=Object.assign({ret:retFor(w)},opts||{});const res=grade(rec[w],g,now||NOW(),opts);rec[w]=res.card;study(w,res.isNew,g>1&&res.card.st==='review');return res}
// review from the game side (expedition questions, drills, chests). Must run inside the caller's transaction so the
// question's first answer, the dimension record and this review commit together; errors propagate to the caller.
function reviewWord(w,g,opts){return CilingStore.atomic(()=>{const rec=recs();const res=review(rec,w,g,undefined,opts);A().LS.set('pte-quiz-rec',rec);
  CilingStore.after(()=>window.dispatchEvent(new Event('pte-rec-change')));return res})}

/* ---------- UI ---------- */
const esc=s=>A().esc(s);
function celebrate(goal,streak,msg){if(!document.body)return;const m=document.createElement('div');m.className='pl-cele';
  m.innerHTML=`<div class="pl-cb"><div class="pl-big">🎯</div><b>今日目标 ${goal} 词达成！</b><p>${streak>1?`已连续 ${streak} 天达成。`:''}${msg?esc(msg):''}</p><p class="pl-sub">接下来学的词照样记录和安排复习。也可以休息一下，明天到期的词会自动排好。</p><div class="pl-row"><button class="ib" data-x>休息一下</button><button class="ib pri" data-x>继续学</button></div></div>`;
  m.onclick=e=>{if(e.target===m||e.target.closest('[data-x]'))m.remove()};document.body.appendChild(m);try{if(navigator.vibrate)navigator.vibrate(60)}catch(e){}}
function chip(extra){const t=todayInfo(),pct=Math.min(100,Math.round(t.n/t.target*100));
  return `<button class="pl-chip${t.reached?' pl-done':''}" data-plan><span class="pl-bar"><i style="width:${pct}%"></i></span><span class="pl-n">🎯 ${t.n}/${t.target}${t.reached?' ✓':''}</span>${extra||''}</button>`}
function openSheet(onChange){tick();const v=state(),t=todayInfo(),fc=forecast(7),mx=Math.max(1,...fc);
  const m=document.createElement('div');m.className='qz-pick';m.style.zIndex=9000;
  const goalBtns=GOALS.map(g=>`<button class="pl-opt${g===v.cfg.goal?' on':''}" data-goal="${g}">${g}</button>`).join('')+`<button class="pl-opt${GOALS.includes(v.cfg.goal)?'':' on'}" data-goal="custom">${GOALS.includes(v.cfg.goal)?'自定义':v.cfg.goal}</button>`;
  const rets=[[0.85,'轻松','复习少，忘得多一点'],[0.9,'推荐','记忆和复习量的平衡点'],[0.95,'牢固','考前冲刺，复习量明显变多']];
  m.innerHTML=`<div class="qz-pk pl-sheet"><div class="qz-pkh">🎯 学习计划<button data-x>✕</button></div>
    <div class="pl-today"><div><b>${t.n}/${t.target}</b><small>今天完成${t.going?` · ${t.going} 进行中`:''}</small></div><div><b>${t.due+t.learn}</b><small>现在到期</small></div><div><b>${t.nw}/${t.quota}</b><small>今日新词</small></div><div><b>${t.streak}</b><small>连续达成</small></div></div>
    ${t.target<t.goal?`<p class="pl-sub" style="margin-top:8px">今天最多能完成 ${t.target} 个不同的词（已学过的词 + 今天的新词配额 ${t.quota}），所以今天按 ${t.target} 算达成。学过的词多了，就能达到 ${t.goal}。</p>`:''}
    ${t.reached?`<p class="pl-sub" style="margin-top:8px">✅ 今天已达成${t.receipt?`：${esc(t.receipt.msg||'')}`:t.rewardPending?'，奖励待发放（下次学习或打开计划时自动补发）':''}</p>`:''}
    ${window.HOME&&HOME.clockSheet?'<p class="pl-sub" style="margin-top:8px"><button class="ib" data-clock>⏱ 今天的时间和题数 ›</button></p>':''}
    <h4>每天学多少个词</h4><div class="pl-opts">${goalBtns}</div>
    <h4>目标记忆率</h4><div class="pl-rets">${rets.map(([r,n,d])=>`<button class="pl-ret${Math.abs(r-v.cfg.ret)<1e-6?' on':''}" data-ret="${r}"><b>${Math.round(r*100)}% ${n}</b><small>${d}</small></button>`).join('')}</div>
    <h4>拼字母的题出多少</h4><div class="pl-rets">${[['less','少一点','最多每 10 题 1 道'],['mid','适中','最多每 5 题 1 道'],['more','多一点','最多每 3 题 1 道']].map(([k,n,d])=>`<button class="pl-ret${(v.cfg.spell||'mid')===k?' on':''}" data-spell="${k}"><b>${n}</b><small>${d}</small></button>`).join('')}</div>
    <p class="pl-sub" style="margin-top:6px">拼写词要拼对两次才算熟。出得少，做题更轻松，这些词变熟会慢一些。今日目标不受影响：答对任何题型都算完成，标熟也算完成一个。</p>
    <h4>未来 7 天要复习的词</h4><div class="pl-fc">${fc.map((n,i)=>`<div><span style="height:${Math.round(n/mx*48)+2}px"></span><b>${n}</b><small>${i===0?'今天':i===1?'明天':'+'+i}</small></div>`).join('')}</div>
    <p class="pl-sub">按模块要求分三档：拼写词按 ${Math.round(Math.min(0.97,v.cfg.ret+0.05)*100)}% 安排复习、优先出、要拼对才算熟；听读词按 ${Math.round(v.cfg.ret*100)}%；看懂词按 ${Math.round(Math.max(0.75,v.cfg.ret-0.05)*100)}%、排在最后。要求在 单词表 › 模块 里改。</p>
    <p class="pl-sub">怎么安排：到期的词会自动穿插在闯关（任何范围）和远征里，不用专门去复习；最快忘掉的排在最前，再学新词。提前复习和远征里再遇到的词只算练习，不会把下次复习推远；答错会马上重新安排。新词配额 = 目标 − 今天到期数，最低为 0，最高为目标的 40%。到期数占满目标时暂停自动新增，仍可手动加 10 个。每个词的下次复习时间按 FSRS 记忆模型计算：在你记住它的概率降到目标记忆率时再出现。答错或需要提示时会更早回来。选择题的速度不决定记忆等级。</p></div>`;
  document.body.appendChild(m);
  m.onclick=e=>{if(e.target===m||e.target.closest('[data-x]')){m.remove();return}
    const gb=e.target.closest('[data-goal]');if(gb){let g=gb.dataset.goal;
      if(g==='custom'){const box=m.querySelector('.pl-opts');if(box.querySelector('input'))return;box.insertAdjacentHTML('beforeend',`<span class="pl-cus"><input type="number" min="10" max="500" step="10" value="${v.cfg.goal}" inputmode="numeric"><button class="ib pri" data-cus>确定</button></span>`);box.querySelector('input').focus();return}
      setGoal(+g);m.remove();openSheet(onChange);onChange&&onChange();return}
    if(e.target.closest('[data-cus]')){const n=Math.round(+m.querySelector('.pl-cus input').value);if(!(n>=10&&n<=500)){A().toast('请输入 10–500 之间的数');return}setGoal(n);m.remove();openSheet(onChange);onChange&&onChange();return}
    if(e.target.closest('[data-clock]')){m.remove();HOME.clockSheet();return}
    const sb=e.target.closest('[data-spell]');if(sb){const v2=state();v2.cfg.spell=sb.dataset.spell;save(v2);m.remove();openSheet(onChange);return}
    const rb=e.target.closest('[data-ret]');if(rb){const v2=state();v2.cfg.ret=+rb.dataset.ret;save(v2);m.remove();openSheet(onChange);onChange&&onChange()}}}
// changing the goal keeps today's snapshot and today's achievement; a lower goal that is already met is reached now
function setGoal(g){CilingStore.atomic(()=>{const v=state();v.cfg.goal=g;settle(v,true)})}
function addExtra(n){const v=state();v.day.extra=(v.day.extra||0)+n;save(v)}

const css=document.createElement('style');css.textContent=`
.pl-chip{white-space:nowrap;display:inline-flex;align-items:center;border:0;border-radius:12px;background:var(--card,#fff);padding:4px 8px 4px 6px;font:800 12.5px Inter,'Noto Sans SC',sans-serif;color:var(--ink);vertical-align:middle}
.pl-n,.pl-clk{display:inline-block;line-height:18px;height:18px}.pl-clk{margin-left:7px;padding-left:7px;border-left:1.5px solid var(--line)}
.pl-chip.pl-done{background:#e3f6e8;color:#1f7a3a}
.pl-bar{display:inline-block;width:34px;height:6px;border-radius:3px;background:rgba(0,0,0,.1);margin-right:6px;overflow:hidden}.pl-bar i{display:block;height:100%;background:#2fae5a;border-radius:3px}
.pl-sheet h4{margin:12px 0 6px;font:800 14px 'Noto Sans SC',sans-serif}
.pl-today{display:grid;grid-template-columns:repeat(4,1fr);grid-gap:6px}.pl-today div{background:var(--bg,#f6f1ea);border-radius:12px;padding:6px;text-align:center}.pl-today b{display:block;font:800 18px Inter,sans-serif}.pl-today small{font-size:10.5px;color:var(--sub)}
.pl-opts{display:flex;flex-wrap:wrap}.pl-opt{border:1.5px solid var(--line);background:var(--card,#fff);border-radius:12px;padding:6px 12px;margin:0 6px 6px 0;font:800 14px Inter,sans-serif;color:var(--ink)}.pl-opt.on{border-color:var(--blue);background:var(--blue);color:#fff}
.pl-cus{display:inline-flex;align-items:center;margin-bottom:6px}.pl-cus input{width:80px;padding:6px;border-radius:10px;border:1.5px solid var(--line);font:700 14px Inter,sans-serif;margin-right:6px}
.pl-rets{display:grid;grid-template-columns:repeat(3,1fr);grid-gap:6px}.pl-ret{border:1.5px solid var(--line);background:var(--card,#fff);border-radius:12px;padding:6px;text-align:left}.pl-ret.on{border-color:var(--blue);box-shadow:0 0 0 1px var(--blue) inset}.pl-ret b{display:block;font:800 13px 'Noto Sans SC',sans-serif;color:var(--ink)}.pl-ret small{font-size:10.5px;color:var(--sub)}
.pl-fc{display:flex;align-items:flex-end;height:84px}.pl-fc div{flex:1;text-align:center}.pl-fc span{display:block;margin:0 auto 2px;width:60%;background:var(--blue);border-radius:4px 4px 0 0;opacity:.8}.pl-fc b{display:block;font:700 11px Inter,sans-serif}.pl-fc small{font-size:10px;color:var(--sub)}
.pl-sub{font-size:12px;color:var(--sub);line-height:1.6;margin:10px 0 0}
.pl-cele{position:fixed;left:0;top:0;right:0;bottom:0;z-index:99990;background:rgba(10,8,20,.45);display:flex;align-items:center;justify-content:center;padding:20px}
.pl-cb{background:var(--card,#fff);border-radius:18px;padding:18px;text-align:center;max-width:340px;width:100%;animation:plPop .35s ease}.pl-cb b{font:800 18px 'Noto Sans SC',sans-serif}.pl-cb p{margin:8px 0 0;font-size:14px;color:var(--ink)}.pl-big{font-size:48px}
.pl-row{display:flex;justify-content:center;margin-top:12px}.pl-row .ib{margin:0 5px}
@keyframes plPop{0%{transform:scale(.8);opacity:0}100%{transform:none;opacity:1}}`;
document.head.appendChild(css);

window.PLAN={markKnown,grade,review,retFor,reviewWord,recall,migrate,study,tick,target,todayInfo,forecast,newLeft,fillLeft,countedToday,completedToday,quota,openSheet,chip,setGoal,addExtra,dayKey,cfg,GOALS,
  _fsrs:{W,ret,ivlDays,S0,D0,sRecall,sForget}};
})();
