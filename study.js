(function(){
'use strict';
/* 研习阁 (3.9.0). Opening a board shows the overview table of every topic, to read first. "开始" then teaches a new topic
   (read and hear it) before asking anything, and practises it with tapped exercises the app marks itself; two new topics
   take turns. Recalling a whole text aloud is the last step only. One exercise fits one screen: nothing to scroll to.
   A question is stored when it is dealt and when it is answered; the taps in between live in `run` on the page. */
const C=StudyCore,ls=()=>CilingStore.ls;
const defaults=()=>({section:'SST',tier:'extreme',topic:'',layer:0,wrong:false,early:false,limit:10});
const session=()=>ls().get(C.sessionKey,{opts:defaults(),recent:[],n:0,q:null});
const records=()=>ls().get(C.key,{schema:1,cards:{}});
const cfg=()=>Object.assign({view:'zh'},C.CAPS,ls().get(C.cfgKey,{}));
let screen=null,deck,data,loading,page='home',busy=false,run=null,tableTop=0,timer=0,shownAt='';
const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const btn=(label,action,cls='')=>'<button class="'+cls+'" data-action="'+esc(action)+'">'+label+'</button>';
const en=s=>'<span lang="en">'+esc(s)+'</span>';
const $=s=>screen&&screen.querySelector(s);
function write(fn){
 if(busy)return;busy=true;
 try{CilingStore.atomic(()=>{const x=session();fn(x);ls().set(C.sessionKey,x)});CilingStore.after(()=>{busy=false;render()})}
 catch(e){busy=false;report(e.message)}
}
function report(msg){const e=$('[role=status]');if(e){e.textContent=msg;clearTimeout(report.t);report.t=setTimeout(()=>{e.textContent=''},5000)}}
function hush(){clearTimeout(timer);if(window.PTE&&PTE.stopSay)PTE.stopSay()}
function close(){hush();run=null;if(screen){screen.remove();screen=null;window.dispatchEvent(new Event('study-close'))}}
const own=(section,tier)=>deck.filter(c=>c.section===section&&c.family!==true&&(!tier||tier==='all'||tier===c.tier));
const pct=(a,b)=>b?Math.round(a/b*1000)/10:0;
const sstOf=id=>data[1].cards.find(c=>c.id===id),weOf=id=>data[2].topics.find(t=>'we:'+t.id===id);
const DIM={recognise:'听词认题',zh:'认要点',enA:'要点 1',enB:'要点 2',enC:'要点 3',enD:'要点 4',kw:'拼关键词',full:'整篇',stance:'立场',p1:'第 1 段',ex1:'例子 1',p2:'第 2 段',ex2:'例子 2',all:'整篇'};
function say(hear){if(hear&&window.PTE&&PTE.sayKey)PTE.sayKey(hear[0],hear[1],hear[2])}

/* ---------- the overview table ---------- */
const VIEWS=[['zh','速览'],['both','中英对照'],['hide','遮住英文']];
const state=(cs,rows,now)=>{const s=C.stats(cs,rows,now);return !s.seen?['','未学']:s.known===s.n?['st-g','熟']:s.due?['st-d','到期']:s.weak?['st-w','薄弱']:['st-s','在学 '+s.known+'/'+s.n]};
function groupsOf(o){const m=new Map(),g=c=>o.section==='WE'?c.family:c.theme;for(const c of own(o.section,o.section==='SST'?o.tier:''))if(!m.has(c.topic))m.set(c.topic,c);
 const out=new Map(),order=o.section==='WE'?data[0].families.map(f=>f.zh):C.themes.map(t=>t[0]);for(const k of order)out.set(k,[]);for(const c of m.values())out.get(g(c)).push(c);
 return [...out].filter(e=>e[1].length)}
function rowText(c,view){const e=s=>view==='both'?en(s):view==='hide'?'<span lang="en" class="hid" data-action="show" role="button" tabindex="0">'+esc(s)+'</span>':'';
 if(c.section==='SST'){const s=sstOf(c.topic);return view==='zh'?'<p>'+esc(s.storyZh)+'</p>':'<ol>'+s.facts.map(f=>'<li>'+esc(f.zh)+e(f.en)+'</li>').join('')+'</ol>'}
 const t=weOf(c.topic);return (view==='zh'?'<p>'+esc(t.stanceZh)+'</p>':'<p>'+esc(t.stanceZh)+e(t.stanceEn)+'</p>')+'<ol>'+t.body.map(p=>'<li><b>'+esc(p.anchorZh)+'</b>'+'ABC'.split('').map(k=>esc(p.abc[k].zh)).join(' → ')+e('ABC'.split('').map(k=>p.abc[k].en).join(' → '))+'</li>').join('')+'</ol>'}
function board(x){
 const o=x.opts,k=cfg(),rows=records().cards,now=Date.now(),we=o.section==='WE',s=C.stats(own(o.section,we?'':o.tier),rows,now),g=groupsOf(o),by={};
 for(const c of own(o.section,we?'':o.tier))(by[c.topic]=by[c.topic]||[]).push(c);
 const left=Math.max(0,Math.min(k[o.section]-C.newToday(deck,rows,o.section,now),s.topics-s.started)),todo=[s.due?'复习 '+s.due:'',left?'新学 '+left+' 题':''].filter(Boolean).join(' · ');
 const open=x.q&&!x.q.receipt;
 return '<header><nav>'+btn('SST',"SST",we?'':'on')+btn('WE','WE',we?'on':'')+'</nav>'+btn('设置','set','q')+btn('退出','close','q')+'</header>'+
  '<div class="sh-sum"><span>已接触 <b>'+pct(s.seen,s.n)+'%</b><i><u style="width:'+pct(s.seen,s.n)+'%"></u></i></span><span class="g">已熟 <b>'+pct(s.known,s.n)+'%</b><i><u style="width:'+pct(s.known,s.n)+'%"></u></i></span></div>'+
  '<div class="sh-bar1"><div class="sh-seg">'+VIEWS.map(v=>btn(v[1],'view:'+v[0],k.view===v[0]?'on':'')).join('')+'</div><div class="sh-chips">'+g.map((e,i)=>btn(esc(e[0])+' '+e[1].length,'jump:'+i)).join('')+'</div></div>'+
  '<main id="shTable">'+g.map((e,i)=>'<section id="shg'+i+'"><h2>'+esc(e[0])+(we?'<small>'+esc(famLine(e[0]))+'</small>':'')+'</h2>'+e[1].map(c=>{const [cl,t]=state(by[c.topic],rows,now);return '<article><h3 data-action="topic:'+esc(c.topic)+'" role="button" tabindex="0">'+esc(c.title)+'<em class="'+cl+'">'+t+'</em></h3>'+rowText(c,k.view)+'</article>'}).join('')+'</section>').join('')+
  '<p class="sh-note">'+(we?'每题两段，箭头是主体 → 作用 → 结果。例子里的机构和比例是练习用的虚构内容。':'题目来自预测题库，来源描述未核验录音。')+'点题目看范文，也可以只背这一题。</p></main>'+
  '<footer>'+(s.weak?btn('薄弱 '+s.weak,'wrong','bad'):'')+(open?btn('继续上次','resume','pri')+btn(todo||'开始','start'):btn(todo?'开始：'+todo:left||s.started===s.topics?'再练一轮':'再学 1 道新题',todo?'start':left||s.started===s.topics?'early':'more','pri'))+'</footer>';
}
const famLine=zh=>{const f=data[0].families.find(f=>f.zh===zh);return f?f.p1.zh+' → '+f.p2.zh:''};
function settings(x){const o=x.opts,k=cfg(),we=o.section==='WE',sel=(label,id,vals,cur)=>'<label>'+label+'<select data-select="'+id+'">'+vals.map(([v,t])=>'<option value="'+v+'"'+(String(v)===String(cur)?' selected':'')+'>'+t+'</option>').join('')+'</select></label>';
 return head('设置')+'<main class="pad">'+(we?'':sel('题库范围','tier',[['extreme','极限 37 题'],['weekly_extra','额外 22 题'],['all','全部 59 题']],o.tier))+
 sel((we?'WE':'SST')+' 每天新学几题','cap',[1,2,3,4,5,6,8,10].map(n=>[n,n+' 题']),k[o.section])+sel('每轮做几道','limit',[[6,6],[10,10],[15,15],[20,20]],o.limit)+
 sel('只练某一步','layer',[[0,'全部，按顺序来'],...(we?[[1,'认八大家族'],[2,'家族两段锚点'],[3,'话题和立场'],[4,'论点和因果'],[5,'例子'],[6,'整篇']]:[[1,'听词认题'],[2,'认要点'],[3,'听和拼要点句'],[5,'拼关键词'],[4,'整篇摘要']])],o.layer)+
 btn('提前练已学过的','early')+btn('再学 1 道新题','more')+(we?btn('自由写一篇','essay')+btn('旧版 38 题（只查阅）','legacy'):'')+
 '<p class="sh-note">已熟：最后一档（没有词库和中文提示的帮助）在两个不同的日子都做对。想边走边听，随身听的播放范围选“'+(we?'WE 37 题':'SST 讲座要点')+'”。</p></main>'}
const head=(t,extra='')=>'<header>'+btn('‹ 返回','menu','q')+'<h1>'+esc(t)+'</h1>'+extra+'</header>';

/* ---------- one topic ---------- */
const bold=(s,ks)=>{let h=esc(s);for(const k of ks||[])h=h.replace(new RegExp('('+esc(k).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+')','i'),'<b>$1</b>');return h};
function passage(parts,weak){return '<div class="sh-text">'+parts.map(p=>'<p lang="en">'+p.segs.map(g=>typeof g==='string'?esc(g):'<mark class="'+(weak&&weak.has(g.n)&&!g.free?'mk':'')+'">'+esc(g.en)+'</mark>').join('')+'</p>').join('')+'</div>'}
function points(id){
 if(id.startsWith('sst:')){const s=sstOf(id),ks=(s.keywords||[]).map(k=>k.en);
  return '<p class="sh-cue">听到'+en(s.cue)+'就是这题</p><ol class="sh-pts">'+s.facts.map((f,i)=>'<li data-pt="'+i+'" data-action="hearpt:'+i+'" role="button" tabindex="0"><span lang="en">'+bold(f.en,ks)+'</span>'+esc(f.zh)+'</li>').join('')+'</ol>'}
 const t=weOf(id),c=deck.find(c=>c.topic===id&&c.parts);
 return '<p class="sh-cue">'+esc(t.stanceZh)+en(t.stanceEn)+'</p><ol class="sh-pts we">'+t.body.map((p,i)=>'<li data-pt="'+i+'" data-action="hearpt:'+i+'" role="button" tabindex="0"><h4>'+esc(p.anchorZh)+(c.own[i]?'<small>（家族锚点：'+esc(c.own[i])+'）</small>':'')+'</h4>'+'ABC'.split('').map((k,j)=>'<div>'+(j?'<i>→</i>':'')+'<span lang="en">'+esc(p.abc[k].en)+'</span> '+esc(p.abc[k].zh)+'</div>').join('')+'<small>例：'+esc(p.example.zh)+'</small></li>').join('')+'</ol>'}
function fullText(id){const c=deck.find(c=>c.topic===id&&(c.dim==='all'||c.dim==='full')),r=records().cards,weak=new Set(deck.filter(c=>c.topic===id&&c.parts).flatMap(c=>C.weakSlots(r[c.id])));
 return c&&c.parts?'<h3>范文'+btn('▶ 听','hear:'+id,'sm')+'</h3>'+passage(c.parts,weak):''}
function topicPage(id){const cs=deck.filter(c=>c.topic===id&&c.family!==true),rows=records().cards,list=groupsOf(session().opts).flatMap(e=>e[1].map(c=>c.topic)),i=list.indexOf(id),s=id.startsWith('sst:')?sstOf(id):null;
 return head(cs[0].title)+'<main class="pad"><div class="sh-steps">'+cs.map(c=>{const r=rows[c.id];return '<span class="'+(C.known(r)?'st-g':r&&r.weak?'st-w':C.begun(r)?'st-s':'')+'">'+DIM[c.dim]+'</span>'}).join('')+'</div>'+points(id)+fullText(id)+
 (s&&s.keywords&&s.keywords.length?'<h3>要拼对的词</h3><p class="sh-kw">'+s.keywords.map(k=>'<span>'+en(k.en)+esc(k.zh)+'</span>').join('')+'</p>':'')+(s&&s.similar.length?'<p class="sh-note">容易混：'+s.similar.map(v=>(data[1].cards.find(c=>c.sourceId===v)||{}).titleZh).join('、')+'</p>':'')+(s?'<p class="sh-note">'+esc(s.source)+' 未核验录音</p>':'')+
 '</main><footer>'+(i>0?btn('‹','topic:'+list[i-1],'sh-ar'):'')+btn('背这道题','learn:'+id,'pri')+(i>=0&&i<list.length-1?btn('›','topic:'+list[i+1],'sh-ar'):'')+'</footer>'}

/* ---------- learning and practising ---------- */
function progress(x){const n=Math.max(0,x.n-1);return '<div class="sh-prog"><i style="width:'+Math.min(100,n/x.opts.limit*100)+'%"></i></div>'}
function learnPage(x){const id=x.learn;return head('先看懂：'+(deck.find(c=>c.topic===id)||{}).title)+'<main class="pad">'+points(id)+'<details><summary>整篇范文</summary>'+fullText(id)+'</details></main><footer>'+btn('▶ 听一遍','hearall')+btn('看懂了，练一练','understood','pri')+'</footer>'}
// lights each point while it is read
async function hearAll(id){const t=++hearAll.k,n=id.startsWith('sst:')?sstOf(id).facts.length:2;for(let i=0;i<n;i++){if(t!==hearAll.k||!screen||!$('[data-pt]'))return;mark(i);await hearPoint(id,i);if(t!==hearAll.k)return;await new Promise(r=>setTimeout(r,350))}mark(-1)}
hearAll.k=0;
const mark=i=>screen&&screen.querySelectorAll('[data-pt]').forEach(e=>e.classList.toggle('on',Number(e.dataset.pt)===i));
function hearPoint(id,i){if(id.startsWith('sst:')){const f=sstOf(id).facts[i];return PTE.sayKey('snd','1sstf-'+id.slice(4)+'-'+f.id.toLowerCase(),f.en)}
 const p=weOf(id).body[i];return PTE.speak('ABC'.split('').map(k=>p.abc[k].en).join('. '))}

function begin(q){const e=q.ex,tested=q.parts?C.tested(q):[];
 run={op:q.op,wrong:0,miss:new Set(),used:[],at:0,done:false,shake:-1,right:null,start:true};
 run.size=e.t==='bank'||e.t==='tiles'?tested.length:e.t==='build'?e.want.length:e.t==='belong'?e.need:e.t==='spell'?e.items.reduce((a,k)=>a+k.w.length,0):1;
 if(e.t==='bank'||e.t==='tiles'){run.slots=tested.map(g=>({g,s:q.parts.findIndex(p=>p.segs.some(y=>y.n===g.n))}));run.fill={};run.part=[]}
 if(e.t==='spell'){run.k=0;run.part=[]}
 if(e.t==='say')run.open=q.intro}
function card(x){const q=x.q,e=q.ex;if(!run||run.op!==q.op){begin(q);if(q.receipt)run.done=true;if(e.hear&&e.t==='pick'&&!q.receipt)setTimeout(()=>{if(run&&run.op===q.op&&!run.done)say(e.hear)},250)}
 const body={pick:pickEx,belong:belongEx,build:buildEx,bank:bankEx,tiles:bankEx,spell:spellEx,say:sayEx}[e.t](q,e);
 const fb=run.done?feedback(x,q):'';
 return '<header>'+btn('‹','menu','q')+progress(x)+btn('看要点','peek','q')+'</header><main class="sh-ex'+(run.done?' done':'')+'"><p class="sh-what">'+(e.t==='pick'&&q.dim==='recognise'?'':'<b>'+esc(q.title)+'</b> · ')+esc(DIM[q.dim]||'')+(x.opts.early?' · 提前练':'')+'</p>'+body+'</main>'+(fb||footOf(q,e));
}
const footOf=(q,e)=>e.t==='say'?'<footer>'+(run.open?btn('▶ 听','listen')+(q.intro&&!run.tried?btn('遮住，自己说一遍','cover','pri'):btn('没说出来','g1','bad')+btn(run.miss.size?'漏了 '+run.miss.size+' 处':'都说出来了',run.miss.size?'g2':'g3','pri')):btn('看答案','flip','pri'))+'</footer>':
 '<footer class="thin">'+(e.hear&&e.t==='pick'?btn('▶ 再听','listen'):e.hear?btn('▶ 听提示','hearhint'):'')+btn('不会，看答案','giveup')+'</footer>';
function feedback(x,q){const r=q.receipt,ok=r&&r.grade===3;return '<footer class="fb '+(ok?'fb-ok':r&&r.grade===2?'fb-mid':'fb-no')+'"><p>'+(ok?'对了':r&&r.grade===2?'差一点':'再记一次')+(run.when?'<small>'+run.when+'</small>':'')+'</p>'+btn(x.n>=x.opts.limit?'完成':'下一题','next','pri')+'</footer>'}
function opt(html,i,cls){return btn(html,'tap:'+i,'opt '+cls)}
function pickEx(q,e){const d=run.done;return '<h2>'+esc(e.ask)+'</h2>'+(e.hear?'<button class="sh-hear" data-action="listen" aria-label="再听一遍">▶</button>':'')+'<p class="sh-reveal" lang="en">'+(e.hear&&d?esc(e.reveal):'&nbsp;')+'</p><div class="sh-opts">'+e.opts.map((t,i)=>opt(esc(t),i,d?(t===e.right?'yes':run.used.includes(i)?'not':'dim'):'')).join('')+'</div>'}
function belongEx(q,e){const d=run.done;return '<h2>'+esc(e.ask)+'<small>选 '+e.need+' 条</small></h2><div class="sh-opts">'+e.items.map((t,i)=>opt(esc(t[0]),i,run.used.includes(i)?(t[1]?'yes':'not'):d?(t[1]?'yes':'dim'):'')).join('')+'</div>'}
function buildEx(q,e){const d=run.done,got=d?e.want:e.want.slice(0,run.at);return '<h2>'+esc(e.ask)+'<small>按顺序点成一句英文</small></h2><p class="sh-line" lang="en">'+got.map(esc).join(' ')+(d?'.':' <u></u>')+'</p>'+(d?'':'<div class="sh-tiles">'+e.pool.map((t,i)=>run.used.includes(i)?'<button class="tile gone" disabled>'+esc(t)+'</button>':btn(esc(t),'tap:'+i,'tile'+(run.shake===i?' shake':''))).join('')+'</div>')}
function bankEx(q,e){const d=run.done;if(d)return passage(q.parts,run.miss);
 const cur=run.slots[run.at],si=cur.s,p=q.parts[si],ns=[...new Set(run.slots.map(s=>s.s))];
 const line=p.segs.map(g=>typeof g==='string'?esc(g):g.free||run.fill[g.n]?'<mark class="'+(run.miss.has(g.n)?'mk':'')+'">'+esc(g.en)+'</mark>':'<mark class="gap'+(g.n===cur.g.n?' cur':'')+(q.weak.includes(g.n)?' red':'')+'">'+(g.n===cur.g.n&&run.part.length?esc(run.part.join(' '))+' ':'')+(g.zh&&(e.t==='tiles'||e.zh)?'<i>'+esc(g.zh)+'</i>':'&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;')+'</mark>').join('');
 const pool=e.t==='tiles'?e.sets[cur.g.n].pool:e.banks[si];
 return (ns.length>1?'<div class="sh-dots">'+ns.map(n=>'<i class="'+(n<si?'on':n===si?'cur':'')+'"></i>').join('')+'</div>':'')+'<p class="sh-line" lang="en">'+line+'</p>'+(p.note&&e.zh?'<p class="sh-hint">'+esc(p.note)+'</p>':'')+'<div class="sh-tiles">'+pool.map((t,i)=>run.used.includes(si+'/'+cur.g.n+'/'+i)||e.t==='bank'&&run.used.includes(si+'/'+i)?'<button class="tile gone" disabled>'+esc(t)+'</button>':btn(esc(t),'tap:'+i,'tile'+(run.shake===i?' shake':''))).join('')+'</div>'}
function spellEx(q,e){if(run.done)return '<div class="sh-spelt">'+e.items.map((k,i)=>'<p>'+en(k.en)+esc(k.zh)+'</p>').join('')+'</div>';
 const k=e.items[run.k],i=run.part.length;return '<h2>'+esc(k.zh)+'<small>第 '+(run.k+1)+' / '+e.items.length+' 个</small></h2><p class="sh-spell" lang="en">'+k.en.split(/\s+/).map(w=>w===k.w?'<span>'+k.w.split('').map((c,j)=>'<u class="'+(j===i?'cur':'')+'">'+(j<i?esc(c):'&nbsp;')+'</u>').join('')+'</span>':'<span>'+esc(w)+'</span>').join(' ')+'</p><div class="sh-tiles letters">'+k.pool.map((c,j)=>run.part.includes(j)?'<button class="tile gone" disabled>'+esc(c)+'</button>':btn(esc(c),'tap:'+j,'tile'+(run.shake===j?' shake':''))).join('')+'</div>'}
function sayEx(q){const we=q.section==='WE';
 if(run.open)return '<p class="sh-hint">'+(q.intro&&!run.tried?'先读一遍，再遮住说。':'点一下没说出来的地方。')+'</p><div class="sh-text">'+q.parts.map(p=>'<p lang="en">'+p.segs.map(g=>typeof g==='string'?esc(g):g.free?'<mark class="fr">'+esc(g.en)+'</mark>':'<mark role="button" tabindex="0" data-action="blank:'+g.n+'" class="'+(run.miss.has(g.n)?'mk':'')+'">'+esc(g.en)+'</mark>').join('')+'</p>').join('')+'</div>';
 return '<h2>'+(we?'说出整篇作文':'说出整篇摘要')+'<small>'+(we?'模板已经会了，重点是每个空填什么。':'50–70 词，意思对就行。')+'</small></h2>'+(we?'<ol class="sh-an">'+q.anchors.map(a=>'<li>'+esc(a)+'</li>').join('')+'</ol>':'')+'<details'+(q.draft?' open':'')+'><summary>想打字检查</summary><textarea id="shDraft" data-draft placeholder="写完点“看答案”，会自动标出漏掉的关键内容">'+esc(q.draft||'')+'</textarea><small data-count>'+C.words(q.draft||'')+' 词</small></details>'}
function donePage(x){const r=x.round||{n:0,ok:0,miss:[]};return head('这一轮练完了')+'<main class="pad end"><p class="big">'+r.ok+' / '+r.n+'</p><p>一次做对的题</p>'+(r.miss.length?'<h3>还要再见几次</h3><ul>'+[...new Set(r.miss)].map(id=>{const c=deck.find(c=>c.id===id);return c?'<li data-action="topic:'+esc(c.topic)+'" role="button" tabindex="0">'+esc(c.title)+'<small>'+DIM[c.dim]+'</small></li>':''}).join('')+'</ul>':'')+'</main><footer>'+btn('回总表','menu')+btn('再来一轮','start','pri')+'</footer>'}
function essayPage(){const v=session().essayDraft||'';return head('自由作文')+'<main class="pad"><textarea id="shEssay" data-essay>'+esc(v)+'</textarea><small data-count>'+C.words(v)+' 词（200–300）</small><p class="sh-note">只统计词数，不评分。</p></main>'}

function render(){
 if(!screen||!deck)return;const x=session();
 const at=page==='card'&&x.learn?'learn'+x.learn:page==='card'&&x.q?x.q.op:page==='card'?'home':page;
 if(page==='card'&&!x.learn&&!x.q)page='home';
 screen.className=page==='home'?'home':'';
 screen.innerHTML='<div class="sh-in">'+(page==='card'?(x.learn?learnPage(x):card(x)):page.startsWith('topic:')?topicPage(page.slice(6)):page==='set'?settings(x):page==='essay'?essayPage():page==='done'?donePage(x):board(x))+'<div role="status" aria-live="polite"></div></div>';
 const m=$('main');if(page==='home')m.scrollTop=tableTop;
 if(at!==shownAt&&page==='card'&&x.learn&&x.sound!==false)setTimeout(()=>{if(session().learn===x.learn&&page==='card')hearAll(x.learn)},300);
 shownAt=at;
}
function advance(x){
 const o=x.opts,rows=records().cards;x.learn='';
 if(x.n>=o.limit){x.q=null;o.topic='';page='done';return}
 const deal=()=>C.schedule(deck,rows,Object.assign({},o,{cap:cfg()[o.section]+(o.extra||0)}),x,Date.now());
 let c=deal();if(!c&&o.topic&&!o.early){o.early=true;c=deal()}
 if(!c){const n=x.n,w=o.wrong;x.q=null;o.topic='';o.wrong=false;page=n?'done':'home';if(!n)setTimeout(()=>report(w?'没有薄弱的了。':'现在没有到点的，刚学的过几分钟会再来。'),60);return}
 x.q=C.issue(c,deck,rows[c.id]);x.n++;x.recent=[...x.recent,c.id].slice(-3);page='card';
 // a topic never practised is taught before it is asked
 if(c.family!==true&&!deck.some(d=>d.topic===c.topic&&C.begun(rows[d.id])))x.learn=c.topic;
}
const wait=ms=>ms<90*60000?Math.max(1,Math.round(ms/60000))+' 分钟后':ms<20*3600000?Math.round(ms/3600000)+' 小时后':Math.max(1,Math.round(ms/86400000))+' 天后';
function settle(g){
 if(!run||run.done)return;run.done=true;const miss=[...run.miss];let when='';
 write(x=>{const q=x.q;if(!q||q.receipt||q.op!==run.op)return;if(run.peeked&&g===3)g=2;q.miss=miss;
  const st=records();q.receipt=C.submit(st,q,g,Date.now(),x.opts.early,PLAN.grade);ls().set(C.key,st);const r=st.cards[q.id];
  if(q.receipt.formal&&r.fs)when=wait(r.fs.due-Date.now())+'再见';run.when=when;
  x.round=x.round||{n:0,ok:0,miss:[]};x.round.n++;if(g===3)x.round.ok++;else x.round.miss.push(q.id)});
 const q=session().q,op=run.op;if(!q)return;const e=q.ex;
 if(e.t==='build')say(e.hear);
 // right answers move on by themselves; a miss waits, so the answer can be read
 if(g===3&&e.t!=='say'){clearTimeout(timer);timer=setTimeout(()=>{if(run&&run.op===op&&run.done&&page==='card')next()},e.t==='build'?1900:e.hear?1300:e.t==='bank'||e.t==='tiles'||e.t==='spell'?1200:900)}
}
function next(){clearTimeout(timer);write(x=>{if(x.q&&x.q.receipt)advance(x)})}
function wrongTap(i,n){run.wrong++;if(n!=null)run.miss.add(String(n));run.shake=i;try{navigator.vibrate&&navigator.vibrate(30)}catch(e){}render()}
function tap(i){
 const q=session().q,e=q.ex;if(!run||run.done||busy)return;run.shake=-1;
 if(e.t==='pick'){run.used=[i];settle(e.opts[i]===e.right?3:1);return}
 if(e.t==='belong'){if(run.used.includes(i))return;run.used.push(i);if(!e.items[i][1])run.wrong++;else run.at++;if(run.at>=e.need)settle(C.mark(run.wrong,run.size));else render();return}
 if(e.t==='build'){if(e.pool[i]!==e.want[run.at]){wrongTap(i);return}run.used.push(i);run.at++;if(run.at>=e.want.length)settle(C.mark(run.wrong,run.size));else render();return}
 if(e.t==='spell'){const k=e.items[run.k],want=k.w[run.part.length];if(k.pool[i]!==want){wrongTap(i,e.ix[run.k]);return}run.part.push(i);
  if(run.part.length>=k.w.length){PTE.speak(k.en);run.k++;run.part=[];if(run.k>=e.items.length){settle(C.mark(run.wrong,run.size/2));return}}render();return}
 const s=run.slots[run.at],fin=()=>{run.fill[s.g.n]=1;run.part=[];run.at++;if(run.at>=run.slots.length)settle(C.mark(run.miss.size,run.size));else render()};
 if(e.t==='bank'){const t=e.banks[s.s][i];if(t.toLowerCase()!==s.g.en.toLowerCase()){wrongTap(i,s.g.n);return}run.used.push(s.s+'/'+i);fin();return}
 const set=e.sets[s.g.n];if(set.pool[i]!==set.t[run.part.length]){wrongTap(i,s.g.n);return}run.used.push(s.s+'/'+s.g.n+'/'+i);run.part.push(set.pool[i]);if(run.part.length>=set.t.length)fin();else render();
}
function click(ev){
 const b=ev.target.closest('[data-action]');if(!b||busy)return;const a=b.dataset.action;
 if(a==='close'){close();return}
 if(a==='show'){b.classList.toggle('hid');return}
 if(a.startsWith('jump:')){const t=$('#shg'+a.slice(5));if(t)$('main').scrollTop=t.offsetTop-$('main').offsetTop;return}
 if(a.startsWith('tap:')){tap(Number(a.slice(4)));return}
 if(a==='next'){hush();next();return}
 if(a==='menu'){hearAll.k++;hush();page=page.startsWith('topic:')&&backTo?backTo:'home';backTo='';render();return}
 if(a==='peek'){if(run&&!run.done)run.peeked=true;hush();backTo='card';page='topic:'+session().q.topic;render();return}
 if(a==='resume'){page='card';render();return}
 if(a==='set'||a==='essay'){page=a;render();return}
 if(a.startsWith('topic:')){hearAll.k++;hush();if(page==='home')tableTop=$('main').scrollTop;page=a;render();return}
 if(a.startsWith('hearpt:')){hearAll.k++;const i=Number(a.slice(7)),id=page.startsWith('topic:')?page.slice(6):session().learn;mark(i);hearPoint(id,i).then(()=>mark(-1));return}
 if(a==='hearall'){hearAll(session().learn);return}
 if(a.startsWith('hear:')){sayTopic(a.slice(5));return}
 if(a==='legacy'){close();QUIZ.open('book:m-essay-38');return}
 if(a==='listen'){const q=session().q;if(q){if(q.ex.hear)say(q.ex.hear);else sayTopic(q.topic)}return}
 // hearing the sentence gives it away: allowed, and counted as done with help
 if(a==='hearhint'){if(run&&!run.done)run.peeked=true;say(session().q.ex.hear);return}
 if(a==='giveup'){const q=session().q;if(q.parts)for(const s of run.slots.slice(run.at))run.miss.add(s.g.n);else if(q.ex.t==='spell')for(const i of q.ex.ix.slice(run.k))run.miss.add(i);settle(1);return}
 if(a==='cover'){run.open=false;run.tried=true;hush();render();return}
 if(a==='flip'){const q=session().q,d=($('#shDraft')||{}).value||'';if(d.trim()){const low=' '+d.toLowerCase().replace(/[^a-z0-9' -]+/g,' ').replace(/\s+/g,' ')+' ';for(const g of C.tested(q))if(!low.includes(' '+g.en.toLowerCase().replace(/[^a-z0-9' -]+/g,' ').trim()+' '))run.miss.add(g.n)}run.open=true;run.tried=true;render();return}
 if(a.startsWith('blank:')){const n=a.slice(6);if(run.miss.has(n))run.miss.delete(n);else run.miss.add(n);const y=$('main').scrollTop;render();$('main').scrollTop=y;return}
 if(/^g[123]$/.test(a)){let g=Number(a[1]);if(g===1&&!run.miss.size)for(const s of C.tested(session().q))run.miss.add(s.n);settle(g===2?C.mark(run.miss.size,run.size||C.tested(session().q).length):g);return}
 if(a.startsWith('view:')){ls().set(C.cfgKey,Object.assign({},ls().get(C.cfgKey,{}),{view:a.slice(5)}));tableTop=0;render();return}
 write(x=>{
  const go=o=>{Object.assign(x.opts,{wrong:false,early:false,extra:0},o);x.n=0;x.recent=[];x.round=null;x.learn='';x.q=null;run=null;advance(x)};
  if(a==='WE'||a==='SST'){if(x.opts.section!==a){x.opts=Object.assign(defaults(),{section:a,tier:a==='WE'?'':'extreme',limit:x.opts.limit});x.q=null;x.learn='';x.recent=[];tableTop=0}return}
  if(a==='start'){go({topic:''});return}
  if(a==='wrong'||a==='early'){go({topic:'',[a]:true});return}
  if(a==='more'){go({topic:'',extra:Math.max(0,C.newToday(deck,records().cards,x.opts.section,Date.now())-cfg()[x.opts.section])+1});return}
  if(a==='understood'){hearAll.k++;hush();x.learn='';return}
  if(a.startsWith('learn:')){const t=a.slice(6),c=deck.find(c=>c.topic===t);if(c.section==='SST'&&x.opts.tier!=='all')x.opts.tier=c.tier;go({topic:t,layer:0})}
 });
}
let backTo='';
function sayTopic(topic){const id=topic.split(':')[1],key=topic.startsWith('we:')?PTE.listenKey&&PTE.listenKey('we-'+id):'1sst-'+id,c=deck.find(c=>c.topic===topic&&(c.dim==='all'||c.dim==='full'));
 if(!c){PTE.sayKey('snd','1sst-'+id,deck.filter(c=>c.topic===topic&&c.layer===3).map(c=>c.answer).join(' '));return}
 if(key)PTE.sayKey('ssnd',key,c.answer);else PTE.speak(c.answer)}
async function open(){
 if(screen)return;screen=document.createElement('section');screen.id='studyHall';screen.setAttribute('aria-label','专项背诵');document.body.appendChild(screen);
 screen.innerHTML='<div class="sh-in"><p class="pad">正在读取资料…</p></div>';page='home';run=null;shownAt='';
 screen.addEventListener('click',click);
 screen.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('[role=button]')){e.preventDefault();e.target.click()}});
 screen.addEventListener('change',e=>{const k=e.target.dataset.select,val=e.target.value;if(!k)return;
  if(k==='cap'){write(x=>{ls().set(C.cfgKey,Object.assign({},ls().get(C.cfgKey,{}),{[x.opts.section]:Number(val)}))});return}
  write(x=>{x.opts[k]=k==='limit'||k==='layer'?Number(val):val;if(k!=='limit'){x.q=null;x.learn='';x.recent=[];tableTop=0}})});
 screen.addEventListener('input',e=>{if(!e.target.matches('textarea'))return;const text=e.target.value;$('[data-count]').textContent=C.words(text)+' 词';const x=session();if(e.target.hasAttribute('data-essay'))x.essayDraft=text;else if(x.q&&!x.q.receipt)x.q.draft=text;ls().set(C.sessionKey,x)});
 try{await load();
  // a question left open by an earlier version, already answered, or whose card has changed is dropped
  const x=session(),c=x.q&&deck.find(c=>c.id===x.q.id);
  if(x.q&&(!c||x.q.receipt||c.semantic!==x.q.semantic||!x.q.ex))CilingStore.atomic(()=>{x.q=null;x.learn='';ls().set(C.sessionKey,x)});
  render()}
 catch(e){loading=null;if(screen)screen.innerHTML='<div class="sh-in"><p class="pad">资料加载失败。</p>'+btn('关闭后重试','close')+'</div>'}
}
async function load(){loading=loading||Promise.all(['we-v4.2.1-confirmed','sst-v1','we-v1'].map(async n=>{const r=await fetch('materials/'+n+'.json');if(!r.ok)throw Error(n);return r.json()}));data=await loading;deck=deck||C.makeDeck(...data)}
// for the home page: both boards at a glance
function summary(){if(!deck)return null;const rows=records().cards,now=Date.now();return{SST:C.stats(own('SST','extreme'),rows,now),WE:C.stats(own('WE'),rows,now)}}
window.addEventListener('ciling-rollback',()=>{busy=false;run=null;if(page!=='card')page='home';render();report('本次保存失败，已恢复上次记录。')});
window.StudyHall={open,load,summary};
})();
