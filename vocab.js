/* VOCAB — P0-B vocabulary ecosystem.
   Books: the built-in PTE book (virtual, from words2.json) plus imported books stored in IndexedDB `books`.
   Memory: one record per lemma in IndexedDB `memory`, shared by every book that contains the word.
     s = presentations (seen in the game, counted only when ≥50% visible for 1 s), l = lookups (tapped / opened),
     c / x = quiz right / wrong. Presentations only raise familiarity; mastery comes from the quiz (box ≥ 4).
   Writes: answers are staged inside the quiz settlement transaction (same commit as the reward);
     presentations and lookups are buffered and committed every 15 s or when the page is hidden.
   Switching or importing books never touches the game save (pte-game). */
(function(){
'use strict';
const $=id=>document.getElementById(id);
let A=null,M={},BOOKS={},dirty=new Set(),ready=false,lastUndo=null;
const BUILTIN='pte';
const now=()=>Date.now();
const lower=w=>String(w||'').trim().toLowerCase();
let LOWER=null; // lowercase -> built-in key
function builtinKey(w){if(!LOWER){LOWER={};for(const k of Object.keys(A.D.W))LOWER[lower(k)]=k}return LOWER[lower(w)]}
const cfg=()=>Object.assign({active:[BUILTIN]},A.LS.get('pte-vocab-cfg',{}));
function setCfg(c){A.LS.set('pte-vocab-cfg',c)}

/* ---------- entries ---------- */
const SYN={}; // imported lemma -> W-like row
// 3.13.0: phonetics inside a Chinese meaning (“摘录 ˈekstrækt”, “/eksept/ 除外”) are not shown or read out with it
const IPA='a-zɐ-ʯæðŋθβχøœçˈˌː.()’\\-',IPA1='[ɐ-ʯæðŋθˈˌː]',IPA_RE=new RegExp('（[^（）]*读\\s*[/\\[]?['+IPA+' ]*'+IPA1+'['+IPA+' ]*[/\\]]?）|[/\\[]?['+IPA+']*'+IPA1+'['+IPA+']*[/\\]]?|/[a-zə:.]{3,}/','g');
const noIpa=s=>!/[ɐ-ʯæðŋθˈˌː/]/.test(s)?s:s.replace(IPA_RE,'').replace(/（\s*）|\(\s*\)|\[\s*\]/g,'').replace(/\s{2,}/g,' ').replace(/\s+([，；。、])/g,'$1').trim();
function entry(w){
  if(A.D.W[w])return A.D.W[w];
  if(SYN[w]){const e=SYN[w];if(!e[4]&&window.MEMO&&MEMO[w])e[4]=MEMO[w];return e} // 3.11.0: roots or a memory aid for every word
  return null;
}
function has(w){return !!entry(w)}
function bookList(){
  const out=[{id:BUILTIN,name:'PTE 生词本（内置）',source:'builtin',lemmas:Object.keys(A.D.W)}];
  for(const b of Object.values(BOOKS))if(!RETIRED.has(b.id))out.push({id:b.id,name:b.name,source:'import',createdAt:b.createdAt,lemmas:b.rows.map(r=>r.k)});
  return out;
}
/* 3.3.1: the old 38-essay word book is superseded by the 研习阁 WE cards. It stays installed as a reference (研习阁 →
   旧版参考) with its records kept, but its words leave 大杂烩, the due-review queue, the daily plan and the expeditions.
   A word that another book or the built-in list also holds is not affected. The list is cached in pte-retired so the
   daily plan can leave these words out before the books have loaded. */
const RETIRED=new Set(['m-essay-38']);
let RET=null,RETV='';
function retiredWords(){const v=Object.keys(BOOKS).map(id=>id+':'+((BOOKS[id]&&BOOKS[id].rows)||[]).length).join();if(RET&&RETV===v)return RET;
  const keep=new Set(Object.keys(A.D.W));for(const b of Object.values(BOOKS))if(!RETIRED.has(b.id))for(const r of b.rows)keep.add(r.k);
  const out=new Set();for(const id of RETIRED){const b=BOOKS[id];if(b)for(const r of b.rows)if(!keep.has(r.k))out.add(r.k)}
  RET=out;RETV=v;if(ready){const old=A.LS.get('pte-retired',[]);if(old.length!==out.size||old.some(w=>!out.has(w)))A.LS.set('pte-retired',[...out])}return out}
function lemmas(bookId){if(bookId===BUILTIN)return Object.keys(A.D.W);const b=BOOKS[bookId];return b?b.rows.map(r=>r.k):[]}
// 3.7.0: only studied words (the built-in book used to bring the whole dictionary, deleted and hidden words included)
function activeLemmas(){const c=cfg(),s=new Set();for(const id of c.active)if(!RETIRED.has(id))for(const w of lemmas(id))if(inStudy(w))s.add(w);if(!s.size)for(const w of studySet())s.add(w);return [...s]}
function studyLemmas(bookId){return bookId?lemmas(bookId).filter(inStudy):activeLemmas()}
// VN: verb ↔ noun partners from study material (reduce → reduction), for the 词形互换 question
const VN={};
// FX: source sentences of a collocation (FIB 固定搭配): [{s, zh, h:[[start,end]…] the collocation's words, b:[[start,end,class]…] blankable words}]
const FX={};
function indexBook(b){
  for(const r of b.rows){
    if(r.vn)VN[r.k]=r.vn;
    if(Array.isArray(r.fx)&&r.fx.length)FX[r.k]=r.fx;
    if(A.D.W[r.k])continue;
    const cn=noIpa((r.senses||[]).join('；'));
    SYN[r.k]=[r.word,r.ipa||'',cn,'',rtText(r.rt),r.colzh?`搭配：${r.col}（${r.colzh}）`:(r.note||''),r.col||'','','','',[],['BOOK'],{book:b.id,rt:r.rt||null,topic:r.topic||''}];
  }
}

/* ---------- memory ---------- */
function mem(w){return M[w]||(M[w]={w,s:0,l:0,c:0,x:0,ts:0,ta:0})}
function touch(w){dirty.add(w)}
let REC=null,REC_AT=0;
function recs(){if(!REC||now()-REC_AT>3000){REC=A.LS.get('pte-quiz-rec',{});REC_AT=now()}return REC}
function learned(w){const r=recs()[w];return !!(r&&r.b>=4)}
function weakScore(w){const m=M[w],r=recs()[w];let sc=0;
  if(r){sc+=(5-r.b)*2+r.x*2-r.c*0.5}else sc+=4; // never answered counts as fairly weak
  if(m){sc+=Math.min(m.l,6)*0.6;sc-=Math.min(m.s,30)*0.05}
  return sc}
function isWeakish(w){const m=M[w],r=recs()[w];return (r&&r.x>0&&r.b<3)||(m&&m.l>=3&&(!r||r.b<3))}
let FOCUS=new Set();
// strict (default): never returns a mastered word — inscriptions rely on this so a mastered word cannot awaken a creature twice
function pickWeak(n,exclude,bookId,allowLearned){
  exclude=exclude||new Set();
  const src=bookId&&(bookId===BUILTIN||BOOKS[bookId])?lemmas(bookId):activeLemmas();
  const kn=A.known||{};let pool=src.filter(w=>!exclude.has(w)&&!learned(w)&&!kn[w]);if(!pool.length&&allowLearned){pool=src.filter(w=>!exclude.has(w)&&!kn[w]);if(!pool.length)pool=src.filter(w=>!exclude.has(w))}
  pool.sort((a,b)=>weakScore(b)-weakScore(a));
  const top=pool.slice(0,Math.max(30,n*6)),out=[];
  while(out.length<n&&top.length){out.push(top.splice(Math.floor(Math.random()*Math.min(top.length,12)),1)[0])}
  return out;
}
function bookCov(bookId){const ls=lemmas(bookId),r=recs(),kn=A.known||{};let seen=0,lr=0;for(const w of ls){const m=M[w];if(r[w]||(m&&(m.s||m.l)))seen++;if(mastered(w,r[w],kn))lr++}return{n:ls.length,seen:ls.length?seen/ls.length:0,learned:ls.length?lr/ls.length:0}}
function meaning(w){return shortCn(w)}
// 3.1 home progress: over every word the app studies (built-in book + visible modules): 接触过 = answered, seen in the game
// or looked up; 熟 = marked 熟 or held for a day or more in the review schedule
function progress(){const ws=allWords(),r=recs(),kn=A.known||{};let seen=0,ok=0;const by={3:{n:0,ok:0},2:{n:0,ok:0},1:{n:0,ok:0}};
  for(const w of ws){const m=M[w],l=levelOf(w),k=mastered(w,r[w],kn);by[l].n++;if(r[w]||(m&&(m.s||m.l))||kn[w])seen++;if(k){ok++;by[l].ok++}}
  return{n:ws.length,seen,ok,by}}
// a recognition answer outside the quiz (battle spell): memory only, its own commit
function record(w,ok){if(!has(w))return;try{CilingStore.atomic(()=>{answered(w,ok);if(window.TALLY)TALLY.add(ok)})}catch(e){}}
// evidence per dimension (mean / listen / ortho / col / ctx / form), from game questions; formal quiz boxes stay separate
// memory changes inside a transaction work on a copy and replace M[w] only when the transaction commits
const cp=o=>JSON.parse(JSON.stringify(o));
// 2.7.3: a failed write is no longer swallowed: it fails the whole answer it belongs to
function recordDim(w,dim,ok,src){if(!has(w))return;CilingStore.atomic(()=>{const m=cp(mem(w));const d=(m.d=m.d||{});const v=(d[dim]=d[dim]||[0,0]);v[ok?0:1]++;m.tg=now();if(ok)(m.dl=m.dl||{})[dim]=now();else (m.dx=m.dx||{})[dim]=now();CilingStore.stage('memory',w,m);CilingStore.onCommit(()=>{M[w]=m})})}
let LAST_SPOT=false,LAST_PRACTICE=false,LAST_FILL=false;
// called inside the quiz settlement transaction
function answered(w,ok,dim,independent){const m=cp(mem(w));if(dim){const d=m.d||(m.d={});const count=d[dim]||(d[dim]=[0,0]);count[independent?0:1]++;m.tg=now();if(independent)(m.dl=m.dl||{})[dim]=now();if(!ok)(m.dx=m.dx||{})[dim]=now()}if(ok)m.c++;else m.x++;m.ta=now();CilingStore.stage('memory',w,m);CilingStore.onCommit(()=>{M[w]=m})}
const lastP={};
function present(w,kind){if(!has(w))return;const t=now();if(lastP[w]&&t-lastP[w]<60000)return;lastP[w]=t;const m=mem(w);m.s++;m.ts=t;(m.k=m.k||{})[kind||'ui']=(m.k[kind||'ui']||0)+1;touch(w)}
function lookup(w,kind){if(!has(w))return;const m=mem(w);m.l++;m.tl=now();touch(w)}
function flush(){if(!dirty.size||!ready)return;const ws=[...dirty];dirty.clear();
  try{CilingStore.atomic(()=>{for(const w of ws)CilingStore.stage('memory',w,M[w])})}catch(e){ws.forEach(w=>dirty.add(w))}}

/* ---------- scheduler (2.7, with plan.js) ----------
   1) words in their learning steps (5 / 30 minutes) that are due come first;
   2) then due reviews and new words are mixed in proportion to what is left today (new words only while today's
      new-word quota lasts); due reviews are ordered by recall probability, the most likely to be forgotten first;
   3) a well-known word that is not due can come up as a spot check (at most 6% of picks, never twice within 15);
   4) nothing eligible → null; opts.practice then gives the not-due word due soonest. */
let sinceSpot=99,STEPRUN=0; // STEPRUN: learning steps picked in a row
function schedule(pool,recent,rec,t,opts){
  opts=opts||{};LAST_SPOT=false;LAST_PRACTICE=false;LAST_FILL=false;
  const P=window.PLAN,isNew=w=>{const r=rec[w];return !r||r.st==='new'};
  const eligible=w=>{const r=rec[w];return !r||r.due<=t};
  // a learning step that is due comes first, looked up in the whole pool (the recent-words filter never hides it)
  const isStep=w=>{const r=rec[w];return !!r&&(r.st==='learn'||r.st==='relearn'||(!r.st&&r.b>0&&r.b<3))&&r.due<=t};
  const last=recent[recent.length-1],lastDue=!opts.practice&&last&&pool.includes(last)&&isStep(last)?last:null;
  const stepDue=pool.filter(w=>isStep(w)&&w!==last);
  // 3.5.5: steps and the rest take turns. A step is a word already counted for today, so after a break (a video, 40
  // minutes) every word learnt earlier was due at once and the next hundred questions were all steps: the day's count
  // stood still and no new word or review came up. Now at most one step in a row while a review or a new word waits;
  // a step answered some minutes late is still a short-term step (plan.js grades lateness under a day the same way).
  const newLeft0=()=>P?P.newLeft():Infinity;
  const others=()=>pool.some(w=>!recent.includes(w)&&!isStep(w)&&(isNew(w)?newLeft0()>0:(rec[w].due<=t)));
  if(stepDue.length&&!opts.practice&&!(STEPRUN>=1&&others())){stepDue.sort((a,b)=>rec[a].due-rec[b].due);sinceSpot++;STEPRUN++;return stepDue[0]}
  let cand=pool.filter(w=>!recent.includes(w));
  if(!cand.some(eligible)){const pe=pool.filter(eligible);if(pe.length)cand=pe} // a tiny book: a due word may repeat right away
  const newLeft=P?P.newLeft():Infinity;
  const L=[],R=[],N=[],rest=[];
  for(const w of cand){const r=rec[w];
    if(isNew(w)){(newLeft>0||opts.anyNew?N:rest).push(w);continue}
    if(r.due>t){rest.push(w);continue}
    if(r.st==='learn'||r.st==='relearn'||(!r.st&&r.b<3))L.push(w);else R.push(w)}
  const any=L.length+R.length+N.length;
  // spot checks are spaced by questions actually shown (one count per real pick, not per call)
  if(any&&!opts.practice)sinceSpot++;
  // 3.7.0: a 拼写 word that is well known but not yet spelt is checked first (and twice as often), so it gets its
  // spelling question instead of waiting weeks for its next review
  // 3.10.0: only while a spelling question may come up (LEARN.spellOpen spaces them out)
  const unspelt=window.LEARN&&LEARN.spellOpen&&!LEARN.spellOpen()?[]:rest.filter(w=>rec[w]&&rec[w].b>=4&&!isNew(w)&&levelOf(w)===3&&!spellOK(w));
  if(any&&sinceSpot>=(unspelt.length?8:15)&&Math.random()<(unspelt.length?0.12:0.06)){const sc=unspelt.length?unspelt:rest.filter(w=>rec[w]&&rec[w].b>=4&&!isNew(w));if(sc.length){LAST_SPOT=true;sinceSpot=0;STEPRUN=0;return sc[Math.floor(Math.random()*sc.length)]}}
  // the word just shown already has its step due: a review may go in between, a new word may not
  if(lastDue&&!L.length&&!R.length){sinceSpot+=any?0:1;STEPRUN++;return lastDue}
  if(!any){
    // 3.5.5: today's reviews and new words are done but the goal is not reached yet (a goal of 80 with 43 reviews due and
    // 32 new words used to stop at 75). Keep going with seen words not studied today, due soonest first. They count for
    // the goal and the rewards like any question; a right answer before the due date leaves the schedule alone (plan.js).
    if(!opts.practice&&P&&P.fillLeft&&P.fillLeft()>0){
      const F=pool.filter(w=>!isNew(w)&&!recent.includes(w)&&!P.countedToday(w));
      if(F.length){F.sort((a,b)=>(rec[a].due||0)-(rec[b].due||0));LAST_FILL=true;sinceSpot++;STEPRUN=0;return F[0]}}
    if(!opts.practice)return null;
    // early practice only ever offers words already seen; new words wait for the quota (or 再学 10 个)
    // 3.9.3: not words in their learning steps (they come back on time by themselves, and answering them early changes
    // nothing — practice used to cycle through the same four in-progress words with the day's count standing still);
    // words not yet completed today first, so each right answer also counts for the goal
    const stepping=w=>rec[w]&&(rec[w].st==='learn'||rec[w].st==='relearn');
    const Q=rest.filter(w=>!isNew(w)&&!stepping(w));const open=P&&P.completedToday?Q.filter(w=>!P.completedToday(w)):Q;
    const pick=open.length?open:Q.length?Q:pool.filter(w=>!isNew(w));if(!pick.length)return null;
    const g=w=>rec[w]||{b:0,due:0};pick.sort((a,b)=>g(a).due-g(b).due);LAST_PRACTICE=!!pick[0];return pick[0]||null}
  if(L.length&&!(STEPRUN>=1&&(R.length||N.length))){L.sort((a,b)=>rec[a].due-rec[b].due);STEPRUN++;return L[0]}
  // inscribed words (FOCUS) and words with several misses go first among the reviews
  // 3.7.0: 拼写 words first, then 听读, then 看懂 (by requirement level), most likely forgotten first within a level
  const pr=w=>(FOCUS.has(w)?-1:0)+(P?P.recall(rec[w],t):0)-((rec[w].lapses||0)>=2||isWeakish(w)?0.2:0)-levelOf(w);
  const takeNew=!lastDue&&N.length&&(!R.length||Math.random()<Math.min(newLeft,N.length)/(Math.min(newLeft,N.length)+R.length));
  // new words: a requirement level is drawn 6 : 3 : 1 (拼写 : 听读 : 看懂) among the levels that still have new words
  if(takeNew){const f=N.filter(w=>FOCUS.has(w));let src=f.length?f:N;
    if(!f.length){const G={3:[],2:[],1:[]};for(const w of N)G[levelOf(w)].push(w);const lv=[3,2,1].filter(l=>G[l].length),wt={3:6,2:3,1:1};
      let x=Math.random()*lv.reduce((a,l)=>a+wt[l],0);for(const l of lv){x-=wt[l];if(x<0){src=G[l];break}}}
    STEPRUN=0;return src[Math.floor(Math.random()*src.length)]}
  if(!R.length){L.sort((a,b)=>rec[a].due-rec[b].due);STEPRUN++;return L[0]} // only steps were left after all
  R.sort((a,b)=>pr(a)-pr(b));STEPRUN=0;return R[0];
}
// next due time in a word set (for the “nothing due” screen)
function nextDue(pool,rec){let m=Infinity;for(const w of pool){const r=rec[w];if(!r)return 0;if(r.due<m)m=r.due}return m}

/* ---------- chips: inscription words, tap to hear, Chinese fades with exposure ---------- */
// short Chinese gloss for chips: first sense only, no part of speech and no bracketed notes (pronunciation hints etc.)
function shortCn(w){const e=entry(w);return e?String(e[2]||'').replace(/[（(][^）)]*[）)]/g,'').replace(/\b(n|v|vt|vi|adj|adv|prep|conj|pron|phr|abbr|num|int|aux)\.\s*/g,'').replace(/^[\/／\s]+/,'').split(/[；;，,\s]/).filter(Boolean)[0]||'':''}
function chip(w,kind){
  const e=entry(w);if(!e)return '';const fade=''; // 2.6.7: every chip shows its Chinese the same way (no fading by exposure)
  return `<span class="vw ${fade}" data-vw="${A.esc(w)}" data-k="${kind||'ui'}"><b>${A.esc(e[0])}</b><i>${A.esc(shortCn(w))}</i></span>`;
}
const m0=w=>has(w);
function onChipClick(e){
  const c=e.target.closest('[data-vw]');if(!c)return;e.stopPropagation();
  const w=c.dataset.vw;
  // blue English → hear it; Chinese (or a faded chip) → the word page with IPA, collocations, example
  // 2.7.1: the listen zone runs from the chip's left edge to halfway between the English and the Chinese (never less
  // than the left third), with a taller touch area above and below;
  // the rest opens the word page. Decided by where the finger lands, so a slightly-off tap still plays the sound.
  const b=c.querySelector('b'),i=c.querySelector('i'),r=c.getBoundingClientRect(),br=b?b.getBoundingClientRect():r,ir=i?i.getBoundingClientRect():null;
  const cut=Math.max((ir?(br.right+ir.left)/2:br.right+10)-r.left,r.width/3),x=(e.clientX||0)-r.left;
  if((A.canSay?A.canSay(w):A.D.W[w])&&(e.target.closest('b')||(x>=0&&x<=cut))){e.preventDefault();A.sayOnce('snd',w);if(m0(w))present(w,'tap');return}
  lookup(w,c.dataset.k);
  if(A.D.W[w])A.openWord(w,true);else showEntry(w);
}
// visibility evidence: ≥50% of the chip on screen continuously for 1 s
let io=null;const timers=new WeakMap(),counted=new WeakSet();
function watch(el){if(!io||counted.has(el))return;io.observe(el)}
function setupObserver(){
  if(!('IntersectionObserver' in window))return;
  io=new IntersectionObserver(es=>{for(const en of es){const el=en.target;
    if(en.isIntersecting&&en.intersectionRatio>=0.5){if(!timers.has(el))timers.set(el,setTimeout(()=>{timers.delete(el);if(document.visibilityState!=='visible'||!el.isConnected)return;counted.add(el);io.unobserve(el);present(el.dataset.vw,el.dataset.k)},1000))}
    else{const t=timers.get(el);if(t){clearTimeout(t);timers.delete(el)}}}},{threshold:[0,0.5,1]});
  new MutationObserver(ms=>{for(const m of ms)for(const n of m.addedNodes){if(n.nodeType!==1)continue;if(n.matches&&n.matches('[data-vw]'))watch(n);n.querySelectorAll&&n.querySelectorAll('[data-vw]').forEach(watch)}}).observe(document.body,{childList:true,subtree:true});
  document.querySelectorAll('[data-vw]').forEach(watch);
}

/* ---------- word profile (shown in the detail sheet) ---------- */
function profileHtml(w){
  const m=M[w]||{s:0,l:0,c:0,x:0},r=recs()[w],books=inMods(w).map(modName);
  const state=r?(r.b>=4?'长期复习中':r.x>0&&r.b<3?'薄弱':'复习中'):'新词';
  return `<div class="sec"><h3>我的记录</h3><span class="n">${state}</span></div><div class="vprof">
    <span>游戏里看到 <b>${m.s}</b> 次</span><span>查词 <b>${m.l}</b> 次</span><span>测验 对 <b>${m.c}</b> / 错 <b>${m.x}</b></span>${r?`<span>复习阶段 <b>${r.b}</b>/5</span>`:''}
    <span>所在模块：${books.map(A.esc).join('、')||'—'}</span></div>`;
}

/* ---------- import ---------- */
function parse(text,look){ // look(word) → dictionary data {word, ipa, cn, rt} for words given without a meaning
  const lines=String(text).replace(/\r/g,'').split('\n'),rows=[],errors=[],map=new Map(),extra={};let dup=0,merged=0,shared=0,skippedHeader=false;
  lines.forEach((raw,i)=>{
    const line=raw.trim();if(!line||line.startsWith('#'))return;
    if(i===0&&/^(word|单词)\b/i.test(line)&&/(meaning|释义|中文|意思|translation|definition|chinese)/i.test(line)){skippedHeader=true;return}
    let m=line.match(/^([A-Za-z][A-Za-z'’\- .]{0,48}?)\s*(?:\t|,|，|\s-\s|\s=\s)\s*(.+)$/)||line.match(/^([A-Za-z][A-Za-z'’\-]{0,40})\s+(.+)$/);
    let word,meaning;
    if(m){word=m[1].trim();meaning=m[2].trim().replace(/^["']|["']$/g,'')}
    else if(/^[A-Za-z][A-Za-z'’\- ]{0,48}$/.test(line)){word=line;const k=builtinKey(word),d=!k&&look&&look(word);if(k){meaning=A.D.W[k][2]}else if(d&&d.cn){meaning=String(d.cn).split('\n')[0];extra[lower(word)]=d}else{errors.push({line:i+1,text:line,why:'只有单词，没有中文释义（内置词库和词典里都没找到）',only:word});return}}
    else{errors.push({line:i+1,text:line.slice(0,60),why:/[A-Za-z]/.test(line)?'格式无法识别：请用“单词,释义”或“单词<Tab>释义”':'没有英文单词'});return}
    if(!/[^\x00-\x7f]/.test(meaning)&&meaning.length<2){errors.push({line:i+1,text:line,why:'释义太短'});return}
    const k=builtinKey(word)||lower(word);
    if(map.has(k)){const r=map.get(k);if(r.senses.includes(meaning)){dup++}else{r.senses.push(meaning);merged++}return}
    const r={k,word,senses:[meaning],line:i+1,builtin:!!builtinKey(word)};const ex=extra[lower(word)];if(ex){if(ex.ipa)r.ipa=ex.ipa;if(ex.rt)r.rt=ex.rt}
    if(r.builtin||Object.values(BOOKS).some(b=>b.rows.some(x=>x.k===k)))shared++;
    map.set(k,r);rows.push(r);
  });
  return{rows,errors,dup,merged,shared,skippedHeader};
}
function importBook(name,parsed){
  const id='b'+now().toString(36);
  const b={id,name:name||('导入词书 '+new Date().toLocaleDateString()),createdAt:now(),updatedAt:now(),source:'import',rows:parsed.rows.map(r=>Object.assign({k:r.k,word:r.word,senses:r.senses},r.ipa?{ipa:r.ipa}:{},r.rt?{rt:r.rt}:{}))};
  CilingStore.atomic(()=>{CilingStore.stage('books',id,b);const c=cfg();if(!c.active.includes(id))c.active.push(id);setCfg(c)});
  BOOKS[id]=b;indexBook(b);lastUndo={id,at:now()};fire();return b;
}
function removeBook(id){
  {const b=BOOKS[id];if(b&&b.source==='material')GONE_MAT[id]={name:b.name,file:b.matFile||id.replace(/^m-/,'')}}
  if(!BOOKS[id])return;
  // 3.0: a deleted book leaves a dated marker, so cloud sync does not bring it back from another device
  CilingStore.atomic(()=>{CilingStore.stage('books',id,{id,deleted:1,updatedAt:now()});const c=cfg();c.active=c.active.filter(x=>x!==id);if(!c.active.length)c.active=[BUILTIN];setCfg(c)});
  for(const r of BOOKS[id].rows){if(SYN[r.k]&&SYN[r.k][12]&&SYN[r.k][12].book===id)delete SYN[r.k];if(r.fx)delete FX[r.k]}
  delete BOOKS[id];
  for(const b of Object.values(BOOKS))indexBook(b); // words shared with another imported book come back
  applyMods();fire();
}


/* ---------- modules (3.0) ----------
   Every word list is a module. The five built-in PTE sections (RA / FIB / WFD / SST / 拖拽) can be renamed, hidden,
   and have words added, removed or moved (恢复默认 brings the original list back). The user's own modules are the books
   in IndexedDB: created empty, imported, or filled from the dictionary. pte-mods keeps the built-in overrides, names,
   hidden flags, each module's question focus, the order, and the entries of dictionary words added to built-in modules. */
const SECS=['RA','FIB','WFD','SST','DRAG'],SEC_DEF={RA:'RA',FIB:'FIB',WFD:'WFD',SST:'SST',DRAG:'拖拽'};
const FOCUS_NAME={'':'均衡',RA:'听读为主',FIB:'搭配语境为主',WFD:'拼写听写为主',SST:'听力拼写为主',DRAG:'词形语境为主',WE:'写作拼写为主'};
function rtText(rt){if(!rt)return '';if(typeof rt==='string')return rt;
  const parts=rt.filter(x=>x[2]!=='n').map(x=>x[1]?`${x[0]}(${x[1]})`:x[0]),note=rt.find(x=>x[2]==='n');return parts.join('+')+(note?' → '+note[1]:'')}
const modsCfg=()=>{const m=A.LS.get('pte-mods',{})||{};for(const k of ['name','hidden','focus','add','del','xw','req'])m[k]=m[k]||{};m.order=m.order||[];return m};
let L0=null;
const xwRow=(k,x)=>[x.word||k,x.ipa||'',x.cn||'','',rtText(x.rt),'','','','','',[],[],{xw:1,rt:x.rt||null}];
function applyMods(){STUDY=null;
  const D=A.D;if(!D||!D.L)return;if(!L0)L0=JSON.parse(JSON.stringify(D.L));const m=modsCfg();
  for(const k in SYN)if(SYN[k][12]&&SYN[k][12].xw&&!m.xw[k])delete SYN[k];
  for(const k in m.xw)if(!D.W[k]&&!(SYN[k]&&SYN[k][12]&&SYN[k][12].book))SYN[k]=xwRow(k,m.xw[k]);
  for(const s of SECS){const del=new Set(m.del[s]||[]),out=(L0[s]||[]).filter(w=>!del.has(w));
    for(const w of m.add[s]||[])if(!out.includes(w)&&(D.W[w]||SYN[w]))out.push(w);D.L[s]=out}
}
let fireT=0;function fire(){STUDY=null;clearTimeout(fireT);fireT=setTimeout(()=>window.dispatchEvent(new Event('vocab-mods')),0)}
function saveMods(m){A.LS.set('pte-mods',m);applyMods();fire()}
const keyOf=w=>builtinKey(w)||lower(w);
function modules(){
  const m=modsCfg(),out=[];
  for(const s of SECS)out.push({id:s,kind:'sec',name:m.name[s]||SEC_DEF[s],def:SEC_DEF[s],hidden:!!m.hidden[s],focus:s,
    edited:!!((m.add[s]||[]).length||(m.del[s]||[]).length||m.name[s]),removed:(m.del[s]||[]).length,words:(A.D.L[s]||[]).slice()});
  const bs=Object.values(BOOKS).sort((a,b)=>(a.createdAt||0)-(b.createdAt||0));
  for(const b of bs)out.push({id:b.id,kind:'book',name:b.name,retired:RETIRED.has(b.id),hidden:!!m.hidden[b.id],focus:m.focus[b.id]||'',src:b.source||'user',words:b.rows.map(r=>r.k)});
  const ord=m.order.filter(id=>out.some(x=>x.id===id));
  const rank=x=>{const i=ord.indexOf(x.id);return i>=0?i:1000+out.indexOf(x)};
  return out.sort((a,b)=>rank(a)-rank(b));
}
const modById=id=>modules().find(x=>x.id===id);
function inMods(w){const k=keyOf(w);return modules().filter(x=>x.words.includes(k)).map(x=>x.id)}
// data: {word, ipa, cn, rt} for a word that is not in the built-in book (from the dictionary)
function dataOf(k){const e=entry(k);if(!e)return null;return{word:e[0],ipa:e[1],cn:e[2],rt:(e[12]&&e[12].rt)||e[4]||null}}
function addWord(id,w,data){
  const k=keyOf(w);
  if(SECS.includes(id)){const m=modsCfg();
    if((m.del[id]||[]).includes(k))m.del[id]=m.del[id].filter(x=>x!==k);
    if(!(L0[id]||[]).includes(k)&&!(m.add[id]||[]).includes(k))(m.add[id]=m.add[id]||[]).push(k);
    if(!A.D.W[k]){const d=data||dataOf(k);if(!d)return false;m.xw[k]={word:d.word||w,ipa:d.ipa||'',cn:d.cn||'',rt:d.rt||null}}
    saveMods(m);return true}
  const b=BOOKS[id];if(!b)return false;if(b.rows.some(r=>r.k===k))return true;
  let row;if(A.D.W[k])row={k,word:A.D.W[k][0],senses:[A.D.W[k][2]]};
  else{const d=data||dataOf(k);if(!d)return false;row={k,word:d.word||w,senses:[d.cn||''],ipa:d.ipa||''};if(d.rt)row.rt=d.rt}
  row.at=now();const gone=Object.assign({},b.gone||{});delete gone[k];
  const nb=Object.assign({},b,{rows:b.rows.concat([row]),gone,updatedAt:now()});
  CilingStore.atomic(()=>CilingStore.stage('books',id,nb));BOOKS[id]=nb;indexBook(nb);fire();return true}
function removeWord(id,w){
  const k=keyOf(w);
  if(SECS.includes(id)){const m=modsCfg();m.add[id]=(m.add[id]||[]).filter(x=>x!==k);
    if((L0[id]||[]).includes(k)&&!(m.del[id]||[]).includes(k))(m.del[id]=m.del[id]||[]).push(k);
    if(m.xw[k]&&!SECS.some(s=>(m.add[s]||[]).includes(k)))delete m.xw[k];
    saveMods(m);return true}
  const b=BOOKS[id];if(!b)return false;const nb=Object.assign({},b,{rows:b.rows.filter(r=>r.k!==k),gone:Object.assign({},b.gone||{},{[k]:now()}),updatedAt:now()});
  CilingStore.atomic(()=>CilingStore.stage('books',id,nb));BOOKS[id]=nb;
  if(SYN[k]&&SYN[k][12]&&SYN[k][12].book===id){delete SYN[k];delete FX[k];for(const o of Object.values(BOOKS))indexBook(o);applyMods()}
  fire();return true}
function moveWord(from,to,w){const k=keyOf(w),d=A.D.W[k]?null:dataOf(k);if(!addWord(to,k,d))return false;if(from!==to)removeWord(from,k);return true}
function createModule(name,focus){
  const id='b'+now().toString(36),b={id,name:name||'新模块',createdAt:now(),updatedAt:now(),source:'user',rows:[]};
  CilingStore.atomic(()=>{CilingStore.stage('books',id,b);const c=cfg();if(!c.active.includes(id))c.active.push(id);setCfg(c)});
  BOOKS[id]=b;if(focus){const m=modsCfg();m.focus[id]=focus;A.LS.set('pte-mods',m)}fire();return b}
function renameModule(id,name){name=String(name||'').trim().slice(0,24);if(!name)return false;
  if(SECS.includes(id)){const m=modsCfg();if(name===SEC_DEF[id])delete m.name[id];else m.name[id]=name;saveMods(m);return true}
  const b=BOOKS[id];if(!b)return false;const nb=Object.assign({},b,{name,updatedAt:now()});CilingStore.atomic(()=>CilingStore.stage('books',id,nb));BOOKS[id]=nb;fire();return true}
function setHidden(id,v){const m=modsCfg();if(v)m.hidden[id]=1;else delete m.hidden[id];saveMods(m)}
// a module word's question focus (WE 写作词 → WE); built-in words follow their section instead
function focusOfWord(w){const m=modsCfg();for(const b of Object.values(BOOKS))if(m.focus[b.id]&&!m.hidden[b.id]&&b.rows.some(r=>r.k===w))return m.focus[b.id];return ''}
function setFocus(id,f){const m=modsCfg();if(f)m.focus[id]=f;else delete m.focus[id];saveMods(m)}
function focusOf(id){if(SECS.includes(id))return id;return modsCfg().focus[id]||''}
function moveModule(id,dir){const ids=modules().map(x=>x.id),i=ids.indexOf(id),j=i+dir;if(i<0||j<0||j>=ids.length)return;[ids[i],ids[j]]=[ids[j],ids[i]];const m=modsCfg();m.order=ids;saveMods(m)}
function resetSec(id){const m=modsCfg();for(const k of ['name','hidden'])delete m[k][id];
  for(const w of m.add[id]||[])if(m.xw[w]&&!SECS.some(s=>s!==id&&(m.add[s]||[]).includes(w)))delete m.xw[w];
  delete m.add[id];delete m.del[id];saveMods(m)}
function modName(id){const x=modById(id);return x?x.name:id}
// 3.1: study material shipped with the app (materials/<name>.json) becomes a module once; a fixed id means two devices
// make the same module (cloud sync joins it), and a module the user deleted stays deleted. A newer material version
// adds its new words to the existing module and leaves the user's removals alone.
const MATERIALS=['we','fibcol','essay'];
const GONE_MAT={};
async function installMaterials(ids,only,force){
  for(const name of only?[only]:MATERIALS){let m;try{const r=await fetch('materials/'+name+'.json');if(!r.ok)continue;m=await r.json()}catch(e){continue}
    const old=BOOKS[m.id];
    if(!old&&ids.has(m.id)&&!force){if(!RETIRED.has(m.id))GONE_MAT[m.id]={name:m.name,file:name};continue} // deleted by the user (a dated marker is kept); the retired book is not offered back (3.7.0)
    delete GONE_MAT[m.id];
    if(old&&(old.matVer||0)>=m.ver)continue;
    if(force)CilingStore.atomic(()=>{const c=cfg();if(!c.active.includes(m.id))c.active.push(m.id);setCfg(c)});
    const rows=old?old.rows.slice():[],have=new Set(rows.map(r=>r.k)),gone=(old&&old.gone)||{};
    for(const r of m.rows)if(!have.has(r.k)&&!gone[r.k])rows.push(Object.assign({at:0},r));
    // 3.11.0: rows that are already there take the new example sentences
    if(old){const N={};for(const r of m.rows)N[r.k]=r;for(let i=0;i<rows.length;i++){const n=N[rows[i].k];if(n&&n.fx)rows[i]=Object.assign({},rows[i],{fx:n.fx})}}
    const b=Object.assign({},old||{id:m.id,name:m.name,createdAt:now(),source:'material'},{rows,matVer:m.ver,matFile:name,updatedAt:now()});
    CilingStore.atomic(()=>{CilingStore.stage('books',m.id,b);if(!old){const c=cfg();if(!c.active.includes(m.id))c.active.push(m.id);setCfg(c)}});
    BOOKS[m.id]=b;indexBook(b);
    if(!old&&m.focus){const mc=modsCfg();if(!mc.focus[m.id]){mc.focus[m.id]=m.focus;A.LS.set('pte-mods',mc)}}
  }
}
// every word the app studies: the built-in book plus the words of modules that are not hidden (大杂烩)
// (a hidden built-in section's words stay out unless another visible section or module holds them)
// 3.7.0: the words being studied = allWords() (visible sections and modules, retired book left out). A word removed from
// every module, or only in hidden ones, keeps its record but is no longer asked, reviewed or counted until it is back.
let STUDY=null,LEVEL=null;
function studySet(){if(!STUDY){STUDY=new Set(allWords());LEVEL=null}return STUDY}
/* 3.7.0 要求 (what a module asks of its words): 3 拼写 (spell it), 2 听读 (hear and say it), 1 看懂 (recognise it).
   Each module has one, by default from its task (WFD / SST / WE → 拼写, RA → 听读, FIB / 拖拽 / FIB 固定搭配 → 看懂) and
   changeable in 单词表 › 模块. A word takes the highest of its visible modules. It sets how often the word is reviewed
   (plan.js: retention 95 / 90 / 85 %), how early it is scheduled, which question types it gets and what counts as 熟. */
const REQ_NAME={3:'拼写',2:'听读',1:'看懂'},REQ_OF_FOCUS={WFD:3,SST:3,WE:3,RA:2,FIB:1,DRAG:1};
function reqOf(id){const m=modsCfg();if(m.req&&m.req[id])return +m.req[id];return REQ_OF_FOCUS[focusOf(id)]||1}
function setReq(id,v){const m=modsCfg();m.req=m.req||{};if(v)m.req[id]=+v;else delete m.req[id];saveMods(m)}
function levelOf(w){studySet();if(!LEVEL){LEVEL={};const m=modsCfg(),up=(x,l)=>{if((LEVEL[x]||0)<l)LEVEL[x]=l};
    for(const sec of SECS)if(!m.hidden[sec]){const l=reqOf(sec);for(const x of A.D.L[sec]||[])up(x,l)}
    for(const b of Object.values(BOOKS))if(!m.hidden[b.id]&&!RETIRED.has(b.id)){const l=reqOf(b.id);for(const r of b.rows)up(r.k,l)}}
  return LEVEL[w]||1}
// spelling counts as mastered after two clean spellings with none missed since the last of them
function spellOK(w){const m=M[w];if(!m||!m.d||!m.d.ortho)return false;const c=m.d.ortho[0]||0,ok=(m.dl||{}).ortho||0,bad=(m.dx||{}).ortho||0;return c>=2&&ok>=bad}
// 熟: marked 熟 by hand, or the card is in long-term review (box 4+) — and a 拼写 word must also be spelt (spellOK)
function mastered(w,r,kn){return !!(kn&&kn[w])||(!!r&&(r.b||0)>=4&&(levelOf(w)<3||spellOK(w)))}
function inStudy(w){return !ready||studySet().has(w)}
function allWords(){const m=modsCfg(),s=new Set();for(const sec of SECS)if(!m.hidden[sec])for(const w of A.D.L[sec]||[])s.add(w);
  for(const b of Object.values(BOOKS))if(!m.hidden[b.id]&&!RETIRED.has(b.id))for(const r of b.rows)s.add(r.k);return [...s]}
// words imported before 3.0 (or typed without IPA) borrow the reading and the word roots from the dictionary, in memory only
async function enrich(){if(!window.DICT)return;const need=Object.keys(SYN).filter(k=>SYN[k]&&(!SYN[k][4]||!SYN[k][1])&&/^[a-z]/i.test(k));if(!need.length)return;
  for(const c of [...new Set(need.map(k=>k[0].toLowerCase()))]){try{await DICT.load(c)}catch(e){}}
  let n=0;for(const k of need){const d=DICT.dataOf(k),r=SYN[k];if(!d||!r)continue;if(!r[1]&&d.ipa){r[1]=d.ipa;n++}if(!r[4]&&d.rt){r[4]=rtText(d.rt);r[12]=Object.assign({},r[12],{rt:d.rt});n++}}
  if(n)fire()}

/* ---------- manager UI ---------- */
const CSS=`
#vb .panel{max-height:none;height:100%;border-radius:0;display:flex;flex-direction:column;padding-bottom:0}
#vbScroll{flex:1;overflow-y:auto;padding:0 12px calc(18px + env(safe-area-inset-bottom));touch-action:pan-y}
.vbk{background:var(--card);border-radius:14px;padding:12px;margin-bottom:8px}
.vbk .nm{font:700 16px "Noto Sans SC",sans-serif;display:flex;align-items:center;gap:8px}
.vbk .sub{font-size:13px;color:var(--sub);margin-top:4px;line-height:1.5}
.vbk .bar{height:6px;border-radius:3px;background:var(--line);margin-top:8px;overflow:hidden}.vbk .bar i{display:block;height:100%;background:var(--green,#2f9e47)}
.vb-say{float:right;margin:-2px -2px 0 8px;padding:2px 6px;border-radius:8px;background:rgba(0,0,0,.05);font-size:15px}.vb-say.playing{background:#ffe2b8}
.vb-parts{display:grid;gap:6px;margin:4px 0 8px}.vb-part{text-align:left;border:1.5px solid var(--line);background:var(--card);border-radius:12px;padding:8px 10px;color:var(--ink);font:500 14px/1.4 "Noto Sans SC",sans-serif}.vb-part b{font-family:Inter,sans-serif}.vb-part small{color:var(--sub)}.vb-part i{display:block;font-style:normal;font-size:12px;color:var(--sub);margin-top:2px}
.vbk .row{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}.vbk .row .ib{height:38px}
.vb-ta{width:100%;min-height:140px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--ink);padding:10px;font:14px/1.5 ui-monospace,Menlo,monospace;box-sizing:border-box}
.vb-in{width:100%;height:42px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink);padding:0 10px;font-size:15px;box-sizing:border-box;margin-bottom:8px}
.vb-tbl{width:100%;border-collapse:collapse;font-size:13.5px;margin-top:8px}.vb-tbl td{border-bottom:1px solid var(--line);padding:5px 4px;vertical-align:top}
.vb-err td{color:#c0392b}
.vb-un{display:flex;flex-wrap:wrap;gap:5px;margin-top:8px}
.vw::after{content:'';position:absolute;left:-2px;right:-2px;top:-7px;bottom:-7px} /* taller touch target */
.vw{position:relative;display:inline-flex;align-items:baseline;gap:4px;white-space:nowrap;flex:none;max-width:100%;vertical-align:baseline;padding:3px 8px;border-radius:10px;background:var(--bg,#f6f1ea);border:1px solid var(--line);font-size:13px;cursor:pointer;-webkit-user-select:none;user-select:none}
.vw b{color:var(--blue);font:700 13.5px Inter,sans-serif;text-decoration:underline dotted 1px;text-underline-offset:3px}.vw i{text-decoration:underline dotted 1px;text-underline-offset:3px}.vw i{font-style:normal;color:var(--sub);font-size:12px;transition:opacity .3s}
.vw.dim i{opacity:.4}.vw.hid i{display:none}.vw.peek i{display:inline;opacity:1}
.vb-top{display:flex;gap:8px;flex-wrap:wrap;margin:4px 0 10px}.vb-top .ib{height:40px}
.vbk .nm .vb-nm{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.vb-kd{flex:none;font:600 11px "Noto Sans SC",sans-serif;color:#2f6f4a;background:#e3f3e8;border-radius:6px;padding:1px 6px}
.vb-ord{margin-left:auto;display:flex;gap:4px;flex:none}.vb-ord .ib{width:34px;height:32px;padding:0}.vb-hid{opacity:.62}
.vbk select,.vb-er select{height:32px;border-radius:8px;border:1px solid var(--line);background:var(--card);color:var(--ink);font-size:13px;max-width:46%}
.vb-act{display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:8px;font-size:14px}.vb-act label{display:flex;align-items:center;gap:4px}
.vb-ed{display:grid;gap:6px}.vb-er{display:flex;align-items:center;gap:6px;background:var(--card);border-radius:12px;padding:8px 8px 8px 10px}
.vb-et{flex:1;min-width:0;cursor:pointer}.vb-et b{font:700 15px Inter,sans-serif;color:var(--blue)}.vb-et span{font-size:13px;color:var(--sub)}
.vb-rt{display:block;font-size:12px;color:#9a5fd6;margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.vb-er select{width:84px;flex:none}.vb-er .ib{width:34px;height:32px;padding:0;flex:none}
.vb-mods{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 8px}.vb-mc{height:32px;border-radius:16px;border:1.5px solid var(--line);background:var(--card);color:var(--ink);font:600 13px "Noto Sans SC",sans-serif;padding:0 10px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.vb-mc.on{border-color:#2f9e47;background:#e3f6e6;color:#1d5e33}.vb-mc.hid{opacity:.6}.vb-mc.new{border-style:dashed;color:var(--blue)}
.rt-line{display:flex;flex-wrap:wrap;align-items:center;gap:4px 4px;margin:4px 0 8px;font-size:14px}.rt-line em{font-style:normal;color:var(--sub)}
.rtk{display:inline-flex;flex-direction:column;align-items:center;border-radius:10px;padding:3px 8px;background:var(--bg,#f6f1ea);border:1px solid var(--line);line-height:1.25}
.rtk b{font:700 14px Inter,sans-serif}.rtk i{font-style:normal;font-size:11.5px;color:var(--sub)}.rt-r{border-color:#c9a7ef;background:#f4ecff}.rt-r b{color:#7a3fc4}
.rtk[data-root]{cursor:pointer}.rt-p b{color:#2f6f9a}.rt-g{background:none;border:none;padding:3px 0}.rt-note{font-size:13px;color:var(--sub)}.rt-ref{flex-basis:100%;font-size:11px;color:var(--sub)}
@media (prefers-color-scheme:dark){.rt-r{background:#2c2240;border-color:#5a4380}.rt-r b{color:#c9a7ef}.vb-mc.on{background:#1f3d2a;color:#bdf0c9}}
.vprof{display:flex;flex-wrap:wrap;gap:6px 12px;font-size:13.5px;color:var(--sub);margin:4px 2px 10px}.vprof b{color:var(--ink)}
`;
function build(){
  const st=document.createElement('style');st.textContent=CSS;document.head.appendChild(st);
  const d=document.createElement('div');d.className='sheet';d.id='vb';d.setAttribute('aria-hidden','true');
  d.innerHTML=`<div class="panel" id="vbp"><div class="pbar-top"><button class="ib" id="vbBack">‹ 返回</button><h2 id="vbTitle">词书 · 模块</h2><span style="width:60px"></span></div><div id="vbScroll"><div id="vbBody"></div></div></div>`;
  document.body.appendChild(d);
  $('vbBack').onclick=()=>{if(editing){leaveEdit();return}close()};
  $('vbBody').addEventListener('click',onClick);
  $('vbBody').addEventListener('change',onChange);
  window.addEventListener('popstate',e=>{const s=e.state||{};if(!$('vb').classList.contains('open'))return;
    if(s.sh==='vb'){if(editing&&!s.ed){editing=null;editQ='';render()}return}
    if(!['ws','dc'].includes(s.sh))A.closeSheet('vb')});
  document.addEventListener('click',onChipClick,true);
  document.addEventListener('click',onModChip,true);
  document.addEventListener('click',e=>{const r=e.target.closest('[data-root],[data-rw]');if(r&&window.DICT){e.stopPropagation();e.preventDefault();if(r.dataset.rw)DICT.open(r.dataset.rw,'',true);else DICT.openRoot(r.dataset.root)}},true);
}
let preview=null;
function open(id){editing=id&&modById(id)?id:null;editQ='';if(!$('vb').classList.contains('open')){try{history.pushState({sh:'vb'},'')}catch(e){}}A.raise('vb');$('vb').classList.add('open');$('vb').setAttribute('aria-hidden','false');render()}
function close(){const st=history.state||{};if(st.sh==='vb'){try{history.go(st.ed?-2:-1);return}catch(e){}}A.closeSheet('vb')}
function coverage(ls){const r=recs();let seen=0,ans=0;const un=[];for(const w of ls){const m=M[w];const a=!!r[w];if(a)ans++;if(a||(m&&(m.s||m.l)))seen++;else un.push(w)}return{seen,ans,un}}
// 3.0 manager: every module (built-in sections and the user's own) in one list; tap 编辑 to change its words
let editing=null,editQ='';
function leaveEdit(){const st=history.state||{};if(st.sh==='vb'&&st.ed){try{history.back();return}catch(e){}}editing=null;editQ='';render();$('vbScroll').scrollTop=0}
function askText(title,def,ok){return new Promise(res=>{const m=document.createElement('div');m.className='gm-modal';m.style.zIndex=9800;
  m.innerHTML=`<div class="gm-reveal" style="text-align:left"><div class="nm" style="font-size:17px;text-align:left">${A.esc(title)}</div><input class="vb-in" style="margin-top:10px" maxlength="24" value="${A.esc(def||'')}"><div class="row" style="display:flex;gap:8px;justify-content:flex-end"><button class="ib" data-n>取消</button><button class="ib pri" data-y>${A.esc(ok||'确定')}</button></div></div>`;
  const inp=m.querySelector('input'),done=v=>{m.remove();res(v)};
  m.addEventListener('click',e=>{if(e.target===m||e.target.closest('[data-n]'))done(null);else if(e.target.closest('[data-y]'))done(inp.value.trim()||null)});
  inp.addEventListener('keydown',e=>{if(e.key==='Enter')done(inp.value.trim()||null)});document.body.appendChild(m);setTimeout(()=>{inp.focus();inp.select()},50)})}
const KIND={sec:'内置板块',user:'自建',import:'导入',material:'资料'};
function modCard(x,i,n){const cv=coverage(x.words),p=x.words.length?cv.seen/x.words.length:0;
  return `<div class="vbk${x.hidden?' vb-hid':''}"><div class="nm"><span class="vb-nm">${A.esc(x.name)}</span><span class="vb-kd">${x.retired?'旧版参考 · 不进复习':KIND[x.kind==='sec'?'sec':x.src]||'自建'}${x.kind==='sec'&&x.name!==x.def?' · '+x.def:''}</span>${x.hidden?'<span class="vb-kd" style="background:#eee;color:#888">已隐藏</span>':''}
     <span class="vb-ord"><button class="ib" data-up="${x.id}"${i===0?' disabled':''} aria-label="上移">↑</button><button class="ib" data-dn="${x.id}"${i===n-1?' disabled':''} aria-label="下移">↓</button></span></div>
    <div class="sub">${x.words.length} 个词 · 见过 ${cv.seen}（${Math.round(p*100)}%）· 测验过 ${cv.ans}${x.kind==='sec'&&x.removed?` · 移除了 ${x.removed} 个`:''}</div><div class="bar"><i style="width:${(p*100).toFixed(1)}%"></i></div>
    <div class="sub">题型侧重：${x.kind==='sec'?`<b>${FOCUS_NAME[x.focus]}</b>`:`<select data-focus="${x.id}">${Object.entries(FOCUS_NAME).map(([k,v])=>`<option value="${k}"${x.focus===k?' selected':''}>${v}</option>`).join('')}</select>`}</div>
    ${x.retired?'':`<div class="sub">要求：<select data-req="${x.id}">${[3,2,1].map(l=>`<option value="${l}"${reqOf(x.id)===l?' selected':''}>${REQ_NAME[l]}${l===3?'（复习最勤，要拼对才算熟）':l===1?'（认得就算熟，复习间隔长）':''}</option>`).join('')}</select></div>`}
    <div class="row"><button class="ib pri" data-edit="${x.id}">编辑词表</button><button class="ib" data-ren="${x.id}">改名</button><button class="ib" data-hide="${x.id}">${x.hidden?'显示':'隐藏'}</button>
     ${x.kind==='book'?`<button class="ib" data-quiz="${x.id}">测验</button><button class="ib" data-del="${x.id}">删除</button>`:x.edited?`<button class="ib" data-reset="${x.id}">恢复默认</button>`:''}</div></div>`}
function render(){
  if(editing&&modById(editing))return renderEdit(editing);editing=null;
  const c=cfg(),ms=modules();
  let h=`<p class="note2">所有词表都在这里：五个内置板块和你自己的模块都可以改名、隐藏、调整顺序，增删或移动单词。隐藏的模块不在单词表和闯关范围里出现，学习记录不会丢。</p>
   <div class="vb-top"><button class="ib pri" data-new>＋ 新建模块</button><button class="ib" data-dict>📖 查词典加词</button></div>`;
  h+=ms.map((x,i)=>modCard(x,i,ms.length)).join('');
  for(const id in GONE_MAT)h+=`<div class="vbk vb-hid"><div class="nm"><span class="vb-nm">${A.esc(GONE_MAT[id].name)}</span><span class="vb-kd">资料 · 已删除</span></div><div class="sub">随 App 提供的资料模块，删掉后不会自动回来。</div><div class="row"><button class="ib" data-readd="${A.esc(GONE_MAT[id].file)}">重新加入</button></div></div>`;
  h+=`<div class="vbk"><div class="nm" style="font-size:15px">铭刻词从这些词表里挑</div><div class="sub">勾选的会用来挑选词灵的铭刻词。切换不会改变阵容、数值和进度。</div>
    <div class="vb-act"><label><input type="checkbox" data-act="${BUILTIN}"${c.active.includes(BUILTIN)?' checked':''}> 内置五个板块</label>${Object.values(BOOKS).map(b=>`<label><input type="checkbox" data-act="${b.id}"${c.active.includes(b.id)?' checked':''}> ${A.esc(b.name)}</label>`).join('')}</div></div>`;
  if(lastUndo&&now()-lastUndo.at<10*60000&&BOOKS[lastUndo.id])h+=`<div class="vbk"><div class="sub">刚刚导入了《${A.esc(BOOKS[lastUndo.id].name)}》</div><div class="row"><button class="ib" data-undo>撤销这次导入</button></div></div>`;
  h+=`<div class="gm-h" style="font:700 15px 'Noto Sans SC',sans-serif;margin:16px 2px 8px">导入词表</div>
   <input class="vb-in" id="vbName" placeholder="模块名称（可选）">
   <textarea class="vb-ta" id="vbText" placeholder="每行一个词，例如：&#10;maintain,维持；保养&#10;abandon	放弃&#10;resilient 有韧性的&#10;也可以只写单词（内置词库或词典里有的词会自动带释义）"></textarea>
   <div class="row" style="display:flex;gap:8px;margin-top:8px"><button class="ib pri" data-preview style="height:40px">预览</button></div>`;
  if(preview){const P=preview;
    h+=`<div class="vbk" style="margin-top:10px"><div class="nm">预览</div><div class="sub">可导入 <b>${P.rows.length}</b> 个词 · 错误 <b>${P.errors.length}</b> 行 · 重复跳过 ${P.dup} · 多义合并 ${P.merged} · 与已有词表共享记忆 ${P.shared}${P.skippedHeader?' · 已跳过表头':''}</div>
     <table class="vb-tbl">${P.rows.slice(0,30).map(r=>`<tr><td>${r.line}</td><td><b>${A.esc(r.word)}</b></td><td>${A.esc(r.senses.join('；'))}</td></tr>`).join('')}${P.rows.length>30?`<tr><td colspan="3" class="note2">…还有 ${P.rows.length-30} 个</td></tr>`:''}</table>
     ${P.errors.length?`<table class="vb-tbl vb-err">${P.errors.map(e=>`<tr><td>第 ${e.line} 行</td><td>${A.esc(e.text)}</td><td>${A.esc(e.why)}</td></tr>`).join('')}</table>`:''}
     <div class="row">${P.rows.length?'<button class="ib pri" data-confirm>确认导入</button>':''}<button class="ib" data-cancel>取消</button></div></div>`}
  $('vbBody').innerHTML=h;$('vbTitle').textContent='词书 · 模块';
}
function renderEdit(id){const x=modById(id),ms=modules(),q=editQ.trim().toLowerCase();
  const ws=x.words.filter(w=>{if(!q)return true;const e=entry(w);return w.toLowerCase().includes(q)||(e&&String(e[2]).includes(q))});
  let h=`<div class="vb-top"><button class="ib" data-back>‹ 全部模块</button><button class="ib pri" data-dict="${id}">📖 从词典添加</button><button class="ib" data-ren="${id}">改名</button></div>
   <div class="sub" style="margin:2px 2px 8px;color:var(--sub);font-size:13px">${x.words.length} 个词 · 点单词看详情；“移到”把词换到别的模块；✕ 从这个模块移除（学习记录保留）${x.kind==='sec'&&x.removed?`。已移除 ${x.removed} 个，点“恢复默认”可找回`:''}</div>
   <input class="vb-in" id="vbEq" type="search" placeholder="在这个模块里找词（英文或中文）" value="${A.esc(editQ)}">`;
  const opts=ms.filter(o=>o.id!==id).map(o=>`<option value="${o.id}">${A.esc(o.name)}</option>`).join('');
  h+=`<div class="vb-ed">${ws.slice(0,400).map(w=>{const e=entry(w)||[w,'',''],rt=e[4]?`<small class="vb-rt">${A.esc(typeof e[4]==='string'?e[4]:rtText(e[4]))}</small>`:'';
    return `<div class="vb-er" data-w="${A.esc(w)}"><div class="vb-et" data-open="${A.esc(w)}"><b>${A.esc(e[0])}</b> <span>${A.esc(shortCn(w))}</span>${rt}</div>
      <select data-mv="${A.esc(w)}" aria-label="移到"><option value="">移到…</option>${opts}</select><button class="ib" data-rm="${A.esc(w)}" aria-label="移除">✕</button></div>`}).join('')}
    ${ws.length>400?`<p class="note2">只显示前 400 个，用上面的搜索框找其余的词。</p>`:''}${!ws.length?`<p class="note2">${q?'没有找到。':'这个模块还没有词。点“从词典添加”开始。'}</p>`:''}</div>`;
  $('vbBody').innerHTML=h;$('vbTitle').textContent=x.name;
  const eq=$('vbEq');if(eq){eq.oninput=()=>{editQ=eq.value;const pos=eq.selectionStart;renderEdit(id);const n=$('vbEq');n.focus();try{n.setSelectionRange(pos,pos)}catch(e){}}}
}
function onClick(e){const t=e.target;
  if(t.closest('[data-preview]')){const text=$('vbText').value,name=$('vbName').value.trim();preview=parse(text);preview.name=name;render();
    // words written without a meaning: look them up in the dictionary, then preview again
    const only=preview.errors.filter(x=>x.only).map(x=>x.only);
    if(only.length&&window.DICT){Promise.all([...new Set(only.map(w=>w[0].toLowerCase()))].map(c=>DICT.load(c).catch(()=>{}))).then(()=>{if(!preview)return;preview=parse(text,w=>DICT.dataOf(w));preview.name=name;render()})}
    return}
  if(t.closest('[data-cancel]')){preview=null;render();return}
  if(t.closest('[data-confirm]')&&preview){const b=importBook(preview.name,preview);preview=null;A.toast(`已导入《${b.name}》${b.rows.length} 个词`,2500);render();return}
  if(t.closest('[data-undo]')&&lastUndo){removeBook(lastUndo.id);lastUndo=null;A.toast('已撤销导入',1800);render();return}
  if(t.closest('[data-new]')){askText('新模块的名字','我的生词','创建').then(n=>{if(!n)return;const b=createModule(n);editing=b.id;editQ='';try{history.pushState({sh:'vb',ed:b.id},'')}catch(e){}render();A.toast(`已创建《${b.name}》`,1600)});return}
  const dc=t.closest('[data-dict]');if(dc){if(window.DICT)DICT.open('',dc.dataset.dict||'');return}
  if(t.closest('[data-back]')){leaveEdit();return}
  const ed=t.closest('[data-edit]');if(ed){editing=ed.dataset.edit;editQ='';try{history.pushState({sh:'vb',ed:editing},'')}catch(e){}render();$('vbScroll').scrollTop=0;return}
  const rn=t.closest('[data-ren]');if(rn){const id=rn.dataset.ren;askText('改名',modName(id),'保存').then(n=>{if(n&&renameModule(id,n)){render();A.toast('已改名',1200)}});return}
  const hd=t.closest('[data-hide]');if(hd){const x=modById(hd.dataset.hide);setHidden(x.id,!x.hidden);render();return}
  const up=t.closest('[data-up]');if(up){moveModule(up.dataset.up,-1);render();return}
  const dn=t.closest('[data-dn]');if(dn){moveModule(dn.dataset.dn,1);render();return}
  const rs=t.closest('[data-reset]');if(rs){const id=rs.dataset.reset;A.ask(`把「${modName(id)}」恢复成原来的名字和词表？你加进来的词会移出，移除的词会回来。`,'恢复').then(ok=>{if(ok){resetSec(id);render()}});return}
  const del=t.closest('[data-del]');if(del){const id=del.dataset.del;A.ask(`删除「${modName(id)}」？词的学习记录会保留。`,'删除').then(ok=>{if(ok){removeBook(id);if(editing===id)editing=null;render()}});return}
  const rm=t.closest('[data-rm]');if(rm&&editing){const w=rm.dataset.rm,id=editing;removeWord(id,w);render();A.toast(`已从「${modName(id)}」移除 ${w}`,1600);return}
  const op=t.closest('[data-open]');if(op){const w=op.dataset.open;if(A.D.W[w])A.openWord(w,true);else showEntry(w);return}
  const ra=t.closest('[data-readd]');if(ra){installMaterials(new Set(),ra.dataset.readd,true).then(()=>{fire();render();A.toast('已重新加入',1400)});return}
  const qz=t.closest('[data-quiz]');if(qz&&window.QUIZ){QUIZ.open('book:'+qz.dataset.quiz);return}
}
function onChange(e){const t=e.target;
  if(t.dataset.act){const c=cfg(),id=t.dataset.act;c.active=t.checked?[...new Set([...c.active,id])]:c.active.filter(x=>x!==id);if(!c.active.length)c.active=[BUILTIN];setCfg(c);render();return}
  if(t.dataset.req){setReq(t.dataset.req,t.value);A.toast('要求：'+REQ_NAME[t.value],1400);return}
  if(t.dataset.focus!==undefined&&t.dataset.focus){setFocus(t.dataset.focus,t.value);A.toast('题型侧重：'+FOCUS_NAME[t.value],1400);return}
  if(t.dataset.mv&&t.value&&editing){const w=t.dataset.mv,to=t.value;if(moveWord(editing,to,w)){A.toast(`${w} → ${modName(to)}`,1600)}render()}
}
window.addEventListener('vocab-mods',()=>{if($('vb')&&$('vb').classList.contains('open')&&!document.activeElement?.matches?.('#vbEq,#vbText,#vbName'))render()});
// simple card for imported words that are not in the built-in dictionary
// imported words open here (the built-in page is index.html openWord); both honour the stele's 3-second read gate
// word-root breakdown as tappable pieces (tap a root → its meaning and other words with it, in the dictionary)
function rtHtml(rt,ref,w){if(!rt)return '';return `<div class="rt-line">${LEARN.partsHtml(rt,w||'')}${ref&&ROOTP.parse(rt,w).kind==='root'?'<small class="rt-ref">参考拆解</small>':''}</div>`}
// which modules hold a word, as toggles (tap to add / remove); + 新模块 creates one and adds the word
function modChips(w,data){const k=keyOf(w),ms=modules(),has=new Set(inMods(k));
  // the retired 38-essay book is not offered any more (3.7.0)
  return `<div class="vb-mods" data-mw="${A.esc(k)}">${ms.filter(x=>!x.retired).map(x=>`<button class="vb-mc${has.has(x.id)?' on':''}${x.hidden?' hid':''}" data-mtog="${x.id}">${has.has(x.id)?'✓ ':'＋ '}${A.esc(x.name)}</button>`).join('')}<button class="vb-mc new" data-mnew>＋ 新模块</button></div>`}
const pendingData={};
function onModChip(e){const b=e.target.closest('[data-mtog],[data-mnew]');if(!b)return;const box=b.closest('.vb-mods');if(!box)return;e.stopPropagation();
  const k=box.dataset.mw,data=pendingData[k]||(window.DICT&&DICT.dataOf(k))||null;
  const redraw=()=>{box.outerHTML=modChips(k)};
  if(b.dataset.mnew!==undefined){askText('新模块的名字','我的生词','创建并加入').then(n=>{if(!n)return;const nb=createModule(n);if(addWord(nb.id,k,data)){A.toast(`已加入「${nb.name}」`,1500)}redraw()});return}
  const id=b.dataset.mtog,on=b.classList.contains('on');
  if(on){removeWord(id,k);A.toast(`已从「${modName(id)}」移除`,1400)}else if(addWord(id,k,data))A.toast(`已加入「${modName(id)}」`,1400);else A.toast('这个词没有释义，加不进去',1800);
  redraw()}
// imported / dictionary words: a small card with the reading, roots and the module toggles
// a collocation's source sentences with the collocation in bold, each with its translation
function fxMark(x){const s=x.s;let out='',at=0;for(const [a,b] of x.h){out+=A.esc(s.slice(at,a))+'<b style="color:var(--blue)">'+A.esc(s.slice(a,b))+'</b>';at=b}return out+A.esc(s.slice(at))}
function fxHtml(w){const f=FX[w];if(!f||!f.length)return'';
  return `<div class="sec"><h3>例句</h3></div>${f.map(x=>`<div class="wz" lang="en" style="font:500 16px/1.55 Inter,sans-serif;margin:4px 0">${fxMark(x)}</div><div style="font-size:13px;color:var(--sub);margin-bottom:8px">${A.esc(x.zh||'')}</div>`).join('')}`}
// 3.7.0: the dictionary word for a form found in a phrase or a collocation (transforms → transform, drawn → draw):
// the word itself, its other forms listed in the dictionary, then common endings
let FORMS=null;
function headWord(x){x=String(x||'').trim();const D=A.D.W;if(!x||!D)return null;if(D[x])return x;const l=x.toLowerCase();if(D[l])return l;
  if(!FORMS){FORMS={};for(const w in D)for(const v of D[w][10]||[]){const f=String((v&&v[0])||'').toLowerCase();if(f&&!FORMS[f])FORMS[f]=w}}
  if(FORMS[l])return FORMS[l];
  for(const [re,rep] of [[/ies$/,'y'],[/es$/,''],[/s$/,''],[/ied$/,'y'],[/ed$/,''],[/ed$/,'e'],[/d$/,''],[/ing$/,''],[/ing$/,'e'],[/ly$/,'']]){const c=l.replace(re,rep);if(c!==l&&c.length>2&&D[c])return c}
  return null}
const PART_SKIP=new Set('a an the of to in on for with by at from into onto upon as than that this these those be is are was were been being am it its their our his her them sb sth one oneself ourselves themselves'.split(' '));
const rtText2=rt=>Array.isArray(rt)?rt.map(x=>x[0]+'（'+x[1]+'）').join(' + '):String(rt||'');
// the content words of a phrase entry with their meaning and memory help (roots, the built-in note), each opening its
// word page (built-in words) or its dictionary page; filled in once the dictionary letters have loaded
async function fillParts(box,w){const e=entry(w);if(!box||!e||!/\s/.test(e[0]))return;const seen=new Set(),rows=[];
  for(const x of String(e[0]).split(/\s+/)){const t=x.replace(/[^A-Za-z'-]/g,'');if(!t||PART_SKIP.has(t.toLowerCase()))continue;
    const hw=headWord(t);
    if(hw){if(seen.has(hw))continue;seen.add(hw);const d=A.D.W[hw],memo=[d[4],d[5]].filter(Boolean).join('　');
      rows.push(`<button class="vb-part" data-open="${A.esc(hw)}"><span class="vb-say" data-sayw="${A.esc(hw)}" title="读">🔊</span><b>${A.esc(hw)}</b>${t.toLowerCase()!==hw.toLowerCase()?` <small>(${A.esc(t)})</small>`:''} <span>${A.esc(String(d[2]||'').split(/[；;]/)[0])}</span>${memo?`<i>${A.esc(memo)}</i>`:''}</button>`);continue}
    const b=window.DICT&&DICT.brief?await DICT.brief(t).catch(()=>null):null;if(!b||seen.has(b.w))continue;seen.add(b.w);
    rows.push(`<button class="vb-part" data-dict="${A.esc(b.w)}"><span class="vb-say" data-sayw="${A.esc(b.w)}" title="读">🔊</span><b>${A.esc(b.w)}</b>${t.toLowerCase()!==b.w.toLowerCase()?` <small>(${A.esc(t)})</small>`:''} <span>${A.esc(b.cn)}</span>${b.rt?`<i>词根：${A.esc(rtText2(b.rt))}</i>`:''}</button>`)}
  if(rows.length&&box.isConnected)box.innerHTML=`<div class="sec"><h3>组成词</h3><span class="m">点开看完整词条、词根和记法</span></div><div class="vb-parts">${rows.join('')}</div>`}
function showEntry(w){const e=entry(w);if(!e)return;lookup(w,'detail');
  const RG=window.READGATE,gate=RG&&RG.w===w,rt=e[12]&&e[12].rt||e[4];
  const m=document.createElement('div');m.className='gm-modal';m.innerHTML=`<div class="gm-reveal" style="text-align:left">${gate?'<div class="rgate" style="text-align:center;margin-bottom:8px"><button class="ib pri" data-rg disabled>请先读一读（3 秒）</button></div>':''}
    <div class="nm" style="text-align:center">${A.esc(e[0])} <button class="ib" data-tts aria-label="朗读" style="height:34px;vertical-align:middle">▶</button></div>${e[1]?`<div style="text-align:center;color:var(--sub);font-family:Inter,sans-serif">/${A.esc(e[1])}/</div>`:''}
    <div class="ds" style="font-size:16px;color:var(--ink);white-space:pre-line">${A.esc(e[2])}</div>${fxHtml(w)}<div data-parts></div>${rt?`<div class="sec"><h3>词根</h3></div>${rtHtml(rt,true)}`:''}
    <div class="sec"><h3>所在模块</h3><span class="m">点一下加入或移出</span></div>${modChips(w)}${profileHtml(w)}
    <div style="text-align:center;display:flex;gap:8px;justify-content:center"><button class="ib" data-dictw>在词典里看</button><button class="ib" data-x>关闭</button></div></div>`;
  fillParts(m.querySelector('[data-parts]'),w);
  m.addEventListener('click',ev=>{const sw=ev.target.closest('[data-sayw]');if(sw){A.sayOnce('snd',sw.dataset.sayw,sw);return}
    const po=ev.target.closest('[data-open]');if(po){m.remove();(A.openWordSay||A.openWord)(po.dataset.open,true);return}
    const pd=ev.target.closest('[data-dict]');if(pd&&window.DICT){m.remove();DICT.open(pd.dataset.dict,'',true);return}
    if(ev.target===m||ev.target.closest('[data-x]'))m.remove();else if(ev.target.closest('[data-tts]'))A.sayOnce('snd',w,ev.target.closest('[data-tts]'));else if(ev.target.closest('[data-dictw]')&&window.DICT){m.remove();DICT.open(w,'',true)}});document.body.appendChild(m);
  if(gate){const rb=m.querySelector('[data-rg]');let left=Math.ceil(RG.ms/1000);
    const tick=()=>{if(!m.isConnected)return;if(document.visibilityState==='visible')left--;
      if(left<=0){rb.disabled=false;rb.textContent='✓ 完成阅读';rb.onclick=()=>{const g=window.READGATE;if(g&&g.w===w)g.cb();rb.disabled=true;rb.textContent='已完成';setTimeout(()=>m.remove(),500)};return}
      rb.textContent=`请先读一读（${left} 秒）`;setTimeout(tick,1000)};setTimeout(tick,1000)}}

async function init(){
  A=window.PTE;build();
  try{
    const ids=new Set();
    for(const b of await CilingStore.readAll('books')){if(b&&b.id)ids.add(b.id);if(b&&b.id&&!b.deleted&&Array.isArray(b.rows)){BOOKS[b.id]=b;indexBook(b)}}
    await installMaterials(ids);
    for(const m of await CilingStore.readAll('memory'))if(m&&m.w)M[m.w]=m;
  }catch(e){console.log('vocab load failed',e)}
  applyMods();
  ready=true;
  try{retiredWords()}catch(e){}
  window.addEventListener('ciling-rollback',async()=>{try{M={};for(const m of await CilingStore.readAll('memory'))if(m&&m.w)M[m.w]=m;dirty.clear()}catch(e){}});
  setupObserver();
  setInterval(flush,15000);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')flush()});
  if(window.GAME&&GAME.refreshInscriptions)setTimeout(()=>GAME.refreshInscriptions(),0);
  window.dispatchEvent(new Event('vocab-ready'));
  setTimeout(enrich,4000);
}
window.VOCAB={get ready(){return ready},headWord,inStudy,studySet,studyLemmas,levelOf,spellOK,mastered,reqOf,setReq,REQ_NAME,isRetired:w=>retiredWords().has(w),retiredWords,has,entry,learned,pickWeak,chip,answered,present,lookup,flush,profileHtml,showEntry,
  essayRow:w=>BOOKS['m-essay-38']&&BOOKS['m-essay-38'].rows.find(r=>r.k===w),books:bookList,lemmas,activeLemmas,schedule,nextDue,get lastSpot(){return LAST_SPOT},get lastPractice(){return LAST_PRACTICE},get lastFill(){return LAST_FILL},recordDim,coverage:bookCov,meaning,record,setFocus:s=>{FOCUS=new Set(s)},focus:()=>FOCUS,isWeakish,parse,importBook,removeBook,openManager:open,mem:w=>M[w]?{...M[w]}:null,cfg,
  modules,modById,modName,inMods,addWord,removeWord,moveWord,createModule,renameModule,setHidden,setModFocus:setFocus,focusOf,moveModule,resetSec,applyMods,
  allWords,progress,focusOfWord,vnOf:w=>VN[w]||null,fxOf:w=>FX[w]||null,fxKeys:()=>Object.keys(FX),
  rtText,rtHtml,modChips,askText,keyOf,SECS,FOCUS_NAME,setPending:(k,d)=>{pendingData[k]=d},get L0(){return L0}};
if(window.__pteReady)init();else window.addEventListener('pte-ready',init,{once:true});
})();
