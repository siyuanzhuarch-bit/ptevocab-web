/* DICT — in-app dictionary (3.0). Data: dict/<letter>.json built from ECDICT (MIT) by scripts/v2/build-dict.py.
   Row: [ipa, cn, tags, rank, forms, rt?, curated?]. Search English by prefix (one letter file), Chinese by meaning
   (loads every letter once). Any word can be added to any module (built-in sections or the user's own) from here. */
(function(){
'use strict';
const $=id=>document.getElementById(id);
let A=null;
const DATA={},LOW={},PROM={};let ROOTS=null,ROOTQ=null,ALL=false;
const LET='abcdefghijklmnopqrstuvwxyz'.split('');
const TAGS=[[1,'四级'],[2,'六级'],[4,'考研'],[8,'托福'],[16,'雅思'],[32,'GRE'],[64,'牛津3000']];
const FORM={p:'过去式',d:'过去分词',i:'现在分词','3':'三单',s:'复数',r:'比较级',t:'最高级'};
const esc=s=>A.esc(String(s==null?'':s));
const letterOf=w=>{const c=String(w||'').trim().toLowerCase()[0];return c&&c>='a'&&c<='z'?c:'_'};
function load(c){if(DATA[c])return Promise.resolve(DATA[c]);if(PROM[c])return PROM[c];
  return PROM[c]=fetch('dict/'+c+'.json').then(r=>{if(!r.ok)throw Error(r.status);return r.json()}).then(j=>{DATA[c]=j;for(const k in j)LOW[k.toLowerCase()]=k;return j}).catch(e=>{delete PROM[c];throw e})}
function loadAll(onp){if(ALL)return Promise.resolve();let n=0;return Promise.all(LET.map(c=>load(c).then(()=>{n++;onp&&onp(n)}))).then(()=>{ALL=true})}
function roots(){if(ROOTS)return Promise.resolve(ROOTS);return ROOTQ||(ROOTQ=fetch('dict/roots.json').then(r=>r.json()).then(j=>ROOTS=j).catch(()=>{ROOTQ=null;return {}}))}
function raw(w){const k=LOW[String(w).toLowerCase()];if(!k)return null;return{k,r:DATA[letterOf(k)][k]}}
// one normalised entry; built-in book words without a dictionary row come from words2.json
function get(w){const x=raw(w),bk=builtin(w);
  if(x)return{w:x.k,ipa:(bk&&A.D.W[bk][1])||x.r[0],cn:x.r[1],tags:x.r[2],rank:x.r[3],forms:x.r[4]||'',rt:(window.MEMO&&(MEMO[x.k]||MEMO[x.k.toLowerCase()]))||x.r[5]||(bk&&A.D.W[bk][4])||null,cur:!!x.r[6],bk};
  if(bk){const e=A.D.W[bk];return{w:bk,ipa:e[1],cn:e[2],tags:0,rank:0,forms:'',rt:e[4]||null,cur:true,bk}}
  const v=window.VOCAB&&VOCAB.entry(w);if(v)return{w:v[0],ipa:v[1],cn:v[2],tags:0,rank:0,forms:'',rt:(v[12]&&v[12].rt)||v[4]||null,cur:false,bk:null};
  return null}
function builtin(w){if(!A.D||!A.D.W)return null;if(A.D.W[w])return w;const l=String(w).toLowerCase();for(const k in A.D.W)if(k.toLowerCase()===l)return k;return null}
// Damerau–Levenshtein distance with an early stop above max
function dist(a,b,max){const n=a.length,m=b.length;if(Math.abs(n-m)>max)return max+1;let p2=null,p=Array.from({length:m+1},(_,j)=>j);
  for(let i=1;i<=n;i++){const c=[i];let lo=i;for(let j=1;j<=m;j++){let v=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));
      if(p2&&i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])v=Math.min(v,p2[j-2]+1);c[j]=v;if(v<lo)lo=v}
    if(lo>max)return max+1;p2=p;p=c}return p[m]}
function dataOf(w){const e=get(w);if(!e)return null;return{word:e.w,ipa:e.ipa,cn:e.cn,rt:e.rt}}
const first=cn=>String(cn||'').split('\n')[0];
async function search(q,onp){q=String(q||'').trim();if(!q)return[];
  const zh=/[一-鿿]/.test(q);
  if(!zh){const lq=q.toLowerCase(),c=letterOf(lq);await load(c).catch(()=>{});
    const out=[],seen=new Set(),push=k=>{if(seen.has(k.toLowerCase()))return;seen.add(k.toLowerCase());out.push(k)};
    if(LOW[lq])push(LOW[lq]);
    // prefix matches, common words first; words of the built-in book count as twice as common
    const d=DATA[c]||{},cand=new Map();
    for(const k in d)if(k.toLowerCase().startsWith(lq))cand.set(k.toLowerCase(),[k,(d[k][3]||60000)]);
    for(const k of Object.keys(A.D.W))if(k.toLowerCase().startsWith(lq)){const x=cand.get(k.toLowerCase());cand.set(k.toLowerCase(),[x?x[0]:k,(x?x[1]:30000)*0.5])}
    [...cand.values()].sort((a,b)=>a[1]-b[1]||a[0].length-b[0].length).slice(0,80).forEach(x=>push(x[0]));
    if(out.length<5&&lq.length>=3){for(const k in d)if(k.toLowerCase().includes(lq)&&out.length<40)push(k)}
    const res=out.slice(0,80);
    // 3.1 near spellings (你是不是要找): edit distance 1 for short input, 2 for longer; also a word that starts with a
    // near spelling of what was typed so far. A wrong first letter needs the whole dictionary, loaded once.
    if(res.length<8&&lq.length>=3&&/^[a-z'\- ]+$/.test(lq)){const max=lq.length<=4?1:2,ls=lq.length>=4&&res.length<3?LET:[c];
      if(ls.length>1)await loadAll(onp);const cand=[];
      for(const L of ls){const d2=DATA[L]||{};for(const k in d2){const kl=k.toLowerCase();if(seen.has(kl)||Math.abs(kl.length-lq.length)>max+4)continue;
        let dd=dist(lq,kl,max);if(dd>max&&kl.length>lq.length)dd=dist(lq,kl.slice(0,lq.length),max)+0.5;if(dd<=max)cand.push([dd,d2[k][3]||1e6,k])}}
      cand.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);res.fuzzyFrom=res.length;for(const x of cand.slice(0,24))res.push(x[2])}
    return res}
  await loadAll(onp);
  const hits=[],seen=new Set();
  // score: the query as a whole sense (预测) beats a sense that starts with it (预测者), which beats one containing it;
  // a hit on the first line of senses beats later lines; the built-in book's own meaning counts first; then word frequency
  const score=cn=>{const lines=String(cn).split('\n');for(let li=0;li<lines.length;li++){const L=lines[li];if(!L.includes(q))continue;
      const items=L.replace(/^\s*\[[^\]]*\]\s*/,'').replace(/^[a-z]+\.\s*/,'').split(/[,，;；]/).map(x=>x.replace(/[（(][^)）]*[)）]/g,'').replace(/^[a-z]+\.\s*/,'').trim());
      let ix=items.findIndex(x=>x===q),b=0;if(ix<0){ix=items.findIndex(x=>x.startsWith(q)||x.endsWith(q));b=1}if(ix<0){ix=items.findIndex(x=>x.includes(q));b=2}
      return li*3+b+Math.min(Math.max(ix,0),9)*0.15}return 99};
  for(const k in A.D.W){const sc=score(A.D.W[k][2]);if(sc<99){hits.push([sc-0.5,0,k]);seen.add(k.toLowerCase())}}
  for(const c of LET){const d=DATA[c];for(const k in d){const cn=d[k][1];if(!cn.includes(q)||seen.has(k.toLowerCase()))continue;hits.push([score(cn),d[k][3]||1e6,k])}}
  hits.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);return hits.slice(0,80).map(h=>h[2])}

/* ---------- UI ---------- */
const CSS=`
#dc .panel{max-height:none;height:100%;border-radius:0;display:flex;flex-direction:column;padding-bottom:0}
#dcScroll{flex:1;overflow-y:auto;padding:0 12px calc(18px + env(safe-area-inset-bottom));touch-action:pan-y}
.dc-q{display:flex;gap:6px;padding:2px 12px 8px}.dc-q input{flex:1;min-width:0;height:44px;border-radius:12px;border:1.5px solid var(--line);background:var(--card);color:var(--ink);padding:0 12px;font-size:16px}
.dc-tg{margin:0 12px 6px;padding:8px 10px;border-radius:10px;background:#e8f1ff;color:#23406e;font-size:13px;display:flex;gap:8px;align-items:center}.dc-tg button{margin-left:auto;height:30px}
.dc-r{display:flex;align-items:center;gap:8px;background:var(--card);border-radius:12px;padding:9px 10px;margin-bottom:6px;cursor:pointer}
.dc-r .dct{flex:1;min-width:0}.dc-r .dct b{font:700 16px Inter,sans-serif;color:var(--ink)}.dc-r .dct .dip{font:13px Inter,sans-serif;color:var(--sub);margin-left:6px}
.dc-r .dct .dcn{font-size:13px;color:var(--sub);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px}
.dc-r .bk{font:600 11px "Noto Sans SC",sans-serif;color:#b0461d;background:#fde6d8;border-radius:6px;padding:0 5px;margin-left:6px;vertical-align:2px}
.dc-r .ad{flex:none;width:40px;height:36px;border-radius:10px;border:1.5px solid var(--blue);background:var(--card);color:var(--blue);font-size:18px}.dc-r .ad.on{border-color:#2f9e47;background:#e3f6e6;color:#2f9e47}
.dc-d .hw{display:flex;align-items:center;gap:10px;margin:6px 0 2px}.dc-d .hw h3{font:800 28px Inter,sans-serif;margin:0;color:var(--ink);min-width:0}
.dc-d .dip{font:15px Inter,sans-serif;color:var(--sub)}.dc-d .dcn{font-size:16px;line-height:1.6;white-space:pre-line;margin:8px 0;color:var(--ink)}
.dc-d .tg{display:flex;flex-wrap:wrap;gap:4px;margin:4px 0}.dc-d .tg span{font-size:11.5px;border-radius:6px;padding:1px 6px;background:#eef2f7;color:#456}
.dc-d .fm{font-size:13.5px;color:var(--sub);line-height:1.8}.dc-d .fm a{color:var(--blue);text-decoration:none;font-family:Inter,sans-serif;margin-right:8px}
.dc-d .sec{margin:14px 2px 4px}.dc-sib{display:flex;flex-wrap:wrap;gap:5px;margin:2px 0 6px}.dc-sib a{font:600 13px Inter,sans-serif;color:var(--blue);background:var(--bg,#f6f1ea);border:1px solid var(--line);border-radius:8px;padding:3px 8px;text-decoration:none}
.dc-sib small{color:var(--sub);font-size:12px;align-self:center}
.dc-tabs{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:6px 0 8px}.dc-tabs button{min-height:44px;border-radius:12px;border:2px solid var(--line);background:var(--card);color:var(--ink);font:700 15px "Noto Sans SC",sans-serif}.dc-tabs button.on{background:var(--blue);border-color:var(--blue);color:#fff}
.dc-how{margin:0 2px 10px;font-size:14px;line-height:1.6;color:var(--sub)}.dc-n{flex:none;font-size:13px;color:var(--sub)}.dc-gt{display:flex;align-items:center;gap:8px;margin:8px 0;font-size:14px;color:var(--sub)}.dc-gt button{margin-left:auto;flex:none;height:38px}
.dc-gs{align-items:center}.dc-gs .rtb{margin:7px 0 5px}.dc-cn{font-size:15px;color:var(--ink);min-height:22px}.dc-cn i{display:none;font-style:normal;color:var(--blue);font-size:14px}.dc-gs.cov .dc-cn span,.dc-gs.cov .rtb-x{display:none}.dc-gs.cov .dc-cn i{display:inline}
.dc-fz{font-size:12.5px;color:var(--sub);margin:10px 2px 6px}
.dc-e{color:var(--sub);text-align:center;margin:30px 10px;line-height:1.7}
@media (prefers-color-scheme:dark){.dc-tg{background:#1d2a40;color:#bcd3ff}.dc-d .tg span{background:#2a313b;color:#cdd}.dc-r .bk{background:#4a2a1a;color:#ffc7a8}}
`;
let view=[],target='',lastQ='',results=[],tok=0,openId=0;
function build(){
  const st=document.createElement('style');st.textContent=CSS;document.head.appendChild(st);
  const d=document.createElement('div');d.className='sheet';d.id='dc';d.setAttribute('aria-hidden','true');
  d.innerHTML=`<div class="panel" id="dcp"><div class="pbar-top"><button class="ib" id="dcBack">‹ 返回</button><h2 id="dcTitle">词典</h2><span style="width:60px"></span></div>
   <div class="dc-q"><input id="dcQ" type="search" placeholder="输入英文或中文，例如 predict / 预测" autocomplete="off" autocapitalize="off" spellcheck="false"></div><div id="dcTg"></div>
   <div id="dcScroll"><div id="dcBody"></div></div></div>`;
  document.body.appendChild(d);
  $('dcBack').onclick=back;
  // results follow every letter typed. Some phone keyboards hold text in composition and fire few input events,
  // so key-up, composition end and a light check while the box has focus also start a search when the text changed.
  let t=0,lastV='';const kick=()=>{const v=$('dcQ').value;if(v===lastV)return;lastV=v;clearTimeout(t);t=setTimeout(()=>{view=[];run(v)},140)};
  for(const ev of ['input','keyup','compositionend','change'])$('dcQ').addEventListener(ev,kick);
  let poll=0;$('dcQ').addEventListener('focus',()=>{clearInterval(poll);poll=setInterval(kick,300)});$('dcQ').addEventListener('blur',()=>clearInterval(poll));
  $('dcQ').addEventListener('keydown',e=>{if(e.key==='Enter'){clearTimeout(t);lastV=$('dcQ').value;view=[];run(lastV);$('dcQ').blur()}});
  $('dcBody').addEventListener('click',onClick);$('dcTg').addEventListener('click',e=>{if(e.target.closest('[data-tgx]')){target='';drawTarget();draw()}});
  // each page inside the dictionary (a word, a root) is a history step, so the phone's back gesture goes back one page
  window.addEventListener('popstate',e=>{const s=e.state||{};if(!isOpen())return;
    if(s.sh==='dc'&&s.o===openId){const v=s.v||0;if(view.length>v){view.length=v;draw()}return}
    if(!['ws','vb'].includes(s.sh))A.closeSheet('dc')});
  window.addEventListener('vocab-mods',()=>{if($('dc').classList.contains('open')&&!view.length)draw()});
}
function isOpen(){return $('dc').classList.contains('open')}
// open(query, module to add to, show the word page directly)
function open(q,mod,direct){if(!$('dc'))return;target=mod&&window.VOCAB&&VOCAB.modById(mod)?mod:'';
  if(!isOpen()){openId=Date.now();try{history.pushState({sh:'dc',o:openId},'')}catch(e){}}
  A.raise('dc');$('dc').classList.add('open');$('dc').setAttribute('aria-hidden','false');drawTarget();
  view=[];$('dcQ').value=q||'';
  if(q&&direct){run(q,true);return}
  if(q)run(q);else{lastQ='';results=[];draw();setTimeout(()=>{if(!view.length&&isOpen())$('dcQ').focus()},120)}}
function close(){const st=history.state||{};if(st.sh==='dc'&&st.o===openId){try{history.go(-((st.v||0)+1));return}catch(e){}}A.closeSheet('dc')}
function go(v){view.push(v);try{history.pushState({sh:'dc',o:openId,v:view.length},'')}catch(e){}draw()}
function back(){const st=history.state||{};if(view.length&&st.sh==='dc'&&st.o===openId&&st.v===view.length){try{history.back();return}catch(e){}}if(view.length){view.pop();draw();return}close()}
function drawTarget(){$('dcTg').innerHTML=target?`<div class="dc-tg">正在往「<b>${esc(VOCAB.modName(target))}</b>」里加词：点结果右边的 ＋<button class="ib" data-tgx>不用了</button></div>`:''}
async function run(q,direct){const my=++tok;lastQ=q.trim();
  if(!lastQ){results=[];draw();return}
  if(/[一-鿿]/.test(lastQ)&&!ALL)$('dcBody').innerHTML='<div class="dc-e">正在载入整本词典（第一次查中文时需要一两秒）…</div>';
  let r=[];try{r=await search(lastQ,n=>{if(my===tok&&!ALL)$('dcBody').innerHTML=`<div class="dc-e">正在载入词典 ${n}/26 …</div>`})}catch(e){if(my===tok)$('dcBody').innerHTML='<div class="dc-e">词典文件没能载入，请检查网络后再试。</div>';return}
  if(my!==tok)return;results=r;
  if(direct){const e=get(lastQ);if(e){view=[];go({w:e.w});return}}
  view=[];draw()}
function inMod(k){return target&&window.VOCAB&&VOCAB.inMods(k).includes(target)}
function rowHtml(k){const e=get(k);if(!e)return '';const key=window.VOCAB?VOCAB.keyOf(e.w):e.w;
  return `<div class="dc-r" data-dw="${esc(e.w)}"><div class="dct"><b>${esc(e.w)}</b>${e.ipa?`<span class="dip">/${esc(e.ipa)}/</span>`:''}${e.bk?'<span class="bk">单词本</span>':''}<div class="dcn">${esc(first(e.cn))}</div></div>${target?`<button class="ad${inMod(key)?' on':''}" data-add="${esc(e.w)}" aria-label="加入">${inMod(key)?'✓':'＋'}</button>`:''}</div>`}
function draw(){const v=view[view.length-1];$('dcTitle').textContent=v&&v.table?'词根表':v&&v.root?'词根':'词典';
  if(v&&v.table)return drawRoots();  if(v&&v.root)return drawRoot(v.root);if(v&&v.w)return drawWord(v.w);
  if(!lastQ){$('dcBody').innerHTML=`<div class="dc-e">📖 收录约 3.4 万个常用词（四六级、考研、托福、雅思、GRE 和常用词频），每个词带释义、词形变化，很多词带词根拆解。<br><button class="ib pri" data-rtable style="height:44px;margin:12px 0">词根表：从你的词里学词根 ›</button><br>查到的词可以一键加入任何模块，之后就会出现在单词表和闯关里。<br><small>词典数据：ECDICT（MIT 许可）</small></div>`;return}
  const fz=results.fuzzyFrom;
  $('dcBody').innerHTML=results.length?results.map((k,i)=>(i===fz?`<div class="dc-fz">${fz?'拼写相近的词':'没有完全匹配的，你是不是要找：'}</div>`:'')+rowHtml(k)).join(''):`<div class="dc-e">没有找到「${esc(lastQ)}」。换个拼写或者用中文试试。</div>`;
  $('dcScroll').scrollTop=0}
function formsHtml(e){if(!e.forms)return '';
  if(e.forms.startsWith('0:')){const l=e.forms.slice(2);return `<div class="fm">是 <a href="#" data-go="${esc(l)}">${esc(l)}</a> 的变形</div>`}
  const fs=e.forms.split('/').map(x=>[x[0],x.slice(2)]).filter(x=>FORM[x[0]]&&x[1]);
  return fs.length?`<div class="fm">${fs.map(([k,v])=>`${FORM[k]} ${raw(v)||builtin(v)?`<a href="#" data-go="${esc(v)}">${esc(v)}</a>`:`<span style="font-family:Inter,sans-serif;margin-right:8px;color:var(--ink)">${esc(v)}</span>`}`).join('')}</div>`:''}
async function drawWord(w){let e=get(w);if(!e){await load(letterOf(w)).catch(()=>{});e=get(w)}
  if(!e){$('dcBody').innerHTML=`<div class="dc-e">词典里没有「${esc(w)}」。</div>`;return}
  const key=window.VOCAB?VOCAB.keyOf(e.w):e.w;if(window.VOCAB){VOCAB.setPending(key,dataOf(e.w))}
  // the lemma of an inflected form carries the roots
  let rt=e.rt,cur=e.cur;if(!rt&&e.forms.startsWith('0:')){const l=e.forms.slice(2);await load(letterOf(l)).catch(()=>{});const le=get(l);if(le&&le.rt){rt=le.rt;cur=le.cur}}
  await roots();
  const tg=TAGS.filter(([b])=>e.tags&b).map(([,n])=>`<span>${n}</span>`).join('')+(e.rank?`<span>词频 ${e.rank<=3000?'前 3000':e.rank<=8000?'前 8000':e.rank<=15000?'前 1.5 万':'较少见'}</span>`:'');
  // a built-in word shows the split of its own page; the words beside it share a root or a prefix
  if(e.bk&&window.LEARN)rt=LEARN.rootOf(e.bk)||rt;
  let sib='';if(rt)for(const p of ROOTP.parse(rt,e.w).parts){const R=p.key&&ROOTS[p.key];if(!R)continue;const ws=R[2].filter(x=>x.toLowerCase()!==e.w.toLowerCase()).slice(0,8);
    if(ws.length)sib+=`<div class="dc-sib"><small>${esc(ROOTP.show(p))}：</small>${ws.map(x=>`<a href="#" data-go="${esc(x)}">${esc(x)}</a>`).join('')}${R[3]>ws.length+1?`<a href="#" data-root2="${esc(p.key)}">全部 ${R[3]} ›</a>`:''}</div>`}
  const V=window.VOCAB;
  $('dcBody').innerHTML=`<div class="dc-d"><div class="hw"><h3 class="fit">${esc(e.w)}</h3><button class="ib pri" data-say="${esc(e.bk||e.w)}" aria-label="朗读" style="height:38px;flex:none">▶</button></div>
    ${e.ipa?`<div class="dip">/${esc(e.ipa)}/</div>`:''}<div class="tg">${tg}${e.bk?'<span style="background:#fde6d8;color:#b0461d">单词本里有</span>':''}</div>
    <div class="dcn">${esc(e.cn)}</div>${formsHtml(e)}
    ${rt?`<div class="sec"><h3>词根</h3><span class="m">点词根看同根词</span></div>${V?V.rtHtml(rt,!cur,e.w):esc(rt)}${sib}`:''}
    <div class="sec"><h3>加入模块</h3><span class="m">点一下加入或移出，可以加到任何板块或你自己的模块</span></div>${V?V.modChips(e.w):''}
    ${e.bk?`<div style="margin-top:10px"><button class="ib" data-book="${esc(e.bk)}">打开单词本详情（例句、同根家族）›</button></div>`:''}
    ${V&&V.inMods(key).length&&V.has(key)?V.profileHtml(key):''}</div>`;
  $('dcScroll').scrollTop=0;
  if(window.VOCAB&&VOCAB.has(key))VOCAB.lookup(key,'dict')}
/* 3.11.5 词根表 and the root page. Everything here is counted from the words of the user's own book and the dictionary's root
   data; nothing is written for it. A root page lists the player's words first with their meaning covered: read the blocks,
   guess, tap to check. */
let FAM=null,cover=true,rtab='r';
const sfx=t=>{const s=AFFIX.s;return s[t]?t:s[t.slice(1)]?t.slice(1):s[t.slice(2)]?t.slice(2):t};
// spellings of one root count together (dict / dic)
const canon=k=>{const R=ROOTS[k];if(!R||!R[4])return k;for(const x of R[4].split('/')){const y=x.trim();if(ROOTS[y]&&ROOTS[y][4]===R[4])return y}return k};
function family(){if(FAM)return FAM;const m={r:{},p:{},s:{}};
  for(const w in A.D.W){if(/\s/.test(w))continue;const x=ROOTP.parse(LEARN.rootOf(w),w);if(x.kind!=='root')continue;
    for(const p of x.parts){if(!p.m||p.k==='x'||p.k==='w')continue;const t=p.t.toLowerCase(),k=p.k==='s'?'-'+sfx(t):p.key?canon(p.key):p.k==='p'?t+'-':t,o=m[p.k][k]||(m[p.k][k]={k,m:p.k==='r'&&p.key?ROOTS[p.key][0]:p.k==='s'?AFFIX.s[sfx(t)]||p.m:p.m,ws:[]});if(!o.ws.includes(w))o.ws.push(w)}}
  return FAM=m}
async function drawRoots(){await roots();const F=family(),l=Object.values(F[rtab]).filter(o=>o.ws.length>1).sort((a,b)=>b.ws.length-a.ws.length||a.k.localeCompare(b.k));
  $('dcBody').innerHTML=`<div class="dc-d"><div class="dc-tabs">${[['r','词根'],['p','前缀'],['s','后缀']].map(([k,n])=>`<button data-rtab="${k}" class="${k===rtab?'on':''}">${n}</button>`).join('')}</div>
    <p class="dc-how">${{r:'词根管核心意思。排在前面的在你的词库里出现最多，先认这些最划算。',p:'前缀管方向和正反：进、出、再、不。',s:'后缀管词性：看结尾就知道是名词、形容词还是动词。'}[rtab]}</p></div>`+
    l.map(o=>`<div class="dc-r" data-rk="${esc(o.k)}"><div class="dct"><b>${esc(o.k)}</b><span class="dip">${esc(o.m)}</span><div class="dcn">${o.ws.slice(0,5).map(esc).join(' · ')}</div></div><span class="dc-n">${o.ws.length} 个词</span></div>`).join('');
  if(window.PTE&&PTE.fitAll)PTE.fitAll($('dcBody'));
  $('dcScroll').scrollTop=0}
async function drawRoot(k){await roots();const F=family(),key=k.startsWith('-')?k:canon(k),own=(F.r[key]||F.p[key]||F.s[key]||{ws:[]}),R=ROOTS[k]||ROOTS[key];
  if(!R&&!own.ws.length){$('dcBody').innerHTML=`<div class="dc-e">没有这个词根的资料。</div>`;return}
  const lo=new Set(own.ws.map(w=>w.toLowerCase())),more=(R?R[2]:[]).filter(w=>!lo.has(w.toLowerCase())),all=[...own.ws,...more];
  await Promise.all([...new Set(all.map(letterOf))].map(c=>load(c).catch(()=>{})));
  const kind=k.startsWith('-')?'s':k.endsWith('-')?'p':'r',row=w=>{const bk=builtin(w),e=get(w);if(!e)return '';const rt=bk?LEARN.rootOf(bk):e.rt,cn=bk?LEARN.short(bk):first(e.cn).replace(/^(?:[a-z]+\.\s*)+/,'').split(/[,，;；]/).slice(0,2).join('，');
    return `<div class="dc-r dc-gs${cover?' cov':''}" data-gs="${esc(e.w)}"><div class="dct"><b>${esc(e.w)}</b>${bk?'<span class="bk">单词本</span>':''}${rt?LEARN.partsHtml(rt,e.w,'').replace(/ data-(root|rw)="[^"]*"/g,''):''}<div class="dc-cn"><span>${esc(cn)}</span><i>猜一下，点开看</i></div></div><button class="ad" data-go="${esc(e.w)}" aria-label="看词条">›</button></div>`};
  $('dcBody').innerHTML=`<div class="dc-d"><div class="hw"><h3>${esc(kind==='r'?k:key)}</h3><button class="ib" data-rtable style="margin-left:auto;flex:none">词根表</button></div><div class="dcn">${esc((R&&R[0])||own.m||'')}${R&&R[4]?`<br><small style="color:var(--sub)">同一个词根的几种写法：${esc(R[4])}</small>`:''}</div>
    <div class="dc-gt"><span>看词块，先猜意思，再点开对一下</span><button class="ib" data-cover>${cover?'全部显示':'全部盖住'}</button></div>
    ${own.ws.length?`<div class="sec"><h3>你词库里的</h3><span class="n">${own.ws.length} 个</span></div>`:''}</div>${own.ws.map(row).join('')}${more.length?`<div class="dc-d"><div class="sec"><h3>词典里的</h3><span class="n">常用的 ${more.length} 个</span></div></div>${more.map(row).join('')}`:''}`;
  $('dcScroll').scrollTop=0}
function onClick(e){const t=e.target;
  const tb=t.closest('[data-rtab]');if(tb){rtab=tb.dataset.rtab;drawRoots();return}
  if(t.closest('[data-rtable]')){go({table:1});return}
  const rk=t.closest('[data-rk]');if(rk){go({root:rk.dataset.rk});return}
  if(t.closest('[data-cover]')){cover=!cover;$('dcBody').querySelectorAll('.dc-gs').forEach(x=>x.classList.toggle('cov',cover));t.closest('[data-cover]').textContent=cover?'全部显示':'全部盖住';return}
  const gs=t.closest('[data-gs]');if(gs&&!t.closest('[data-go]')){gs.classList.toggle('cov');if(!gs.classList.contains('cov'))A.sayOnce('snd',builtin(gs.dataset.gs)||gs.dataset.gs);return}
  const ad=t.closest('[data-add]');if(ad&&target){e.stopPropagation();const w=ad.dataset.add,key=VOCAB.keyOf(w);
    if(VOCAB.inMods(key).includes(target)){VOCAB.removeWord(target,key);ad.classList.remove('on');ad.textContent='＋'}
    else if(VOCAB.addWord(target,key,dataOf(w))){ad.classList.add('on');ad.textContent='✓';A.toast(`已加入「${VOCAB.modName(target)}」：${w}`,1300)}return}
  const say=t.closest('[data-say]');if(say){A.sayOnce('snd',say.dataset.say,say);return}
  const bk=t.closest('[data-book]');if(bk){A.openWord(bk.dataset.book,true);return}
  const lk=t.closest('[data-go]');if(lk){e.preventDefault();const w=lk.dataset.go;load(letterOf(w)).catch(()=>{}).then(()=>go({w}));return}
  const r2=t.closest('[data-root2]');if(r2){e.preventDefault();go({root:r2.dataset.root2});return}
  const row=t.closest('[data-dw]');if(row){go({w:row.dataset.dw});return}
}
function openRoot(k){if(!isOpen())open('',target);go({root:k})}
function init(){A=window.PTE;build()}
// 3.7.0: the dictionary word for a form met in a phrase (transforms → transform, drawn → draw): the entry itself (its
// lemma when the entry is an inflected form), else common endings removed
const FORMX={};
function formOf(c,l){if(!DATA[c])return null;if(!FORMX[c]){const m=FORMX[c]={},d=DATA[c];for(const k in d)for(const f of String(d[k][4]||'').split('/')){const [t,v]=[f.slice(0,f.indexOf(':')),f.slice(f.indexOf(':')+1).toLowerCase()];if(!t||t==='0'||t==='1'||!v)continue;const o=m[v];if(!o||(d[k][3]||1e6)<(d[o][3]||1e6))m[v]=k}}return FORMX[c][l]||null}
async function lemma(w){w=String(w||'').trim();if(!w)return null;const c=letterOf(w);await load(c).catch(()=>{});
  const pick=x=>{const e=get(x);if(!e)return null;return e.forms&&e.forms.startsWith('0:')?e.forms.slice(2).split('/')[0]:e.w};
  const l=w.toLowerCase();let r=pick(l);if(r)return r;
  // 3.10.1: forms listed in the dictionary (changes → change, became → become) before guessing from the ending, which found "chang"
  r=formOf(c,l);if(r)return r;
  for(const [re,rep] of [[/ies$/,'y'],[/es$/,''],[/s$/,''],[/ied$/,'y'],[/ed$/,''],[/ed$/,'e'],[/d$/,''],[/ing$/,''],[/ing$/,'e']]){const x=l.replace(re,rep);if(x!==l&&x.length>2&&(r=pick(x)))return r}
  return null}
// a short card for a word: first meaning line and the roots (from the lemma when the form has none)
async function brief(w){const k=await lemma(w);if(!k)return null;await load(letterOf(k)).catch(()=>{});const e=get(k);if(!e)return null;
  const cn=String(e.cn||'').split('\n')[0].replace(/^[a-z]+\.\s*/,'').split(/[,，;；]/).slice(0,3).join('，');
  return{w:e.w,cn,rt:e.rt||null}}
window.DICT={openRoots:()=>{if(!isOpen())open('',target);go({table:1})},family:async()=>{await roots();return family()},open,close,search,get,dataOf,load,loadAll,roots,openRoot,lemma,brief,get ready(){return !!A}};
if(window.__pteReady)init();else window.addEventListener('pte-ready',init,{once:true});
})();
