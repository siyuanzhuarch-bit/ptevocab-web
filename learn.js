/* LEARN — 学习题引擎（V2.2）
   题目全部来自 words2.json 的真实词条：释义、音标、录音、例句（*星号*标出的词形）、搭配、词形变化。
   题型（P0）：mean 看英文选中文 · rev 看中文选英文 · listen 听音选中文 · tiles 点字母拼词 · col 搭配连线 · fib 例句填空 · form 词形选择
   一道题是一个可序列化对象（存进存档后，退出、重启都能还原同一题和同一首答结果）。
   render() 只负责交互；首答结果通过回调交给调用方，调用方负责把结果和学习证据一起提交。 */
(function(){
'use strict';
let A=null;
const W=w=>A.D.W[w]||(window.VOCAB&&VOCAB.entry(w));
const builtIn=w=>!!A.D.W[w];
const POS=w=>{const m=/^([a-z]+)\./.exec((W(w)||[])[2]||'');return m?m[1]:'?'};
const short=w=>{const e=W(w);if(!e)return'';return String(e[2]||'').replace(/\b(n|v|vt|vi|adj|adv|prep|conj|pron|phr|abbr|num|int|aux)\.\s*/g,'').split(/[；;，,]/)[0].replace(/（[^）]*）/g,'').replace(/^[\/／\s]+/,'').trim()};
const full=w=>{const e=W(w);return e?String(e[2]||''):''};
const rnd=n=>Math.floor(Math.random()*n);
function shuffle(a){a=a.slice();for(let i=a.length-1;i>0;i--){const j=rnd(i+1);[a[i],a[j]]=[a[j],a[i]]}return a}
const uid=()=>'L'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const isWord=w=>/^[a-z]{3,12}$/i.test(w);
const TYPE_NAME={mean:'词义识别',rev:'中译英',listen:'听音识义',tiles:'点字母拼词',col:'搭配配对',fib:'例句填空',form:'词形变化',vn:'词形互换',cz:'搭配填空'};
const DIM={mean:'mean',rev:'mean',listen:'listen',tiles:'ortho',col:'col',fib:'ctx',form:'form',vn:'form',cz:'col'};
// 3.2 FIB 固定搭配: a collocation entry (transform into, at the heart of) and its source sentences
const fxOf=w=>window.VOCAB&&VOCAB.fxOf?VOCAB.fxOf(w):null;
const isPhrase=w=>!builtIn(w)&&!!fxOf(w);
const phrases=()=>window.VOCAB&&VOCAB.fxKeys?VOCAB.fxKeys().filter(x=>!builtIn(x)&&W(x)):[];

/* ---------- distractors ---------- */
// every word class listed in the entry ("n. …；v. …" → n, v); vt/vi count as v
const POSALL=w=>{const s=new Set();String((W(w)||[])[2]||'').replace(/\b(n|v|vt|vi|adj|adv|prep|conj|pron)\./g,(_,p)=>{s.add(p==='vt'||p==='vi'?'v':p);return ''});return s};
let BYPOS=null;
function byPos(){if(BYPOS)return BYPOS;BYPOS={};for(const w of Object.keys(A.D.W)){(BYPOS[POS(w)]=BYPOS[POS(w)]||[]).push(w)}return BYPOS}
function others(w,n,filter){
  const pool=(isPhrase(w)?phrases():byPos()[POS(w)]||Object.keys(A.D.W)).filter(x=>x!==w&&(!filter||filter(x)));
  const out=[],seen=new Set([short(w)]);let g=0;
  while(out.length<n&&g++<200){const x=pool[rnd(pool.length)];const s=short(x);if(!s||seen.has(s)||out.includes(x))continue;if(s.includes(short(w))||short(w).includes(s))continue;seen.add(s);out.push(x)}
  return out;
}

// sentence gap: the two wrong options belong to word classes the answer never has (a noun gap gets a verb and an adverb,
// say), so a synonym or another inflection cannot also fit the sentence
function fibOthers(w){const mine=POSALL(w),P=byPos(),out=[],seen=new Set([short(w)]);
  const classes=shuffle(['n','v','adj','adv'].filter(c=>!mine.has(c)));
  for(const c of classes){const pool=(P[c]||[]).filter(x=>x!==w&&isWord(x)&&![...POSALL(x)].some(p=>mine.has(p)));
    for(let g=0;g<40&&pool.length;g++){const x=pool[rnd(pool.length)],sh=short(x);if(!sh||seen.has(sh))continue;seen.add(sh);out.push(x);break}
    if(out.length>=2)break}
  return out}

/* ---------- what a word can support ---------- */
function starred(w){const e=W(w);const m=e&&/\*([^*]+)\*/.exec(e[8]||'');return m?m[1]:null}
function fibOK(w){const s=starred(w);return builtIn(w)&&!!s&&s.toLowerCase()===w.toLowerCase()}
function family(w){const e=W(w);if(!e)return[];return [w].concat((e[10]||[]).map(v=>v[0])).filter((x,i,a)=>a.indexOf(x)===i)}
// word-form question: the options are the answer plus family members of OTHER word classes (instincts vs instinctive vs
// instinctively). Inflections of the same word (instinct/instincts, subsidizes/subsidized) are never offered together,
// because the sentence alone often allows both. Fewer than three classes → the word does not get this type.
function formClass(w,x){if(x.toLowerCase()===w.toLowerCase())return POS(w);const e=W(w),v=(e&&e[10]||[]).find(v=>v[0]===x);if(!v)return POS(w);
  const m=/^(n|v|vt|vi|adj|adv)\./.exec(v[2]||'');return m?(m[1]==='vt'||m[1]==='vi'?'v':m[1]):POS(w)}
function formOpts(w){const s=starred(w);if(!s)return null;const f=family(w);const ans=f.find(x=>x.toLowerCase()===s.toLowerCase())||s; // a starred inflection not listed in the family is the base word's class
  const used=new Set([formClass(w,ans)]),out=[ans];for(const x of shuffle(f)){const c=formClass(w,x);if(used.has(c))continue;used.add(c);out.push(x)}
  // two classes in the family: the third option is a word of yet another class (grammatically impossible in the gap)
  if(out.length===2){const P=byPos();for(const c of shuffle(['n','v','adj','adv'].filter(c=>!used.has(c)))){const pool=(P[c]||[]).filter(x=>isWord(x)&&![...POSALL(x)].some(p=>used.has(p)));if(pool.length){out.push(pool[rnd(pool.length)]);break}}}
  return out.length>=3?out:null}
function formOK(w){return builtIn(w)&&!!formOpts(w)}
function colsOf(w){const e=W(w);if(!e||!e[6])return[];const out=[];for(const c of String(e[6]).split(/[；;]/)){const t=c.trim(),i=t.toLowerCase().indexOf(w.toLowerCase());if(i===0&&t.length>w.length+1)out.push(t.slice(w.length).trim().toLowerCase())}return out}
// 3.1: only collocations whose other half carries meaning (ample ↔ evidence, marine ↔ life); a bare preposition
// (vital ↔ to) fits too many words to be worth matching
const FUNC=new Set('to of in on for with about against from at by into as the a an be is are and or than up out over'.split(' '));
const meaningful=tail=>String(tail).toLowerCase().split(/\s+/).some(x=>x&&!FUNC.has(x));
// a collocation entry pairs its first word with the rest (grand ↔ plans, construct ↔ an argument); the third item is the entry to open
const HEAD_SKIP=new Set('be is are a an the in on at by of to for with as from'.split(' '));
// 3.6.0 连线: only fixed collocations, split where the collocation itself splits. Two sources:
//   the collocation library (FIB 搭配) — only verb/adjective/noun/adverb + preposition and verb + object entries; entries
//   that were just two neighbouring words of a sentence (color preferences, under snow, without | prior training) are out;
//   the dictionary's collocation field — the collocation that starts with the word (vital | to, ample | evidence).
// A bare preposition as the other half is now allowed: picking the right one is what FIB tests. make() keeps such a
// question answerable one way only (see colClash). [head, tail, entry to open, full text]
const COL_TYPES=new Set(['v+p','adj+p','n+p','adv+p','v+n','v+n+p']);
const COL_SKIP=new Set(['other than','such as','thanks to','rather than','instead of','due to','a range of','thousands of','a part of','especially for',
  'further along','need to do sth','decide to','are required to','be able to','helps them concentrate','intrigue sb','let alone sth','chiefly because',
  'seemingly simple','in conflict with','have access to','a cluster of stars','in close proximity to the coast','live in accommodation']);
const AUX=/^(?:to be|had been|has been|have been|be|is|are|was|were|am)\s+/i;
const colSplit=t=>{const m=String(t).replace(AUX,'').trim().match(/^(\S+)\s+(.+)$/);return m&&!HEAD_SKIP.has(m[1].toLowerCase())&&!/^(sb|sth)$/i.test(m[2])?[m[1],m[2]]:null};
function phraseCol(w){if(!isPhrase(w)||COL_SKIP.has(String(w).toLowerCase()))return null;const f=(fxOf(w)||[])[0];
  if(!f||!COL_TYPES.has((f.b||[]).map(b=>b[2]).join('+'))||String(W(w)[0]).includes('…'))return null;
  const sp=colSplit(W(w)[0]);return sp?[sp[0],sp[1],w,sp[0]+' '+sp[1]]:null}
function colOf(w){const pc=phraseCol(w);if(pc)return pc;if(!builtIn(w))return null;const e=W(w);if(!e||!e[6])return null;
  for(const c of String(e[6]).split(/[；;]/)){const t=c.trim().replace(AUX,'');if(!t.toLowerCase().startsWith(w.toLowerCase()+' ')||COL_SKIP.has(t.toLowerCase())||!(window.COLEX&&COLEX[t.toLowerCase()]))continue; // 3.11.0: only with a sentence that uses it
    const tail=t.slice(w.length).trim();if(tail&&!/^(sb|sth)$/i.test(tail))return[w,tail,null,t]}return null}
let COLW=null;function colWords(){if(!COLW)COLW=Object.keys(A.D.W).filter(w=>colOf(w)).concat(phrases().filter(phraseCol));return COLW}
// every tail a head is known to take (dictionary collocations of that word and library entries with the same head)
let HEADT=null;function headTails(h){if(!HEADT){HEADT={};const add=(x,t)=>{x=x.toLowerCase();(HEADT[x]=HEADT[x]||new Set()).add(t.toLowerCase())};
    for(const w of colWords()){const p=colOf(w);add(p[0],p[1])}
    for(const w in A.D.W){const e=A.D.W[w];if(e&&e[6])for(const c of String(e[6]).split(/[；;]/)){const t=c.trim().replace(AUX,'');if(t.toLowerCase().startsWith(w.toLowerCase()+' '))add(w,t.slice(w.length).trim())}}}
  return HEADT[String(h).toLowerCase()]||new Set()}
const first=t=>String(t).toLowerCase().split(/\s+/)[0];
// two pairs clash when one head could also take the other tail: same or near preposition (to / for, in / into),
// or the other tail is a known collocation of that head
function colClash(p,q){const a=first(p[1]),b=first(q[1]);if(a===b||(PREPS.includes(a)&&PREPS.includes(b)&&near(a,b)))return true;
  const ta=headTails(p[0]),tb=headTails(q[0]);return ta.has(q[1].toLowerCase())||tb.has(p[1].toLowerCase())||[...ta].some(t=>first(t)===b&&PREPS.includes(b))||[...tb].some(t=>first(t)===a&&PREPS.includes(a))}
const isPrep=p=>PREPS.includes(first(p[1]))||/^(that|sth|sb)\b/i.test(p[1]);
// 3.11.0: the sentence that shows a collocation, *marked*, and its Chinese: the module's own, or memo.js for built-in words
function colEx(p){if(!p[2])return (window.COLEX||{})[p[3].toLowerCase()]||null;const x=(fxOf(p[2])||[])[0];if(!x)return null;let o='',at=0;for(const [a,b] of x.h){o+=x.s.slice(at,a)+'*'+x.s.slice(a,b)+'*';at=b}return[o+x.s.slice(at),x.zh||'']}
const colSeen=()=>A.LS.get('pte-col-seen',{})||{};
function seenCols(ps){try{CilingStore.atomic(()=>{const v=colSeen();for(const p of ps)v[p[3]]=(v[p[3]]||0)+1;A.LS.set('pte-col-seen',v)})}catch(e){console.log(e)}}
// roots or memory aid of an entry; a phrase borrows those of its first word that has any
function rootOf(w){const e=W(w);if(!e)return '';const r=e[4]||(e[12]&&e[12].rt&&window.VOCAB?VOCAB.rtText(e[12].rt):'')||'';if(r)return r;
  if(/\s/.test(String(e[0])))for(const t of String(e[0]).split(/\s+/)){const h=t.length>3&&headOf(t.replace(/[^A-Za-z'-]/g,''));if(h&&A.D.W[h][4])return h+'：'+A.D.W[h][4]}
  return e[5]||''}
/* 3.11.1: the memory aid as something to look at instead of a line of small print: the parts as blocks, each with its
   meaning under it, then how they add up, on one readable line. Texts without parts (同族、联想) are just that line. */
// 3.11.5: rootparts.js reads the split; prefix-, root and -suffix have a colour each, a whole word is marked 原词, a piece that
// only joins or ends the word stays grey. Tapping a block opens the words that share it.
function partsHtml(rt,w,cn,head){const r=ROOTP.parse(rt,w),say=t=>esc(t).replace(/=([^=；，。]+)/g,' ＝ <b>$1</b>');
  if(r.kind==='memo')return `<span class="rtb">${r.tag?`<span class="rtb-t">${esc(r.tag)}</span>`:''}<span class="rtb-x">${say(r.note)}</span></span>`;
  if(r.kind==='none')return `<span class="rtb rtb-n">${r.note?say(r.note):'拆不出有依据的词根，整词记'}</span>`;
  // the line that joins the roots to the meaning (hinder: 在后面拖着 ＝ 阻碍): the source's own, else bridge.js
  const own=r.note,br=!own&&window.BRIDGE&&BRIDGE[head||w]||'',zh=own&&cn&&!/[A-Za-z=；]/.test(own)&&!own.includes(cn);
  const m=own?say(own)+(zh?' ＝ <b>'+esc(cn)+'</b>':''):cn?(br&&br!==cn?esc(br):'合起来')+' ＝ <b>'+esc(cn)+'</b>':br?esc(br):'';
  return `<span class="rtb"><span class="rtb-p${r.parts.length>3?' rtb-4':''}">${r.tag?`<i class="rtb-t${head&&head!==w?' rtb-h':''}">${esc(r.tag)}</i>`:''}${r.parts.map(p=>`<span class="rk-${p.k}"${p.key?` data-root="${esc(p.key)}"`:p.k==='w'?` data-rw="${esc(p.t.toLowerCase())}"`:''}><b>${esc(ROOTP.show(p))}</b>${p.m||p.k==='w'?`<small>${esc(p.m||'原词')}</small>`:''}</span>`).join('')}</span>${m?`<span class="rtb-x">${m}</span>`:''}</span>`}
function rootHtml(w,o){const r=typeof w==='string'?(o&&o.text)||rootOf(w):'';if(!r)return '';
  // 3.13.0: a phrase borrows the roots of one of its words, so they add up to that word's meaning, not to the phrase's
  const own=W(w),h=/\s/.test(w)&&!(own&&own[4])&&(/^([A-Za-z'-]+)：/.exec(r)||[])[1],x=h&&W(h.toLowerCase())?h.toLowerCase():w;return partsHtml(r,w,W(x)?short(x).replace(/\s*[\/／ˈˌ].*$/,''):'',x)}
const colZh=p=>(window.COLZH&&(COLZH[p[3]]||COLZH[(p[2]||'').toLowerCase()]||COLZH[p[2]]))||(p[2]?short(p[2]):'');
// a built-in word opens its full page; a module or dictionary word opens its card
// the dictionary word behind a collocation's first half (transforms → transform), for its meaning and memory notes
const headOf=x=>window.VOCAB&&VOCAB.headWord?VOCAB.headWord(x):(A.D.W[x]?x:null);
// a pair opens its head word (meaning, roots, memory notes); a phrase with no dictionary word opens the phrase entry
const openPair=p=>{const hw=headOf(p[0]);if(hw){openAny(hw);return}if(window.DICT&&DICT.lemma){DICT.lemma(p[0]).then(l=>{if(l)DICT.open(l,'',true);else openAny(p[2]||p[0])});return}openAny(p[2]||p[0])};
const openAny=w=>{if(A.D.W[w])(A.openWordSay||A.openWord)(w,true);else if(window.VOCAB&&VOCAB.showEntry)VOCAB.showEntry(w)};
const vnOf=w=>window.VOCAB&&VOCAB.vnOf?VOCAB.vnOf(w):null;
function supports(w){return{mean:!!W(w),rev:!!W(w),listen:builtIn(w),tiles:isWord(w),col:!!colOf(w),fib:fibOK(w),form:formOK(w),vn:!!vnOf(w),cz:!!fxOf(w)}}
/* ---------- 搭配填空 (cz): the source sentence with one word of the collocation blanked, four words to choose from ---------- */
// prepositions and particles are offered against other prepositions; near-equivalents (to/into, on/upon) are never
// offered together, since both could fit. Content words are offered against blanked words of other collocations of the
// same word class, with the same ending where possible (transforms / contributes, drawn / applied).
const PREPS='to of in on for with about from at by into as than up off upon between after over out down through within without towards against along across'.split(' ');
const NEAR=[['to','into','towards','toward','onto'],['on','upon','onto'],['in','into','within'],['about','of','on'],['as','like'],['up','upon'],['along','with'],['for','to'],['from','of']];
const near=(a,b)=>NEAR.some(g=>g.includes(a)&&g.includes(b));
const shape=x=>/ing$/.test(x)?'ing':/(ed|en|wn)$/.test(x)?'ed':/ly$/.test(x)?'ly':/[^s]s$/.test(x)?'s':'';
let CZPOOL=null;
function czPool(){if(CZPOOL&&CZPOOL.n===phrases().length)return CZPOOL;const P={};
  for(const k of (window.VOCAB&&VOCAB.fxKeys?VOCAB.fxKeys():[]))for(const x of fxOf(k)||[])for(const [a,b,c] of x.b){if(c==='p')continue;const t=x.s.slice(a,b).toLowerCase();if(!/^[a-z][a-z-]*$/.test(t))continue;(P[c]=P[c]||new Set()).add(t)}
  CZPOOL={n:phrases().length,P};return CZPOOL}
function czOpts(ans,cls,sent){const a=ans.toLowerCase(),inS=new Set(sent.toLowerCase().match(/[a-z]+/g)||[]),out=[];
  if(cls==='p'){for(const x of shuffle(PREPS)){if(out.length>=3)break;if(x===a||near(a,x)||inS.has(x))continue;out.push(x)}}
  else{const P=czPool().P,all=[...(P[cls]||[])].filter(x=>x!==a&&!inS.has(x)&&x.slice(0,4)!==a.slice(0,4));
    const same=shuffle(all.filter(x=>shape(x)===shape(a))),rest=shuffle(all.filter(x=>shape(x)!==shape(a)));
    for(const x of same.concat(rest)){if(out.length>=3)break;out.push(x)}}
  const cap=/^[A-Z]/.test(ans);return out.length<3?null:out.map(x=>cap?x[0].toUpperCase()+x.slice(1):x)}
// 3.1 词形互换 (reduce ↔ reduction): the partner plus three made-up forms built from the same stem with other endings
function vnFakes(w,ans,pos){const st=w.toLowerCase().replace(/(e|y)$/,''),base=w.toLowerCase(),out=new Set();
  if(pos==='n'){for(const x of ['ment','ness'])out.add(base+x);for(const x of ['ation','ance','ence','al','ure','ity','ion','age'])out.add(st+x)}
  else{const b=base.replace(/(ment|ation|tion|sion|ance|ence|ure|al|ness|ity|age)$/,'');for(const x of ['ate','ize','ify','en','e',''])out.add(b+x)}
  return shuffle([...out].filter(x=>x!==ans.toLowerCase()&&x!==base&&x.length>3)).slice(0,3)}

/* ---------- build a question ---------- */
function make(type,w){
  const e=W(w);if(!e)return null;const q={id:uid(),type,w,v:1};
  if(type==='mean'){const o=shuffle([w].concat(others(w,3)));q.opts=o.map(short);q.ai=o.indexOf(w);q.words=o}
  else if(type==='rev'){const o=shuffle([w].concat(others(w,3)));q.opts=o.map(x=>W(x)[0]);q.ai=o.indexOf(w);q.words=o;q.cn=full(w)}
  else if(type==='listen'){const o=shuffle([w].concat(others(w,3)));q.opts=o.map(short);q.ai=o.indexOf(w);q.words=o}
  else if(type==='tiles'){
    // part of the word is given; only a few letters are missing (2–5, never the whole word)
    const L=w.toLowerCase().split(''),n=L.length,k=n<=4?Math.max(1,n-2):Math.min(5,Math.max(2,Math.round(n*0.4)));
    const cand=shuffle(L.map((_,i)=>i).filter(i=>n<=3||i>0)).slice(0,k).sort((a,b)=>a-b);
    let t=shuffle(cand.map(i=>({c:L[i],id:i})));let g=0;while(t.length>1&&t.map(x=>x.c).join('')===cand.map(i=>L[i]).join('')&&g++<10)t=shuffle(t);
    q.tiles=t;q.blank=cand;q.cn=full(w);q.hint=(e[5]||'').replace(/^.*?(拼：|读：)/,'$1')}
  else if(type==='col'){
    // 3.11.3: two pairs (three made the round slow), answerable one way only (colClash); the order is shuffled and q.ti marks the word being studied
    const own=colOf(w);if(!own)return null;
    const rec=A.LS.get('pte-quiz-rec',{})||{},all=shuffle(colWords()); // 3.11.0: words already met first
    const pairs=[own];for(const x of all.filter(x=>rec[x]).concat(all.filter(x=>!rec[x]))){if(pairs.length>=2)break;const p=colOf(x);if(!p||x===w)continue;
      // at most one pair whose other half is a preposition: many verbs take several (transmitted by / to), and a second
      // one would leave two right answers; a content word (ethnic ↔ minorities) only fits its own head
      if(isPrep(p)&&pairs.some(isPrep))continue;
      if(pairs.some(y=>y[0].toLowerCase()===p[0].toLowerCase()||y[1].toLowerCase()===p[1].toLowerCase()||colClash(y,p)))continue;pairs.push(p)}
    if(pairs.length<2)return null;
    const ord=shuffle([0,1]);q.pairs=ord.map(i=>pairs[i]);q.ti=ord.indexOf(0);q.left=q.pairs.map(p=>p[0]);
    // never met → shown first (q.pv); one word too many, so the last row is not a gift
    const sn=colSeen();q.pv=q.pairs.some(p=>!sn[p[3]]);let extra=[];
    for(const x of all){const p=colOf(x);if(!p||isPrep(p)||q.pairs.some(y=>y[0].toLowerCase()===p[0].toLowerCase()||y[1].toLowerCase()===p[1].toLowerCase()||colClash(y,p)))continue;extra=[p[1]];break}
    q.right=shuffle(q.pairs.map(p=>p[1]).concat(extra))}
  else if(type==='fib'){const s=e[8];q.sentence=s.replace(/\*([^*]+)\*/,'_____').replace(/\*/g,'');q.zh=e[9]||'';const o=shuffle([w].concat(fibOthers(w)));if(o.length<3)return null;q.opts=o.map(x=>W(x)[0]);q.ai=o.indexOf(w);q.words=o}
  else if(type==='cz'){const f=fxOf(w);if(!f)return null;const xi=rnd(f.length),x=f[xi];if(!x.b||!x.b.length)return null;
    // particles are the classic FIB trap, so they are blanked a little more often than the content words
    const bs=x.b.map((b,i)=>({i,wt:b[2]==='p'?1.4:1})),tot=bs.reduce((s,y)=>s+y.wt,0);let r=Math.random()*tot,bi=0;for(const y of bs){r-=y.wt;if(r<0){bi=y.i;break}}
    const [a,b,c]=x.b[bi],ans=x.s.slice(a,b),fk=czOpts(ans,c,x.s);if(!fk)return null;
    const o=shuffle([ans].concat(fk));q.opts=o;q.ai=o.indexOf(ans);q.xi=xi;q.bl=[a,b];q.words=o.map(y=>y===ans?w:null)}
  else if(type==='vn'){const p=vnOf(w);if(!p)return null;const [ans,pos]=p,f=vnFakes(e[0],ans,pos);if(f.length<3)return null;
    const o=shuffle([ans].concat(f));q.opts=o;q.ai=o.indexOf(ans);q.pos=pos;q.ans=ans;q.cn=short(w);q.words=o.map(x=>x===ans?(W(ans)?ans:w):null)}
  else if(type==='form'){const s=starred(w),f=formOpts(w);if(!f)return null;const o=shuffle(f.slice(0,4));q.sentence=e[8].replace(/\*([^*]+)\*/,'_____').replace(/\*/g,'');q.zh=e[9]||'';q.opts=o;q.ai=o.findIndex(x=>x.toLowerCase()===s.toLowerCase());const fam=family(w).map(x=>x.toLowerCase());q.words=o.map((x,i)=>i===q.ai||fam.includes(x.toLowerCase())?w:x)}
  else return null;
  return q;
}
// weights: mostly meaning; others when the word has the material. region tilts the mix, never locks it.
// 3.0: each module leans towards what its PTE task needs, gently (a weight goes up to about ×2, nothing is switched off)
//   RA 朗读: hear and say → more listening; FIB 填空: collocation and context → sentence gaps, pairs, word forms;
//   WFD 听写: spell what you hear → letter tiles and listening; SST 概括: listening, some spelling; 拖拽: word forms in context
const TILT={RA:{listen:1.5,tiles:0.5,mean:0.5},FIB:{fib:1.5,col:1.5,form:1,cz:1},WFD:{tiles:2,listen:1.5},SST:{listen:2,tiles:1},DRAG:{form:2,fib:1,col:0.5,cz:1},
  WE:{tiles:2,rev:1,vn:1.5,col:0.5}}; // WE 写作词: write it yourself → spelling like WFD, plus 中译英 and verb ↔ noun
// share of questions in 多题型 that use another format than 看词选义
const SHARE={RA:0.3,FIB:0.35,WFD:0.4,SST:0.35,DRAG:0.35,WE:0.45};const mixShare=f=>SHARE[f]||0.3;
/* 3.10.0 spacing of 点字母拼词. 3.7.0 gave a well-known 拼写 word that was not yet spelt cleanly a spelling question 85% of
   the time; near the end of a day's goal nearly every word served is of that kind, so letter tiles came one after another.
   Now the spelling questions are spaced over ALL questions (quiz and expeditions share the count): at least SPELL_GAP
   other questions sit between two of them, and the word gets another format meanwhile. What 熟 needs is unchanged. */
const SPELL_GAP={less:9,mid:4,more:2};let sinceTiles=2;
const spellGap=()=>{let k='mid';try{k=PLAN.cfg().spell||'mid'}catch(e){}return SPELL_GAP[k]||4};
const spellOpen=()=>sinceTiles>=spellGap();
const asked=t=>{sinceTiles=t==='tiles'?0:sinceTiles+1};
function makeFor(w,ctx){const q=makeFor0(w,ctx);if(q)asked(q.type);return q}
function makeFor0(w,ctx){
  ctx=ctx||{};const sup=supports(w),tilt=TILT[ctx.region]||{};
  // a collocation entry is practised mostly in its own sentence; meaning both ways and the pairing game now and then
  // 3.6.0: 连线 weighs more than 点字母拼词 for a word that has a fixed collocation (285 words do), so over all questions it
  // comes up about a third as often as 点字母拼词 instead of almost never
  const base=isPhrase(w)?{cz:6,mean:1.5,rev:2,col:4}:Object.assign({},ctx.base||{mean:5,rev:2,listen:2,tiles:3,col:8,fib:2,form:2},{vn:2,cz:3});
  // 3.7.0: requirement level of the word — 拼写 leans on spelling and listening, 看懂 on meaning and context
  const LV=ctx.level||(window.VOCAB&&VOCAB.ready&&VOCAB.levelOf?VOCAB.levelOf(w):2);
  if(!isPhrase(w)){const mul=LV===3?{tiles:2.5,listen:1.3,mean:0.6,rev:0.8}:LV===1?{tiles:0.3,mean:1.3,fib:1.3}:{};for(const t in mul)if(base[t]!=null)base[t]*=mul[t]}
  if(!spellOpen())delete base.tiles;
  if(ctx.avoid&&ctx.avoid.length)for(const t of ctx.avoid)if(base[t])base[t]=Math.max(0.2,base[t]*0.3);
  const ts=Object.keys(base).filter(t=>sup[t]&&(!ctx.only||ctx.only.includes(t)));if(!ts.length)return make('mean',w);
  let tot=0;const wt=ts.map(t=>{const v=base[t]*(tilt[t]==null?1:tilt[t]);tot+=v;return v});let x=Math.random()*tot;
  for(let i=0;i<ts.length;i++){x-=wt[i];if(x<0)return make(ts[i],w)||make('mean',w)}
  return make('mean',w);
}

/* ---------- global scheduler for game questions ---------- */
// recent: words shown in any game scene recently (cooldown across battles, events, stele, chest)
let RECENT=[];
// 2.7.3: the pick carries its source. {w, preview}: preview words are shown but never written to the memory model,
// and the flag travels with the word (retry entries keep it), so a later question on it stays a preview.
function pick(ctx){const r=pickSrc(ctx);return r?r.w:null}
function pickSrc(ctx){
  ctx=ctx||{};const V=window.VOCAB;if(!V||!V.ready)return null;
  if(ctx.retry&&ctx.retry.length){const r=ctx.retry.find(x=>x.left<=0);if(r){ctx.retry.splice(ctx.retry.indexOf(r),1);return {w:r.w,preview:!!r.pv}}}
  const rec=A.LS.get('pte-quiz-rec',{}),t0=Date.now(),base=V.studyLemmas?V.studyLemmas(ctx.book):ctx.book?V.lemmas(ctx.book):V.activeLemmas(),inPool=new Set(base);
  // 2.7.4: words due for review from any book join the scene's pool, so expeditions also clear today's reviews
  const RT=V.retiredWords?V.retiredWords():new Set();
  for(const w in rec){const r=rec[w];if(r&&r.st!=='new'&&r.due<=t0&&!inPool.has(w)&&!RT.has(w)&&(!V.inStudy||V.inStudy(w))){inPool.add(w);base.push(w)}}
  // 3.7.0: words marked 熟 stay out of expeditions too (3.13.0: always; their one check is asked in 闯关)
  const kn=A.known||{};
  const pool0=base.filter(w=>W(w)&&!(ctx.exclude||[]).includes(w)),pool1=pool0.filter(w=>!kn[w]),pool=pool1.length?pool1:pool0;
  if(!pool.length)return null;
  // cooldown across scenes: this session's recent words plus the run's own list (saved with the run, survives restarts)
  const R2=ctx.recent||[],cool=[...new Set(RECENT.concat(R2))].slice(-Math.min(24,Math.max(0,pool.length-3)));
  // nothing due: game scenes still need a word, so they practise a word already seen (due soonest). If the book has no
  // seen word left and today's new-word quota is used up, a new word is shown as a preview: it appears in the scene but
  // is not recorded and does not count as introduced today (2.7.2).
  let w=V.schedule(pool,cool,rec,Date.now())||V.schedule(pool,cool,rec,Date.now(),{practice:true}),preview=false;
  if(!w){const fresh=pool.filter(x=>!rec[x]&&!cool.includes(x));const P2=fresh.length?fresh:pool.filter(x=>!rec[x]);if(P2.length){w=P2[Math.floor(Math.random()*P2.length)];preview=true}}
  if(w){RECENT.push(w);if(RECENT.length>40)RECENT.shift();if(ctx.recent){R2.push(w);if(R2.length>30)R2.shift()}}
  return w?{w,preview}:null;
}
function tickRetry(list){for(const r of (list||[]))r.left--}

/* ---------- evidence ---------- */
// every question in the game also feeds the memory model and today's plan (2.7)
function record(q,ok,src,st){if(window.TALLY)CilingStore.atomic(()=>TALLY.add(ok));
  if(window.VOCAB&&VOCAB.recordDim)VOCAB.recordDim(q.w,DIM[q.type]||'mean',ok&&!(st&&st.hints),src||'game');
  if(ok&&st&&st.hints&&q.type==='tiles'&&A.LS.get('pte-quiz-rec',{})[q.w]){PLAN.study(q.w,false);return}
  if(window.PLAN)PLAN.reviewWord(q.w,!ok||(st&&st.hints)?1:3,{easy:!!(st&&st.hard)})}

/* ---------- auto read ---------- */
const cfg=()=>Object.assign({readOnPick:true},A.LS.get('pte-learn-cfg',{}));
function setCfg(k,v){const c=cfg();c[k]=v;A.LS.set('pte-learn-cfg',c)}
const SHOWN=new WeakSet(); // question states already shown once (only the first showing cuts old audio)
function readWord(w){if(!w||!cfg().readOnPick)return;if(A.P&&A.P.on)return;if(A.canSay?A.canSay(w):builtIn(w))A.sayOnce('snd',w)}

/* ---------- render ---------- */
const CSS=`
.lq{background:var(--card);border-radius:16px;padding:14px 12px;color:var(--ink)}
.lq-k{font:700 11.5px "Noto Sans SC",sans-serif;color:#9a5fd6;display:flex;justify-content:space-between;gap:6px}
.lq-p{font:800 28px/1.2 Inter,"Noto Sans SC",sans-serif;color:var(--blue);text-align:center;margin:8px 0 2px;text-wrap:balance}
.lq-p.zh{font:800 21px/1.4 "Noto Sans SC",sans-serif;color:var(--ink)}
.lq-s{font:500 17px/1.5 Inter,sans-serif;text-align:center;margin:8px 2px}.lq-s b{color:var(--blue)}
.lq-gap{display:inline-block;min-width:64px;border-bottom:2.5px solid #9a5fd6;margin:0 2px;text-align:center;line-height:1.2}.lq-gap.f{color:#2f9e47;font-weight:800;border-color:#2f9e47}
.lq-z{font-size:12.5px;color:var(--sub);text-align:center}
.lq-ipa{text-align:center;color:var(--sub);font-size:13px}
.lq-say{display:block;margin:6px auto 0;height:40px;border-radius:20px;border:none;background:var(--blue);color:#fff;font:700 14px "Noto Sans SC",sans-serif;padding:0 18px}
.lq-say.big{height:64px;width:64px;border-radius:32px;font-size:26px;padding:0}
.lq-o{display:grid;gap:8px;margin-top:10px}
/* 3.13.1: one row per option, the word on the left and, once answered, its other half on the right. Two columns cut long words
   in the middle (complementar / y), left a hole with three options and made the boxes jump in height at the answer */
.lq-o button{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:50px;border-radius:14px;border:2px solid var(--line);background:var(--bg);color:var(--ink);font:500 17px/1.35 Inter,"Noto Sans SC",sans-serif;padding:7px 14px;text-align:left}
.lq-o button>span{flex:0 1 auto;min-width:min-content}.lq-o button>span,.lq-tr{text-wrap:balance}.lq-col button{min-width:0}.lq-tiles{margin-bottom:6px}
.lq-o button.lq-ok{background:#e3f6e6;border-color:#2f9e47;color:#1d5e33}.lq-o button.lq-bad{background:#fde2e0;border-color:#e0574a;color:#8a2a20}
.lq-slots,.lq-tiles{display:flex;flex-wrap:wrap;justify-content:center;margin-top:10px}
.lq-slots button,.lq-tiles button{width:38px;height:46px;margin:2px;border-radius:10px;border:2px solid var(--line);background:var(--bg);color:var(--ink);font:800 21px Inter,sans-serif;text-transform:lowercase}
.lq-slots button{border-style:dashed;background:none}.lq-slots button.f{border-style:solid;background:var(--card);color:var(--blue)}
.lq-full{margin:14px 0 4px;text-align:center;font:800 30px Inter,sans-serif;color:var(--blue);letter-spacing:1px;animation:lqPop .35s ease}
@keyframes lqPop{0%{transform:scale(.85);opacity:.3}100%{transform:none;opacity:1}}
.lq-tiles button{background:#fff3d6;border-color:#e8c57a;color:#6a4a10;box-shadow:0 3px 0 #e8c57a}
.lq-tiles button.used{visibility:hidden}
.lq-slots.lq-ok button{border-color:#2f9e47;color:#1d5e33;background:#e3f6e6}.lq-slots.lq-bad button{border-color:#e0574a;color:#8a2a20;background:#fde2e0}
.lq-body.no-swipe{touch-action:pan-y;margin:0 -12px;padding:0 12px 6px}.lq-slots.shake{animation:lqShake .35s}
.lq-slots button.ok{border-style:solid;border-color:#2f9e47;color:#1d5e33;background:#e3f6e6}.lq-slots button.x{border-style:solid;border-color:#e0574a;color:#b3261e;background:#fde2e0;text-decoration:line-through}
.lq-mine{font:800 18px Inter,sans-serif;color:var(--ink);letter-spacing:.5px}.lq-mine i{font-style:normal;color:#b3261e;text-decoration:underline wavy #e0574a}
.lq-slots button.fx{border:none;background:none;color:var(--ink);width:auto;min-width:16px;padding:0 1px;margin:2px 0}
/* 3.13.1: a word being spelt stays on one line, however long: --k shrinks boxes and letters together (fitSlots) */
.lq-slots{flex-wrap:nowrap;align-items:center}.lq-slots button{flex:none;width:calc(38px*var(--k,1));height:calc(46px*max(var(--k,1),.8));font-size:calc(21px*max(var(--k,1),.72));margin:2px calc(2px*var(--k,1));padding:0}.lq-slots button.fx{min-width:calc(16px*var(--k,1));margin:2px 0;padding:0 calc(1px*var(--k,1))}
.lq-slots button[data-s]{border-color:#9a5fd6;touch-action:none}.lq-tiles button{touch-action:none}
.lq-slots button.ok[data-s]{border-color:#2f9e47}.lq-slots button.x[data-s]{border-color:#e0574a;text-decoration:none}
.lq-slots button.sw{position:relative;box-shadow:0 0 0 3px #f2b84b}.lq-slots button.sw::after{content:'⇄';position:absolute;left:0;right:0;bottom:-21px;font:800 15px Inter,sans-serif;color:#c07a10;text-decoration:none}.lq-slots button.sel{transform:translateY(-4px);background:#fff3d6}
.lq-fix{margin-top:28px;font-size:14px;color:var(--ink)}
.cm{display:grid;gap:8px;margin-top:10px}.cm-c{border:2px solid var(--line);border-radius:14px;background:var(--bg);padding:9px 12px;position:relative}.cm-c p{margin:0}.cm-c .cm-zh{font:600 15px/1.4 "Noto Sans SC",sans-serif;color:var(--sub)}.cm-c .cm-en{font:700 19px/1.5 Inter,sans-serif;color:var(--ink)}.cm-c .cm-en i{font-style:normal;border-bottom:2.5px solid var(--line)}
.cm-c.cm-on{border-color:var(--blue);background:var(--card)}.cm-c.cm-on .cm-en i{border-color:var(--blue)}.cm-c.cm-ok{border-color:#7cc78a}.cm-c.cm-ok .cm-en b{color:#2f9e47}.cm-c.cm-miss{border-color:#e0a02a}.cm-c.cm-miss .cm-en b{color:#c07a10}.cm-c.cm-pop{animation:lqPop .35s ease}.cm-c.cm-full .cm-en b{color:var(--blue)}.cm-c.cm-full.cm-ok .cm-en b{color:#2f9e47}
.cm-c .cm-ex{font:500 15.5px/1.5 Inter,sans-serif;margin-top:6px;padding-left:40px;position:relative;min-height:30px}.cm-c .cm-ez{padding-left:40px}.cm-c .cm-ex b{color:var(--blue)}.cm-c .cm-ez{font-size:13.5px;color:var(--sub)}.cm-c .cm-rt{margin-top:9px;cursor:pointer}
.cm-say{float:right;width:40px;height:40px;border-radius:20px;border:none;background:var(--blue);color:#fff;font-size:14px;margin:0 -4px 0 8px}.cm-say.playing,.cm-sx.playing{opacity:.6}.cm-sx{width:30px;height:30px;border-radius:15px;border:none;background:rgba(47,98,214,.14);color:var(--blue);font-size:11px;padding:0 0 0 2px;margin:0;position:absolute;left:0;top:0}.cm-sx::after{content:'';position:absolute;top:-7px;right:-7px;bottom:-7px;left:-7px}.cm-c.cm-read{border-color:var(--blue);box-shadow:0 0 0 2px var(--blue)}
.cm-t{display:flex;flex-wrap:wrap;justify-content:center;gap:9px;margin-top:14px}.cm-t button{min-height:48px;padding:6px 18px;border-radius:14px;border:2px solid #e8c57a;background:#fff3d6;color:#6a4a10;font:700 17px Inter,sans-serif;box-shadow:0 3px 0 #e8c57a}.cm-t .cm-used{visibility:hidden}.cm-t .cm-bad{background:#fde2e0;border-color:#e0574a;color:#8a2a20;box-shadow:none;animation:lqShake .35s}
.cm-h{margin-top:12px;border-radius:12px;background:var(--bg);padding:9px 12px;font:500 15px/1.6 Inter,"Noto Sans SC",sans-serif}.cm-h b{color:var(--blue)}.cm-h small{display:block;color:var(--sub);font-size:13px}
.rtb{display:block;color:var(--ink);font:500 15.5px/1.5 "Noto Sans SC",sans-serif;text-align:left}.rtb-t{display:inline-block;font-weight:700;font-size:13px;border-radius:6px;padding:1px 7px;margin:0 6px 4px 0;background:rgba(138,95,192,.14);color:#6b41ab}
.rtb-p{display:flex;flex-wrap:wrap;align-items:flex-start;gap:6px}.rtb-p>span{background:rgba(138,95,192,.13);border-radius:9px;padding:4px 11px;text-align:center;min-width:34px}.rtb-p b{display:block;font:700 17px/1.3 Inter,sans-serif;color:#6b41ab}.rtb-p small{display:block;margin:0;font:500 13.5px/1.35 "Noto Sans SC",sans-serif;color:var(--ink)}
/* 3.13.1: the + is drawn in front of the part it adds, so a line never ends with one; four parts and more sit closer */
.rtb-p>span{position:relative}.rtb-p>span~span{margin-left:16px}.rtb-p>span~span::before{content:'+';position:absolute;left:-22px;width:22px;top:0;line-height:30px;text-align:center;color:var(--sub);font:500 15.5px/30px Inter,sans-serif}
.rtb-4>span{padding:4px 5px;min-width:0}.rtb-4{gap:6px 2px}.rtb-4>span~span{margin-left:13px}.rtb-4>span~span::before{left:-14px;width:14px}
.rtb-p .rk-p{background:rgba(47,98,214,.12)}.rtb-p .rk-p b{color:#2a55b8}.rtb-p .rk-s{background:rgba(47,158,71,.13)}.rtb-p .rk-s b{color:#24753a}.rtb-p .rk-w{background:rgba(200,130,30,.15)}.rtb-p .rk-w b{color:#8a5a10}.rtb-p .rk-x{background:none;padding:4px 2px;min-width:0}.rtb-p .rk-x b{color:var(--sub);font-weight:500}.rtb-p [data-root],.rtb-p [data-rw]{cursor:pointer}.rtb-n{color:var(--sub);font-size:14px}.rtb-x{display:block;margin-top:5px}.rtb-t+.rtb-x{display:inline}.rtb-p .rtb-t{font-style:normal;margin:4px 2px 0 0}.rtb-p .rtb-h{flex:0 0 100%;margin:0;padding:0;background:none;font:700 16px/1.2 Inter,sans-serif}.rtb-x b{font-weight:700}
.lq-roots{display:grid;gap:8px;margin-top:12px}.lq-roots>div{border-left:4px solid #2f9e47;background:var(--bg);border-radius:4px 12px 12px 4px;padding:9px 12px;cursor:pointer}.lq-roots>.lq-rx{border-color:#e0574a}.lq-roots>div>b{font:700 18px Inter,sans-serif;margin-right:8px}.lq-roots>div>span:not(.rtb){font-size:15px;color:var(--sub)}.lq-roots .rtb{margin-top:6px}
.lq-ghost{position:fixed;z-index:9999;width:38px;height:46px;border-radius:10px;border:2px solid #9a5fd6;background:#f3e8ff;color:#6a3fd0;font:800 21px Inter,sans-serif;pointer-events:none;box-shadow:0 6px 14px rgba(0,0,0,.25)}
.lq-row{display:flex;gap:8px;justify-content:center;margin-top:10px}
.lq-row button{height:40px;border-radius:12px;padding:0 14px;border:1px solid var(--line);background:var(--bg);color:var(--ink);font:600 14px "Noto Sans SC",sans-serif}
.lq-row button.pri{background:var(--blue);border-color:var(--blue);color:#fff}
.lq-row button:disabled{opacity:.4}
.lq-cw .vb-say{float:right;margin:-2px -2px 0 8px;padding:2px 6px;border-radius:8px;background:rgba(0,0,0,.05);font-size:15px}.lq-cw .vb-say.playing{background:#ffe2b8}
.lq-hw{display:block;font:normal 500 12px/1.4 'Noto Sans SC',sans-serif;color:var(--sub);margin-top:2px}
.lq-tr{flex:0 1 auto;min-width:min-content;max-width:60%;margin-left:auto;text-align:right;font:500 16px/1.35 Inter,'Noto Sans SC',sans-serif;color:var(--sub)}.lq-o .lq-ok .lq-tr,.lq-o .lq-bad .lq-tr{color:inherit}
.lq-col{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px;margin-top:10px}
.lq-col button{min-height:46px;border-radius:12px;border:2px solid var(--line);background:var(--bg);color:var(--ink);font:600 15px Inter,sans-serif;padding:4px 8px}
.lq-col button.lq-sel{border-color:var(--blue);background:#e5eeff}.lq-col button.lq-done{border-color:#2f9e47;background:#e3f6e6;color:#1d5e33}.lq-col button.lq-bad{border-color:#e0574a;background:#fde2e0}.lq-col button.lq-hint{border-color:#e0a02a;background:#fff3d6;box-shadow:0 0 0 3px rgba(224,160,42,.35)}.lq-cols{display:grid;gap:6px;margin-top:8px}.lq-cw{text-align:left;border:1px solid var(--line);border-radius:10px;background:var(--card);padding:7px 10px;color:var(--ink);font-size:14px}
.lq-cw b{font-family:Inter,sans-serif;color:var(--blue)}.lq-cw span{color:var(--sub);font-size:13px}.lq-cw small{display:block;color:var(--sub);font-size:12.5px;margin-top:2px;font-family:Inter,sans-serif}
.lq-col button.lq-ans{border-color:#7aa2e0;background:#eef4ff;color:#23406e}.lq-col button.lq-miss{border-color:#e0a02a;background:#fff3d6;color:#7a4c06}
.lq-fb{margin-top:10px;border-radius:12px;padding:10px;font:500 14px/1.55 "Noto Sans SC",sans-serif;background:var(--bg)}
.lq-fb b.lq-w{color:var(--blue);font:800 16px Inter,sans-serif;cursor:pointer;text-decoration:underline dotted}
.lq-fb .r{font-weight:800}.lq-cz b{color:var(--blue)}.lq-fb .r.lq-ok{color:#2f9e47}.lq-fb .r.lq-bad{color:#c0392b}
@keyframes lqShake{25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}
@media (prefers-color-scheme:dark){.rtb-p .rk-p b{color:#9dbcff}.rtb-p .rk-s b{color:#8fd6a0}.rtb-p .rk-w b{color:#f0c27a}}
@media (prefers-color-scheme:dark){.cm-t button{background:#3a3020;color:#ffe2a8;border-color:#6a5530;box-shadow:0 3px 0 #6a5530}.rtb-p b,.rtb-t{color:#cbb3f0}.lq-slots button.sel{background:#3a3020}.lq-tiles button{background:#3a3020;color:#ffe2a8;border-color:#6a5530;box-shadow:0 3px 0 #6a5530}.lq-o button.lq-ok,.lq-col button.lq-ans{background:#1d2a40;color:#bcd3ff;border-color:#4a6aa0}.lq-col button.lq-miss,.lq-col button.lq-hint{background:#3d3018;color:#ffd9a0;border-color:#b07a20}.lq-col button.lq-done{background:#1f3d2a;color:#bdf0c9}.lq-o button.lq-bad{background:#4a2420;color:#ffc6bd}.lq-col button.lq-sel{background:#22355a}}
`;
const esc=s=>A.esc(String(s==null?'':s));
// the sentence with the collocation's words in bold and the blank as a gap (or, answered, the word filled in)
function czFx(q){const f=fxOf(q.w)||[],x=f[q.xi]||f[0],a=q.opts&&q.opts[q.ai];if(!x)return null;if(x.s.slice(q.bl[0],q.bl[1])===a)return x;
  // a question saved before the sentences were replaced (3.11.0): find its blank again, or go without the sentence
  const b=(x.b||[]).find(b=>x.s.slice(b[0],b[1])===a);if(!b)return null;q.bl=[b[0],b[1]];return x}
function czSent(x,bl,fill){const s=x.s,cut=[];for(const [a,b] of x.h)cut.push([a,b,a===bl[0]?'gap':'b']);if(!cut.some(c=>c[2]==='gap'))cut.push([bl[0],bl[1],'gap']);cut.sort((p,q)=>p[0]-q[0]);
  let out='',at=0;for(const [a,b,k] of cut){if(a<at)continue;out+=esc(s.slice(at,a));out+=k==='gap'?(fill?`<span class="lq-gap f">${esc(fill)}</span>`:'<span class="lq-gap">　　　</span>'):`<b>${esc(s.slice(a,b))}</b>`;at=b}
  return out+esc(s.slice(at))}
/* 3.11.2 搭配配对 reads by itself: the collocations of a first meeting once in order, then each pair as it is matched. They
   queue up, so quick tapping cuts none of them short. Anything else that speaks (a ▶, a word tapped in a sentence, the next
   question) ends the queue. Off together with 选完自动朗读, silent while 随身听 plays. */
let CQ={id:'',list:[],on:false};
function colRead(q,ix){if(!cfg().readOnPick||A.P&&A.P.on)return;if(CQ.id!==q.id)CQ={id:q.id,list:[],on:false};const c=CQ;c.list.push(...ix);if(c.on)return;c.on=true;
  (async()=>{while(c.list.length&&CQ===c){const host=document.querySelector(`[data-colq="${q.id}"]`);if(!host)break;const i=c.list.shift(),p=q.pairs[i],lit=on=>document.querySelectorAll(`[data-colq="${q.id}"] [data-l="${i}"]`).forEach(e=>e.classList.toggle('cm-read',on));
    lit(true);const ok=await A.sayOnce('snd',colKey(p));lit(false);if(ok!==true){c.list=[];break}await new Promise(r=>setTimeout(r,260))}c.on=false})()}
const colKey=p=>p[2]||'col '+p[3].toLowerCase();
// st: the persisted state of this attempt {done, ok, answer, tries}. opts: {onFirst(ok,ans), onDone(), untilRight, label, continueText}
function render(box,q,st,opts){
  opts=opts||{};st=st||{};
  // the caller saves st on every change that must survive a restart (a first miss, a matched pair), not only at the end
  const stChanged=()=>{if(opts.onChange)try{opts.onChange(st)}catch(e){console.log(e)}};
  const done=!!st.done,e=W(q.w)||[];
  let h=`<div class="lq"><div class="lq-k"><span>${TYPE_NAME[q.type]||''}${opts.label?' · '+esc(opts.label):''}</span><span>${opts.right||''}</span></div>`;
  if(q.type==='mean')h+=`<div class="lq-p fit">${esc(e[0])}</div><div class="lq-ipa">${e[1]?'/'+esc(e[1])+'/':''}</div><button class="lq-say" data-say>▶ 读音</button>`;
  if(q.type==='rev')h+=`<div class="lq-p zh">${esc(q.cn)}</div><div class="lq-z">选出对应的英文</div>`;
  if(q.type==='listen')h+=`<div style="text-align:center;margin-top:8px"><button class="lq-say big" data-say>▶</button></div><div class="lq-z" style="margin-top:6px">听读音，选意思${done?'：<b>'+esc(e[0])+'</b>':''}</div>`;
  if(q.type==='tiles')h+=`<div class="lq-p zh">${esc(q.cn)}</div><button class="lq-say" data-say>▶ 听一遍</button>`;
  if(q.type==='vn')h+=`<div class="lq-p fit">${esc(e[0])}</div><div class="lq-z">${esc(q.cn)} · ${q.pos==='n'?'动词':'名词'}　它的${q.pos==='n'?'名词':'动词'}形式是？</div>`;
  if(q.type==='fib'||q.type==='form')h+=`<div class="lq-s" lang="en">${esc(q.sentence).replace('_____','<b>_____</b>')}</div><div class="lq-z">${esc(q.zh)}</div>`;
  if(q.type==='cz'){const x=czFx(q);if(x)h+=`<div class="lq-s" lang="en" style="text-align:left">${czSent(x,q.bl,done?q.opts[q.ai]:null)}</div><div class="lq-z">选出空格里的词（加粗的是这组搭配的其他部分）</div>`}
  if(q.type==='col')h+=`<div class="lq-z" style="margin-top:6px"></div>`;
  h+=`<div class="lq-body"></div><div class="lq-after"></div></div>`;
  box.innerHTML=h;
  if(A.fitAll)A.fitAll(box); // a long word gets smaller instead of being cut in two
  // 3.11.1: moving letters sideways must not turn the page (hSwipe ignores touches that start inside .no-swipe)
  if(q.type==='tiles'&&!done)box.querySelector('.lq-body').classList.add('no-swipe');
  const body=box.querySelector('.lq-body'),after=box.querySelector('.lq-after');
  box.querySelectorAll('[data-say]').forEach(b=>b.onclick=()=>A.sayOnce('snd',q.w,b));
  // a new question cuts off any word still being read for the previous screen (it sounded like part of this question)
  if(!done&&!SHOWN.has(st)){SHOWN.add(st);if(A.stopSay&&!opts.keepSay&&!(A.P&&A.P.on))A.stopSay()}
  if(q.type==='listen'&&!done&&opts.autoplay!==false)setTimeout(()=>A.sayOnce('snd',q.w),200);
  const finish=(ok,ans)=>{if(st.done)return;const before=JSON.stringify(st);st.done=true;st.ok=ok;st.answer=ans;
    // the answer is shown as right/wrong only after it has been saved; if saving fails the question opens again
    try{opts.onFirst&&opts.onFirst(ok,ans)}catch(err){console.log(err);const b=JSON.parse(before);for(const k of Object.keys(st))delete st[k];Object.assign(st,b);
      if(A&&A.toast)A.toast('这一题没能保存，请再答一次',2600);render(box,q,st,opts);return}if(!opts.noRead)readWord(q.w);if(!opts.noAfter)showAfter()};
  function czAfter(q){const x=czFx(q);if(!x)return'';const s=x.s;let out='',at=0;for(const [a,b] of x.h){out+=esc(s.slice(at,a))+'<b>'+esc(s.slice(a,b))+'</b>';at=b}
    return `<div style="margin-top:6px;font:500 14px/1.55 Inter,sans-serif;color:var(--ink)" class="lq-cz" lang="en">${out+esc(s.slice(at))}</div><div style="color:var(--sub);font-size:13px">${esc(x.zh||'')}</div>`}
  function showAfter(){
    const ok=st.ok;
    const col=(e[6]||'').split(/[；;]/)[0];
    after.innerHTML=`<div class="lq-fb"><span class="r ${ok?'lq-ok':'lq-bad'}">${ok?(st.hard?(q.type==='tiles'?'✓ 换一次就对（按勉强记得记）':'✓ 配对了（按勉强记得记）'):'✓ 首答正确'):st.dk?'💡 答案':q.type==='col'?'✗ 这个词的搭配错了两次':'✗ 首答错误'}</span>　<b class="lq-w" data-w>${esc(e[0]||q.w)}</b> ${esc(full(q.w))}${col?`<br><span style="color:var(--sub)">搭配：${esc(col)}</span>`:''}${q.type==='fib'||q.type==='form'?`<br><span style="color:var(--sub)">${esc(e[8]||'').replace(/\*([^*]+)\*/g,'<b>$1</b>')}</span>`:''}${''}${q.type==='cz'?czAfter(q):''}</div>
      ${opts.onDone?`<div class="lq-row"><button class="pri" data-next>${esc(opts.continueText||'继续')}</button></div>`:''}`;
    const w=after.querySelector('[data-w]');if(w)w.onclick=()=>openAny(q.w);
    after.querySelectorAll('[data-cw]').forEach(b=>b.onclick=()=>openAny(b.dataset.cw));
    const n=after.querySelector('[data-next]');if(n)n.onclick=()=>opts.onDone();
  }
  // choice types
  if(q.opts&&q.type!=='col'){
    body.innerHTML=`<div class="lq-o">${q.opts.map((o,i)=>`<button data-i="${i}"><span>${esc(o)}</span></button>`).join('')}</div>`;
    const bs=[...body.querySelectorAll('[data-i]')];
    // 3.6.0: once answered, every option also shows its other half (Chinese options their English, English options
    // their Chinese), the wrong ones too, so the distractors teach something as well
    const tr=i=>{const o=String(q.opts[i]),zh=/[\u4e00-\u9fff]/.test(o),ws=q.type!=='cz'&&q.words&&q.words[i];
      if(ws&&W(ws))return zh?W(ws)[0]:short(ws);if(zh)return '';const x=W(o)?o:W(o.toLowerCase())?o.toLowerCase():null;return x?short(x):''};
    const paint=()=>{bs.forEach((b,i)=>{b.classList.toggle('lq-ok',i===q.ai);b.classList.toggle('lq-bad',i===st.answer&&i!==q.ai);
      if(st.done&&!b.querySelector('.lq-tr')){const t=tr(i)
        if(t)b.insertAdjacentHTML('beforeend',`<small class="lq-tr">${esc(t)}</small>`)}})};
    // 3.11.1: the roots of the answer, and of the word picked by mistake, stand under the options where there is room to read
    const rootsOf=()=>{if(!st.done||body.querySelector('.lq-roots'))return;const seen=new Set(),rows=[];
      for(const i of [q.ai,st.answer]){if(i==null||i<0||!q.opts[i])continue;const o=String(q.opts[i]),ws=q.type!=='cz'&&q.words&&q.words[i],w=ws&&W(ws)?ws:W(o)?o:headOf(o);if(!w||seen.has(w))continue;seen.add(w);const h=rootHtml(w);if(h)rows.push(`<div data-rw="${esc(w)}"${i===q.ai?'':' class="lq-rx"'}><b>${esc(W(w)[0])}</b><span>${esc(short(w))}</span>${h}</div>`)}
      if(rows.length)body.insertAdjacentHTML('beforeend',`<div class="lq-roots">${rows.join('')}</div>`)};
    if(done){paint();rootsOf()}
    body.onclick=ev=>{const rw=ev.target.closest('[data-rw]');if(rw){openAny(rw.dataset.rw);return}const b=ev.target.closest('[data-i]');if(!b)return;const i=+b.dataset.i;
      if(st.done){const ws=q.words&&q.words[i];if(ws&&W(ws))openAny(ws);return}
      if(opts.untilRight&&i!==q.ai){b.classList.add('lq-bad');st.tries=(st.tries||0)+1;st.firstWrong=true;stChanged();return}
      const ok=i===q.ai&&!st.firstWrong;finish(ok,i);paint();rootsOf()};
  }
  if(q.type==='tiles'){
    const word=q.w.toLowerCase(),N=word.length,blank=q.blank||word.split('').map((_,i)=>i),nb=blank.length;
    // fill[j] = tile id placed in the j-th blank
    let fill=st.fill||[];
    if(st.done&&st.ok&&!st.fill){fill=blank.map(i=>i)}
    const letterAt=i=>{const j=blank.indexOf(i);if(j<0)return word[i];const id=fill[j];return id===undefined?'':q.tiles.find(t=>t.id===id).c};
    const full=()=>fill.filter(x=>x!==undefined).length===nb;
    // 3.11.0: no 确认 button. As soon as every blank is filled the spelling is checked: right → done; wrong → right letters
    // turn green, wrong ones red, and ⇄ marks two boxes to swap (drag one onto the other, or tap one then the other). Each
    // swap is checked again, so the word finishes by itself once it is right. Put right with one swap = 勉强记得, more = wrong.
    const need=j=>word[blank[j]],at=j=>{const id=fill[j];return id===undefined?'':q.tiles.find(t=>t.id===id).c},isWrong=()=>full()&&blank.some((_,j)=>at(j)!==need(j));
    const swapHint=()=>{const bad=blank.map((_,j)=>j).filter(j=>at(j)!==need(j));let one=null;
      for(const j of bad)for(const k of bad)if(j!==k&&at(k)===need(j)){if(at(j)===need(k))return[j,k];one=one||[j,k]}return one||[]};
    let pick2=-1,lock=false;
    const draw=()=>{
      // finished: the whole word as plain text; the first wrong spelling stays underneath to compare (3.9.4)
      if(st.done){const ty=st.typed;body.innerHTML=`<div class="lq-full fit">${esc(q.w)}</div>${ty?`<div class="lq-z">你第一次拼的：<b class="lq-mine">${[...ty].map((c,i)=>c===word[i]?esc(c):`<i>${esc(c)}</i>`).join('')}</b></div>`:''}`;if(A.fitAll)A.fitAll(body);return}
      const wrong=isWrong()&&(st.tries||0)>0,sw=wrong?swapHint():[];
      const cls=j=>(fill[j]!==undefined?'f':'')+(wrong?(at(j)===need(j)?' ok':' x'):'')+(sw.includes(j)?' sw':'')+(j===pick2?' sel':'');
      body.innerHTML=`<div class="lq-slots">${Array.from({length:N},(_,i)=>{const j=blank.indexOf(i);return j<0?`<button class="fx" disabled>${esc(word[i])}</button>`:`<button data-s="${j}" class="${cls(j)}">${esc(letterAt(i))}</button>`}).join('')}</div>
       ${wrong?`<div class="lq-z lq-fix">红的放错了。先换标 ⇄ 的两格：拖过去，或者点一格再点另一格</div>`:`<div class="lq-tiles">${q.tiles.map(t=>`<button data-t="${t.id}" class="${fill.includes(t.id)?'used':''}">${esc(t.c)}</button>`).join('')}</div>
       <div class="lq-z">点字母或拖进空格，填满自动判对错；已填的可以拖着换位，轻点撤回</div>`}
       <div class="lq-row"><button data-clear>清空重填</button></div>
       ${q.hint&&(st.tries||0)>=2?`<div class="lq-z">${esc(q.hint)}</div>`:''}`;fitSlots();
    };
    const fitSlots=()=>{const s=body.querySelector('.lq-slots');if(!s||!s.clientWidth)return;let k=1;for(let n=0;n<5;n++){s.style.setProperty('--k',k);let w=0;for(const b of s.children){const c=getComputedStyle(b);w+=b.getBoundingClientRect().width+parseFloat(c.marginLeft)+parseFloat(c.marginRight)}if(w<=s.clientWidth+.5)break;k=Math.max(.35,k*(s.clientWidth-1)/w)}};
    const check=()=>{lock=false;if(st.done||!full())return;const got=Array.from({length:N},(_,i)=>letterAt(i)).join('');st.fill=fill;
      if(got!==word){st.tries=(st.tries||0)+1;if(!st.typed)st.typed=got;if(st.tries>=2)st.firstWrong=true;stChanged();draw();const sl=body.querySelector('.lq-slots');if(sl)sl.classList.add('shake');try{navigator.vibrate&&navigator.vibrate(25)}catch(e){}return}
      const ok=(st.tries||0)<2;if(ok&&st.tries){st.hard=true;stChanged()}finish(ok,got);draw()};
    // redraw after a move, then check once every blank is filled
    const moved=()=>{pick2=-1;st.fill=fill;draw();if(full()){lock=true;setTimeout(check,(st.tries||0)?90:170)}};
    const swap=(a,b)=>{const t=fill[a];fill[a]=fill[b];fill[b]=t;moved()};
    // drag a letter from the row or from a box onto a box (pointer events; a short tap stays a tap)
    let drag=null;
    body.addEventListener('pointerdown',ev=>{if(st.done||lock)return;const s2=ev.target.closest('[data-s]'),t2=ev.target.closest('[data-t]');
      if(s2&&fill[+s2.dataset.s]!==undefined)drag={j:+s2.dataset.s};else if(t2&&!fill.includes(+t2.dataset.t))drag={id:+t2.dataset.t};else return;
      Object.assign(drag,{x:ev.clientX,y:ev.clientY,moved:false,el:s2||t2,ghost:null})});
    body.addEventListener('pointermove',ev=>{if(!drag)return;const dx=ev.clientX-drag.x,dy=ev.clientY-drag.y;if(!drag.moved&&Math.hypot(dx,dy)<8)return;
      if(!drag.moved){drag.moved=true;const g=drag.el.cloneNode(true);g.className='lq-ghost';document.body.appendChild(g);drag.ghost=g;drag.el.style.opacity='.3';try{body.setPointerCapture(ev.pointerId)}catch(e){}}
      drag.ghost.style.left=ev.clientX-19+'px';drag.ghost.style.top=ev.clientY-23+'px';ev.preventDefault()});
    const drop=ev=>{if(!drag)return;const d=drag;drag=null;if(d.ghost)d.ghost.remove();d.el.style.opacity='';if(!d.moved)return;
      body.__dragged=true;setTimeout(()=>{body.__dragged=false},50);if(!ev)return;
      const under=document.elementFromPoint(ev.clientX,ev.clientY),t=under&&under.closest&&under.closest('[data-s]');
      if(t&&body.contains(t)){const j2=+t.dataset.s;if(d.id!==undefined){fill[j2]=d.id;moved()}else if(j2!==d.j)swap(d.j,j2)}};
    body.addEventListener('pointerup',drop);
    // a system cancel (scroll takeover, call, app switch) drops the drag without moving anything
    body.addEventListener('pointercancel',()=>drop(null));
    body.onclick=ev=>{if(st.done||lock||body.__dragged)return;const t=ev.target.closest('[data-t]'),s2=ev.target.closest('[data-s]');
      if(t){const id=+t.dataset.t;if(fill.includes(id))return;let k=0;while(fill[k]!==undefined)k++;if(k>=nb)return;fill[k]=id;moved();return}
      if(s2){const j=+s2.dataset.s;if(fill[j]===undefined)return;
        if(full()){if(pick2<0||pick2===j){pick2=pick2===j?-1:j;draw()}else swap(pick2,j);return}
        fill[j]=undefined;st.fill=fill;draw();return}
      if(ev.target.closest('[data-clear]')){fill=[];pick2=-1;st.fill=fill;draw()}};
    draw();if(full()&&!st.done)check();
  }
  if(q.type==='col'){
    /* 3.11.0 搭配配对. It used to be two bare columns: no meaning in sight, so the only way was to try until it fitted.
       Now each row shows the Chinese and the first half; the tapped word goes into the lit row. A collocation never met before
       is shown first with a sentence that uses it. A miss gives that sentence with a gap; a second miss fills the answer in
       and moves on. The word being studied (q.ti): missed once = 勉强记得, twice = wrong; misses elsewhere = 勉强记得. */
    const ti=q.ti==null?0:q.ti,n=q.pairs.length,matched=st.matched||[],missed=st.missed||[],tries=st.ctry||(st.ctry={});
    const next=()=>q.pairs.findIndex((_,i)=>!matched.includes(i));let sel=st.sel!=null&&!matched.includes(st.sel)?st.sel:next(),bad=-1,pop=-1,told='';
    box.firstChild.dataset.colq=q.id;const quiet=()=>{if(CQ.id===q.id)CQ.list=[]};
    const exHtml=(p,gap)=>{const x=colEx(p);if(!x)return '';const hs=p[0].toLowerCase().split(/\s+/),same=t=>hs.some(h=>t===h||h.length>3&&t.slice(0,4)===h.slice(0,4));
      return x[0].split('*').map((t,i)=>!(i%2)?esc(t):gap?t.split(/\s+/).map(w=>same(w.toLowerCase())?'<b>'+esc(w)+'</b>':'____').join(' ').replace(/____( ____)+/g,'____'):'<b>'+esc(t)+'</b>').join('')};
    const cards=(full)=>q.pairs.map((p,i)=>{const got=full||matched.includes(i),x=got&&full?colEx(p):null,hw=st.done&&i===ti&&headOf(p[0]);
      return `<div class="cm-c${full?' cm-full':''}${got?missed.includes(i)?' cm-miss':' cm-ok':''}${!got&&i===sel?' cm-on':''}${i===pop?' cm-pop':''}" data-l="${i}">${full?`<button class="cm-say" data-cs="${i}" aria-label="读这个搭配">▶</button>`:''}<p class="cm-zh">${esc(colZh(p))}</p><p class="cm-en">${esc(p[0])} ${got?`<b>${esc(p[1])}</b>`:'<i>　　　　</i>'}</p>${x?`<p class="cm-ex wz" lang="en"><button class="cm-sx" data-cx="${i}" aria-label="读例句">▶</button>${exHtml(p)}</p><p class="cm-ez">${esc(x[1])}</p>`:''}${hw&&rootOf(hw)?`<div class="cm-rt" data-cp="${i}">${rootHtml(hw)}</div>`:''}</div>`}).join('');
    const draw=()=>{const z=box.querySelector('.lq-z');
      if(st.done){if(z)z.textContent=st.dk?'答案，点句子里的词看意思':missed.length?'橙色的错过，看看例句':'全对！';body.innerHTML=`<div class="cm">${cards(true)}</div>`;return}
      if(q.pv&&!st.seen){if(z)z.textContent='有没见过的搭配，先看一眼，再来配';body.innerHTML=`<div class="cm">${cards(true).replace(/ cm-(ok|miss)(?=[" ])/g,'')}</div><div class="lq-row"><button class="pri" data-start>看好了，开始配</button></div>`;return}
      if(z)z.textContent='看中文，点下面的词，补进亮着的那一行';
      body.innerHTML=`<div class="cm">${cards(false)}</div><div class="cm-t">${q.right.map((r,i)=>{const m=q.pairs.findIndex(p=>p[1]===r);return `<button data-r="${i}" class="${matched.includes(m)?'cm-used':i===bad?'cm-bad':''}">${esc(r)}</button>`}).join('')}</div>${told?`<div class="cm-h">${told}</div>`:''}`};
    const settle=()=>{const wrong=(tries[ti]||0)>=2;st.hard=!wrong&&(missed.length>0||!!st.pv);seenCols(q.pairs);stChanged();finish(!wrong,'pairs');draw()};
    const take=i=>{matched.push(i);// every row is the player's own tap (3.11.4: 3.11.3 filled the last one in, which read as being cut off)
      st.matched=matched;pop=i;bad=-1;sel=next();st.sel=sel;colRead(q,[i]);if(matched.length>=n){settle();return}draw();pop=-1;stChanged()};
    draw();
    if(!done&&q.pv&&!st.seen&&opts.autoplay!==false&&!st.rd){st.rd=1;setTimeout(()=>{if(!st.seen)colRead(q,q.pairs.map((_,i)=>i))},250)}
    else if(done&&st.dk&&!st.rd2){st.rd2=1;colRead(q,q.pairs.map((_,i)=>i))}
    body.onclick=ev=>{
      // ▶ beside the collocation reads the collocation, ▶ before the sentence reads the sentence
      const cs=ev.target.closest('[data-cs],[data-cx]');if(cs){quiet();const x=cs.dataset.cx;A.sayOnce(x!=null?'ssnd':'snd',colKey(q.pairs[+(x!=null?x:cs.dataset.cs)]),cs);return}
      const cp=ev.target.closest('[data-cp]');if(cp){openPair(q.pairs[+cp.dataset.cp]);return}
      if(st.done)return;
      if(ev.target.closest('[data-start]')){if(CQ.list.length||CQ.on){quiet();A.stopSay&&A.stopSay()}st.seen=1;st.pv=1;stChanged();draw();return}
      const l=ev.target.closest('[data-l]'),r=ev.target.closest('[data-r]');
      if(l&&!r){const i=+l.dataset.l;if(q.pv&&!st.seen||matched.includes(i))return;sel=i;st.sel=i;bad=-1;told='';draw();return}
      if(!r||r.classList.contains('cm-used'))return;const ri=+r.dataset.r,p=q.pairs[sel];
      if(q.right[ri]===p[1]){told='';take(sel);return}
      if(!missed.includes(sel))missed.push(sel);st.missed=missed;tries[sel]=(tries[sel]||0)+1;try{navigator.vibrate&&navigator.vibrate(25)}catch(e){}
      if(tries[sel]>=2){told=`记住：<b>${esc(p[0])} ${esc(p[1])}</b>　${esc(colZh(p))}`;take(sel);return}
      const x=colEx(p);told=`${esc(q.right[ri])} 不对。看这句话想一想：<span class="wz" lang="en">${exHtml(p,true)}</span>${x?`<small>${esc(x[1])}</small>`:''}`;bad=ri;draw();stChanged()};
  }
  if(done&&!opts.noAfter)showAfter();
}

/* ---------- public ---------- */
window.LEARN={rootOf,rootHtml,partsHtml,spellOpen,asked,SPELL_GAP,dimension:t=>DIM[t]||'mean',make,makeFor,mixShare,TILT,pick,pickSrc,tickRetry,record,render,supports,readWord,cfg,setCfg,short,TYPE_NAME,DIM,isOk:(q,i)=>i>=0&&(q.ai!=null?i===q.ai:q.opts&&q.opts[i]===q.w)};
function init(){A=window.PTE;const st=document.createElement('style');st.textContent=CSS;document.head.appendChild(st)}
if(window.__pteReady)init();else window.addEventListener('pte-ready',init,{once:true});
})();
