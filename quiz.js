/* 测验模式（百词斩式）
   - 一题：英文 + 读音，4 个中文选项都来自词本
   - 选错：选项变红、正确项变绿；选对：正确项变淡绿。两种情况都展开释义，不自动跳题
   - 左滑下一题、右滑上一题（屏幕边缘留给系统返回手势），右上角“熟”
   - 出题：间隔重复（盒子 0–5）+ 答错 4 题后再出一次
   - 每道题只结算一次：答题后派发 pte-answer 事件（detail.id 唯一），游戏据此发奖励 */
(function(){
'use strict';
const $=id=>document.getElementById(id);
// review timing lives in plan.js (FSRS, PLAN.grade); a record's box b (0–8) is the interval band it gives, box 4 (≥1 day)
// counts as learned
const SEC_NAME={RA:'RA',FIB:'FIB',WFD:'WFD',SST:'SST',DRAG:'拖拽',ALL:'大杂烩',WRONG:'错题本',INS:'铭刻词',DUE:'到期复习'};
// 3.0: section and module names follow 词书·模块 (renamed sections keep their PTE task underneath)
const V_=()=>window.VOCAB&&VOCAB.ready?VOCAB:null;
const scopeName=sc=>{const V=V_();if(sc&&sc.startsWith('book:'))return V?V.modName(sc.slice(5)):'词书';if(V&&V.SECS.includes(sc))return V.modName(sc);return SEC_NAME[sc]||sc};
// question mix: the module being practised decides the tilt (WFD → more spelling, SST → more listening …); in mixed
// scopes each word uses its own section. A built-in section keeps its task; the user's modules use their chosen focus.
const focusFor=(sc,w)=>{const V=V_();if(V&&V.SECS.includes(sc))return sc;if(sc&&sc.startsWith('book:')&&V){const f=V.focusOf(sc.slice(5));if(f)return f}
  if(V&&!A.D.W[w]){const f=V.focusOfWord(w);if(f)return f}return secOf(w)};
// the tag above a question: the built-in section, or the module a dictionary / material word came from
const tagName=w=>{if(A.D.W[w])return SEC_NAME[secOf(w)];const V=V_(),id=V&&V.inMods(w)[0];return id?V.modName(id):'词典'};
const tagOf=w=>{if(A.D.W[w]){const s=secOf(w);return `<span class="t t-${s} qz-sec">${SEC_NAME[s]}</span>`}
  const V=V_(),id=V&&V.inMods(w)[0];return `<span class="t qz-sec" style="background:#e3f3e8;color:#2f6f4a">${A.esc(id?V.modName(id):'词典')}</span>`};
const MODES={see:'看词选义',listen:'听音选义',mix:'多题型'};

let A=null; // PTE api
const S={ // persistent settings + spaced-repetition records
  cfg:{scope:null,mode:'see',autoSay:true},
  rec:{},           // word -> {b:box,due,c,x,t}
  day:{d:'',n:0,c:0}
};
let hist=[],pos=-1,retry=[]; // this session's questions, current index, words to re-ask {w,left}

function load(){const L=A.LS;Object.assign(S.cfg,L.get('pte-quiz-cfg',{}));if(!S.cfg.v22){S.cfg.v22=1;if(S.cfg.mode==='see')S.cfg.mode='mix'}S.rec=L.get('pte-quiz-rec',{});S.day=L.get('pte-quiz-day',S.day)}
function save(){const L=A.LS;L.set('pte-quiz-cfg',S.cfg);L.set('pte-quiz-rec',S.rec);L.set('pte-quiz-day',S.day)}
const today=()=>{const d=new Date();return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate()};

/* ---------- word data ---------- */
const W=w=>A.D.W[w]||(window.VOCAB&&VOCAB.entry(w))||['',' ','','','','','','','','',[],[]];
const SECS=['RA','FIB','WFD','SST','DRAG'];
const hash=w=>{let h=0;for(const c of w)h=(h*31+c.charCodeAt(0))|0;return Math.abs(h)};
// imported words get a stable section (and so a creature element) from their spelling
const secOf=w=>{if(!A.D.W[w])return SECS[hash(w)%5];const s=(W(w)[11]||[])[0];return s||'RA'};
const POS_RE=/\b(n|v|vt|vi|adj|adv|prep|conj|pron|phr|abbr|num|int|aux)\.\s*/g;
const cnClean=w=>(W(w)[2]||'').replace(POS_RE,'').replace(/(^|[\s；;])[\/／&]+\s*/g,'$1').replace(/\s+/g,' ').trim();
const posOf=w=>{const m=(W(w)[2]||'').match(/\b(n|v|vt|vi|adj|adv|prep|conj|phr)\./);return m?m[1].replace(/^v[ti]$/,'v'):''};
const cnKeys=w=>new Set(cnClean(w).split(/[；;，,、\/（）()\s]+/).filter(x=>x.length>=2));
let SYN=null;
function synOf(w){if(!SYN){SYN={};(A.D.S||[]).forEach(g=>g[1].forEach(x=>{(SYN[x]=SYN[x]||new Set());g[1].forEach(y=>SYN[x].add(y))}))}return SYN[w]||new Set()}

// 3.3.1: words of a retired reference book (the old 38 essays) stay out of reviews unless that book is opened on purpose
const refScope=()=>{const sc=S.cfg.scope||'';return sc.startsWith('book:')&&!!(window.VOCAB&&VOCAB.ready&&VOCAB.modules().some(x=>x.id===sc.slice(5)&&x.retired))};
const retiredSet=()=>window.VOCAB&&VOCAB.ready&&VOCAB.retiredWords?VOCAB.retiredWords():new Set(A.LS.get('pte-retired',[]));
function pool(){
  const sc=S.cfg.scope;let ws;const RT=retiredSet(),live=w=>!RT.has(w)&&studied(w);
  if(sc==='ALL')ws=window.VOCAB&&VOCAB.ready&&VOCAB.allWords?VOCAB.allWords():Object.keys(A.D.W); // 3.1: 大杂烩 includes the modules
  else if(sc==='DUE'){const t=Date.now();ws=Object.keys(S.rec).filter(w=>(A.D.W[w]||(window.VOCAB&&VOCAB.has(w)))&&S.rec[w].due<=t&&live(w))}
  else if(sc==='WRONG')ws=Object.keys(S.rec).filter(w=>(A.D.W[w]||(window.VOCAB&&VOCAB.has(w)))&&S.rec[w].x>0&&S.rec[w].b<3&&live(w));
  else if(sc==='INS')ws=window.GAME&&GAME.inscribed?[...GAME.inscribed()].filter(w=>A.D.W[w]||(window.VOCAB&&VOCAB.has(w))):[];
  else if(sc&&sc.startsWith('book:'))ws=window.VOCAB&&VOCAB.ready?VOCAB.lemmas(sc.slice(5)):[];
  else ws=(A.D.L[sc]||[]).filter(w=>A.D.W[w]||(window.VOCAB&&VOCAB.has(w)));
  // 3.5.1: this check used to sit inside the chain above, so its else replaced every non-section range (大杂烩, 模块,
  // 到期, 错词, 铭刻) with an empty list and only due reviews were left: new words stopped and the range ran dry.
  if(refScope())return ws.filter(w=>W(w)); // a reference book is browsed on its own: no reviews join, nothing is recorded
  // 2.7.4: words due for review join every range, so playing any range also clears today's reviews (no separate review trip)
  if(sc!=='DUE'){const t=Date.now(),s=new Set(ws);for(const w in S.rec){const r=S.rec[w];if(r&&r.st!=='new'&&r.due<=t&&!s.has(w)&&live(w)&&(A.D.W[w]||(window.VOCAB&&VOCAB.has(w)))&&studied(w))s.add(w)}ws=[...s]}
  // 3.13.0: a word marked 熟 is left out for good; its single check is dealt by KNOWN.take in pickWord
  KN=ws.filter(w=>A.known[w]);return ws.filter(w=>!A.known[w]);
}
let KN=[],lastCheck=false; // the marked words of this range; the word just picked is such a check

// total time the page has been hidden (for foreground answer time)
let hidAcc=0,hidAt=document.hidden?Date.now():0;document.addEventListener('visibilitychange',()=>{if(document.hidden)hidAt=Date.now();else if(hidAt){hidAcc+=Date.now()-hidAt;hidAt=0}});
const hiddenMs=t=>hidAcc+(hidAt?(t||Date.now())-hidAt:0);
// practice: the player chose to keep going after everything in the scope was answered and not due yet
let practice=false,lastPractice=false;
function pickWord(){
  lastPractice=false;lastCheck=false;const recent=hist.slice(-3).map(q=>q.w);
  // 1) wrong answers come back after 4 other questions
  for(const r of retry){if(r.left<=0&&!recent.includes(r.w)&&!A.known[r.w]){retry.splice(retry.indexOf(r),1);return r.w}}
  const ws=pool(),chk=f=>{const w=!refScope()&&KNOWN.take(KN,recent,f);if(w)lastCheck=true;return w||null};
  {const w=chk(false);if(w)return w}
  if(!ws.length)return chk(true);
  if(refScope()){const seen=hist.slice(-Math.min(12,ws.length-1)).map(q=>q.w),c=ws.filter(w=>!seen.includes(w));return c[Math.floor(Math.random()*c.length)]||ws[0]}
  const now=Date.now();
  // 2) new / weak / old in 3:4:3 (P0-B scheduler; weak includes the creatures' inscribed words)
  if(window.VOCAB&&VOCAB.ready){const w=VOCAB.schedule(ws,recent,S.rec,now,{practice});lastPractice=VOCAB.lastPractice;return w||chk(true)}
  // fallback before the vocabulary module is ready: seen and due
  let due=ws.filter(w=>S.rec[w]&&S.rec[w].due<=now&&!recent.includes(w));
  if(due.length){due.sort((a,b)=>S.rec[a].b-S.rec[b].b||S.rec[a].due-S.rec[b].due);return due[0]}
  // 3) unseen
  const un=ws.filter(w=>!S.rec[w]&&!recent.includes(w));
  if(un.length)return un[Math.floor(Math.random()*un.length)];
  // 4) everything seen and nothing due: only in voluntary early practice
  if(!practice)return null;
  const rest=ws.filter(w=>!recent.includes(w));if(!rest.length)rest.push(ws[0]);
  rest.sort((a,b)=>S.rec[a].due-S.rec[b].due);lastPractice=true;return rest[0];
}

// a collocation entry (FIB 固定搭配) is offered against the meanings of other collocations
const isColl=w=>!A.D.W[w]&&!!(window.VOCAB&&VOCAB.fxOf&&VOCAB.fxOf(w));
function colSent(q){const f=VOCAB.fxOf(q.w);if(!f||!f.length)return null;const x=f[q.lq&&q.lq.xi!=null&&f[q.lq.xi]?q.lq.xi:0],s=x.s;let h='',at=0;
  for(const [a,b] of x.h){h+=A.esc(s.slice(at,a))+'<b>'+A.esc(s.slice(a,b))+'</b>';at=b}return {html:h+A.esc(s.slice(at)),s,zh:x.zh||''}}
function distractors(w){
  const all=isColl(w)?VOCAB.fxKeys().filter(x=>x!==w&&!A.D.W[x]&&W(x)):Object.keys(A.D.W),syn=synOf(w),mine=cnKeys(w),p=posOf(w),sec=secOf(w),mineCn=cnClean(w);
  const cands=[];
  for(let i=0;i<220&&cands.length<70;i++){
    const o=all[Math.floor(Math.random()*all.length)];
    if(o===w||syn.has(o)||cands.includes(o))continue;
    const oc=cnClean(o);if(!oc||oc===mineCn)continue;
    let clash=false;for(const k of cnKeys(o))if(mine.has(k)){clash=true;break}
    if(clash)continue;
    cands.push(o);
  }
  const score=o=>(posOf(o)===p?3:0)+(secOf(o)===sec?1.5:0)+(o.slice(0,2).toLowerCase()===w.slice(0,2).toLowerCase()?2:0)+(Math.abs(o.length-w.length)<=2?0.5:0)+Math.random()*2.2;
  cands.sort((a,b)=>score(b)-score(a));
  const out=[],seen=new Set([mineCn]);
  for(const o of cands){const c=cnClean(o);if(seen.has(c))continue;seen.add(c);out.push(o);if(out.length===3)break}
  return out;
}

function newQuestion(){
  const w=pickWord();if(!w)return null;
  retry.forEach(r=>r.left--);
  const essay=V_()&&VOCAB.essayRow(w);
  const essayOptions=essay?VOCAB.lemmas('m-essay-38').filter(k=>k!==w&&W(k)&&cnClean(k)!==cnClean(w)&&Math.abs(k.split(' ').length-w.split(' ').length)<=3):[];
  const alt=[];
  while(essayOptions.length && alt.length<3){
    const at=Math.floor(Math.random()*essayOptions.length);
    alt.push(essayOptions.splice(at,1)[0]);
  }
  const opts=[w,...(alt.length===3?alt:distractors(w))];
  for(let i=opts.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[opts[i],opts[j]]=[opts[j],opts[i]]}
  const id='q'+Date.now().toString(36)+Math.random().toString(36).slice(2,8),spot=!!(window.VOCAB&&VOCAB.lastSpot),fill=!!(window.VOCAB&&VOCAB.lastFill),pr=lastPractice,rv=!spot&&!pr&&!refScope()&&!!S.rec[w]&&S.rec[w].st!=='new'&&S.rec[w].due<=Date.now();
  // 多题型: mostly “see the word, pick the meaning”; about 3 in 10 use another format that suits the word's section
  if(essay){
    const cues=essay.cues||[],cue=cues.length?cues[Math.floor(Math.random()*cues.length)]:essay.topic+' · '+essay.senses[0];
    return {id,w,opts,mode:'see',essayCue:cue,spot,rv,practice:pr,picked:null,reward:null,t0:Date.now(),h0:hiddenMs()};
  }
  const fc=focusFor(S.cfg.scope,w);
  // a collocation is learnt in its sentence: most of its questions are 搭配填空 whatever the mode
  let share=isColl(w)?(S.cfg.mode==='mix'?0.75:0.5):S.cfg.mode==='mix'?(window.LEARN&&LEARN.mixShare?LEARN.mixShare(fc):0.3):0;
  // 3.7.0: a 拼写 word gets more practice formats (spelling above all); a well-known 拼写 word that has not been spelt
  // cleanly yet is asked to spell it
  const V=window.VOCAB&&VOCAB.ready&&VOCAB.levelOf?VOCAB:null,LV=V?V.levelOf(w):2,needSpell=!!(V&&LV===3&&S.rec[w]&&(S.rec[w].b||0)>=4&&!V.spellOK(w)&&window.LEARN&&LEARN.supports(w).tiles&&LEARN.spellOpen()); // 3.10.0: only when a spelling question is not too soon
  if(S.cfg.mode==='mix'&&!isColl(w)){if(LV===3)share=Math.max(share,0.55);if(needSpell)share=0.85}
  if(lastCheck)share=0; // the check of a word marked 熟 is a plain “do you still know it”
  let viaLq=false;
  if(window.LEARN&&Math.random()<share){viaLq=true;
    const lq=LEARN.makeFor(w,{region:fc,base:{rev:2,listen:2,tiles:3,col:8,fib:3,form:3},only:needSpell?['tiles']:undefined,avoid:needSpell?[]:hist.slice(-2).map(x=>x.lq&&x.lq.type).filter(Boolean)});
    if(lq&&lq.type!=='mean'){const choice=!!lq.opts;return {id,w,lq,opts:choice?lq.opts:[w,'✗'],ai:choice?lq.ai:0,mode:'see',spot,fill,rv,practice:pr,picked:null,reward:null,t0:Date.now(),h0:hiddenMs()}}
  }
  if(window.LEARN&&!viaLq)LEARN.asked('mean');
  const mode=S.cfg.mode==='listen'&&A.D.W[w]?'listen':'see'; // 听音 needs a recording: module / dictionary words are shown
  return {id,w,opts,mode,spot,fill,rv,practice:pr,picked:null,reward:null,t0:Date.now(),h0:hiddenMs()};
}

/* ---------- answering ---------- */
const isOk=(q,i)=>i!=null&&i>=0&&(q.ai!=null?i===q.ai:q.opts[i]===q.w);
function answer(i){
  const q=hist[pos];if(!q||q.picked!==null||q.saving)return; // one result per question
  {const r=S.rec[q.w];PRE={id:q.id,hz:THINK.value(q.id),r:r&&r.st!=='new'?{c:r.c,x:r.x,b:r.b}:null,recall:r&&r.st==='review'&&window.PLAN?PLAN.recall(r,Date.now()):null}}
  try{CilingStore.enqueue(q,i);q.saving=true;if(!window.GAME?.ready){A.toast('答案已保存，正在等待词灵载入');return}finish()}catch(e){A.toast('未结算：'+e.message)}
}
// 3.6.0: types whose answer is the word itself (中译英, 例句填空, 搭配填空) become a giveaway once the word has been read
// out before answering; a right answer then counts as 勉强记得 (PLAN.review with easy), a wrong one as wrong
const CUED=new Set(['rev','fib','cz']);
function cue(q){if(q&&q.picked===null&&!q.saving&&q.lq&&CUED.has(q.lq.type))q.cued=1}
function finish(){
  if(!CilingStore.pending||!window.GAME?.ready)return;
  let recovered;
  try{recovered=CilingStore.settle(op=>{
    const q=op.question,i=op.index;
    q.picked=i;const ok=isOk(q,i),dk=i===-1;
    S.rec=A.LS.get('pte-quiz-rec',{});
    const g=!ok||q.hinted?1:3,easy=g===3&&!!(q.cued||q.easy);
    // 3.3.1: a word of the retired 38-essay book is reference reading only: no memory record, plan count or reward
    if(retiredSet().has(q.w)){q.ref=1;q.grade=g;q.reward=null;q.receipt=null;q.stage=null;return q}
    // 3.13.0: the one check of a word marked 熟. Right: it never comes back; wrong or helped: the mark is off and it is learnt again
    const kc=!!q.kc&&!!A.known[q.w],kr=S.rec[q.w];if(kc)KNOWN.checked(q.w,g===3);
    if(kc&&g===3&&(!kr||kr.st==='new'))PLAN.study(q.w,false,true);
    else if(window.PLAN){if(ok&&q.hinted&&q.lq&&q.lq.type==='tiles'&&S.rec[q.w])PLAN.study(q.w,false);else PLAN.review(S.rec,q.w,g,op.at,{easy})}
    q.grade=easy?2:g;
    const date=new Date(op.at),td=date.getFullYear()+'-'+(date.getMonth()+1)+'-'+date.getDate();
    if(S.day.d!==td)S.day={d:td,n:0,c:0};S.day.n++;if(ok)S.day.c++;TALLY.add(ok);
    save();
    if(window.VOCAB&&VOCAB.ready)VOCAB.answered(q.w,ok,LEARN.dimension(q.lq?q.lq.type:q.mode==='listen'?'listen':'mean'),ok&&!q.hinted&&!easy); // same commit as the reward
    const detail={id:q.id,w:q.w,sec:secOf(q.w),correct:ok,dontKnow:dk,reward:null};
    // early practice is outside the formal economy: no gold, XP, capture, keys or stage hits
    if(q.practice){q.reward=null;q.receipt=null;q.stage=null;return q}
    q.reward=window.GAME.settle(detail,op.seed);q.receipt=detail.receipt;
    q.stage=stageApply(q.w,ok,dk); // hits, clear and chest are part of the same durable write as the reward
    return q;
  })}catch(e){load();window.GAME.reload();A.toast('结算待重试：'+e.message);return}
  const q=recovered.question;
  // show the result only after the settlement is durable (the receipt is the source for every animation)
  CilingStore.after(()=>{
    let i=hist.findIndex(v=>v.id===q.id);if(i<0){hist.push(q);i=hist.length-1}else hist[i]=q;
    const ok=isOk(q,q.picked);
    if(!ok&&ada().on){const h=habits().w[q.w];if(h&&h[1])observe({kind:'lost',type:typeOf(q),w:q.w})} // passed at once last time, and gone now
    pos=i;if(window.LEARN&&!(q.lq&&q.lq.type==='col'))LEARN.readWord(q.w); /* a matching question is reading its last pair */if(!ok)retry.push({w:q.w,left:4});
    window.dispatchEvent(new CustomEvent('pte-answer',{detail:{id:q.id,w:q.w,correct:ok,dontKnow:q.picked===-1,reward:q.reward}}));
    stageView=q.stage&&!animated.has('st'+q.id)?q.stage.before:null;draw();stageHit(q);
    if(ok)autoNext(q);
  });
}

/* ---------- companion: the receipt drives every number shown here ---------- */
let animated=new Set();
function companion(q){
  const R=q.receipt,G_=window.GAME,first=!animated.has(q.id);animated.add(q.id);
  if(!G_||!G_.portrait)return '';
  const ups={};(R.levelUps||[]).forEach(u=>ups[u.id]=u);
  let h=`<div class="qz-comp${first?' anim':''}">`;
  if(R.correct){
    h+=`<div class="qc-line"><span>💰 +${R.gold.gross}</span>${R.streak.after>=2?`<span class="qc-fire">🔥 连对 ${R.streak.after}${R.streak.multiplier>1?' ×'+R.streak.multiplier:''}</span>`:''}${R.insight.gained?`<span>💡 领悟 +${R.insight.gained}</span>`:''}${R.keys.earned?`<span class="qc-key">🔑 钥匙 +1</span>`:''}</div>`;
  }else h+=`<div class="qc-line"><span>${q.picked===-1?'没关系，先记住它。4 题后再出现，那时答对能拿领悟；连对不中断。':'连对中断。答错的词 4 题后会再出现，下次答对能拿领悟。'}</span></div>`;
  const P=R.progress;
  h+=`<div class="qc-bars"><div><small>捕灵球 ${R.capture?'揭晓！':`${8-P.toCapture}/8`}</small><div class="qc-bar"><i style="width:${R.capture?100:(8-P.toCapture)/8*100}%"></i></div></div>
     <div><small>下一把钥匙 ${4-P.toKey}/4</small><div class="qc-bar k"><i style="width:${(4-P.toKey)/4*100}%"></i></div></div></div>`;
  if(R.keys.after>=1)h+=`<button class="ib qc-go" data-game="exp">🔑 ${R.keys.after} 把钥匙 · 去远征 ›</button>`;
  return h+'</div>';
}

/* ---------- 闯关舞台：队伍一直在题目上方；每答对一题打掉词魔一格血，10 格过一关（只是展示，不改奖励） ---------- */
const STAGE_SECS=['RA','FIB','WFD','SST','DRAG'],SCN={};
// 2.6: chests stack up (st.chests) and the stage moves straight on; an old single pending chest becomes the first in the stack
const ST=()=>{const v=A.LS.get('pte-quiz-stage',null);const st=v&&v.n?v:{n:1,h:0,a:0,best:{}};st.chests=st.chests||[];
  if(st.chest){if(!st.chest.claimed){st.chests.push({n:st.chest.n,star:(st.best||{})[st.chest.n]||1,words:st.chest.words||[]});if(st.h>=10){st.n++;st.h=0;st.a=0;st.words=[]}}delete st.chest}
  return st};
const stSave=v=>A.LS.set('pte-quiz-stage',v);
const stars=a=>a<=10?3:a<=13?2:1;
// the stage state changes inside the settlement (stageApply); the animation starts from the state before the answer
let stageView=null;
const stageAudit=st=>{try{if(window.GAME&&GAME.stageAudit)GAME.stageAudit(Math.max(st.n||1,...Object.keys(st.best||{}).map(Number).filter(Number.isFinite)))}catch(e){console.log(e)}};
function stageApply(w,ok,dk){
  const st=ST(),before={n:st.n,h:st.h,a:st.a,chests:st.chests.length};
  // a stage number the game already paid (save restored from an old copy of the stage key) moves on to the next one
  stageAudit(st);const paid=window.GAME&&GAME.stageClaimMax?GAME.stageClaimMax():0;if(st.n<=paid&&!st.h){st.n=paid+1;st.a=0;st.words=[];before.n=st.n}
  if(!dk)st.a++; // “不知道”不算失误，不扣星
  let cleared=false,star=0;
  if(ok){st.h++;(st.words=st.words||[]).push(w);st.words=st.words.slice(-10);
    if(st.h>=10){star=stars(st.a);st.best=st.best||{};st.best[st.n]=Math.max(st.best[st.n]||0,star);cleared=true;
      st.chests.push({n:st.n,star,words:st.words.slice(-10)});st.n++;st.h=0;st.a=0;st.words=[]}}
  stSave(st);
  return {before,hit:ok,cleared,star,n:cleared?st.n-1:st.n,a:cleared?before.a+(dk?0:1):st.a,h:cleared?10:st.h};
}
function drawStage(){
  const box=$('qzStage');if(!box)return;const G_=window.GAME;
  if(!G_||!G_.teamInfo){box.innerHTML='';return}
  const st0=ST(),st=stageView?Object.assign(st0,{n:stageView.n,h:stageView.h,a:stageView.a}):st0,nc=stageView?stageView.chests:st0.chests.length,sec=STAGE_SECS[(st.n-1)%5],tm=G_.teamInfo(),foe=G_.foeFor(sec,Math.floor((st.n-1)/5)+st.n);
  const bg=SCN[sec]||(SCN[sec]=G_.sceneFor(sec,st.n%7+1));
  box.style.backgroundImage=bg;
  let hp='';for(let i=0;i<10;i++)hp+=`<i class="${i<10-st.h?'on':''}"></i>`;
  box.innerHTML=`<div class="qs-top"><span>⚔ 第 ${st.n} 关${nc?` <button class="qs-cbtn" data-chest>🎁×${nc}</button>`:''}</span><span>${foe?A.esc(foe.name):''} · 还差 ${10-st.h} 题</span></div>
    <div class="qs-team">${tm.length?tm.map((u,i)=>`<div class="qs-u" data-id="${u.id}" style="--d:${i*0.3}s"><img src="${u.img}" alt=""><b>Lv${u.lv}</b></div>`).join(''):'<div class="qs-empty">答一题领到第一只词灵</div>'}</div>
    ${foe?`<div class="qs-foe"><img src="${foe.img}" alt=""><div class="qs-hp">${hp}</div></div>`:''}`;
  const cb=box.querySelector('[data-chest]');if(cb)cb.onclick=openChest;
}
function fl(host,txt,cls,x,y){const f=document.createElement('div');f.className='qs-fl '+(cls||'');f.textContent=txt;f.style.left=x+'px';f.style.top=y+'px';host.appendChild(f);setTimeout(()=>f.remove(),1300)}
function stageHit(q){
  const S2=q.stage;stageView=null;
  if(!S2||animated.has('st'+q.id))return;animated.add('st'+q.id);
  const box=$('qzStage');if(!box||!box.firstChild)return;
  const dk=q.picked===-1,R=q.receipt||{};
  const foe=box.querySelector('.qs-foe'),units=[...box.querySelectorAll('.qs-u')],bb=box.getBoundingClientRect();
  const pos=el=>{const r=el.getBoundingClientRect();return[r.left-bb.left+r.width/2,r.top-bb.top+r.height/3]};
  if(S2.hit&&foe){
    const crit=(R.streak&&R.streak.after>=3);
    units.forEach((u,i)=>setTimeout(()=>{u.classList.remove('atk');void u.offsetWidth;u.classList.add('atk');
      const [x,y]=pos(u),[fx,fy]=pos(foe),b=document.createElement('i');b.className='qs-shot';b.style.left=x+'px';b.style.top=y+'px';box.appendChild(b);
      requestAnimationFrame(()=>{b.style.transform=`translate(${fx-x}px,${fy-y}px)`;b.style.opacity='0.2'});setTimeout(()=>b.remove(),380);
      const xp=R.xp&&R.xp.byCreature&&R.xp.byCreature[u.dataset.id];if(xp)fl(box,'+'+xp+' 经验','xp',x,y-18);
      if((R.levelUps||[]).some(l=>l.id===u.dataset.id)){setTimeout(()=>fl(box,'LV UP!','lv',x,y-34),300);const b2=u.querySelector('b');const L=(R.levelUps.find(l=>l.id===u.dataset.id)||{}).to;if(b2&&L)b2.textContent='Lv'+L}
    },i*90));
    setTimeout(()=>{foe.classList.remove('hit');void foe.offsetWidth;foe.classList.add('hit');const [fx,fy]=pos(foe);fl(box,crit?'暴击!':'命中!',crit?'crit':'dmg',fx,fy-10);
      const segs=foe.querySelectorAll('.qs-hp i.on');if(segs.length)segs[segs.length-1].classList.remove('on');
      if(R.capture)setTimeout(()=>fl(box,'🎉 捕获新词灵!','lv',bb.width/2,30),200);
      if(R.keys&&R.keys.earned)setTimeout(()=>fl(box,'🔑 +1','xp',bb.width/2,50),400);
      const top=box.querySelector('.qs-top span:last-child');if(top)top.textContent=top.textContent.replace(/还差 \d+ 题/,`还差 ${Math.max(0,10-S2.h)} 题`);
      if(S2.cleared){const star=S2.star;
        setTimeout(()=>{foe.classList.add('down');const bn=document.createElement('div');bn.className='qs-clear';bn.innerHTML=`第 ${S2.n} 关 通过！<span>${'★'.repeat(star)}${'☆'.repeat(3-star)}</span><small>${S2.a} 题里答对 10 题</small>`;box.appendChild(bn);
          setTimeout(()=>{if(bn.parentNode)drawStage()},2200)},500);
      }
    },units.length*90+260);
  }else if(foe){
    if(!dk){foe.classList.remove('lunge');void foe.offsetWidth;foe.classList.add('lunge');setTimeout(()=>{units.forEach(u=>{u.classList.remove('hurt');void u.offsetWidth;u.classList.add('hurt')});const [fx,fy]=pos(foe);fl(box,'MISS','miss',fx,fy-10)},200)}
    else{const [fx,fy]=pos(foe);fl(box,'💡 记住它','xp',fx,fy-10)}
  }
}

/* ---------- scope picker: one tap shows every word set with its size and what is due ---------- */
function scopePicker(){
  const t=Date.now(),cnt=ws=>{let d=0,nw=0;for(const w of ws){const r=S.rec[w];if(!r)nw++;else if(r.due<=t)d++}return{n:ws.length,d,nw}};
  const box=document.createElement('div');box.className='qz-pick';
  const sec=[['RA','朗读 · 听读为主','#e8613c'],['FIB','填空 · 例句搭配为主','#3a8fd8'],['WFD','听写 · 听音拼字为主','#3fb08a'],['SST','概括 · 听力为主','#8a6be0'],['DRAG','拖拽 · 词形为主','#a5753f']];
  const all=cnt(V_()&&V_().allWords?V_().allWords():Object.keys(A.D.W)),RT=retiredSet(),due=cnt(Object.keys(S.rec).filter(w=>S.rec[w].due<=t&&!RT.has(w))),wrong=Object.keys(S.rec).filter(w=>S.rec[w].x>0&&S.rec[w].b<3&&!RT.has(w)).length;
  const ins=window.GAME&&GAME.inscribed?GAME.inscribed().size:0,books=V_()?VOCAB.modules().filter(x=>x.kind==='book'&&!x.hidden&&!x.retired).map(x=>({id:x.id,name:x.name,lemmas:x.words,focus:x.focus,src:x.src})):[];
  const card=(k,t1,t2,c,big)=>`<button data-sc="${k}" class="${big?'big':''}${S.cfg.scope===k?' on':''}" style="${c?'background:'+c+';color:#fff;border-color:'+c:''}"><b>${t1}</b><small>${t2}</small></button>`;
  box.innerHTML=`<div class="qz-pk"><div class="qz-pkh">选择闯关范围<button data-x>✕</button></div>
    ${card('ALL','🎲 大杂烩',`全部 ${all.n} 词混在一起 · ${all.d} 个到期 · ${all.nw} 个没见过 · 题型按词所属板块变化`,'linear-gradient(135deg,#6a3fd0,#e8613c)',1)}
    <div class="qz-pkg">${sec.filter(([k])=>!(V_()&&(V_().modById(k)||{}).hidden)).map(([k,n,c])=>{const x=cnt(A.D.L[k]||[]);return card(k,A.esc(scopeName(k)),`${x.n} 词 · ${n}${x.d?' · '+x.d+' 到期':''}`,c)}).join('')}
    ${card('DUE','⏰ 只练到期词',due.n?`${due.n} 个到期 · 平时选任何范围都会自动穿插`:'现在没有到期的词 · 平时会自动穿插')}
    ${card('WRONG','❤️ 错题本',`${wrong} 个答错还没巩固的词`)}
    ${card('INS','🪨 铭刻词',`${ins} 个，掌握一个词灵觉醒一次`)}
    ${books.map(b=>card('book:'+b.id,'📘 '+A.esc(b.name),`${b.src==='material'?'资料模块':'我的模块'} · ${b.lemmas.length} 词${b.focus?' · '+VOCAB.FOCUS_NAME[b.focus]:''}`)).join('')}</div>
    <p class="note2">题型：选“多题型”时，大部分是看词选义，其余按板块的需要换成别的题型，只是比例上多一些，不会只出一种：WFD 多一些点字母拼词和听音，SST 多听音，FIB 多例句填空和搭配，拖拽 多词形变化，RA 多听音。自己的模块可以在“词书·模块”里选侧重。</p></div>`;
  document.body.appendChild(box);A.raise&&(box.style.zIndex=9000);
  box.onclick=e=>{if(e.target===box||e.target.closest('[data-x]')){box.remove();return}const b=e.target.closest('[data-sc]');if(!b)return;S.cfg.scope=b.dataset.sc;save();box.remove();restart()};
}

/* ---------- 宝箱（2.6）：每过一关存一个，攒着一起开。答对一道题解开全部封印，奖励随机发放，星级决定倍率 ---------- */
const CHEST_W={gold:30,xp:28,shard:16,supply:12,insight:14};
function openChest(){
  const st=ST();if(!st.chests.length||!window.LEARN)return;
  if(!st.cq||!st.cq.q){const pool=st.chests.flatMap(c=>c.words||[]).filter(w=>A.D.W[w]);const w=pool.length?pool[Math.floor(Math.random()*pool.length)]:Object.keys(A.D.W)[0];
    st.cq={qid:'cq'+Date.now().toString(36)+Math.random().toString(36).slice(2,7),q:LEARN.makeFor(w,{base:{tiles:4,fib:2,form:2,col:2,rev:2},region:secOf(w)})||LEARN.make('rev',w),qs:{}};stSave(st)}
  if(!st.cq.qid){st.cq.qid='cq'+Date.now().toString(36);stSave(st)}
  const C=st.cq,n=st.chests.length;
  const m=document.createElement('div');m.className='qz-pick qz-csheet';m.style.zIndex=9000;
  m.innerHTML=`<div class="qz-pk"><div class="qz-pkh">🎁 宝箱 ×${n}<button data-x>✕</button></div><p class="note2" style="margin:2px 0 6px">答对这一题，${n} 个宝箱一起打开，奖励随机发放（★ ×0.7，★★ ×1，★★★ ×1.5）。答错可以重来。</p><div id="qcq"></div><div id="qco"></div></div>`;
  document.body.appendChild(m);
  const close=()=>{m.remove();drawStage()};
  m.addEventListener('click',e=>{if(e.target===m||e.target.closest('[data-x]'))close()});
  // 2.7.2: the seal answer's learning record, the random rewards and clearing the chest queue are one transaction;
  // the animation afterwards only shows the saved receipt, so a restart in between cannot replay the question
  // 2.7.3: the seal must be exactly the one this sheet was opened for (immutable id). If paying any chest fails, the
  // store drops every write and the game state in memory is reloaded from the store, then the error reopens the seal.
  const claim=()=>{const got=[];try{CilingStore.atomic(()=>{const cur=ST();if(!cur.cq||!C.qid||cur.cq.qid!==C.qid)throw Error('stale seal');
      LEARN.record(C.q,!C.qs.firstWrong,'chest',C.qs);
      const list=cur.chests.slice().sort((x,y)=>x.n-y.n);
      for(const c of list){const kind=wpickK(CHEST_W);const msg=window.GAME&&GAME.stageReward?GAME.stageReward(c.n,kind,c.star):'';got.push({n:c.n,star:c.star,kind,msg})}
      cur.chests=[];cur.cq=null;cur.lastChest={at:Date.now(),got};stSave(cur)})}catch(e){if(window.GAME&&GAME.reload)GAME.reload();throw e}return got};
  const openAll=got=>{
    const D=window.GAME&&GAME.stageRewardInfo?GAME.stageRewardInfo(1,2):{};
    m.querySelector('#qco').innerHTML=`<div class="qz-got">${got.map((g,i)=>`<div style="animation-delay:${i*0.12}s"><span class="ic">${(D[g.kind]||{}).i||'✨'}</span><b>${A.esc(g.msg||'已领取')}</b><small>第 ${g.n} 关 ${'★'.repeat(g.star)}</small></div>`).join('')}</div><button class="ib pri" data-x style="width:100%;margin-top:10px">收下</button>`;
    if(window.GAME&&GAME.sfx)GAME.sfx('capture_common');
  };
  LEARN.render(m.querySelector('#qcq'),C.q,C.qs,{untilRight:true,label:'解开封印',onChange:()=>stSave(Object.assign(ST(),{cq:C})),
    onFirst:()=>{const got=claim();setTimeout(()=>openAll(got),450)}});
}
const wpickK=w=>{const ks=Object.keys(w),t=ks.reduce((a,k)=>a+w[k],0);let x=Math.random()*t;for(const k of ks){x-=w[k];if(x<0)return k}return ks[0]};

/* ---------- UI ---------- */
const CSS=`
#qz .panel{max-height:none;height:100%;border-radius:0;display:flex;flex-direction:column;padding-bottom:0}
#qzScroll{flex:1;overflow-y:auto;overflow-x:hidden;padding:0 14px 16px;touch-action:pan-y}
.qz-row{display:flex;gap:6px;align-items:center;padding:6px 14px 8px;flex-wrap:nowrap;overflow:hidden}
.qz-row .ib{height:32px;font-size:13px;padding:0 10px;white-space:nowrap}
.qz-row .ib:first-child{flex-shrink:2}@media (max-width:380px){.qz-row{padding:6px 10px 8px;gap:5px}.qz-row .ib{padding:0 8px;font-size:12.5px}.qz-row .pl-bar{display:none}}
.qz-res{margin-left:auto;font-size:12.5px;color:var(--sub);white-space:nowrap;font-variant-numeric:tabular-nums;flex:none}
.qz-row .ib{display:block;flex:0 1 auto;min-width:0;max-width:42%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;line-height:32px;text-align:left}
.qz-card{background:var(--card);border-radius:18px;padding:18px 14px 14px;text-align:center;position:relative;margin-top:2px}
.qz-en{font:700 40px/1.15 Inter,sans-serif;color:var(--blue);white-space:nowrap;overflow:hidden}
.qz-en.hide{color:var(--sub);font-size:24px}
/* 3.13.1: a phrase keeps one readable size and takes two lines when it must (it used to shrink to fit one) */
.qz-en.ph{font-size:28px;line-height:1.25;white-space:normal;text-wrap:balance}
.qz-ipa{color:var(--soft);font-size:16px;margin-top:4px;min-height:20px}
.qz-say{margin-top:10px;height:44px;min-width:110px;border-radius:22px;border:none;background:var(--blue);color:#fff;font:600 15px "Noto Sans SC",sans-serif}
.qz-tags{display:flex;gap:6px;align-items:center;justify-content:flex-start;flex-wrap:wrap;margin:-8px 0 4px;min-height:20px}.qz-sec{position:static}
.qz-opts{display:grid;gap:9px;margin-top:12px}
#qzNext.qz-auto{background-image:linear-gradient(90deg,rgba(255,255,255,.32),rgba(255,255,255,.32));background-repeat:no-repeat;background-size:0 100%;animation:qzFill var(--w,1s) linear}
#qzPace{padding:0 4px;width:64px;line-height:1.15;font-size:15px}#qzPace small{display:block;font:700 11.5px "Noto Sans SC",sans-serif;color:var(--sub)}@keyframes qzFill{from{background-size:0 100%}to{background-size:100% 100%}}
.qz-opt{min-height:58px;border-radius:14px;border:2px solid var(--line);background:var(--card);color:var(--ink);font:500 17px/1.35 "Noto Sans SC",sans-serif;padding:8px 14px;text-align:left;display:flex;align-items:center;gap:10px}
.qz-opt>i{font-style:normal;width:24px;height:24px;flex:none;border-radius:12px;background:var(--line);color:var(--sub);font:700 13px Inter,sans-serif;display:flex;align-items:center;justify-content:center}
.qz-opt.qz-ok{background:#e3f6e6;border-color:#7cc78a}
.qz-opt.qz-good{background:#cfeed5;border-color:#2f9e47}
.qz-opt.qz-bad{background:#fde2e0;border-color:#e0574a}
.qz-opt .ow{display:none;margin-left:auto;font:600 13px Inter,sans-serif;color:var(--soft)}.qz-opt>span{min-width:0;overflow-wrap:break-word;text-wrap:balance}.qz-opt .ow{flex:0 1 auto;min-width:min-content;max-width:48%;text-align:right}
.qz-done .qz-opt .ow{display:block}.qz-done .qz-opt{flex-wrap:wrap}.qz-done .qz-opt>span:nth-child(2){flex:1 1 0}.qz-done .qz-opt .ow{max-width:60%;font:500 16px/1.35 Inter,'Noto Sans SC',sans-serif;color:var(--sub)}.qz-done .qz-ok .ow,.qz-done .qz-good .ow,.qz-done .qz-bad .ow{color:var(--ink)}.qz-opt .ort{flex:0 0 100%;border-top:1px dashed rgba(0,0,0,.16);padding-top:9px;margin-top:-1px}
.qz-rev{margin-top:14px;background:var(--card);border-radius:16px;padding:14px}
.qz-rev .qcn{font-size:19px;font-weight:600;line-height:1.45}
.qz-rev .br{margin-top:8px;color:var(--sub);font-size:15px}
.qz-rev .nt{margin-top:4px;color:#c0392b;font-size:14px}
.qz-rev .se{margin-top:10px;font-size:16px;line-height:1.5}
.qz-rev .se b{color:var(--blue)}
.qz-rev .sz{color:var(--sub);font-size:14.5px;margin-top:2px}
.qz-rev .acts{display:flex;gap:8px;margin-top:12px;flex-wrap:wrap}
.qz-rev .acts .ib{height:40px}
.qz-rw{margin-top:10px;font-size:13.5px;color:var(--sub);display:flex;flex-wrap:wrap;gap:6px}
.qz-rw span{background:var(--bg2,#f3ece6);border-radius:10px;padding:3px 8px}
.qz-foot{display:grid;grid-template-columns:1fr auto 1.8fr;gap:10px;padding:10px 14px calc(12px + env(safe-area-inset-bottom));border-top:1px solid var(--line);background:var(--bg)}
.qz-foot button{white-space:nowrap;padding:0 8px;height:52px;border-radius:14px;font:700 16px "Noto Sans SC",sans-serif}
.qz-comp{margin-top:12px;background:linear-gradient(135deg,#f6efff,#eef7ff);border-radius:14px;padding:10px;color:#2a1f1a}
@media (prefers-color-scheme:dark){.qz-comp{background:linear-gradient(135deg,#2c2540,#1f2b3a);color:#f3e9e2}}
.qc-team{display:flex;gap:6px;justify-content:center}
.qc-u{position:relative;width:52px;height:52px}.qc-u img{width:52px;height:52px;filter:drop-shadow(0 2px 3px rgba(0,0,0,.25))}
.qz-comp.anim .qc-u img{animation:qcJump .5s var(--d) both}
.qc-xp{position:absolute;left:50%;top:-6px;transform:translateX(-50%);font:800 12px Inter,sans-serif;color:#2f9e47;white-space:nowrap}
.qz-comp.anim .qc-xp{animation:qcUp 1.1s var(--d) both}
.qc-lv{position:absolute;left:50%;bottom:-6px;transform:translateX(-50%);font:900 11px Inter,sans-serif;color:#fff;background:#e0a21b;border-radius:6px;padding:0 4px;white-space:nowrap}
.qz-comp.anim .qc-lv{animation:qcPop .6s calc(var(--d) + .4s) both}
.qc-line{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin-top:10px;font:600 13px "Noto Sans SC",sans-serif}
.qc-line span{background:rgba(255,255,255,.6);border-radius:10px;padding:3px 8px}
@media (prefers-color-scheme:dark){.qc-line span{background:rgba(255,255,255,.1)}}
.qz-comp.anim .qc-fire,.qz-comp.anim .qc-key{animation:qcPop2 .6s .3s both}
@keyframes qcPop2{0%{transform:scale(0);opacity:0}70%{transform:scale(1.2)}100%{transform:none;opacity:1}}
.qc-bars{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px;font-size:12px}
.qc-bar{height:8px;border-radius:4px;background:rgba(0,0,0,.1);overflow:hidden;margin-top:3px}.qc-bar i{display:block;height:100%;background:linear-gradient(90deg,#e8613c,#e0a21b);transition:width .8s}.qc-bar.k i{background:linear-gradient(90deg,#8a6be0,#3a8fd8)}
.qc-go{margin-top:10px;width:100%;height:42px;background:#6a3fd0;color:#fff}
@keyframes qcJump{0%{transform:translateY(0)}40%{transform:translateY(-12px) scale(1.08)}100%{transform:none}}
@keyframes qcUp{0%{opacity:0;top:10px}30%{opacity:1}100%{opacity:1;top:-10px}}
@keyframes qcPop{0%{transform:translateX(-50%) scale(0);opacity:0}70%{transform:translateX(-50%) scale(1.25)}100%{transform:translateX(-50%) scale(1);opacity:1}}
.qs{position:relative;height:138px;margin:0 14px 8px;border-radius:16px;overflow:hidden;background-size:cover;background-position:center 60%;flex:none;box-shadow:inset 0 -40px 40px -20px rgba(0,0,0,.35)}
.qs-top{position:absolute;left:10px;right:10px;top:6px;display:flex;justify-content:space-between;font:700 12.5px "Noto Sans SC",sans-serif;color:#fff;text-shadow:0 1px 3px rgba(0,0,0,.6)}
.qs-team{position:absolute;left:6px;right:calc(min(84px,24%) + 16px);bottom:4px;display:flex;align-items:flex-end;gap:0}
.qs-u{position:relative;flex:0 1 52px;min-width:0;text-align:center}
.qs-u img{width:100%;max-width:52px;height:auto;aspect-ratio:1/1;margin:0 auto;display:block;filter:drop-shadow(0 3px 3px rgba(0,0,0,.4));animation:qsBob 2.2s var(--d) ease-in-out infinite}
.qs-u b{display:inline-block;font:800 9.5px Inter,sans-serif;color:#fff;background:rgba(0,0,0,.45);border-radius:6px;padding:0 4px}
.qs-u.atk img{animation:qsAtk .35s ease-out}
.qs-u.hurt img{animation:qsHurt .35s}
.qs-empty{color:#fff;font:600 13px "Noto Sans SC",sans-serif;text-shadow:0 1px 3px #000;padding:0 0 30px 8px}
.qs-foe{position:absolute;right:10px;bottom:8px;width:min(84px,24%);text-align:center}
.qs-foe img{width:100%;height:auto;aspect-ratio:1/1;transform:scaleX(-1);filter:drop-shadow(0 4px 4px rgba(0,0,0,.45)) hue-rotate(-20deg) saturate(1.3)}
.qs-foe.hit img{animation:qsHit .35s}.qs-foe.lunge img{animation:qsLunge .4s}.qs-foe.down img{animation:qsDown .7s forwards}
.qs-hp{display:flex;gap:2px;margin-top:2px}.qs-hp i{flex:1;height:6px;border-radius:2px;background:rgba(0,0,0,.35)}.qs-hp i.on{background:#ff5b4a}
.qs-shot{position:absolute;width:12px;height:12px;margin:-6px;border-radius:6px;background:radial-gradient(#fff,#ffd76a 50%,rgba(255,170,60,0));transition:transform .3s ease-in,opacity .3s;z-index:2}
.qs-fl{position:absolute;transform:translateX(-50%);font:900 14px Inter,"Noto Sans SC",sans-serif;color:#fff;white-space:nowrap;text-shadow:0 2px 3px rgba(0,0,0,.7);animation:qsFl 1.3s ease-out forwards;pointer-events:none;z-index:3}
.qs-fl.xp{color:#9dffb8;font-size:12px}.qs-fl.lv{color:#ffd76a;font-size:15px}.qs-fl.crit{color:#ffd76a;font-size:20px}.qs-fl.miss{color:#ff8a80}
.qs-clear{position:absolute;inset:0;top:0;left:0;right:0;bottom:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(20,10,40,.55);color:#fff;font:900 22px "Noto Sans SC",sans-serif;animation:qsPop .4s;z-index:4}
.qs-clear span{color:#ffd76a;font-size:26px;letter-spacing:4px}.qs-clear small{font:500 12px "Noto Sans SC",sans-serif;opacity:.85}
.qz-dk{width:100%;margin-top:10px;height:46px;border-radius:14px;border:2px dashed var(--line);background:none;color:var(--sub);font:600 15px "Noto Sans SC",sans-serif}
.qz-done .qz-opt{cursor:pointer}
@keyframes qsBob{50%{transform:translateY(-3px)}}
@keyframes qsAtk{40%{transform:translate(14px,-12px) scale(1.12)}100%{transform:none}}
@keyframes qsHurt{30%{transform:translateX(-6px);filter:brightness(2) drop-shadow(0 0 4px red)}60%{transform:translateX(4px)}}
@keyframes qsHit{30%{transform:scaleX(-1) translateX(-8px) rotate(6deg);filter:brightness(2.5)}100%{transform:scaleX(-1)}}
@keyframes qsLunge{40%{transform:scaleX(-1) translateX(40px)}100%{transform:scaleX(-1)}}
@keyframes qsDown{to{transform:scaleX(-1) translateY(30px) rotate(-30deg);opacity:0}}
@keyframes qsFl{0%{opacity:0;margin-top:6px}15%{opacity:1}100%{opacity:0;margin-top:-30px}}
@keyframes qsPop{from{transform:scale(.6);opacity:0}}
.qz-pick{position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(10,8,20,.55);display:flex;align-items:flex-end;justify-content:center}
.qz-pk{background:var(--bg);border-radius:20px 20px 0 0;padding:14px 12px calc(16px + env(safe-area-inset-bottom));width:100%;max-width:560px;max-height:86vh;overflow-y:auto;animation:qzUp .25s}
.qz-pkh{display:flex;justify-content:space-between;align-items:center;font:800 17px "Noto Sans SC",sans-serif;margin-bottom:10px}.qz-pkh button{border:none;background:none;font-size:18px;color:var(--sub)}
.qz-pk button[data-sc]{display:block;width:100%;text-align:left;border-radius:14px;border:2px solid var(--line);background:var(--card);color:var(--ink);padding:10px 12px;margin-bottom:8px}
.qz-pk button[data-sc] b{font:800 16px "Noto Sans SC",sans-serif;display:block}.qz-pk button[data-sc] small{font-size:12px;opacity:.9}
.pc-ch{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.pc-ch button{min-height:44px;border-radius:12px;border:2px solid var(--line);background:var(--card);color:var(--ink);font:700 15px "Noto Sans SC",sans-serif}.pc-ch button.on{border-color:var(--blue);background:var(--blue);color:#fff}
.pc-rs{display:block;width:100%;margin-top:8px;min-height:44px;border:none;background:none;color:var(--blue);font:600 14px "Noto Sans SC",sans-serif}.pc-h{margin:14px 2px 6px;font:700 14px "Noto Sans SC",sans-serif;color:var(--sub)}.pc-t{border-radius:14px;background:var(--card);padding:2px 12px}.pc-t p{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0;padding:9px 0;font:600 15px "Noto Sans SC",sans-serif}.pc-t p+p{border-top:1px solid var(--line)}.pc-t select{min-height:40px;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:var(--ink);font:700 15px "Noto Sans SC",sans-serif;padding:0 6px}
.qz-pk button.big{padding:16px 14px}.qz-pk button.big b{font-size:20px}
.qz-pk button.on{outline:3px solid #ffd76a;outline-offset:1px}
.qz-pkg{display:grid;grid-template-columns:1fr 1fr;gap:0 8px}
.qz-spot{position:static;font:800 11px "Noto Sans SC",sans-serif;background:#e0a21b;color:#fff;border-radius:6px;padding:1px 6px}
@keyframes qzUp{from{transform:translateY(40%)}}
.qs-cbtn{border:0;border-radius:10px;background:#ffd76a;color:#5a3a00;font:800 12px "Noto Sans SC",sans-serif;padding:1px 7px;margin-left:4px;animation:qsPop .5s}
.qz-csheet .qz-pk{max-height:62vh}
.qz-got{display:grid;gap:6px}.qz-got div{display:flex;align-items:center;gap:8px;border-radius:12px;background:#fff8e6;border:1.5px solid #e8c57a;padding:6px 10px;animation:qsPop .4s both}.qz-got .ic{font-size:22px}.qz-got b{font:800 14px "Noto Sans SC",sans-serif;flex:1}.qz-got small{color:#7a5a20}
.qs-chest{position:absolute;right:10px;bottom:10px;width:120px;height:110px;border-radius:16px;border:2px solid #ffd76a;background:rgba(40,20,60,.75);color:#fff;font-size:40px;display:flex;flex-direction:column;align-items:center;justify-content:center;animation:hmPulse 1.6s infinite}
.qs-chest b{font:800 13px "Noto Sans SC",sans-serif}.qs-chest small{font:600 11px "Noto Sans SC",sans-serif;color:#ffd76a}
@keyframes hmPulse{50%{transform:scale(1.06)}}
.qz-lock{font-size:56px;text-align:center;animation:lqShake 1.2s infinite}.qz-lock.open{animation:qsPop .5s}
.qz-rwd{display:grid;gap:8px;margin-top:10px}
.qz-rwd button{display:flex;align-items:center;gap:10px;text-align:left;border-radius:14px;border:2px solid #e8c57a;background:linear-gradient(135deg,#fff8e6,#fff);padding:10px 12px;color:#3a2a10;animation:qsPop .35s both}
.qz-rwd button:nth-child(2){animation-delay:.1s}.qz-rwd button:nth-child(3){animation-delay:.2s}
.qz-rwd .ic{font-size:30px}.qz-rwd b{font:800 16px "Noto Sans SC",sans-serif;display:block}.qz-rwd small{font-size:12.5px;color:#7a5a20}
.qz-rwd button.chosen{transform:scale(1.05);box-shadow:0 0 0 3px #ffd76a}
@keyframes lqShake{25%{transform:rotate(-6deg)}75%{transform:rotate(6deg)}}
.qz-empty{padding:40px 10px;text-align:center;color:var(--sub);line-height:1.7}
`;

function build(){
  const st=document.createElement('style');st.textContent=CSS;document.head.appendChild(st);
  const d=document.createElement('div');d.className='sheet';d.id='qz';d.setAttribute('aria-hidden','true');
  d.innerHTML=`<div class="panel" id="qzp">
   <div class="pbar-top"><button class="ib" id="qzBack">‹ 返回</button><h2 id="qzTitle">闯关</h2><button class="ib" id="qzKnown">熟</button></div>
   <div class="qz-row"><button class="ib" id="qzScope"></button><button class="ib" id="qzMode"></button><span class="qz-res" id="qzRes"></span></div>
   <div id="qzStage" class="qs"></div>
   <div id="qzScroll"><div id="qzBody"></div></div>
   <div class="qz-foot"><button class="ib" id="qzPrev">‹ 上一题</button><button class="ib" id="qzPace" aria-label="答对后多久下一题"></button><button class="ib pri" id="qzNext">下一题 ›</button></div>
  </div>`;
  // before the detail sheet so the detail opens on top of the quiz
  document.body.appendChild(d);
  $('qz').addEventListener('pointerdown',e=>{if(!e.target.closest('#qzNext'))holdNext();if(e.target.closest('#qzLq [data-t],#qzLq [data-s],#qzLq [data-r],#qzLq [data-l]'))THINK.tap()},true);
  $('qzBack').onclick=close;
  $('qzNext').onclick=()=>go(1);drawPace();
  $('qzPace').onclick=paceSheet;
  $('qzPrev').onclick=()=>go(-1);
  $('qzKnown').onclick=()=>{const q=hist[pos];if(!q||q.saving)return;const on=!A.known[q.w];A.markKnown(q.w,on);drawKnown();drawRes();A.toast(A.knownMsg(q.w),2200);
    // 3.13.0: an unanswered question about a word just marked 熟 is passed over (swipe back to undo)
    if(on){retry=retry.filter(r=>r.w!==q.w);if(q.picked===null)A.slideSwap([$('qzBody')],-1,()=>{if(hist[pos]===q)go(1,true)})}};
  $('qzScope').onclick=scopePicker;
  $('qzMode').onclick=()=>{const k=Object.keys(MODES);S.cfg.mode=k[(k.indexOf(S.cfg.mode)+1)%k.length];save();drawRow()};
  $('qzBody').addEventListener('click',e=>{
    const o=e.target.closest('.qz-opt');if(o){const q=hist[pos];if(q&&q.picked!==null){A.openWordSay(q.opts[+o.dataset.i]);return}answer(+o.dataset.i);return}
    if(e.target.closest('[data-dk]')){answer(-1);return}
    if(e.target.closest('[data-say]')){const q=hist[pos];if(q&&q.essayCue)A.speak(W(q.w)[0]);else if(q){A.sayOnce('snd',q.w,e.target.closest('[data-say]'));cue(q)}return}
    if(e.target.closest('[data-game]')){window.GAME&&GAME.open(e.target.closest('[data-game]').dataset.game);return}
    if(e.target.closest('[data-sen]')){const q=hist[pos];if(q){const fx=isColl(q.w)&&colSent(q);if(fx){const xi=q.lq&&q.lq.xi||0;if(A.sayKey)A.sayKey('ssnd',xi?q.w+' #'+xi:q.w,fx.s,e.target.closest('[data-sen]'));else A.speak(fx.s)}else A.sayOnce('ssnd',q.w,e.target.closest('[data-sen]'))}return}
    if(e.target.closest('[data-detail]')){const q=hist[pos];if(q)A.openWordSay(q.w);return}
    if(e.target.closest('[data-autosay]')){S.cfg.autoSay=!S.cfg.autoSay;save();draw();return}
    if(e.target.closest('[data-readpick]')&&window.LEARN){LEARN.setCfg('readOnPick',!LEARN.cfg().readOnPick);draw();return}
  });
  A.hSwipe($('qzp'),{
    ok:e=>!$('ws').classList.contains('open'),
    move:dx=>A.dragTo([$('qzBody')],dx),
    end:(dx,ok)=>{if(!ok){A.springBack([$('qzBody')]);return}
      if(dx>0&&pos<=0){A.springBack([$('qzBody')]);A.toast('已经是第一题',1200);return}
      A.slideSwap([$('qzBody')],dx<0?-1:1,()=>go(dx<0?1:-1,true))}
  });
  window.addEventListener('popstate',e=>{const s=e.state||{};if($('qz').classList.contains('open')&&s.sh!=='qz'&&s.sh!=='ws')A.closeSheet('qz')});
  window.addEventListener('pte-game-change',drawRes);
}

function open(scope){
  if(typeof scope==='string'&&scope!==S.cfg.scope){S.cfg.scope=scope;save();hist=[];pos=-1;retry=[]}
  if(!S.cfg.scope){const k=(A.TABS[A.cur]||{}).key;S.cfg.scope=k||'ALL'}
  if(!$('qz').classList.contains('open')){try{history.pushState({sh:'qz'},'')}catch(e){}}
  A.raise('qz');$('qz').classList.add('open');$('qz').setAttribute('aria-hidden','false');
  // coming back to 闯关 after the last question was answered starts a fresh one (an unanswered question stays)
  // 3.5.5: the “nothing left” screen (pos past the last question) tries again too: learning steps and reviews come
  // due while the player is away, and the screen used to stay empty until the range was changed
  const cur=hist[pos];
  if(pos<0||!hist.length||pos>=hist.length||(cur&&cur.picked!==null&&pos===hist.length-1))go(1,true);else{openCurrent();draw()}
}
// while the empty screen is showing, look again every minute and when the app comes back to the front
function recheck(){const el=$('qz');if(el&&el.classList.contains('open')&&hist.length&&pos>=hist.length&&!CilingStore.pending)go(1,true)}
setInterval(recheck,60000);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')setTimeout(recheck,300)});
function close(){if(history.state&&history.state.sh==='qz'){try{history.back();return}catch(e){}}A.closeSheet('qz')}
// The question on screen must be the store's one open question before it can be answered (ADR-002).
function openCurrent(){const q=hist[pos];if(!q||q.picked!==null||CilingStore.pending)return;
  try{CilingStore.issue(q)}catch(e){q.closed=e.message}}
function restart(){hist=[];pos=-1;retry=[];practice=false;go(1,true)}

/* 3.11.1: every right answer moves on after the same pause, whatever the question type (before, 勉强 answers, cleared
   stages and answers followed by a pop-up were left out, which felt random). The pause is set with the ⏩ button beside
   下一题: -1 off, 0 at once (just long enough to see the green), 1000 / 2000 / 3000 ms. Touching the page holds it; swiping
   back shows the question again. */
const PACES=[[0,'立即'],[1000,'1 秒'],[2000,'2 秒'],[3000,'3 秒'],[-1,'手动']];
const pace=()=>{const c=A.LS.get('pte-quiz-cfg',{})||{};return c.nextMs!=null?c.nextMs:c.next===0?-1:1000};
const paceName=()=>(PACES.find(p=>p[0]===pace())||PACES[1])[1];
// 3.11.3 自适应: the pause is worked out per answer in pace.js
const ada=()=>{const c=(A.LS.get('pte-quiz-cfg',{})||{}).ada,D=PACE.DEF;return c?{...D,...c,k:{...D.k,...c.k}}:{...D,on:pace()<0?0:1}};
function setAda(o){load();S.cfg.ada={...ada(),...o};save();drawPace()}
function setPace(v){if(v==='auto'){setAda({on:1});return}load();S.cfg.nextMs=v;S.cfg.ada={...ada(),on:0};save();drawPace()}
const paceLog=()=>{const v=A.LS.get('pte-pace-log',[]);return Array.isArray(v)?v:[]};
const habits=()=>{const s=A.LS.get('pte-pace-learn',null);return s&&s.v===1?s:PACE.blank()};
function observe(e){if(ada().auto!==0)A.LS.set('pte-pace-learn',PACE.learn(habits(),{...e,at:Date.now()}))}
const typeOf=q=>q.lq?q.lq.type:q.mode==='listen'?'listen':'mean';
// x: {r,hz,hard,recall,text,type,w,auto: 自适应 even while 闯关 uses a fixed time}. The answer joins the log after its own pause is worked out.
function paceFor(x){const c=ada(),l=paceLog(),mid=PACE.median(l,x.type),h=habits();A.LS.set('pte-pace-log',[...l,[x.type,Math.round((x.hz||0)/100)/10]].slice(-400));
  if(!c.on&&!x.auto)return{ms:pace(),fixed:1};const t=PACE.stay(PACE.signals({...x,mid,look:c.auto!==0&&h.w[x.w]?h.w[x.w][0]:0}),PACE.readMs(x.text),c,STAYS,h,x.type,/\S\s+\S/.test(x.type.startsWith('h-')?'':x.w||''));STAYS=[...STAYS,t.glance?0:t.ms].slice(-4);return t}
// what there is to take in at a glance: meaning and roots (for 配对 the pairs)
const cardText=q=>{const r=W(q.w);return q.lq&&q.lq.type==='col'?[...$('qzBody').querySelectorAll('.cm-zh,.cm-en')].map(e=>e.innerText).join(' '):[r[0],r[2],typeOf(q)!=='cz'&&!/\s/.test(q.w)&&window.LEARN&&LEARN.rootOf?LEARN.rootOf(q.w):''].join(' ')};
let STAYS=[]; // the last few pauses
let PRE=null; // the word's record and the hesitation, taken just before the answer is saved
/* What the player does with each answered question, for PACE.learn. VIEW is the one on screen: a right answer being shown for
   the first time, or one that moved on by itself and was swiped back to. Only time with the app in front counts; a pop-up
   over it, or more than a minute, says nothing about reading. */
let VIEW=null;const PASSED=new Map();
const viewStart=x=>{VIEW={...x,t0:Date.now(),h0:hiddenMs()}};
setInterval(()=>{if(VIEW&&document.querySelector('.gm-modal,.qz-pick'))VIEW.pop=1},200);
function viewEnd(d){const v=VIEW;VIEW=null;if(!v)return;const T=Date.now()-v.t0-(hiddenMs()-v.h0);
  if(v.back){if(T>=700&&T<60000&&!v.pop)observe({...v,kind:'back',T});return}
  if(autoJump){PASSED.set(v.id,v);if(PASSED.size>20)PASSED.delete(PASSED.keys().next().value);if(!v.pop)observe({...v,kind:'run',T});return}
  if(d>0&&T<60000&&!v.pop)observe({...v,kind:'next',T})}
function viewBack(q){const v=q&&q.picked!==null&&PASSED.get(q.id);if(!v)return;PASSED.delete(q.id);viewStart({...v,back:1,pop:0})} // one lesson per question
function drawPace(t){const b=$('qzPace');if(!b)return;
  if(t&&!t.fixed){b.innerHTML=`<span><small>${t.why?PACE.NAMES[t.why]:t.ms?'看一眼':'很熟'}</small><small><b>${t.ms?(t.ms/1000).toFixed(1)+' 秒':'立即'}</b></small></span>`;return}
  b.innerHTML='<span>⏩<small>'+(ada().on?'自适应':paceName())+'</small></span>'}
function paceSheet(done){
  const m=document.createElement('div');m.className='qz-pick';m.style.zIndex=20000;document.body.appendChild(m); // above 研习阁, which opens it too
  const sel=(id,l,cur)=>`<select data-ad="${id}">${l.map(([v,t])=>`<option value="${v}"${v===cur?' selected':''}>${t}</option>`).join('')}</select>`,LV=[[0,'不看'],[.6,'低'],[1,'中'],[1.4,'高']],TN={mean:'看词选义',listen:'听音',rev:'中译英',tiles:'拼字母',col:'搭配配对',fib:'例句填空',cz:'搭配填空',form:'词形',vn:'词形转换'};
  // what has been learnt so far, in words, once it is worth a tenth
  const learnt=h=>{const o=[],pc=v=>{const p=Math.round((Math.exp(v)-1)*100);return p>0?'多停 '+p+'%':'少停 '+-p+'%'};
    for(const f in h.th)if(Math.abs(h.th[f])>=.1)o.push([PACE.NAMES[f],pc(h.th[f])]);
    for(const t in h.ty){const y=h.ty[t],nm=TN[t]||(t.startsWith('h-')?'研习阁':t);if(y.a>=.2)o.push([nm,'答对也停一下']);else if(Math.abs(y.m)>=.1)o.push([nm,pc(y.m)])}
    const w=Object.values(h.w).filter(v=>v[0]>=.35).length;if(w)o.push(['你回看过的词',w+' 个会多停']);
    return o.length?o.map(([p,q])=>`<p><span>学到：${p}</span><b>${q}</b></p>`).join(''):'<p><span>还在观察，暂时没有要改的</span></p>'};
  const draw=()=>{const x=ada(),f=pace(),n=paceLog().length,mid=PACE.median(paceLog(),'mean'),h=habits(),N=h.n,top=m.firstChild?m.firstChild.scrollTop:0;
    const ex=(t,r,hz,rc,ty)=>{const y=PACE.stay(PACE.signals({r,hz,mid,recall:rc}),3500,x,null,h,ty||'mean');return`<p><span>${t}</span><b>${y.ms?(y.ms/1000).toFixed(1)+' 秒':'立即'}</b></p>`},old={c:12,x:0,b:6},s=v=>Math.round(v*10)/10;
    m.innerHTML=`<div class="qz-pk"><div class="qz-pkh">答对后多久下一题<button data-x>✕</button></div>
     <div class="pc-ch"><button data-pc="auto" class="${x.on?'on':''}">自适应</button>${PACES.map(p=>`<button data-pc="${p[0]}" class="${!x.on&&p[0]===f?'on':''}">${p[1]}</button>`).join('')}</div>
     ${x.on?`<h4 class="pc-h">现在会停多久</h4><div class="pc-t">${ex('熟词，很快选对',old,mid*900)}${ex('熟词，拼字母一次拼对',old,300,null,'tiles')}${ex('搭配配对，很快配完',old,300,null,'col')}${ex(`熟词，想了 ${s(mid*2)} 秒`,old,mid*2000)}${ex(`熟词，想了 ${s(mid*3)} 秒`,old,mid*3000)}${ex('第一次见，很快选对',null,mid*900)}${ex('错过很多次，很快选对',{c:5,x:5,b:3},mid*900)}${ex('第一次见，又想了很久',null,mid*3000)}</div>
     <h4 class="pc-h">各项占多重</h4><div class="pc-t"><p><span>第一次见、还生</span>${sel('fresh',LV,x.k.fresh)}</p><p><span>犹豫</span>${sel('slow',LV,x.k.slow)}</p><p><span>常错</span>${sel('miss',LV,x.k.miss)}</p><p><span>快忘了（遗忘曲线）</span>${sel('fade',LV,x.k.fade)}</p></div>
     <h4 class="pc-h">时长</h4><div class="pc-t"><p><span>整体快慢</span>${sel('sp',[[.5,'更快'],[1,'标准'],[1.5,'慢一点'],[2,'慢很多']],x.sp)}</p><p><span>最多停</span>${sel('max',[1,2,3,4,5,6,8].map(v=>[v*1000,v+' 秒']),x.max)}</p></div>
     <h4 class="pc-h">跟着你的习惯调</h4><div class="pc-t"><p><span>自动学习</span>${sel('auto',[[1,'开'],[0,'关']],x.auto===0?0:1)}</p>${x.auto===0?'':`<p><span>停着时你提前划走</span><b>${N.next} 次</b></p><p><span>你按住多看</span><b>${N.hold} 次</b></p><p><span>跳过后你划回来看</span><b>${N.back} 次</b></p>${learnt(h)}`}</div>
     ${x.auto!==0&&PACE.total(h)?'<button class="pc-rs" data-rs>清掉学到的习惯，重新开始</button>':''}
     <p class="note2">${n<30&&paceLog().filter(v=>v[0]==='mean').length<12?`先按平时想 ${mid} 秒算，多答一些就换成你自己的速度。`:`看词选义你平时想 ${s(mid)} 秒，在这以内不算犹豫；别的题型各算各的。`}切出去、开着弹窗、读长句和听录音的时间都会扣掉。连着几题都要停时会越停越短，不拖节奏。词组题要读的多，最多能停到上限的 1.5 倍。</p>`:`<p class="note2">每道答对的题都停一样久。</p>`}
     <p class="note2">等的时候碰一下屏幕就停住。答错不会跳。</p></div>`;m.firstChild.scrollTop=top};
  draw();
  m.onclick=e=>{if(e.target.closest('[data-rs]')){A.LS.set('pte-pace-learn',PACE.blank((habits().e||0)+1));draw();A.toast('已清掉，从现在重新学',1400);return}
    if(e.target===m||e.target.closest('[data-x]')){m.remove();if(typeof done==='function')done();return}
    const c=e.target.closest('[data-pc]');if(c){setPace(c.dataset.pc==='auto'?'auto':Number(c.dataset.pc));draw()}};
  m.onchange=e=>{const k=e.target.dataset.ad,v=Number(e.target.value);if(!k)return;setAda(k==='sp'||k==='max'||k==='auto'?{[k]:v}:{k:{...ada().k,[k]:v}});draw()};
}
const THINK=PACE.THINK;
THINK.add(()=>{const e=$('qz');if(!e||!e.classList.contains('open')||$('ws').classList.contains('open')||document.getElementById('studyHall'))return null;const q=hist[pos];
  if(!q||q.picked!==null||q.saving||q.lq&&q.lq.pv&&!(q.lqs&&q.lqs.seen))return null;const t=q.lq&&q.lq.type;
  return{key:q.id,host:$('qzBody'),size:t==='col'?q.lq.pairs.length:t==='tiles'?99:1,audio:t==='listen'||!t&&q.mode==='listen'?4000:0}});
let nextT=0,autoJump=false;
function holdNext(){if(!nextT)return;clearTimeout(nextT);nextT=0;const b=$('qzNext');if(b)b.classList.remove('qz-auto')}
function autoNext(q){holdNext();const pre=PRE&&PRE.id===q.id?PRE:{hz:0},t=paceFor({...pre,w:q.w,type:typeOf(q),hard:q.grade===2,text:cardText(q)}),ms=t.ms;drawPace(t);if(!t.fixed)viewStart({id:q.id,w:q.w,type:typeOf(q),top:t.top,ms,capped:t.capped});if(ms<0)return;const b=$('qzNext'),wait=Math.max(450,ms);
  if(ms){void b.offsetWidth;b.style.setProperty('--w',wait+'ms');b.classList.add('qz-auto')}
  if(q.stage&&q.stage.cleared&&wait<2500)A.toast(`第 ${q.stage.n} 关通过 ${'★'.repeat(q.stage.star)}`,1800);
  let late=0,popped=false;
  const fire=()=>{nextT=0;if(hist[pos]!==q||!$('qz').classList.contains('open')||$('ws').classList.contains('open')||document.visibilityState!=='visible'||document.querySelector('#wordTap')){b.classList.remove('qz-auto');return}
    // a level-up or capture pop-up is open: go on once it is closed
    if(document.querySelector('.gm-modal,.qz-pick')){popped=true;b.classList.remove('qz-auto');nextT=setTimeout(fire,150);return}
    // it covered the answer the whole time, so the pause starts over once it is gone, a second at least
    if(popped){popped=false;const w=Math.max(1000,ms);void b.offsetWidth;b.style.setProperty('--w',w+'ms');b.classList.add('qz-auto');nextT=setTimeout(fire,w);return}
    // 自适应 lets the collocation just paired be heard to its end, for a second at most
    if(!t.fixed&&q.lq&&q.lq.type==='col'&&late<1000&&A.sounding()&&!(A.P&&A.P.on)){late+=100;nextT=setTimeout(fire,100);return}
    b.classList.remove('qz-auto');A.slideSwap([$('qzBody')],-1,()=>{if(hist[pos]!==q)return;autoJump=true;try{go(1)}finally{autoJump=false}})};
  nextT=setTimeout(fire,wait)}
function go(d,noAnim,afterTpl){holdNext();drawPace();viewEnd(d);
  // 3.11.0: a spelling being put right is only settled once it is right; moving on before that settles it as wrong
  {const q=hist[pos];if(q&&q.picked===null&&!q.saving&&q.lq&&q.lq.type==='tiles'&&q.lqs&&q.lqs.tries&&!A.known[q.w]){answer(1);return}}
  // 3.1: now and then a template sentence (背模板) comes between two questions, more often in 大杂烩
  if(d>0&&!afterTpl&&pos>=hist.length-1&&hist[pos]&&hist[pos].picked!=null&&window.TPL&&hist[pos].stage&&hist[pos].stage.cleared&&TPL.tick()){TPL.interstitial(()=>go(1,noAnim,true));return}
  if(d>0){
    if(pos<hist.length-1)pos++;
    else{const q=newQuestion();if(!q){pos=hist.length;draw();return}if(lastCheck)q.kc=1;hist.push(q);if(hist.length>300){hist.shift()}pos=hist.length-1}
  }else{if(pos>0)pos--;else{A.toast('已经是第一题',1200);return}}
  openCurrent();
  draw();$('qzScroll').scrollTop=0;if(d<0||pos<hist.length-1)viewBack(hist[pos]);
  const q=hist[pos];if(q&&!q.essayCue&&q.picked===null&&S.cfg.autoSay&&!(q.lq&&q.lq.type==='col'&&q.lq.pv)&&!(A.P&&A.P.on)&&(A.canSay?A.canSay(q.w):A.D.W[q.w])){A.sayOnce('snd',q.w);cue(q)}
}

function drawRow(){$('qzScope').textContent='📚 '+scopeName(S.cfg.scope)+' ▾';$('qzMode').textContent=MODES[S.cfg.mode]+' ▾';drawRes()}
function drawRes(){
  const ms=window.HOME&&HOME.wordMs?HOME.wordMs():0,m=Math.floor(ms/60000);
  // 3.11.9: the time on words; 研习阁 has a clock of its own
  // study time and today's count only; the ball and keys are already shown under each answer
  // 2.7: today's plan (words studied / daily goal; tap for the plan), then study time
  const clk=`<span class="pl-clk">⏱️ <span data-studyclock="ws">${m<60?m+'分':Math.floor(m/60)+'时'+m%60+'分'}</span></span>`;
  $('qzRes').innerHTML=window.PLAN?PLAN.chip(clk):clk;
  const pc=$('qzRes').querySelector('[data-plan]');if(pc)pc.onclick=()=>PLAN.openSheet(()=>{drawRes();if(!hist[pos])go(1,true)})}
function drawKnown(){const q=hist[pos];const k=q&&A.known[q.w];$('qzKnown').textContent=k?'已熟':'熟';$('qzKnown').classList.toggle('pri',!!k)}

function draw(){
  drawRow();drawKnown();
  const q=hist[pos],b=$('qzBody');
  {const n=TALLY.words().n;$('qzTitle').innerHTML=(pos<hist.length-1?'回看':'闯关')+` · 今天 ${n} 题`+(q&&q.fill?'<small> · 补目标</small>':'')}drawStage(q);
  if(!q){const ws=pool();
    // new words are left in this scope but today's new-word quota is used up
    const hasNew=ws.some(w=>!S.rec[w]||S.rec[w].st==='new');
    if(ws.length&&!practice&&hasNew&&window.PLAN&&PLAN.newLeft()<=0){const T=PLAN.todayInfo();
      b.innerHTML=`<div class="qz-empty"><div style="font-size:40px">✅</div><b>今天的新词配额（${T.quota} 个）学完了，到期复习也做完了</b><br>今天完成 ${T.n} 个词${T.reached?'，目标已达成':`，今天的目标 ${T.target}`}${T.going?`；还有 ${T.going} 个词在巩固中，到时间会自动出现，做完也算进目标`:''}。新词放到明天，记得更牢，也不会让以后的复习堆起来。<br><br>
        <button class="ib pri" data-extra>再学 10 个新词</button> <button class="ib" data-practice>提前复习</button> <button class="ib" data-scope2>换个范围</button></div>`;
      b.querySelector('[data-extra]').onclick=()=>{PLAN.addExtra(10);drawRes();go(1)};b.querySelector('[data-practice]').onclick=()=>{practice=true;go(1)};b.querySelector('[data-scope2]').onclick=()=>scopePicker();return}
    if(ws.length&&!practice){const nd=window.VOCAB&&VOCAB.nextDue?VOCAB.nextDue(ws,S.rec):0,mins=Math.max(1,Math.round((nd-Date.now())/60000));
      const when=mins<60?mins+' 分钟':mins<1440?Math.round(mins/60)+' 小时':Math.round(mins/1440)+' 天';
      b.innerHTML=`<div class="qz-empty"><div style="font-size:40px">🌙</div><b>${ws.length>1?'这个范围的 '+ws.length+' 个词都':'这个范围的词'}还没到复习时间</b><br>按记忆曲线，下一个词大约 ${when}后到期。现在复习收益很小。<br><br>
        <button class="ib pri" data-practice>提前练习</button> <button class="ib" data-scope2>换个范围</button>
        <p class="note2" style="margin-top:12px">提前练习不计闯关进度和灵石、经验、捕获、钥匙。提前答对只记作练习，不改变下次复习时间；答错的词会马上重新安排。</p></div>`;
      b.querySelector('[data-practice]').onclick=()=>{practice=true;go(1)};b.querySelector('[data-scope2]').onclick=()=>scopePicker();return}
    b.innerHTML=`<div class="qz-empty">${S.cfg.scope==='INS'?'还没有铭刻词。先去词灵那里领到词灵，它们身上会刻上你还不熟的词。':'这个范围里没有可以出的题了。'}<br>换一个范围试试（点上面的“范围”）。</div>`;return}
  const r=W(q.w),done=q.picked!==null,ok=done&&isOk(q,q.picked),dk=q.picked===-1;
  const hideEn=q.mode==='listen'&&!done;
  let h=q.lq?`<div id="qzLq"></div>`:`<div class="qz-card"><div class="qz-tags">${tagOf(q.w)}${q.kc?'<span class="qz-spot">熟词抽查</span>':q.spot?'<span class="qz-spot">抽查</span>':q.fill?'<span class="qz-spot">补目标</span>':q.practice?'<span class="qz-spot">提前练习</span>':q.rv?'<span class="qz-spot">复习</span>':''}</div>
    <div class="qz-en fit${hideEn?' hide':/\s/.test(r[0])&&!q.essayCue?' ph':''}">${q.essayCue?A.esc(q.essayCue):hideEn?'听读音，选意思':A.esc(r[0])}</div>
    <div class="qz-ipa">${!hideEn&&r[1]&&r[1].trim()?'/'+A.esc(r[1])+'/':''}</div>
    ${q.essayCue&&!done?'':'<button class="qz-say" data-say>▶ 读音</button>'}</div>
   <div class="qz-opts${done?' qz-done':''}">`;
  if(q.lq)h=`<div id="qzLq"></div><div>`;
  // 3.11.1: the answer (and a wrong pick) open up to a second row with the roots in full size; the other options keep just their word
  const rt=o=>{const r=window.LEARN&&LEARN.rootHtml?LEARN.rootHtml(o):'';return r?`<span class="ort">${r}</span>`:''};
  if(!q.lq)q.opts.forEach((o,i)=>{let c='';if(done){if(o===q.w)c=ok?' qz-ok':' qz-good';else if(i===q.picked)c=' qz-bad'}
    h+=`<button class="qz-opt${c}" data-i="${i}"><i>${'ABCD'[i]}</i><span>${A.esc(q.essayCue?W(o)[0]:cnClean(o))}</span><span class="ow">${done?A.esc(q.essayCue?cnClean(o):W(o)[0])+' ›':''}</span>${done&&!q.essayCue&&(o===q.w||i===q.picked)?rt(o):''}</button>`});
  h+=`</div>`;
  if(!done)h+=`<button class="qz-dk" data-dk>🤔 不知道，直接看答案</button>`;
  if(done){
    // a collocation shows the sentence it was asked in (or its first source sentence), the collocation in bold
    const fx=isColl(q.w)?colSent(q):null;
    const sen=fx?fx.html:(r[8]||'').replace(/\*([^*]+)\*/g,'<b>$1</b>');
    h+=`<div class="qz-rev"><div class="qcn">${ok?'✓ 答对了':dk?'💡 答案':'✗ 正确答案'}：${A.esc(r[2])}</div>
      ${(q.lq&&!q.lq.opts||q.essayCue)&&q.lq?.type!=='col'?`<div style="margin-top:10px">${LEARN.rootHtml(q.w)}</div>`:''}${r[5]?`<div class="nt">${A.esc(r[5])}</div>`:''}
      ${sen?`<div class="se wz" lang="en">${sen}</div><div class="sz">${A.esc(fx?fx.zh:r[9]||'')}</div>`:''}
      ${q.kc?`<div class="qz-rw"><span>${q.grade===3?'熟词抽查通过，这个词以后不再出现':'已取消标熟，会重新安排学习'}</span></div>`:''}
      <div class="acts">${sen?'<button class="ib" data-sen>▶ 听例句</button>':''}<button class="ib pri" data-detail>查看完整详情 ›</button></div>
      ${q.ref?'<div class="qz-rw"><span>旧版参考：只供查阅，不记录、不进复习</span></div>':q.practice?'<div class="qz-rw"><span>提前练习：不升记忆盒，不发奖励</span></div>':''}${q.receipt?companion(q):q.reward&&q.reward.length?`<div class="qz-rw">${q.reward.map(x=>`<span>${A.esc(x)}</span>`).join('')}</div>`:''}</div>
      <p class="note2" style="text-align:center;margin-top:10px">点任意选项可以看那个词的详情 · 左滑或点“下一题”继续</p>`;
  }else{
    const ro=window.LEARN?LEARN.cfg().readOnPick:true;
    h+=`<p class="note2" style="text-align:center;margin-top:12px">出题时自动读音：<a href="#" data-autosay onclick="return false">${S.cfg.autoSay?'开':'关'}</a> · 选完自动朗读：<a href="#" data-readpick onclick="return false">${ro?'开':'关'}</a></p>`;
  }
  b.innerHTML=h;
  if(q.lq&&window.LEARN){const st=Object.assign(q.lqs||(q.lqs={}),{done,ok,answer:q.lq.opts?q.picked:null,dk}); // q.lqs keeps pairing progress (which pair was missed) across redraws
    LEARN.render($('qzLq'),q.lq,st,{noAfter:true,noRead:true,keepSay:autoJump, // the word just answered may finish being read

      // pairing settles on the first wrong pair, so leaving halfway cannot wash the miss away
      onChange:s2=>{if(s2.hints)q.hinted=1;if(s2.hard)q.easy=1;if(s2.firstWrong&&q.lq.type!=='tiles'&&q.picked===null&&!q.saving)answer(1)},label:q.kc?'熟词抽查':q.spot?'抽查':q.fill?'补目标':q.practice?'提前练习':q.rv?'复习':'',right:tagName(q.w),onFirst:(ok2,ans)=>answer(q.lq.opts?ans:(ok2?0:1))})}
  A.fitAll(b);
}

function init(){A=window.PTE;load();TALLY.seed();KNOWN.init(A.known);window.addEventListener('pte-rec-change',()=>{S.rec=A.LS.get('pte-quiz-rec',{})});build();if(CilingStore.last){hist=[CilingStore.last.question];pos=0}window.addEventListener('pte-game-change',()=>{if(CilingStore.pending)queueMicrotask(finish)});$('qzOpen').onclick=open;
  window.addEventListener('ciling-rollback',()=>{load();hist.forEach(x=>{x.saving=false});const L=CilingStore.last;if(L){const i=hist.findIndex(v=>v.id===L.question.id);if(i>=0)hist[i]=L.question}if($('qz').classList.contains('open'))draw()})}
if(window.__pteReady)init();else window.addEventListener('pte-ready',init,{once:true});
// 3.7.0: a word removed from every module (or only in hidden ones) is not reviewed or counted
function studied(w){return !(window.VOCAB&&VOCAB.ready&&VOCAB.inStudy)||VOCAB.inStudy(w)}
window.QUIZ={pace,setPace,PACES,ada,setAda,paceFor,observe,habits,paceSheet,_pre:()=>PRE,open,_cur:()=>hist[pos],_pool:()=>pool(),dueCount(){const t=Date.now(),RT=retiredSet(),K=A.known||{};return Object.keys(S.rec).filter(w=>{const r=S.rec[w];return r.st!=='new'&&r.due<=t&&!RT.has(w)&&studied(w)&&!K[w]}).length},wrongCount(){const RT=retiredSet();return Object.keys(S.rec).filter(w=>S.rec[w].x>0&&S.rec[w].b<3&&!RT.has(w)&&studied(w)).length},wrongWords(n){const RT=retiredSet();return Object.keys(S.rec).filter(w=>S.rec[w].x>0&&S.rec[w].b<3&&!RT.has(w)&&studied(w)).sort((a,b)=>S.rec[b].t-S.rec[a].t).slice(0,n||12)},day(){return S.day.d===today()?{n:S.day.n,c:S.day.c}:{n:0,c:0}},stage(){return ST()}};
})();
