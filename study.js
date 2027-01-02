(function(){
'use strict';
/* 研习阁 (3.10.1: Chinese is read only when asked for; tapping an English word shows its meaning). The table alone was dull and going straight to the exercises too hard, so a topic now starts with a guided
   lesson (带我学, about two minutes, one tap per screen): guess the answer to a question, hear and see one point at a time in
   Chinese and English, pick its key phrase, put the story in order, listen to it all once. Nothing in a lesson is marked.
   Practice then only asks about topics already taught. The first page is today's: next lesson, practice, listening and a
   map of all topics; the overview table is its second tab. One exercise fits one screen: nothing to scroll to.
   A question is stored when it is dealt and when it is answered; the taps in between live in `run` on the page. */
const C=StudyCore,GO=StudyGo,ICON=YX.ICON,ls=()=>CilingStore.ls;
// 3.11.10: the range is this week's list (55 topics) unless 设置 changes it; the choice is kept when going to WE and back
const sstTier=()=>(CilingStore.ls.get(StudyCore.cfgKey,{})||{}).tier||'week';
const defaults=()=>({section:'SST',tier:sstTier(),topic:'',layer:0,wrong:false,early:false,limit:10});
const session=()=>ls().get(C.sessionKey,{opts:defaults(),recent:[],n:0,q:null});
const records=()=>ls().get(C.key,{schema:1,cards:{}});
const cfg=()=>Object.assign({view:'zh'},C.CAPS,ls().get(C.cfgKey,{}));
const setCfg=o=>ls().set(C.cfgKey,Object.assign({},ls().get(C.cfgKey,{}),o));
const weFull=()=>cfg().wf!=='frame',weRead=()=>cfg().wr!==0&&nextOf()===-1; // 3.16.0 WE, an answered topic: the whole essay, or the short framework
// 3.11.6: when a right answer moves on here. By default never: the sentences are long and want reading. One setting for every
// question and lesson step, separate from 闯关. -1 stays, 'auto' the adaptive pause, else ms.
const NEXT=[[-1,'手动'],['auto','自适应'],[1000,'1 秒'],[2000,'2 秒'],[3000,'3 秒'],[5000,'5 秒']];
const nextOf=()=>{const v=cfg().next;return v==='auto'?v:v==null?-1:Number(v)},nextName=()=>(NEXT.find(n=>n[0]===nextOf())||NEXT[0])[1];
const setNext=v=>{clearTimeout(timer);ls().set(C.cfgKey,Object.assign({},ls().get(C.cfgKey,{}),{next:v}))};
const autoName=()=>'自动 › '+(nextOf()===-1?'关':nextName()),nextBtn=()=>btn(autoName(),'nx',nextOf()===-1?'':'on');
let screen=null,deck,flow,data,loading,tab='today',L=null,vk=0,page='home',busy=false,run=null,tableTop=0,timer=0,hintT=0;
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
function hush(){vk++;if(reading){reading=0;readBtns()}if(screen)WEP.stop(screen);clearTimeout(timer);clearTimeout(hintT);if(window.PTE&&PTE.stopSay)PTE.stopSay()}
const sysBar=c=>{try{if(window.PTEApp&&PTEApp.bar)PTEApp.bar(c)}catch(e){}};sysBar('#FBE9DC'); // the system status bar above the page: the cream of 研习阁, else the pink of the app
function close(){hush();rdClose();CHEER.clear();WORDTAP.close();run=null;if(screen){screen.remove();screen=null;document.body.classList.remove('sh-open');sysBar('#FBE9DC');window.dispatchEvent(new Event('study-close'))}}
// 3.12.0: 拼关键词 is left out of practice (and of what counts as done) unless 设置 switches it on
const spellOn=()=>!!cfg().kw,use=()=>spellOn()?deck:deck.filter(c=>c.dim!=='kw');
const own=(section,tier)=>use().filter(c=>c.section===section&&c.family!==true&&C.inRange(c,tier));
const pct=(a,b)=>b?Math.round(a/b*1000)/10:0;
const sstOf=id=>data[1].cards.find(c=>c.id===id),weOf=id=>data[2].topics.find(t=>'we:'+t.id===id);
const BAND={hot:'本期极限预测',high:'本期极高频',low:'本期降频区',gone:'本期预测里没有这题'};
const DIM={recognise:'听词认题',zh:'认要点',enA:'要点 1',enB:'要点 2',enC:'要点 3',enD:'要点 4',kw:'拼关键词',full:'整篇',stance:'立场',p1:'第 1 段',ex1:'例子 1',p2:'第 2 段',ex2:'例子 2',all:'整篇'};
// 3.12.3 总表朗读: the 随身听 player reads the table (index.html, PTE.study), with settings of its own. Here: which sentence belongs
// to which topic, what is lit, the bar at the foot of the table and the sheet with the settings.
const RD=()=>window.PTE&&PTE.study;let keyAt=null,lit='',led='';
// the topic being read moves up to the top of the list, so what comes next is in view under it. Only when the topic changes: in
// between, the list can be scrolled by hand without being pulled back
function leadTo(e,share){const m=$('main');if(!m||!e)return;const y=m.scrollTop+e.getBoundingClientRect().top-m.getBoundingClientRect().top-m.clientHeight*(share||0)-6-(($('.tw-top')||{}).offsetHeight||0);m.scrollTo({top:Math.max(0,y),behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})}
function whereIs(key){if(!key)return null;if(!keyAt){keyAt={};for(const c of flow)linesOf(c.topic).forEach((l,i)=>{keyAt[l[0]]=[c.topic,i]});for(const c of flow)if(WEQ.has(c.topic)&&c.section==='WE')WEQ.all(c.topic).forEach(i=>{keyAt[WEQ.key(c.topic)+'-'+(i+1)]=[c.topic,'q'+i]})}return keyAt[key]||null}
const rdNow=()=>{const r=RD(),w=r&&r.active()?whereIs(r.cur()):null;return w?{id:w[0],i:w[1],on:r.on()}:null};
const isQ=n=>!!n&&String(n.i)[0]==='q'; // 3.17.0 a sentence of the question, not of the essay
function paintReading(){if(!screen||!deck||!RD())return;const n=rdNow(),pt=page.startsWith('topic:');
 screen.querySelectorAll('#shTable article').forEach(a=>{const pt_=a.dataset.pt!=null,row=pt_&&n?(a.querySelector('[data-ln="'+n.id+'/'+n.i+'"]')||{closest(){return null}}).closest('li'):null,on=!!n&&(pt_?!!row:isQ(n)===(a.dataset.q!=null)&&a.dataset.id.split(' ').includes(n.id)),we=!!n&&n.id.startsWith('we:')&&!isQ(n),who=n?n.id+(pt_?'/'+n.i:''):'';a.classList.toggle('rd',on);a.querySelectorAll('h3 .ear').forEach(b=>{b.innerHTML=on&&n.on&&(pt_||b.dataset.action==='read:'+n.id||b.dataset.action==='readq:'+n.id)?ICON.pause:ICON.play});
  const x=a.querySelector('.sh-rdl');if(x&&(!on||x.dataset.of!==who))x.remove();
  // 速览 has no English: the sentences open under the topic while it is read
  // (3.16.0 WE: always, as what is read is the sentence and the table shows the chain)
  if(on&&!a.querySelector('.sh-rdl')&&(we||!a.querySelector('li[data-ln],p[data-ln]'))){const o=document.createElement('ol'),zh=RD().get().content!=='en';o.className='sh-rdl'+(we?' we':'');o.dataset.of=who;
   o.innerHTML=linesOf(n.id).map((l,i)=>pt_&&i!==n.i?'':'<li data-ln="'+esc(n.id)+'/'+i+'"><span lang="en">'+(we&&i?WEP.sentence(n.id,3*i):we?'<b class="sl">'+esc(l[1])+'</b>':esc(l[1]))+'</span>'+(zh?'<small>'+esc(l[2])+'</small>':'')+'</li>').join('');(row||a).appendChild(o)}});
 if(page==='home'&&tab==='table'||pt&&(!n||n.id===page.slice(6)||lit)){const k=n?(pt&&!isQ(n)?n.id===page.slice(6)?String(n.i):'':n.id+'/'+n.i):'';
  if(!pt||n)screen.querySelectorAll('[data-ln]').forEach(e=>{const on=!!k&&e.dataset.ln===k;if(e.hidden){if(on)e.closest('li').classList.add('on');return}e.classList.toggle('on',on);if(on&&n.on&&lit!==k&&pt)leadTo(e,.25)});lit=k}
 const m=$('#shTable');if(m){m.classList.toggle('reading',!!n);if(n&&n.on&&led!==n.id){led=n.id;const a=m.querySelector('[data-ln="'+n.id+'/'+n.i+'"]'),b=a&&a.closest('article');if(b)leadTo(b.dataset.pt!=null?a.closest('li'):b)}else if(!n)led=''}else led=''
 const f=$('.sh-play');if(f)f.innerHTML=playBar();
 const t=$('[data-action=readpts]');if(t)t.innerHTML=n&&n.on&&page.slice(6)===n.id?ICON.pause+' 停':ICON.snd+' '+t.dataset.label}
const RDC={en:'只读英文',enzh:'英 + 中',zhen:'中 + 英',enzhen:'英 + 中 + 英',enzhsen:'英 + 中 + 范文'};
const rdSum=()=>{const s=RD().get();return [RDC[s.content],s.rate===1?'':'语速 '+s.rate,s.rep>1?'每句 ×'+s.rep:'',s.trep>1?'每题 ×'+s.trep:'','间隔 '+s.gap+' 秒'].filter(Boolean).join(' · ')};
function playBar(){const n=rdNow(),set='<button class="q" data-action="rdset" aria-label="朗读设置">'+ICON.set+(n?'':' 设置')+'</button>';
 if(!n)return btn(ICON.snd+' 从这里往下连读<small>'+esc(rdSum())+'</small>','readall','sh-ra')+set;
 const c=isQ(n)?WEQ.all(n.id).length:linesOf(n.id).length,at=Number(String(n.i).replace('q',''))+1;return btn('‹','rdprev','q')+btn(n.on?ICON.pause:ICON.play,'rdtoggle','pri')+btn('›','rdnext','q')+'<p><b>'+esc(titleOf(n.id))+'</b><small>'+(isQ(n)?'题目 ':'')+'第 '+at+' / '+c+' 句 · '+esc(rdSum())+'</small></p>'+set+'<button class="q" data-action="rdstop" aria-label="停止">'+ICON.x+'</button>'}
// ids: all topics of the list on screen; id: where to begin; one: ▶ on a single topic
function readTopics(ids,id,one){hush();led='';const s=RD().get(),only=one&&s.end!=='next',k=t=>linesOf(t).map(l=>l[0]).filter(Boolean);RD().play((only?[id]:ids).map(k),k(id)[0],only&&s.end!=='loop')}
// 看题目: the questions themselves
function readQs(id,one){hush();led='';const s=RD().get(),only=one&&s.end!=='next',k=t=>WEQ.all(t).map(i=>WEQ.key(t)+'-'+(i+1)),ids=askGroups().flatMap(g=>g[1]);RD().play((only?[id]:ids).map(k),k(id)[0],only&&s.end!=='loop')}
const tableIds=()=>{const o=session().opts;return o.section==='WE'?weFams().flatMap(f=>f.rows.flat()):groupsOf(o).flatMap(e=>e[1].map(c=>c.topic))};
// 一招多用: reads the paragraphs in the order they stand there
function readPoints(key,one){hush();led='';const s=RD().get(),only=one&&s.end!=='next',ps=WEP.points(weIds()),k=p=>p.items.map(i=>linesOf(i.id)[i.m+1][0]),p=ps.find(p=>p.key===key)||ps[0];RD().play((only?[p]:ps).map(k),k(p)[0],only&&s.end!=='loop')}
let sheet=null;
function rdSheet(){if(sheet)sheet.remove();const s=RD().get(),seg=(k,l,v)=>'<div class="rs-seg" data-k="'+k+'">'+l.map(e=>'<button type="button" data-v="'+e[0]+'" class="'+(String(e[0])===String(v)?'on':'')+'">'+e[1]+(e[2]?'<small>'+e[2]+'</small>':'')+'</button>').join('')+'</div>',
  rng=(k,h,v,max,st,u,min)=>'<label><span>'+h+'<b data-of="'+k+'">'+u(v)+'</b></span><input type="range" data-r="'+k+'" min="'+(min||0)+'" max="'+max+'" step="'+st+'" value="'+v+'"></label>',N=PTE.NATIVE;
 sheet=document.createElement('div');sheet.id='rdSheet';sheet.innerHTML='<div role="dialog" aria-label="朗读设置"><h2>朗读设置<button type="button" data-x>完成</button></h2>'+
  '<h3>读什么</h3>'+seg('content',RD().contents(),s.content)+'<h3>英文语速</h3>'+seg('rate',RD().RATES,s.rate)+
  '<h3>每句连读几遍</h3>'+seg('rep',[1,2,3,5].map(v=>[v,'×'+v]),s.rep)+'<h3>每题连读几遍</h3>'+seg('trep',[1,2,3].map(v=>[v,'×'+v]),s.trep)+
  '<h3>间隔</h3>'+rng('gap','两句之间',s.gap,20,.5,v=>v+' 秒')+rng('gapIn','中英文之间',s.gapIn,5,.1,v=>v+' 秒')+
  '<h3>顺序</h3>'+seg('order',[['list','按总表'],['shuffle','随机','按题打乱'],['one','单句循环']],s.order)+
  '<h3>点一题的播放键，读完以后</h3>'+seg('end',[['stop','停下'],['loop','循环这题'],['next','接着下一题']],s.end)+
  '<h3>音量和定时</h3>'+rng('vol','朗读音量',Math.min(s.vol,N?300:100),N?300:100,5,v=>v+'%',5)+rng('sleep','播放多久后停止',s.sleep,120,5,v=>v?v+' 分钟':'不限')+
  (N?'<h3>和其他 App 的声音</h3>'+seg('mix',[['mix','一起播放'],['duck','朗读时压低'],['excl','独占']],s.mix):'')+
  '<p>改了马上生效。语速、内容、遍数和间隔只管研习阁朗读，不影响背单词的随身听；音量和定时两边共用。'+(N?'锁屏、切到别的 App 也会继续读。':'')+'</p><button type="button" data-reset>恢复默认</button></div>';
 const u={gap:v=>v+' 秒',gapIn:v=>v+' 秒',vol:v=>v+'%',sleep:v=>v?v+' 分钟':'不限'};
 sheet.addEventListener('click',e=>{const b=e.target.closest('[data-v]');if(b){const k=b.parentNode.dataset.k,v=isNaN(b.dataset.v)?b.dataset.v:Number(b.dataset.v);b.parentNode.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));RD().set(k,v);if(k==='content')screen&&screen.querySelectorAll('.sh-rdl').forEach(x=>x.remove());paintReading();return}
  if(e.target.closest('[data-reset]')){RD().reset();rdSheet();paintReading();return}if(e.target===sheet||e.target.closest('[data-x]'))rdClose()});
 sheet.addEventListener('input',e=>{const k=e.target.dataset.r;if(!k)return;const v=Number(e.target.value);sheet.querySelector('[data-of='+k+']').textContent=u[k](v);RD().set(k,v);paintReading()});
 document.body.appendChild(sheet)}
function rdClose(){if(sheet){sheet.remove();sheet=null}}
window.addEventListener('pte-now',()=>{if(screen&&(page==='home'&&tab==='table'||page.startsWith('topic:')))paintReading()});
function say(hear){if(hear&&window.PTE&&PTE.sayKey)PTE.sayKey(hear[0],hear[1],hear[2])}

/* ---------- the overview table ---------- */
const VIEWS=[['zh','速览'],['both','中英对照'],['hide','遮住英文']],WEV={zh:'中文',both:'中英',hide:'遮英文'};
const state=(cs,rows,now)=>{const s=C.stats(cs,rows,now);return !s.seen?['','未学']:s.known===s.n?['st-g','熟']:s.due?['st-d','到期']:s.weak?['st-w','薄弱']:['st-s','在学 '+s.known+'/'+s.n]};
// 3.12.0 how sure a topic is, from 开刷 (study-go.js); topics known from the older exercises keep their green
const GOST={go:['st-s','在刷'],kn:['st-k','认得'],say:['st-h','说得出'],ok:['st-g','稳了']};
const topicState=(id,cs,rows,now)=>{const g=GOST[GO.state(rows[id+'/go'])],o=state(cs,rows,now);return o[0]==='st-g'?o:g||o};
function groupsOf(o){const m=new Map(),g=c=>o.section==='WE'?c.family:c.theme;for(const c of own(o.section,o.section==='SST'?o.tier:''))if(!m.has(c.topic))m.set(c.topic,c);
 const out=new Map(),order=o.section==='WE'?data[0].families.map(f=>f.zh):C.themes.map(t=>t[0]);for(const k of order)out.set(k,[]);for(const c of m.values())out.get(g(c)).push(c);
 return [...out].filter(e=>e[1].length)}
function rowText(c,view){const e=s=>view==='both'?en(s):view==='hide'?'<span lang="en" class="hid" data-action="show" role="button" tabindex="0">'+esc(s)+'</span>':'';
 if(c.section==='SST'){const s=sstOf(c.topic),all=YX.has(c.topic)?YX.strip(c.topic,new Set([1,2,3]),{cls:'s',ln:i=>c.topic+'/'+i}):'';return all+(view==='zh'?'<p>'+esc(s.storyZh)+'</p>':'<ol>'+s.facts.map((f,i)=>'<li data-ln="'+c.topic+'/'+i+'">'+esc(f.zh)+e(f.en)+'</li>').join('')+'</ol>')}}
/* 3.16.0 the WE table. The essays hang together in two ways, and each has its view:
   两面对照  one topic = two paragraphs side by side, as they are written; the family gives the two sides, so only the exceptions are
            marked. Two topics with the same chains stand in one row
   一招多用  one point = every topic it is used in; what the paragraphs have in common is green, what changes is black */
const weIds=()=>topics({section:'WE',tier:''}),weTwo=()=>!/^(point|ask)$/.test(cfg().wt),weAsk=()=>cfg().wt==='ask';
function weFams(){return groupsOf({section:'WE',tier:''}).map(([zh,cs])=>{const rows=[];for(const c of cs){const r=rows.find(r=>WEP.same(r[0],c.topic));if(r)r.push(c.topic);else rows.push([c.topic])}return {zh,rows,n:cs.length,f:data[0].families.find(f=>f.zh===zh)}})}
const usedBy=()=>{const o={};for(const p of WEP.points(weIds()))for(const i of p.items)o[i.id+i.m]=p;return o};
const enBit=(h,view)=>view==='both'?'<span lang="en">'+h+'</span>':view==='hide'?'<span lang="en" class="hid" data-action="show" role="button" tabindex="0">'+h+'</span>':'';
// the two paragraphs of a topic, side by side. o: {view, fam, used, ln: name for reading along, big: on the topic's own page}
function weTwoCols(id,o){const t=weOf(id);return '<div class="tw">'+t.body.map((b,m)=>{const f=o.fam&&o.fam['p'+(m+1)].zh,p=o.used[id+m],n=p?p.items.length:1,sn=3+3*m;
  return '<div class="tw-c" data-ln="'+o.ln(m+1)+'"><div class="tw-h">'+(YX.has(id)?YX.img(id,m+1):'')+(o.big?'<h4>'+esc(b.anchorZh)+'<span lang="en">'+esc(b.anchorEn)+'</span></h4>':'<span>'+(b.anchorZh!==f?'<em class="'+(b.anchorOverride?'tw-x':'')+'">'+esc(b.anchorZh)+'</em>':'')+(n>1?btn(n+' 题共用','pt:'+esc(p.key),'tw-n'):'')+'</span>')+(o.big?'<button class="ear" data-action="sen:'+id+'#'+sn+'" aria-label="读这条因果链的句子">'+ICON.snd+'</button>':'')+'</div>'+
   '<ol data-sn="'+sn+'">'+'ABC'.split('').map((k,j)=>'<li'+(j===2?' class="c"':'')+'>'+esc(b.abc[k].zh)+enBit(WEP.part(id,sn,j),o.view)+'</li>').join('')+'</ol>'+(o.big?'<p class="tw-e" data-sn="'+(sn+1)+'">例：'+esc(b.example.zh)+'<span lang="en">'+WEP.example(id,m)+'</span></p>':'')+'</div>'}).join('')+'</div>'}
const stateOf=(id,rows,now)=>{const [cl,t]=topicState(id,own('WE','').filter(c=>c.topic===id),rows,now);return '<em class="'+cl+'">'+t+'</em>'};
/* 3.17.0 看题目: all questions as they are asked, sorted by what they want done. With 只看英文 the title and the Chinese are covered, so it can be
   used to test oneself */
const ASKST={kn:['st-k','认得'],ok:['st-g','会答'],no:['st-w','认错过']};
const askGroups=()=>{const ids=weIds();return WEQ.kinds.map(k=>[k,ids.filter(id=>WEQ.kind(id)===k)]).filter(g=>g[1].length)};
function askTable(){const rows=records().cards,en=cfg().qv==='en',cs=askCards(),n=WEQ.counts(cs,rows,Date.now());
 return '<p class="we-lead">考试给你的就是这段英文。先看<b class="ak">橙色</b>（要你做什么），再看<b class="sl">绿色</b>（讲什么），灰色每题都有，扫过就行。</p><div class="sh-row"><div><b>认题</b><small>认得 '+n.kn+' · 会答 '+n.ok+' / '+n.n+'</small></div>'+btn('一题一点，快速认','askgo','pri')+'</div>'+
  askGroups().map(([k,ids],i)=>'<section id="shg'+i+'"><h2>'+k.name+'<small>'+ids.length+' 题</small></h2><p class="wq-k">'+esc(k.zh)+'<span lang="en">'+WEQ.phrases(ids).slice(0,4).map(t=>'<b class="ak">'+esc(t)+'</b>').join(' · ')+'</span></p>'+
   ids.map(id=>{const st=ASKST[WEQ.state(rows[id+'/ask'])];return '<article data-q data-id="'+id+'"><h3 data-action="topic:'+id+'" role="button" tabindex="0"><button class="ear" data-action="readq:'+id+'" aria-label="连读这道题目">'+ICON.play+'</button><span'+(en?' class="hid"':'')+'>'+esc(weOf(id).titleZh)+'</span>'+(st?'<em class="'+st[0]+'">'+st[1]+'</em>':'')+(en?btn('中文','wqzh','wq-c'):'')+'</h3>'+WEQ.block(id,{zh:en?2:1,cls:'tb'})+'</article>'}).join('')+'</section>').join('')}
function weTable(view){if(weAsk())return askTable();const rows=records().cards,now=Date.now(),used=usedBy(),ps=WEP.points(weIds()),sh=ps.filter(p=>p.items.length>1),n=sh.reduce((a,p)=>a+p.items.length,0),all=weIds().length*2;
 const lead=weTwo()?'每题两段，左边第 1 段，右边第 2 段，从上往下就是因果链。同一家族写的是同两面，只有标橙色的例外。':'全部 '+all+' 段其实是 '+ps.length+' 个论点。先背共用的 '+sh.length+' 个，就够写 '+n+' 段。绿色的部分每题一样，只换黑色的词。';
 const title=(id,play)=>'<h3 data-action="topic:'+id+'" role="button" tabindex="0">'+(play?'<button class="ear" data-action="read:'+id+'" aria-label="连读这题的英文">'+ICON.play+'</button>':'')+'<span>'+esc(weOf(id).titleZh)+'</span>'+stateOf(id,rows,now)+'</h3>';
 if(weTwo())return '<p class="we-lead">'+lead+'</p>'+weFams().map((g,i)=>'<section id="shg'+i+'"><h2>'+esc(g.zh)+'<small>'+g.n+' 题</small></h2><div class="tw tw-top">'+[g.f.p1,g.f.p2].map((p,m)=>'<div><b>第 '+(m+1)+' 段</b>'+esc(p.zh)+(view==='both'?'<span lang="en">'+esc(p.en)+'</span>':'')+'</div>').join('')+'</div>'+
  g.rows.map(r=>'<article data-id="'+r.join(' ')+'">'+(r.length>1?'<p class="tw-s">这 '+r.length+' 题两段一样，背一遍就行</p>':'')+r.map((id,j)=>title(id,1)+'<p class="tw-st" data-ln="'+id+'/0">'+esc(weOf(id).stanceZh)+enBit(WEP.stance(id),view)+'</p>').join('')+weTwoCols(r[0],{view,fam:g.f,used,ln:k=>r[0]+'/'+k})+'</article>').join('')+'</section>').join('');
 // one point: its rows, with what they share in green. A chain two topics have in common is one row with both names
 const point=p=>{const B=i=>WEP.topic(i.id).body[i.m].abc,many=p.items.length>1,rs=[];for(const i of p.items){const k=WEP.chainZh(i.id,i.m).join(),r=rs.find(r=>r.k===k);if(r)r.is.push(i);else rs.push({k,is:[i]})}
  const col=(k,l)=>{const c=WEP.common(rs.map(r=>B(r.is[0])[k][l]),l==='zh');return r=>WEP.mark(B(r.is[0])[k][l],c)},Z={},E={};for(const k of 'ABC'){Z[k]=col(k,'zh');E[k]=col(k,'en')}
  const one=new Set(rs.map(r=>B(r.is[0]).C.zh)).size===1,ms=[...new Set(p.items.map(i=>i.m+1))];
  return '<article data-pt="'+esc(p.key)+'" data-id="'+esc(p.key)+'" id="pt-'+esc(p.key)+'"><h3><button class="ear" data-action="readpt:'+esc(p.key)+'" aria-label="连读用到它的段落">'+ICON.play+'</button><span>'+esc(p.zh)+enBit(esc(p.en),view)+'</span><em>'+(many?p.items.length+' 题 · ':'')+'第 '+ms.join('、')+' 段</em></h3><ul class="pt">'+
   rs.map(r=>'<li data-ln="'+r.is[0].id+'/'+(r.is[0].m+1)+'"><small>'+r.is.map(i=>'<a data-action="topic:'+i.id+'" role="button" tabindex="0">'+esc(WEP.topic(i.id).titleZh)+'</a>').join('、')+'</small><p>'+Z.A(r)+' <i>→</i> '+Z.B(r)+(one&&many?'':' <i>→</i> <b>'+esc(B(r.is[0]).C.zh)+'</b>')+'</p>'+enBit(E.A(r)+' → '+E.B(r)+(one&&many?'':' → '+esc(B(r.is[0]).C.en)),view)+r.is.slice(1).map(i=>'<i hidden data-ln="'+i.id+'/'+(i.m+1)+'"></i>').join('')+'</li>').join('')+'</ul>'+
   (one&&many?'<p class="pt-c">→ '+esc(B(rs[0].is[0]).C.zh)+enBit(esc(B(rs[0].is[0]).C.en),view)+'</p>':'')+'</article>'};
 return '<p class="we-lead">'+lead+'</p>'+ptGroups(ps).map((g,i)=>'<section id="shg'+i+'"><h2>'+g[0]+'<small>'+g[1].length+' 个</small></h2>'+g[1].map(point).join('')+'</section>').join('')}
const ptGroups=ps=>[['3 题以上共用',p=>p.items.length>2],['2 题共用',p=>p.items.length===2],['只用一次',p=>p.items.length<2]].map(g=>[g[0],ps.filter(g[1])]).filter(g=>g[1].length);
const clock=()=>window.HOME&&HOME.hallMs?btn(ICON.clock+' <span data-studyclock="hs">'+HOME.fmtSh(HOME.hallMs())+'</span> · '+TALLY.hall().n+' 题','clock','sh-tm'):'';
const top=(x,we)=>'<header><nav>'+btn('SST',"SST",we?'':'on')+btn('WE','WE',we?'on':'')+'</nav>'+btn('设置','set','q')+btn('退出','close','q')+'</header>'+
 '<div class="sh-seg two">'+btn('今天','tab:today',tab==='today'?'on':'')+btn('总表','tab:table',tab==='table'?'on':'')+'</div>';
function board(x){
 const o=x.opts,we=o.section==='WE';if(tab==='today')return today(x);
 const k=cfg(),rows=records().cards,now=Date.now(),g=groupsOf(o),by={};
 for(const c of own(o.section,we?'':o.tier))(by[c.topic]=by[c.topic]||[]).push(c);
 return top(x,we)+
  '<div class="sh-bar1">'+(we?'<div class="we-bar"><div class="sh-seg">'+btn('两面对照','wt:two',weTwo()?'on':'')+btn('一招多用','wt:point',cfg().wt==='point'?'on':'')+btn('看题目','wt:ask',weAsk()?'on':'')+'</div>'+(weAsk()?btn((k.qv==='en'?'只英文':'中英')+ICON.turn,'wqv','we-v'):btn(WEV[k.view]+ICON.turn,'wev','we-v'))+'</div>':
   '<div class="sh-seg">'+VIEWS.map(v=>btn(v[1],'view:'+v[0],k.view===v[0]?'on':'')).join('')+'</div>')+'<div class="sh-chips">'+(we&&weAsk()?askGroups().map(g=>[g[0].name,g[1]]):we&&!weTwo()?ptGroups(WEP.points(weIds())):g).map((e,i)=>btn(esc(e[0])+' '+e[1].length,'jump:'+i)).join('')+'</div>'+'</div>'+
  '<main id="shTable"'+(we?' class="wet"':'')+'>'+(we?weTable(k.view):g.map((e,i)=>'<section id="shg'+i+'"><h2>'+esc(e[0])+'</h2>'+e[1].map(c=>{const [cl,t]=topicState(c.topic,by[c.topic],rows,now);return '<article data-id="'+esc(c.topic)+'"><h3 data-action="topic:'+esc(c.topic)+'" role="button" tabindex="0"><button class="ear" data-action="read:'+esc(c.topic)+'" aria-label="连读这题的英文">'+ICON.play+'</button><span>'+esc(c.title)+'</span><em class="'+cl+'">'+t+'</em></h3>'+rowText(c,k.view)+'</article>'}).join('')+'</section>').join(''))+
  '<p class="sh-note">'+(we&&weAsk()?'英文是你给的资料里的原题，中文和颜色是我标的。':we?'从上往下：主体、作用、结果。例子里的机构和比例是练习用的虚构内容。':'题目来自预测题库，来源描述未核验录音。')+'题名前的播放键读这一题，最下面可以一题接一题读，“设置”里调语速、遍数、间隔和中英文。点题目看范文，也可以只学这一题。</p></main>'+(RD()?'<footer class="sh-play">'+playBar()+'</footer>':'');
}
/* ---------- today ---------- */
const LKEY='pte-lesson',lessons=()=>ls().get(LKEY,{});
// taught: its lesson was finished, or it was practised before lessons existed
function taught(){const o=new Set(Object.keys(lessons())),rows=records().cards;for(const c of deck)if(c.family!==true&&C.begun(rows[c.id]))o.add(c.topic);for(const c of flow)if(C.begun(rows[c.id]))o.add(c.topic);return o}
const chainOf=(t,m)=>'ABC'.split('').map(k=>t.body[m].abc[k].zh).join('→');
function chains(done){const all=new Set(),got=new Set();for(const c of own('WE'))if(c.dim==='stance'){const t=weOf(c.topic);for(const m of [0,1]){all.add(chainOf(t,m));if(done.has(c.topic))got.add(chainOf(t,m))}}return [got.size,all.size]}
function topics(o){return [...new Set(own(o.section,o.section==='WE'?'':o.tier).map(c=>c.topic))]}
const lessonsToday=sec=>{const k=C.dayOf(Date.now()),l=lessons();return Object.keys(l).filter(t=>t.startsWith(sec==='WE'?'we:':'sst:')&&C.dayOf(l[t])===k).length};
function nextLesson(x,done){const left=topics(x.opts).filter(t=>!done.has(t));if(!left.length)return '';if(x.les&&left.includes(x.les.id))return x.les.id;
 return inOrder(x,done,left)[(x.skip||0)%left.length]}
function inOrder(x,done,left){
 // SST: subjects take turns, so three lectures about bees do not follow each other. WE: topics whose cause chains are partly known come first.
 const g=t=>C.themeOf(t.slice(4)),n={};if(x.opts.section==='WE'){const got=new Set();for(const t of done)if(t.startsWith('we:'))for(const m of [0,1])got.add(chainOf(weOf(t),m));for(const t of left)n[t]=-[0,1].filter(m=>got.has(chainOf(weOf(t),m))).length}
 else{const c={};for(const t of done)if(t.startsWith('sst:'))c[g(t)]=(c[g(t)]||0)+1;for(const t of left)n[t]=c[g(t)]=(c[g(t)]||0)+1}
 return left.slice().sort((a,b)=>n[a]-n[b])}
const titleOf=id=>(deck.find(c=>c.topic===id)||{}).title||'';
const hookOf=(id,done)=>{if(id.startsWith('sst:'))return data[3].sst[id.slice(4)].q;const t=weOf(id),old=[0,1].filter(m=>own('WE').some(c=>c.dim==='stance'&&c.topic!==id&&done.has(c.topic)&&[0,1].some(n=>chainOf(weOf(c.topic),n)===chainOf(t,m)))).length;
 return old?'两条因果链里有 '+old+' 条你已经学过，这题很快。':'写这题，从哪两个方面说最顺？'};
const deal=(x,o)=>C.schedule(use(),records().cards,Object.assign({},x.opts,{taught:taught()},o),x,Date.now());
function today(x){
 const o=x.opts,we=o.section==='WE',done=taught(),all=topics(o),n=all.filter(t=>done.has(t)).length,rows=records().cards,now=Date.now(),s=C.stats(own(o.section,we?'':o.tier),rows,now),id=nextLesson(x,done),t=lessonsToday(o.section),k=cfg()[o.section],open=x.q&&!x.q.receipt&&!x.les,can=n&&deal({opts:Object.assign({},o,{topic:'',layer:0,wrong:false,early:false}),recent:[]}),[a,b]=we?chains(done):[0,0],by={};
 for(const c of own(o.section,we?'':o.tier))(by[c.topic]=by[c.topic]||[]).push(c);
 const G=GO.counts(flowOf(o),rows,now),w=v=>'<i style="width:'+pct(v,G.n)+'%"></i>',half=goOf(x).q&&!goOf(x).only&&goOf(x).day===C.dayOf(now);
 const card='<section class="sh-next"><p>不用先学，点开就刷<span>今天 '+G.today+' 题</span></p><h2>开刷 '+(we?'WE':'SST')+'</h2><p class="q">'+(we?'看题目，选立场，推出两条因果链。':'听一句，认出是哪题，接上三个要点。')+'越熟提示越少，卡住了会自己补回来。</p><div class="sh-bar3">'+w(G.ok)+w(G.say)+w(G.kn)+w(G.go)+'</div><p>认得 '+(G.kn+G.say+G.ok)+' · 说得出 '+(G.say+G.ok)+' / '+G.n+'<span>'+(G.due?'该复习 '+G.due:G.go?'在刷 '+G.go:'')+'</span></p><div>'+btn(half?'接着刷':'开刷','go','pri')+'</div></section>';
 const row=(h,p,b)=>'<div class="sh-row"><div><b>'+h+'</b><small>'+p+'</small></div>'+b+'</div>';
 return top(x,we)+'<main class="sh-today">'+card+(window.HOME&&HOME.hallMs?(t=>btn('<span>'+ICON.clock+' 今天研习阁 <b data-studyclock="h">'+HOME.fmtMin(HOME.hallMs())+'</b> · <b>'+t.h+' 题</b></span><span>和单词一起 <b data-studyclock>'+HOME.fmtMin(HOME.studyMs())+'</b> · <b>'+t.n+' 题</b> ›</span>','clock','sh-clk'))(TALLY.today()):'')+
  (we?(n=>row('认题：看英文原题','认出写哪篇、怎么答，一题点一下。认得 '+n.kn+' · 会答 '+n.ok+' / '+n.n+(n.due?' · 该复习 '+n.due:''),btn('认题','askgo')))(WEQ.counts(askCards(),rows,now)):'')+
  row('听学过的',n?'一句英文，紧跟这一句的中文。锁屏也能听':'刷过、学过的题会放进随身听',n?btn(playing()?ICON.pause+' 停':ICON.snd+' 听','listenmine'):'')+
  '<h3>想慢慢来</h3>'+(id?'<div class="sh-row"><div><b>'+esc(titleOf(id))+'</b>'+titleEn(id)+'<small>'+(x.les&&x.les.id===id?'接着上次':'一屏一句，约 2 分钟')+'</small></div>'+btn('换','skip','q nar')+btn(x.les&&x.les.id===id?'接着学':'带我学','lesson:'+id)+'</div>':'')+
  row('细练：听句子、拼句子、填空',open?'上次有一道没做完':!n?'刷过或学过一题就能练':s.due?'到期 '+s.due+' 道':can?'有刚学的可以练':'没有到点的，也可以提前练',!n?'':open?(o.all?'':btn('一口气练','allin'))+btn('继续','resume','pri'):(can?btn('练 '+o.limit+' 道','start'):'')+btn('一口气练','allin','pri'))+
  (s.weak&&!open?row('薄弱的',s.weak+' 道上次做错了',btn('重练','wrong','bad')):'')+
  '<h3>'+(we?'37 题':'题目')+'<small>学过 '+n+' / '+all.length+' · 已熟 '+pct(s.known,s.n)+'%'+(we?' · 因果链一共 '+b+' 条，学过 '+a+' 条':'')+'</small></h3>'+
  groupsOf(o).map(e=>'<p class="sh-g">'+esc(e[0])+'</p><div class="sh-map">'+e[1].map(c=>{const [cl]=topicState(c.topic,by[c.topic],rows,now);return btn(esc(c.title),'topic:'+c.topic,cl||(done.has(c.topic)?'st-s':''))}).join('')+'</div>').join('')+
  '<p class="sh-key"><i></i>没刷<i class="st-s"></i>在刷<i class="st-k"></i>认得<i class="st-h"></i>说得出<i class="st-g"></i>稳了</p></main>';
}
const playing=()=>!!(window.PTE&&PTE.P&&PTE.P.on&&PTE.P.scope==='MY');

/* 3.11.8: English on every page. Questions and records keep the Chinese text they always had; its English is looked up here,
   from the same material (points, key words, cause chains, essay topics), so a question dealt earlier shows it too. */
let EN=null;
function enOf(zh){if(!EN){EN={};const m=(z,e)=>{if(z&&e&&!EN[z])EN[z]=e};
  for(const c of data[1].cards){m(c.titleZh,c.cue);for(const f of c.facts)m(f.zh,f.en);for(const f of data[3].sst[c.sourceId].f)m(f.zh,f.en)}
  for(const t of data[2].topics){m(t.titleZh,(/\{([^}]*)\}/.exec(t.essay[0][1])||[])[1]);m(t.body[0].anchorZh+' ＋ '+t.body[1].anchorZh,t.body[0].anchorEn+' + '+t.body[1].anchorEn);for(const b of t.body)for(const k of 'ABC')m(b.abc[k].zh,b.abc[k].en)}}
 return EN[zh]||''}
// English first, its Chinese under it; zh=false leaves the Chinese out, e names the English when it is not in the material
const duo=(zh,withZh,e)=>{const x=e||enOf(zh);return x?'<span lang="en">'+esc(x)+'</span>'+(withZh===false?'':'<small>'+esc(zh)+'</small>'):esc(zh)};
const WEASK=['写这题，从哪两个方面说最顺？','Which two sides suit this topic best?'],ASK={'听关键词，是哪一题？':'Which lecture do these key words belong to?','听这一句，选意思':'Choose what the sentence means.','哪几条是这道题讲的？':'Which points are made in this lecture?'};
const askEn=t=>ASK[t]?'<small lang="en">'+esc(ASK[t])+'</small>':'';
const titleEn=id=>{const t=enOf(titleOf(id));return t?'<small lang="en">'+esc(t)+'</small>':''};

/* ---------- 带我学 ---------- */
const two=(right,others)=>{const o=C.shuffle([...new Set(others)].filter(v=>v&&v.toLowerCase()!==right.toLowerCase()));const n=right.split(' ').length;o.sort((a,b)=>Math.abs(a.split(' ').length-n)-Math.abs(b.split(' ').length-n));return C.shuffle([right,C.shuffle(o.slice(0,6))[0]])};
// the sentences of a topic: [key, English, Chinese, phrases to highlight, phrase asked, its Chinese]
function linesOf(id){
 if(id.startsWith('sst:')){const k=id.slice(4);return data[3].sst[k].f.map((f,i)=>['1sstf-'+k+'-'+'abcd'[i],f.en,f.zh,[f.k],f.k,f.z])}
 const t=weOf(id),ks=PTE.topicKeys?PTE.topicKeys(id):[],l=data[3].we[t.id].s;
 return [[ks[0],t.stanceEn,t.stanceZh,[],'',''],...[0,1].map(m=>{const r=t.essay[m?6:3],sl=(r[1].match(/\{[^}]*\}/g)||[]).map(v=>v.slice(1,-1)),i=r[2].findIndex(v=>v[0]==='B'+(m+1));return [ks[m+1],l[m].en,l[m].zh,sl,sl[i],t.body[m].abc.B.zh]})]}
function lesson(id,at){
 const st=[],ln=linesOf(id);
 if(id.startsWith('sst:')){const k=id.slice(4),l=data[3].sst[k],ps=ln.map(r=>r[1]),other=Object.keys(data[3].sst).filter(v=>v!==k).flatMap(v=>data[3].sst[v].f.map(f=>f.k)).filter(v=>!ln.some(r=>r[1].toLowerCase().includes(v.toLowerCase())));
  st.push({t:'hook',ask:l.q,right:l.ok,opts:C.shuffle([l.ok,l.no]),en:{[l.q]:l.e[0],[l.ok]:l.e[1],[l.no]:l.e[2]}});
  ln.forEach((r,i)=>st.push({t:'see',i},{t:'gap',i,right:r[4],opts:two(r[4],other)}));
  if(ps.length>2&&ps.length<7&&new Set(ps).size===ps.length)st.push({t:'order',parts:ps,pool:C.shuffle(ps)})}
 else{const t=weOf(id),pair=v=>v.body[0].anchorZh+' ＋ '+v.body[1].anchorZh,rest=data[2].topics.filter(v=>v.familyId!==t.familyId&&deck.some(c=>c.topic==='we:'+v.id)),mine=[0,1].map(m=>t.body[m].abc.B.zh);
  st.push({t:'hook',ask:WEASK[0],en:{[WEASK[0]]:WEASK[1]},right:pair(t),opts:C.shuffle([pair(t),C.shuffle([...new Set(rest.map(pair))].filter(v=>v!==pair(t)))[0]])});
  for(const m of [0,1]){const B=t.body[m].abc.B.zh;st.push({t:'mid',m,i:m+1,right:B,opts:C.shuffle([B,C.shuffle(rest.flatMap(v=>v.body.map(b=>b.abc.B.zh)).filter(v=>!mine.includes(v)))[0]])},{t:'gap',i:m+1,right:ln[m+1][4],opts:two(ln[m+1][4],rest.flatMap(v=>[3,6].map(n=>{const r=v.essay[n],i=r[2].findIndex(y=>y[0][0]==='B');return (r[1].match(/\{[^}]*\}/g)||[])[i].slice(1,-1)})).filter(v=>!ln.some(r=>r[1].toLowerCase().includes(v.toLowerCase()))))})}}
 if(!id.startsWith('sst:')&&WEQ.has(id)){const [r,o]=WEQ.choices('kind',flow.find(c=>c.topic===id),flow),e={[r[1]]:r[0],[o[0][1]]:o[0][0]};st.unshift({t:'ask',right:r[1],opts:C.shuffle([r[1],o[0][1]]),en:e})}
 st.push({t:'read'});
 L={id,ln,st,i:Math.min(at||0,st.length-1),pick:'',n:0,shake:-1};
}
const step=()=>L.st[L.i];
// reads a list of [recording kind, key, text, line to light], stopping as soon as anything else happens
let reading=0;const readBtns=()=>{if(!screen)return;const on=reading===vk;screen.querySelectorAll('[data-action=goread],[data-action^="para:"][data-action$="#all"]').forEach(b=>{if(!b.dataset.t)b.dataset.t=b.innerHTML;b.innerHTML=on?ICON.pause+' 停':b.dataset.t})};
// several sentences in a row: their button turns into 停 meanwhile
async function voice(list){const p=list.length>1,r=voice0(list),my=vk;if(p){reading=my;readBtns()}const ok=await r;if(reading===my){reading=0;readBtns()}return ok}
async function voice0(list){const my=++vk;for(const [kind,key,text,i] of list){if(my!==vk||!screen)return false;light(i);try{await(kind==='we'?WEP.play(key,()=>screen,()=>my===vk&&!!screen):kind==='tts'?PTE.speak(text):PTE.sayKey(kind,key,text))}catch(e){}if(my!==vk)return false;await new Promise(r=>setTimeout(r,320))}if(my!==vk||!screen)return false;light(-1);return true}
/* 3.17.0 自动朗读 can be switched off (the loudspeaker on every exercise, and 设置). tell() is for what starts by itself: silent then, and what
   waits for it goes on at once. Whatever is tapped for (voice, say) is always read */
const muted=()=>!!cfg().mu,tell=l=>{if(!muted())return voice(l);hush();return Promise.resolve(!!screen)},tellSay=h=>{if(!muted())say(h)},tellWord=t=>{if(!muted())PTE.speak(t)};
const muteBtn=()=>'<button class="yx-mu'+(muted()?' off':'')+'" data-action="mute" aria-label="自动朗读：'+(muted()?'关':'开')+'">'+(muted()?ICON.mute:ICON.snd)+'</button>';
const light=i=>screen&&screen.querySelectorAll('[data-ln]').forEach(e=>{const on=e.dataset.ln===String(i);e.classList.toggle('on',on);if(on)e.scrollIntoView(String(i)[0]==='s'?{block:'center',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'}:{block:'nearest'})});
const zhOn=()=>!!cfg().zhv; // 自动读中文, off unless switched on
const lsn=i=>L.id.startsWith('we:')&&i?3*i:0; // 3.16.0 WE: the essay's sentence this line is, 0: none
const sayLine=(i,order)=>{const r=L.ln[i];return (order||(zhOn()?['zsnd','snd']:['snd'])).map(k=>k==='snd'&&lsn(i)?['we',L.id+'#'+lsn(i),'',i+'e']:[k,r[0],k==='snd'?r[1]:r[2],k==='snd'?i+'e':i+'z'])};
// what each screen reads when it opens, and what an answered one reads
function speakStep(by){const V=by?voice:tell,s=step(),h=L.id.startsWith('sst:')?'1sstc-'+L.id.slice(4):L.ln[0][0];
 if(s.t==='ask'){if(!L.pick)V(WEQ.say(L.id))}
 else if(s.t==='hook'&&!L.pick){if(zhOn()&&L.id.startsWith('sst:'))V([['zsnd',h,titleOf(L.id)+'。'+s.ask,-1]])}
 else if(s.t==='hook')V(L.id.startsWith('sst:')?[['snd',h,sstOf(L.id).cue,-1]]:sayLine(0)).then(moveOn);
 else if(s.t==='mid'&&L.pick)V(sayLine(s.i)).then(moveOn);
 else if(s.t==='see')V(sayLine(s.i));
 else if(s.t==='gap'&&L.pick)V(sayLine(s.i,['snd'])).then(moveOn);
 else if(s.t==='read')V(L.ln.flatMap((r,i)=>sayLine(i,zhOn()?['snd','zsnd']:['snd'])))}
// a step answered right goes on by itself only when 答对后多久下一题 says so, once its sentence has been read out
function moveOn(ok){const nx=nextOf();if(!ok||nx===-1||page!=='lesson'||!L)return;const s=step(),i=L.i,id=L.id;if(s.t==='order'?L.n<s.parts.length:L.pick!==s.right)return;
 clearTimeout(timer);timer=setTimeout(()=>{if(page==='lesson'&&L&&L.id===id&&L.i===i)forward()},nx==='auto'?1000:nx)}
// a small ▶ before a line reads just that line
const ear=(i,k)=>'<button class="ear" data-action="say:'+i+k+'" aria-label="'+(k==='e'?'读这句英文':'读这句中文')+'">'+ICON.snd+'</button>';
const zhLine=(i,mark)=>{const r=L.ln[i];return '<p class="sh-zh" data-ln="'+i+'z">'+ear(i,'z')+bold(r[2],mark===false?[]:[r[5]])+'</p>'};
const enText=(i,h,o)=>lsn(i)?'<span class="we-s" data-sn="'+lsn(i)+'">'+WEP.sentence(L.id,lsn(i),o)+'</span>':h;
const enLine=(i,h)=>'<p class="sh-line" lang="en" data-ln="'+i+'e">'+ear(i,'e')+enText(i,h)+'</p>';
function choice(s){const d=L.pick;return '<div class="sh-opts">'+s.opts.map((t,i)=>opt(s.t==='gap'?'<span lang="en">'+esc(t)+'</span>':duo(t,true,s.en&&s.en[t]),i,d?(t===s.right?'yes':t===d?'not':'dim'):'')).join('')+'</div>'}
const pointOf=e=>{const r=L.ln.find(r=>r[1]===e);return '<span lang="en">'+esc(e)+'</span>'+(r?'<small>'+esc(r[2])+'</small>':'')};
function lessonPage(){
 const s=step(),d=L.pick,sst=L.id.startsWith('sst:'),r=s.i!=null?L.ln[s.i]:null,go=(label='继续')=>'<footer>'+btn(ICON.snd+' 再听','again')+btn(label,'fwd','pri')+'</footer>';let b='',f='';
 if(s.t==='ask'){b=qBlock(L.id,{zh:1})+'<h2 class="wq-q">'+GOASK.kind[0]+'<small lang="en">'+GOASK.kind[1]+'</small></h2>'+(d?'<p class="sh-hint">'+(d===s.right?'对。':'看橙色的字，要做的是绿框这个。')+'</p>':WEQ.LEGEND)+choice(s);f=d?go('往下看'):''}
 if(s.t==='hook'){b='<h2 class="ask">'+duo(s.ask,true,s.en&&s.en[s.ask])+'</h2>'+(d?'<p class="sh-hint">'+(d===s.right?'猜对了。':'其实是另一个，正好记住。')+(sst?'听到这几个词，就是这道题：'+en(sstOf(L.id).cue):'')+'</p>'+(sst?'':zhLine(0,false)+enLine(0,esc(L.ln[0][1]))):'<p class="sh-hint">先猜一个，猜错没关系，不算分。</p>')+choice(s);f=d?go('往下看'):''}
 if(s.t==='see'){b='<p class="sh-hint">第 '+(s.i+1)+' 点，共 '+L.ln.length+' 点。点英文单词看意思</p>'+zhLine(s.i)+enLine(s.i,bold(r[1],r[3]));f=go('懂了')}
 if(s.t==='mid'){const a=weOf(L.id).body[s.m].abc,old=lessonBefore(L.id,s.m);b=sideOf(s.m,d?'in':'')+(old?'<p class="sh-hint">这条链在「'+esc(old)+'」里学过，直接拿来用</p>':'')+'<div class="sh-chain"><span>'+duo(a.A.zh)+'</span><i>→</i><span class="'+(d?'got':'cur')+'">'+(d?duo(a.B.zh):'？')+'</span><i>→</i><span>'+duo(a.C.zh)+'</span></div>'+(d?zhLine(s.i,false)+enLine(s.i,bold(r[1],r[3])):'<h2>中间是哪一步？<small lang="en">What is the step in between?</small></h2>'+choice(s));f=d?go('懂了'):''}
 if(s.t==='gap'){const at=r[1].toLowerCase().indexOf(s.right.toLowerCase());b=(sst?'':sideOf(s.i-1,true))+'<h2>补上这个词组<small lang="en">Fill in the missing phrase.</small></h2>'+zhLine(s.i)+'<p class="sh-line" lang="en" data-ln="'+s.i+'e">'+(d?ear(s.i,'e'):'')+enText(s.i,esc(r[1].slice(0,at))+(d?'<mark>'+esc(r[1].slice(at,at+s.right.length))+'</mark>':'<mark class="gap cur">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</mark>')+esc(r[1].slice(at+s.right.length)),d?{done:[1]}:{gap:{1:'&nbsp;'}})+'</p>'+choice(s);f=d?go():''}
 if(s.t==='order'){const got=s.parts.slice(0,L.n);b='<h2>按讲座的顺序点<small lang="en">Tap the points in the order of the lecture.</small></h2><ol class="sh-got">'+got.map(t=>'<li>'+pointOf(t)+'</li>').join('')+'</ol>'+(L.n<s.parts.length?'<div class="sh-opts">'+s.pool.map((t,i)=>got.includes(t)?'':opt(pointOf(t),i,L.shake===i?'shake':'')).join('')+'</div>':'');f=L.n>=s.parts.length?'<footer>'+btn('继续','fwd','pri')+'</footer>':''}
 if(s.t==='read'){b='<p class="sh-hint">整题连起来听一遍。点喇叭读那一句，点单词看意思。</p><div class="sh-all">'+L.ln.map((r,i)=>'<div>'+(!sst&&i?sideOf(i-1,true):'')+'<p lang="en" data-ln="'+i+'e">'+ear(i,'e')+enText(i,bold(r[1],r[3]))+'</p><p data-ln="'+i+'z">'+ear(i,'z')+esc(r[2])+'</p></div>').join('')+'</div>';f='<footer>'+btn(ICON.snd+' 再听','again')+btn('趁热练 '+warm(L.id)+' 道','warm','pri')+'</footer>'}
 return '<header>'+btn('‹','menu','q')+'<div class="sh-prog"><i style="width:'+Math.round(L.i/(L.st.length-1)*100)+'%"></i></div>'+clock()+muteBtn()+(L.i?btn('上一步','back','q'):'')+'</header><main class="sh-ex sh-les'+(s.t==='read'?' sh-rd':'')+'"><p class="sh-what"><span><b>'+esc(titleOf(L.id))+'</b>'+titleEn(L.id)+'</span>'+btn('读中文 '+(zhOn()?'开':'关'),'zhv',zhOn()?'on':'')+nextBtn()+'</p>'+stripOf(s)+b+'</main>'+(f||'<footer class="ghost"></footer>');
}
const warm=id=>id.startsWith('sst:')?6:5;
// 3.15.0 pictures in a lesson: those of the points already met. In 排顺序 they appear as the points are put in place
function learnt(s){const n=!YX.has(L.id)?0:s.t==='read'?3:s.t==='order'?L.n:s.t==='see'||s.t==='gap'?s.i+1:0;return new Set([1,2,3].slice(0,n))}
const stripOf=s=>L.id.startsWith('sst:')&&YX.has(L.id)&&s.t!=='hook'?YX.strip(L.id,learnt(s),{fresh:s.t==='see'?s.i+1:s.t==='order'?L.n:0,ln:i=>i+'e'}):'';
const sideOf=(m,pic)=>{const b=weOf(L.id).body[m];return '<div class="yx-hd">'+(pic&&YX.has(L.id)?YX.img(L.id,m+1,pic==='in'?'in':''):'')+'<h4>'+esc(b.anchorZh)+'<span lang="en">'+esc(b.anchorEn)+'</span></h4></div>'};
function lessonBefore(id,m){const k=chainOf(weOf(id),m),d=taught();for(const c of own('WE'))if(c.dim==='stance'&&c.topic!==id&&d.has(c.topic)&&[0,1].some(n=>chainOf(weOf(c.topic),n)===k))return c.title;return ''}
function enter(){if(busy){setTimeout(enter,30);return}L.pick='';L.n=0;L.shake=-1;const s=step();
 // reaching the last screen is what counts as taught; until then the place is kept for next time
 write(x=>{if(s.t==='read'){x.les=null;const l=lessons();if(!l[L.id]){l[L.id]=Date.now();ls().set(LKEY,l)}}else x.les={id:L.id,i:L.i}});
 CilingStore.after(()=>{if(page==='lesson')speakStep()})}
function forward(){hush();if(L.i<L.st.length-1){L.i++;enter()}}
function choose(i){const s=step();if(s.t==='order'){if(s.pool[i]!==s.parts[L.n]){L.shake=i;CHEER.no();try{navigator.vibrate&&navigator.vibrate(30)}catch(e){}render();return}L.shake=-1;L.n++;if(L.n>=s.parts.length)CHEER.done();else CHEER.step(L.n);hush();render();const r=L.ln.find(r=>r[1]===s.pool[i]);if(r)tell([['snd',r[0],r[1],-1]]).then(moveOn);else moveOn(true);return}
 if(L.pick)return;hush();L.pick=s.opts[i];if(L.pick===s.right)CHEER.step(L.i);else CHEER.no();render();speakStep()}
function settings(x){const o=x.opts,k=cfg(),we=o.section==='WE',sel=(label,id,vals,cur)=>'<label>'+label+'<select data-select="'+id+'">'+vals.map(([v,t])=>'<option value="'+v+'"'+(String(v)===String(cur)?' selected':'')+'>'+t+'</option>').join('')+'</select></label>';
 return head('设置')+'<main class="pad">'+(we?'':sel('题库范围','tier',[['week','本期预测 55 题'],['hot','只看极限预测 48 题'],['all','全部 59 题（含本期没有的 4 题）']],o.tier))+
 sel((we?'WE':'SST')+' 每天建议学几课','cap',[1,2,3,4,5,6,8,10].map(n=>[n,n+' 课']),k[o.section])+sel('每轮做几道','limit',[[6,6],[10,10],[15,15],[20,20]],o.limit)+
 sel('答对后多久下一题','next',NEXT.map(n=>[n[0],n[0]===-1?'不跳，自己点':n[1]]),nextOf())+(nextOf()==='auto'?btn('自适应的时间设置','pace'):'')+
 sel('开刷时的帮助（中文、读音、选项数）','gohelp',[[0,'自动，按答得怎么样增减'],[-1,'整体多一点'],[1,'整体少一点']],k.gohelp||0)+sel('音效和动画','fx',[[1,'开'],[0,'关']],k.fx===0?0:1)+
 sel('自动朗读','mu',[[0,'读，做题时跟着读'],[1,'不读，点小喇叭才读']],k.mu?1:0)+
 (we?sel('WE 刷完一题，自动读范文的两段','wr',[[1,'读，点下一题就停'],[0,'只读最后答的那句']],k.wr===0?0:1):'')+
 sel('带我学时自动读中文','zhv',[[0,'不读，点喇叭才读'],[1,'先读中文，再读英文']],k.zhv?1:0)+
 sel('只练某一步','layer',[[0,'全部，按顺序来'],...(we?[[1,'认八大家族'],[2,'家族两段锚点'],[3,'话题和立场'],[4,'论点和因果'],[5,'例子'],[6,'整篇']]:[[1,'听词认题'],[2,'认要点'],[3,'听和拼要点句'],...(spellOn()?[[5,'拼关键词']]:[]),[4,'整篇摘要']])],o.layer)+
 sel('练学过的里面出拼关键词','kw',[[0,'不出'],[1,'出，每次两个词']],k.kw?1:0)+btn('提前练已学过的','early')+(we?btn('自由写一篇','essay')+btn('旧版 38 题（只查阅）','legacy'):'')+
 '<p class="sh-note">已熟：最后一档（没有词库和中文提示的帮助）在两个不同的日子都做对。练习只会问学过的题。想边走边听全部，随身听的播放范围选“'+(we?'WE 37 题':'SST 讲座要点')+'”。</p></main>'}
const head=(t,extra='')=>'<header>'+btn('‹ 返回','menu','q')+'<h1>'+esc(t)+'</h1>'+extra+'</header>';

/* ---------- one topic ---------- */
const bold=(s,ks)=>{let h=esc(s);for(const k of ks||[])h=h.replace(new RegExp('('+esc(k).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+')','i'),'<b>$1</b>');return h};
function passage(parts,weak){return '<div class="sh-text">'+parts.map(p=>'<p lang="en">'+p.segs.map(g=>typeof g==='string'?esc(g):'<mark class="'+(weak&&weak.has(g.n)&&!g.free?'mk':'')+'">'+esc(g.en)+'</mark>').join('')+'</p>').join('')+'</div>'}
const readBtn=(id,t)=>'<button class="sh-ra" data-action="readpts" data-label="'+t+'">'+ICON.snd+' '+t+'</button>'+btn(ICON.set+' 朗读设置：'+esc(rdSum()),'rdset','sh-rs');
function points(id){
 if(id.startsWith('sst:')){const s=sstOf(id),ks=(s.keywords||[]).map(k=>k.en);
  return '<p class="sh-cue">听到'+en(s.cue)+'就是这题</p>'+(YX.has(id)?YX.strip(id,new Set([1,2,3])):'')+readBtn(id,'三个要点连着听')+'<ol class="sh-pts">'+s.facts.map((f,i)=>'<li data-ln="'+i+'" data-pt="'+i+'" data-action="hearpt:'+i+'" role="button" tabindex="0"><span lang="en"><button class="ear" data-action="hearpt:'+i+'" aria-label="读这句">'+ICON.snd+'</button>'+bold(f.en,ks)+'</span>'+esc(f.zh)+'</li>').join('')+'</ol>'}
 const t=weOf(id),used=usedBy(),sh=[0,1].map(m=>used[id+m]).filter(p=>p&&p.items.length>1);
 return '<p class="sh-cue" data-ln="0" data-sn="1">'+esc(t.stanceZh)+'<span lang="en">'+WEP.stance(id)+'</span></p>'+readBtn(id,'立场和两条因果链连着听')+weTwoCols(id,{view:'both',used,ln:k=>k,big:true})+
  sh.map(p=>'<p class="sh-note we-use">“'+esc(p.zh)+'”还能用在：'+p.items.filter(i=>i.id!==id).map(i=>'<a data-action="topic:'+i.id+'" role="button" tabindex="0">'+esc(WEP.topic(i.id).titleZh)+'</a>').join('、')+'</p>').join('')}
function fullText(id){const c=deck.find(c=>c.topic===id&&(c.dim==='all'||c.dim==='full')),r=records().cards,weak=new Set(deck.filter(c=>c.topic===id&&c.parts).flatMap(c=>C.weakSlots(r[c.id])));
 if(id.startsWith('we:'))return '<h3 class="we-hd">范文'+btn(ICON.snd+' 整篇连着听','para:'+id+'#all','sm')+'</h3><p class="sh-note">灰字每篇都一样，<b>绿字</b>是这题的。点“论点”“展开”这些小字，只听那一句。</p>'+WEP.essay(id,{snd:ICON.snd,weak});
 return c&&c.parts?'<h3>范文'+btn(ICON.snd+' 听','hear:'+id,'sm')+'</h3>'+passage(c.parts,weak):''}
function topicPage(id){const cs=use().filter(c=>c.topic===id&&c.family!==true),rows=records().cards,list=groupsOf(session().opts).flatMap(e=>e[1].map(c=>c.topic)),i=list.indexOf(id),s=id.startsWith('sst:')?sstOf(id):null;
 return head(cs[0].title)+'<main class="pad"><p class="sh-ten">'+titleEn(id)+'</p>'+(s?'':askInfo(id))+'<div class="sh-steps">'+cs.map(c=>{const r=rows[c.id];return '<span class="'+(C.known(r)?'st-g':r&&r.weak?'st-w':C.begun(r)?'st-s':'')+'">'+DIM[c.dim]+'</span>'}).join('')+'</div>'+points(id)+fullText(id)+
 (s?'<p class="sh-note">'+BAND[deck.find(c=>c.topic===id).band]+(!s.answer?'。只有要点和关键词，没有整篇摘要。':s.answerBy?'。整篇摘要是 Claude 按这题的要点写的，没有对照原录音。':'。')+'</p>':'')+(s&&s.keywords&&s.keywords.length?'<h3>要拼对的词</h3><p class="sh-kw">'+s.keywords.map(k=>'<span>'+en(k.en)+esc(k.zh)+'</span>').join('')+'</p>':'')+(s&&s.similar.length?'<p class="sh-note">容易混：'+s.similar.map(v=>(data[1].cards.find(c=>c.sourceId===v)||{}).titleZh).join('、')+'</p>':'')+(s?'<p class="sh-note">'+esc(s.source)+' 未核验录音</p>':'')+
 (taught().has(id)?btn('细练这道题：听句子、拼句子、填空','learn:'+id):'')+'</main><footer>'+(i>0?btn('‹','topic:'+list[i-1],'sh-ar'):'')+btn(taught().has(id)?'再学一遍':'带我学','lesson:'+id)+btn('刷这道题','drill:'+id,'pri')+(i>=0&&i<list.length-1?btn('›','topic:'+list[i+1],'sh-ar'):'')+'</footer>'}

/* ---------- learning and practising ---------- */
function progress(x){const n=Math.max(0,x.n-1);return '<div class="sh-prog"><i style="width:'+Math.min(100,(x.opts.all?finished(x)/Math.max(1,total(x)):n/(x.max||x.opts.limit))*100)+'%"></i></div>'}


const mark=i=>screen&&screen.querySelectorAll('[data-pt]').forEach(e=>e.classList.toggle('on',Number(e.dataset.pt)===i));
function hearPoint(id,i){if(id.startsWith('sst:')){const f=sstOf(id).facts[i];return PTE.sayKey('snd','1sstf-'+id.slice(4)+'-'+f.id.toLowerCase(),f.en)}
 const l=linesOf(id)[i+1];return PTE.sayKey('snd',l[0],l[1])}

/* 3.11.7: pages turn with a finger, as in 闯关. Left: the next question (one not answered yet is put off, nothing recorded), the
   next lesson step, the next topic. Right: back. Questions answered in this round can be looked at again; `past` keeps them
   with their marks for as long as the round is open, and pi is the one on screen (-1: the current question). */
let past=[],pi=-1,live=null,slideIn=0;
const curQ=()=>pi>=0?past[pi].q:session().q;
function look(i){hush();if(pi<0&&i>=0)live=run;pi=i;run=i>=0?past[i].run:live;page='card';render()}
function forget(){past=[];pi=-1;live=null}
const nowAt=()=>{if(pi>=0)return pi;const q=session().q,i=q?past.findIndex(v=>v.q.op===q.op):-1;return i<0?past.length:i};
function ahead(){if(pi<0){const q=session().q;if(q&&!q.receipt)putOff();else next();return}
 const q=session().q,n=past[pi+1];if(n&&!(q&&n.q.op===q.op))look(pi+1);else if(q)look(-1);else{pi=-1;run=null;page='done';render()}}
function putOff(){let same=false;hush();write(x=>{const q=x.q,n=x.n,p=page,o=Object.assign({},x.opts);x.n--;advance(x);if(!x.q||x.q.id===q.id){x.q=q;x.n=n;x.opts=o;page=p;same=true}});
 setTimeout(()=>report(same?'只剩这一道了':'先跳过，这道之后还会出'),60)}
function turn(d){ // d: 1 next, -1 back. Returns what to do, or a line saying why nothing happens
 if(page==='go'){const end=gp.length-(gi<0&&D&&D.done?1:0);if(d>0)return gi>=0?()=>goBackTo(gi+1<end?gi+1:-1):D&&D.done?goNext:goOf(session()).only?'答完这一道再往下':goSkip;const i=(gi>=0?gi:end)-1;return i>=0?()=>goBackTo(i):'已经是第一道'}
 if(page==='ask')return d>0?()=>askNext(!(A&&A.q)):'看过的题在“全部题目”里';
 if(page==='card'||page==='done'){if(d>0)return page==='card'?ahead:'';const i=nowAt()-1;return i>=0?()=>look(i):page==='card'?'这一轮的第一道':''}
 if(page==='lesson'&&L){if(d>0)return L.i<L.st.length-1?forward:'这课学完了，点下面开始练';return L.i?()=>{hush();L.i--;enter()}:'已经是第一步'}
 if(page.startsWith('topic:')){const b=[...screen.querySelectorAll('.sh-ar')].find(b=>b.textContent===(d>0?'›':'‹'));return b?()=>b.click():d>0?'已经是最后一题':'已经是第一题'}
 return ''}
function swiped(dx,ok){const m=$('main');if(!m)return;const f=ok&&!busy?turn(dx<0?1:-1):'';if(typeof f!=='function'){PTE.springBack([m]);if(f)report(f);return}
 const d=dx<0?-1:1;m.classList.add('swipe-anim');m.style.transform='translateX('+d*100+'%)';m.style.opacity='0';const at=page;
 setTimeout(()=>{if(!screen||page!==at)return;slideIn=-d;f();setTimeout(()=>{slideIn=0;const n=screen&&$('main');if(n===m)PTE.springBack([m])},400)},170)}
const gaps=k=>k.blank||k.w.split('').map((_,i)=>i); // a question dealt before 3.11.6 has the whole word to spell
function begin(q){const e=q.ex,tested=q.parts?C.tested(q):[];
 run={op:q.op,wrong:0,miss:new Set(),used:[],at:0,done:false,shake:-1,right:null,start:true};
 run.size=e.t==='bank'||e.t==='tiles'?tested.length:e.t==='build'?e.want.length:e.t==='belong'?e.need:e.t==='spell'?e.items.reduce((a,k)=>a+gaps(k).length,0):1;
 if(e.t==='bank'||e.t==='tiles'){run.slots=tested.map(g=>({g,s:q.parts.findIndex(p=>p.segs.some(y=>y.n===g.n))}));run.fill={};run.part=[]}
 if(e.t==='spell'){run.k=0;run.part=[]}
 if(e.t==='say')run.open=q.intro}
function card(x){const q=x.q,e=q.ex;if(!run||run.op!==q.op){begin(q);if(q.receipt)run.done=true;if(e.hear&&e.t==='pick'&&!q.receipt)setTimeout(()=>{if(run&&run.op===q.op&&!run.done)tellSay(e.hear)},250);if(e.t==='spell'&&!q.receipt&&(q.lv||1)===1)setTimeout(()=>{if(run&&run.op===q.op&&!run.done)tell([['snd',e.items[run.k].en,e.items[run.k].en,-1]])},250)}
 const body={pick:pickEx,belong:belongEx,build:buildEx,bank:bankEx,tiles:bankEx,spell:spellEx,say:sayEx}[e.t](q,e);
 const fb=run.done?feedback(x,q):'';
 return '<header>'+btn('‹','menu','q')+progress(x)+clock()+muteBtn()+btn('看要点','peek','q')+'</header><main class="sh-ex'+(run.done?' done':'')+'"><p class="sh-what"><span>'+(e.t==='pick'&&q.dim==='recognise'?'':'<b>'+esc(q.title)+'</b> · ')+esc(DIM[q.dim]||'')+(x.opts.early?' · 提前练':'')+(x.opts.all?' · '+Math.min(total(x),finished(x)+(run.done?0:1))+' / '+total(x):'')+(run.done?titleEn(q.topic):'')+'</span>'+nextBtn()+'</p>'+(q.dim==='stance'&&WEQ.has(q.topic)?qBlock(q.topic,{zh:run.done?1:2}):'')+body+'</main>'+(fb||footOf(q,e));
}
const footOf=(q,e)=>e.t==='say'?'<footer>'+(run.open?btn(ICON.snd+' 听','listen')+(q.intro&&!run.tried?btn('遮住，自己说一遍','cover','pri'):btn('没说出来','g1','bad')+btn(run.miss.size?'漏了 '+run.miss.size+' 处':'都说出来了',run.miss.size?'g2':'g3','pri')):btn('看答案','flip','pri'))+'</footer>':
 '<footer class="thin">'+(e.hear&&e.t==='pick'?btn(ICON.snd+' 再听','listen'):e.hear?btn(ICON.snd+' 听提示','hearhint'):'')+(e.t==='bank'&&!seeZh(q,e)?btn('提示：看中文','runzh'):'')+btn('不会，看答案','giveup')+'</footer>';
function feedback(x,q){const r=q.receipt,ok=r&&r.grade===3;return '<footer class="fb '+(ok?'fb-ok':r&&r.grade===2?'fb-mid':'fb-no')+'"><p>'+(ok?'对了':r&&r.grade===2?'差一点':'再记一次')+(run.when?'<small>'+run.when+'</small>':'')+'</p>'+btn(!x.opts.all&&x.n>=(x.max||x.opts.limit)?'完成':'下一题','next','pri')+'</footer>'}
function opt(html,i,cls){return btn(html,'tap:'+i,'opt '+cls)}
// the first time a sentence or a set of key words comes up it can be read as well as heard; later it is heard first
function pickEx(q,e){const d=run.done,see=d||(q.lv||1)===1||muted();return '<h2>'+esc(e.ask)+askEn(e.ask)+'</h2>'+(e.hear?'<button class="sh-hear" data-action="listen" aria-label="再听一遍">'+ICON.play+'</button>':'')+'<p class="sh-reveal" lang="en">'+(e.hear&&see?esc(e.reveal):'&nbsp;')+'</p><div class="sh-opts">'+e.opts.map((t,i)=>opt(d&&e.hear?esc(t)+(enOf(t)?'<small lang="en">'+esc(enOf(t))+'</small>':''):esc(t),i,d?(t===e.right?'yes':run.used.includes(i)?'not':'dim'):'')).join('')+'</div>'}
// 3.11.9: the points are picked in the order of the lecture. A point that is right but not the next one shakes and counts as
// a slip; it can still be taken when its turn comes. Items carry their place; a question dealt earlier takes it from the deck.
const placeOf=(q,t)=>t[1]?t[2]!=null?t[2]:deck.filter(c=>c.topic===q.topic&&c.layer===3).findIndex(c=>c.zh===t[0]):-1;
function belongEx(q,e){const d=run.done,any=e.ord===0;return '<h2>'+(any?'选':'按顺序选')+'出这道题讲的 '+e.need+' 条<small>'+(any?'先不管顺序，选对了会标出它是第几条':e.ord===2?'从第 1 条开始':'点早了不扣，会告诉你')+'</small></h2><p class="sh-hint sh-slip">'+(run.early&&!d?'这条有讲，但还没轮到它':'&nbsp;')+'</p><div class="sh-opts">'+e.items.map((t,i)=>{const got=run.used.includes(i),k=placeOf(q,t);
 return opt((k>=0&&(got||d)?'<i class="sh-no">'+(k+1)+'</i>':'')+(e.ord===2&&!d&&!got&&!run.wrong&&enOf(t[0])?'<span lang="en">'+esc(enOf(t[0]))+'</span>':duo(t[0],true)),i,(got?(t[1]?'yes':'not'):d?(t[1]?'yes':'dim'):'')+(run.shake===i?' shake':''))}).join('')+'</div>'}
function buildEx(q,e){const d=run.done,got=d?e.want:e.want.slice(0,run.at);return '<h2>'+esc(e.ask)+'<small>按顺序点成一句英文</small></h2><p class="sh-line" lang="en">'+got.map(esc).join(' ')+(d?'.':' <u></u>')+'</p>'+(d?'':'<div class="sh-tiles">'+e.pool.map((t,i)=>run.used.includes(i)?'<button class="tile gone" disabled>'+esc(t)+'</button>':btn(esc(t),'tap:'+i,'tile'+(run.shake===i?' shake':''))).join('')+'</div>')}
// the Chinese of a gap-fill: there the first time and after a slip, otherwise on request
const seeZh=(q,e)=>(q.lv||1)===1||(q.weak||[]).length>0||run.wrong>0||!!run.zh;
function bankEx(q,e){const d=run.done,see=e.t==='tiles'||seeZh(q,e);if(d)return passage(q.parts,run.miss);
 const cur=run.slots[run.at],si=cur.s,p=q.parts[si],ns=[...new Set(run.slots.map(s=>s.s))];
 const line=p.segs.map(g=>typeof g==='string'?esc(g):g.free||run.fill[g.n]?'<mark class="'+(run.miss.has(g.n)?'mk':'')+'">'+esc(g.en)+'</mark>':'<mark class="gap'+(g.n===cur.g.n?' cur':'')+(q.weak.includes(g.n)?' red':'')+'">'+(g.n===cur.g.n&&run.part.length?esc(run.part.join(' '))+' ':'')+(g.zh&&(e.t==='tiles'||see)?'<i>'+esc(g.zh)+'</i>':'&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;')+'</mark>').join('');
 const pool=e.t==='tiles'?e.sets[cur.g.n].pool:e.banks[si];
 return (ns.length>1?'<div class="sh-dots">'+ns.map(n=>'<i class="'+(n<si?'on':n===si?'cur':'')+'"></i>').join('')+'</div>':'')+'<p class="sh-line" lang="en">'+line+'</p>'+(see&&(p.note||q.section==='SST')?'<p class="sh-hint">'+esc(p.note?p.note.replace(/。；/g,'；'):si?'结尾一句':'主题：'+q.title)+'</p>':'')+'<div class="sh-tiles">'+pool.map((t,i)=>run.used.includes(si+'/'+cur.g.n+'/'+i)||e.t==='bank'&&run.used.includes(si+'/'+i)?'<button class="tile gone" disabled>'+esc(t)+'</button>':btn(esc(t),'tap:'+i,'tile'+(run.shake===i?' shake':''))).join('')+'</div>'}
function spellEx(q,e){if(run.done)return '<div class="sh-spelt">'+e.items.map((k,i)=>'<p>'+en(k.en)+esc(k.zh)+'</p>').join('')+'</div>';
 const k=e.items[run.k],gp=gaps(k),i=run.part.length;return '<h2>'+esc(k.zh)+'<small>第 '+(run.k+1)+' / '+e.items.length+' 个'+((q.lv||1)===1?'，边听边填':'，想不起来就点播放键听')+'</small></h2><button class="sh-hear" data-action="hearspell" aria-label="再听一遍">'+ICON.play+'</button><p class="sh-spell" lang="en">'+k.en.split(/\s+/).map(w=>w===k.w?'<span>'+k.w.split('').map((c,j)=>{const g=gp.indexOf(j);return g<0?'<b>'+esc(c)+'</b>':'<u class="'+(g===i?'cur':'')+'">'+(g<i?esc(c):'&nbsp;')+'</u>'}).join('')+'</span>':'<span>'+esc(w)+'</span>').join(' ')+'</p><div class="sh-tiles letters">'+k.pool.map((c,j)=>run.part.includes(j)?'<button class="tile gone" disabled>'+esc(c)+'</button>':btn(esc(c),'tap:'+j,'tile'+(run.shake===j?' shake':''))).join('')+'</div>'}
function sayEx(q){const we=q.section==='WE';
 if(run.open)return '<p class="sh-hint">'+(q.intro&&!run.tried?'先读一遍，再遮住说。':'点一下没说出来的地方。')+'</p><div class="sh-text">'+q.parts.map(p=>'<p lang="en">'+p.segs.map(g=>typeof g==='string'?esc(g):g.free?'<mark class="fr">'+esc(g.en)+'</mark>':'<mark role="button" tabindex="0" data-action="blank:'+g.n+'" class="'+(run.miss.has(g.n)?'mk':'')+'">'+esc(g.en)+'</mark>').join('')+'</p>').join('')+'</div>';
 return '<h2>'+(we?'说出整篇作文':'说出整篇摘要')+'<small>'+(we?'模板已经会了，重点是每个空填什么。':'50–70 词，意思对就行。')+'</small></h2>'+'<ol class="sh-an">'+(we?q.anchors:sstOf(q.topic).facts.map(f=>f.zh)).map(a=>'<li>'+esc(a)+'</li>').join('')+'</ol>'+'<details'+(q.draft?' open':'')+'><summary>想打字检查</summary><textarea id="shDraft" data-draft placeholder="写完点“看答案”，会自动标出漏掉的关键内容">'+esc(q.draft||'')+'</textarea><small data-count>'+C.words(q.draft||'')+' 词</small></details>'}
function donePage(x){const r=x.round||{n:0,ok:0,miss:[]};return head(x.opts.all?'学过的都练完了':'这一轮练完了')+'<main class="pad end"><p class="big">'+r.ok+' / '+r.n+'</p><p>一次做对的题</p>'+(r.miss.length?'<h3>还要再见几次</h3><ul>'+[...new Set(r.miss)].map(id=>{const c=deck.find(c=>c.id===id);return c?'<li data-action="topic:'+esc(c.topic)+'" role="button" tabindex="0">'+esc(c.title)+'<small>'+DIM[c.dim]+'</small></li>':''}).join('')+'</ul>':'')+'</main><footer>'+btn('回首页','menu')+(x.opts.all?'':btn('一口气练完','allin'))+(nextLesson(x,taught())?btn('再学一课','lesson:'+nextLesson(x,taught()),'pri'):btn('再来一轮','start','pri'))+'</footer>'}
function essayPage(){const v=session().essayDraft||'';return head('自由作文')+'<main class="pad"><textarea id="shEssay" data-essay>'+esc(v)+'</textarea><small data-count>'+C.words(v)+' 词（200–300）</small><p class="sh-note">只统计词数，不评分。</p></main>'}

/* ---------- 3.17.0 认题 ----------
   The questions alone, as fast as they can be read: one tap each (study-ask.js). Nothing is coloured and nothing is read out before the
   answer; after it the colours, the Chinese and, if the next question does not come by itself, the question read aloud */
let A=null; // {q, pick, ok, zh}: the question on screen once it was touched
const askCards=()=>flow.filter(c=>c.section==='WE'&&WEQ.has(c.topic)),askOf=x=>{const g=x.go=x.go||{};return g.ASK=g.ASK||{n:0,back:[],last:[]}};
function askDeal(x){const s=askOf(x),day=C.dayOf(Date.now()),rows=records().cards,cs=askCards();if(s.day!==day){s.day=day;s.n=0;s.back=[];s.last=[];s.ok=0}s.q=WEQ.deal(WEQ.next(cs,rows,s,Date.now()),rows,cs);A=null;page='ask'}
function askNext(skip){hush();write(x=>{const s=askOf(x);if(skip&&s.q){s.n++;s.last=[s.q.topic];s.back=[...s.back.filter(b=>b.id!==s.q.topic),{id:s.q.topic,at:s.n+4}]}askDeal(x)})}
function askTap(i){const s=askOf(session()),q=s.q;if(!q||busy||A&&A.q)return;const ok=i>=0&&q.opts[i][0]===q.right[0],g=ok?A&&A.zh?2:3:1,c=flow.find(c=>c.topic===q.topic);hush();if(ok)CHEER.done();else{CHEER.no();try{navigator.vibrate&&navigator.vibrate(30)}catch(e){}}
 A={q,pick:i,ok};write(x=>{const s=askOf(x),st=records(),e=C.submit(st,q,g,Date.now(),false,PLAN.grade),r=st.cards[q.id];ls().set(C.key,st);WEQ.after(s,c,q.lv,g);if(ok)s.ok=(s.ok||0)+1;A.when=s.back.some(b=>b.id===q.topic)?'过几题再来一次':e.formal&&r.fs?wait(r.fs.due-Date.now())+'再见':'';s.q=null});
 CilingStore.after(()=>{const nx=nextOf();if(ok&&nx!==-1){clearTimeout(timer);timer=setTimeout(()=>{if(page==='ask'&&A&&A.q===q)askNext()},nx==='auto'?1400:nx)}else if(nx===-1)tell(WEQ.say(q.topic))})}
function askPage(){const s=askOf(session()),q=A&&A.q||s.q;if(!q){page='home';return board(session())}const c=flow.find(c=>c.topic===q.topic),d=!!(A&&A.q),zh=d||!!(A&&A.zh),n=WEQ.counts(askCards(),records().cards,Date.now()),ask=GOASK[q.lv===1?'topic':'answer'],al=d&&!A.ok&&A.pick>=0?unlike(q.topic,q.opts[A.pick][2]):'',Z=WEQ.q(q.topic),K=WEQ.kind(q.topic);
 const own=al?WEQ.alike(q.topic).find(a=>a.id===q.opts[A.pick][2]).mine:'';
 return '<header class="yx-h"><button class="yx-b" data-action="menu" aria-label="返回">'+ICON.back+'</button><p class="yx-t"><b>认题</b><span>今天 '+(s.n||0)+' 题</span></p>'+btn('全部题目','asklist','yx-l')+'<i aria-hidden="true">·</i>'+btn(autoName(),'nx','yx-l'+(nextOf()===-1?'':' on'))+'</header>'+
  '<div class="yx-r sh-what"><b>认得 '+n.kn+' · 会答 '+n.ok+' / '+n.n+'</b><div class="wq-pr"><i style="width:'+pct(n.ok,n.n)+'%"></i><i style="width:'+pct(n.kn-n.ok,n.n)+'%"></i></div>'+muteBtn()+'</div><main class="sh-ex sh-go'+(d?' done':'')+'" data-op="'+esc(q.op)+'" data-ask>'+qBlock(q.topic,{title:d?'<b>'+esc(c.title)+'</b>':'',zh:zh?1:0,mark:d,cls:'big'})+
  '<h2 class="sh-gq">'+ask[0]+'<small lang="en">'+ask[1]+'</small></h2><div class="sh-opts">'+q.opts.map((o,i)=>{const r=o[0]===q.right[0],me=d&&i===A.pick;if(d&&!r&&!me)return '';return btn('<i class="yx-lt" data-l="'+'ABC'[i]+'">'+(d?r?ICON.ok:ICON.no:'')+'</i><span class="yx-tx">'+(q.lv===1?esc(o[1])+(d?'<small lang="en">'+esc(o[0])+'</small>':''):'<span lang="en">'+esc(o[0])+'</span>'+(zh?'<small>'+esc(o[1])+'</small>':''))+(me&&!r&&q.lv>1?'<small>'+(o[2]?'这是「'+esc(titleOf(o[2]))+'」的':'范文没站这边')+'</small>':'')+'</span>','asktap:'+i,'opt '+(d?(r?'yes':'not'):''))}).join('')+'</div>'+
  (d?'<dl class="wq-i">'+(al?'<dt>怎么分</dt><dd>这题'+esc(own)+'；'+esc(al)+'</dd>':'')+'<dt>要你做</dt><dd>'+esc(K.zh)+'</dd>'+(q.lv===1?'<dt>范文答</dt><dd>'+(Z.side?'<b>'+Z.side+'</b>　':'')+esc(weOf(q.topic).stanceZh)+'</dd>':'')+'</dl>':'')+'</main>'+
  (d?'<footer class="yx-f fb '+(A.ok?'fb-ok':'fb-no')+'"><p class="yx-fb">'+(A.ok?'<i class="sh-ok">'+ICON.ok+'</i>':'')+'<b>'+(A.ok?q.lv===1?'认出来了':'答得上来':'记一下再走')+'</b>'+(A.when?'<small>'+A.when+'</small>':'')+'</p><div>'+btn('看范文','topic:'+q.topic)+btn('下一题'+ICON.next,'asknext','pri')+'</div></footer>':
   '<footer class="yx-f wq-f"><div>'+(zh?'':btn('看中文','askzh'))+btn('不知道，看答案','asktap:-1')+'</div></footer>')}

/* ---------- 3.12.0 开刷 ----------
   One question is a whole topic (study-go.js). It opens from the first page without a lesson, never asks for spelling and does
   not end: what was missed comes back a few questions later, then the review dates take over. Where a question stands is kept
   in the session (x.go.SST, x.go.WE), so leaving loses nothing. */
let D=null,gp=[],gi=-1; // D: the taps in the question on screen; gp: answered in this sitting, gi: the one looked back at
const goOf=x=>{const g=x.go=x.go||{},k=x.opts.section;return g[k]=g[k]||{n:0,back:[],last:[]}};
const flowOf=o=>flow.filter(c=>c.section===o.section&&C.inRange(c,o.section==='WE'?'':o.tier)),flowCard=id=>flow.find(c=>c.id===id);
function dealGo(x){const s=goOf(x),rows=records().cards,day=C.dayOf(Date.now());if(s.day!==day){s.day=day;s.n=0;s.back=[];s.last=[]}
 const all=flowOf(x.opts),done=taught(),left=all.filter(c=>!C.begun(rows[c.id])).map(c=>c.topic),old=left.filter(t=>done.has(t));
 const c=s.only?flow.find(c=>c.topic===s.only):GO.next(all,rows,s,Date.now(),[...old,...inOrder(x,done,left.filter(t=>!done.has(t)))].map(t=>t+'/go'));
 const fs=(rows[c.id]||{}).fs,now=Date.now(),faded=!!(fs&&fs.st==='review'&&PLAN.recall(fs,now)<.75);s.q=GO.issue(c,rows,flow,{known:done.has(c.topic),now,faded,shift:Number(cfg().gohelp)||0});s.q.asked=GO.asked(c,s.q);qz='';s.at=0;s.miss=[];s.help=[];s.slow=false;page='go';D=null;gi=-1}
const goLive=()=>{const s=goOf(session());return s.q?{c:flowCard(s.q.id),q:s.q,at:s.at||0,miss:s.miss||[],help:s.help||[],tp:s.tp||[]}:null};
const goNow=()=>gi>=0?gp[gi]:D&&D.done?gp[gp.length-1]:goLive();
function goTurn(){hush();write(x=>dealGo(x));CilingStore.after(()=>speakGo())}
// what is read out: the question itself, and in round 1 the right sentence, so that it is picked by ear. Wrong choices never are
// (3.12.2: hearing them mixed them up with the right ones). From round 3 on the question is no longer read, only what was answered.
let stepT=0; // when the step on screen could first be thought about: shown, or its reading over
function goScript(v){const s=v.q.steps[v.at],c=v.c,lv=v.q.lv;if(lv>=5)return c.section==='SST'?[['snd','1sstc-'+c.topic.slice(4),c.titleEn,-1]]:[];
 if(!s)return [];const o=[];if(s.t==='ask')return s.e<3?WEQ.say(c.topic):[];if(s.hear)return [[...s.hear,-1]];if(c.section==='WE'&&!v.at&&lv<3)o.push(['we',c.topic+'#0=0','',-1]);
 if(s.e===1){const a=lineAudio(c,s.k);if(a)o.push([...a,-1])}else if(s.t==='chain'&&s.e===2)o.push(['we',c.topic+'#'+WEP.SN[s.k]+'<1','',-1]);return o} // WE, round 2: the sentence up to the blank
function speakGo(before,by){if(page!=='go'||gi>=0)return;const v=goLive(),l=muted()&&!by?[]:[...(before||[]),...(v?goScript(v):[]).filter(x=>!(x[0]==='we'&&x[1].includes('<')&&$('.f8')))],s=v&&v.q.steps[v.at],op=v&&v.q.op,at=v&&v.at;stepT=Date.now();
 // stuck for much longer than usual: help comes by itself, one piece, never the answer
 const arm=()=>{stepT=Date.now();if(!s||s.e===1||s.t==='title'&&s.opts.length<3)return;clearTimeout(hintT);hintT=setTimeout(()=>{const w=goLive();if(page!=='go'||gi>=0||document.hidden||!w||w.q.op!==op||w.at!==at||D&&(D.wrong!=null||D.zh||D.cut!=null))return;if(helpNext(s)!=='say')goHelp(true)},GO.stuckAfter(s,v.tp))};
 if(l.length)voice(l).then(ok=>{if(ok)arm()});else arm()}
// the next piece of help for a step: the Chinese, then one wrong choice less, then the answer
const helpNext=s=>(s.e>3||s.t==='ask'&&s.e>1)&&!(D&&D.zh)?'zh':s.opts.length>2&&!(D&&D.cut!=null)?'cut':'say';
function goHelp(auto){const v=goLive();if(!v||gi>=0||D&&(D.done||D.wrong!=null))return;const s=v.q.steps[v.at],h=helpNext(s);D=Object.assign(D||{},{auto:!!auto});
 if(h==='say'){D.shown=true;D.wrong=-1;goMiss(v,s);return}
 if(h==='zh')D.zh=true;else{const w=s.opts.map((o,i)=>i).filter(i=>s.opts[i][0]!==s.right[0]);D.cut=w[Math.floor(Math.random()*w.length)]}
 write(x=>{const g=goOf(x);g.help=g.help||[];if(!s.again&&!g.help.includes(s.k))g.help.push(s.k)})}
// 3.16.0 WE: always the essay's own sentence, the one on the page, read from the recordings (never the device's voice)
const lineAudio=(c,k)=>{if(c.section==='WE')return WEP.SN[k]?['we',c.topic+'#'+WEP.SN[k],'']:null;const l=c.lines.find(l=>l.k===k);return l?['snd',l.hear,l.en]:null};
// everything that stands on the page for line j once it is open (rounds 5 and 6): in WE a paragraph's first line has two sentences
const lineAll=(c,j)=>c.section==='WE'?WEP.LINE[c.lines[j].k].map(n=>['we',c.topic+'#'+n,'',j]):[[...lineAudio(c,c.lines[j].k),j]];
const sens=(id,ns)=>ns.map(n=>['we',id+'#'+n,'','s'+n]);
function goTap(i){
 const v=goLive();if(!v||busy||gi>=0||D&&D.done)return;const s=v.q.steps[v.at],ok=s.opts[i][0]===s.right[0];D=D||{};
 if(!ok){if(D.wrong!=null)return;D.wrong=i;goMiss(v,s);return}
 // the tap is taken: the sentence joins the ones above, and is read out while the next choice is already there
 const T=(Date.now()-stepT)/GO.budget(s),own=!s.again&&!v.miss.includes(s.k)&&!v.help.includes(s.k);
 const a=s.e===1&&!s.hear?null:lineAudio(v.c,kOf(s));hush();D={fresh:kOf(s),said:!!a};const end=v.at+1>=v.q.steps.length;
 if(end)goSettle(GO.gradeOf(v.q,v.miss.length,v.help.length),T>1);else{if(own)CHEER.step(v.at);write(x=>{const g=goOf(x);g.at=v.at+1;if(own&&s.e>1){g.tp=[...(g.tp||[]),Math.min(6,Math.round(T*100)/100)].slice(-24);if(T>1)g.slow=true}})}
 // round 3 of SST: with the last choice made the last point falls into place, and is read as well
 const l=v.c.lines,last=end&&s.t==='next'?lineAudio(v.c,l[l.length-1].k):null,op=v.q.op,tk=vk; // tk: a tap in the meantime has its own sentence to read
 CilingStore.after(()=>setTimeout(()=>{if(vk!==tk||page!=='go'||gi>=0||(end?!(D&&D.done&&gp[gp.length-1].q.op===op):(goLive()||{q:{}}).q.op!==op))return;if(end)tell((v.c.section==='WE'&&weFull()&&weRead()?[lineAudio(v.c,'1')]:[a,last]).filter(Boolean).map(x=>[...x,-1]).flatMap(x=>{if(x[0]!=='we')return [x];const k=s.k,j=l.findIndex(y=>y.k===k);return weFull()?sens(v.c.topic,weRead()?[2,3,4,5,6,7]:[WEP.SN[k]]):j<0?[]:[[...x.slice(0,3),j]]})).then(goOn);else speakGo(a?[[...a,-1]]:[])},end?380:130))}
// 3.17.0 the line a step puts on the page: what the essay answers is its stance. And what is read when a step was missed
const kOf=s=>s.t==='ask'&&s.m==='stance'?'S':s.k;
function rightSound(v,s){if(s.t==='ask'&&s.m!=='stance'){const r=s.m==='kind'?'q':'t',ns=WEQ.all(v.c.topic).filter(n=>WEQ.q(v.c.topic).s[n][0]===r);return WEQ.say(v.c.topic,ns.length?ns:null)}if(s.t==='ask'){const l=linesOf(v.c.topic)[0];return [['snd',l[0],l[1],-1]]}/* the choice as it stands there, not its sentence */const a=lineAudio(v.c,kOf(s));return a?[[...a,-1]]:[]}
// missed: the right sentence is read and shown, and comes once more at the end of this question, with more help
function goMiss(v,s){hush();CHEER.no();try{navigator.vibrate&&navigator.vibrate(30)}catch(e){}write(x=>{const g=goOf(x),now=g.q.steps[g.at];if(now)now.bad=true;if(!g.miss.includes(s.k))g.miss.push(s.k);if(!s.again&&s.t!=='title'&&s.t!=='ask'&&g.q.steps.filter(y=>y.again).length<2)g.q.steps.push(GO.again(v.c,s,flow))});const l=rightSound(v,s);if(l.length)CilingStore.after(()=>tell(l))}
function goOn(ok){const nx=nextOf(),v=gp[gp.length-1];if(!ok||nx===-1||!v||v.grade!==3||page!=='go'||gi>=0||!D||!D.done)return;clearTimeout(timer);timer=setTimeout(()=>{if(page==='go'&&gi<0&&D&&D.done)goNext()},nx==='auto'?1000:nx)}
const ROUND={SST:['','听着选','看着选','排顺序','只看英文','看中文说','脱稿说'],WE:['','听着选','看着选','加上例子','只看英文','看中文说','脱稿说']},WON={SST:['','认识了','更熟了','顺序对上了','不看中文也认得','中文换成英文了','脱稿说出来了'],WE:['','认识了','更熟了','例子也接上了','不看中文也认得','中文换成英文了','脱稿说出来了']};
const pips=(n,fresh)=>'<i class="sh-pips" aria-hidden="true">'+[1,2,3,4,5,6].map(k=>'<u class="'+(k<=n?'on':'')+(fresh&&k===n?' new':'')+'"></u>').join('')+'</i>';
function goSettle(g,slow){const v=goLive();if(!v||D&&D.done)return;D={done:true};if(v.q.peeked&&g===3)g=2;const was=GO.state(records().cards[v.q.id]);let now='',today=0,row=0;
 write(x=>{const s=goOf(x),q=s.q,st=records();if(!q)return;q.miss=s.miss.slice();q.help=(s.help||[]).filter(k=>!q.miss.includes(k));q.fast=g===3&&q.lv>1&&q.lv<5&&!s.slow&&!slow;const t=Date.now(),e=C.submit(st,q,g,t,false,PLAN.grade);ls().set(C.key,st);GO.after(s,q,g);row=s.row=g===3?(s.row||0)+1:g===2?s.row||0:0;
  const b=s.back.find(b=>b.id===q.id),r=st.cards[q.id],up=GO.level(r,1,t),skip=q.fast&&up>q.lv+1;now=GO.state(r);today=GO.counts(flowOf(x.opts),st.cards,t).today;gp.push({c:v.c,q,miss:q.miss,grade:g,skip,when:s.only?'':b?'过几题再来一次':e.formal&&r.fs?wait(r.fs.due-t)+'再见':'',done:true,fresh:true});if(gp.length>40)gp.shift();
  if(s.only&&(g===3&&up<=q.lv||s.n>=7))s.end=true;s.q=null});
 // a short word of what was reached; most questions only get the chime
 CilingStore.after(()=>{const rk=['','go','kn','say','ok'],rose=rk.indexOf(now)>rk.indexOf(was)&&now!=='go',big=today&&today%10===0;
  if(rose||big)CHEER.up();else if(g>=2)CHEER.done();else CHEER.no();
  if(big)CHEER.pop('今天刷完 '+today+' 题了',true);else if(rose)CHEER.pop({kn:'认得了',say:'能说出来了',ok:'这题稳了'}[now]+' +1',now!=='kn');else if(g===3&&v.q.lv>=5)CHEER.pop(WON[v.c.section][v.q.lv]);else if(g===3&&(row===3||row%5===0))CHEER.pop('连对 '+row+' 题')})}
function goNext(){hush();const s=goOf(session());if(s.only&&s.end){const t=s.only;write(x=>{const g=goOf(x);delete g.only;delete g.end;g.n=0});D=null;gp=[];gi=-1;page='topic:'+t;CilingStore.after(()=>report('这道题今天刷到位了，到时间会再来，接着往上升。'));return}
 goTurn()}
function goSkip(){const v=goLive();if(!v)return;write(x=>{const s=goOf(x);if(s.only)return;s.n++;s.last=[...s.last,v.q.id].slice(-3);s.back=[...s.back.filter(b=>b.id!==v.q.id),{id:v.q.id,at:s.n+4}];dealGo(x)});CilingStore.after(()=>speakGo())}
/* 3.15.0 the page after GPT's D 方案 (docs/gpt-yanxige-ui/out/D/README.md): what is asked stands right above its choices and whatever room is
   left comes after them; sentences are plain text with a thin line between, and the small pictures (study-pics.js) light up point
   by point. When the screen is short the page gives way step by step, see fit(). */
let dayOpen=false,slim=''; // the numbers of the day opened by hand on a short screen; the question that already needed the room
const goHead=c=>'<h2 class="sh-gt"><span lang="en">'+esc(c.titleEn)+'</span><small>'+esc(c.title)+'</small></h2>';
/* 3.17.0 WE: the question as it is asked in the exam (study-ask.js). qz: the topic whose Chinese was opened by hand.
   While a topic is answered it stands above everything as long as it bears on the answer (stance, the two sides) and there is room;
   otherwise the short title is there, and 题目 opens it */
let qz='';
const qBlock=(id,o)=>WEQ.block(id,Object.assign({snd:ICON.snd,title:'<b>题目</b>'},o,{zh:o.zh===2&&qz===id?1:o.zh}));
const qHead=(c,z)=>'<div class="yx-tt">'+goHead(c)+btn('题目'+ICON.down,'goq','yx-q')+'</div>'+qBlock(c.topic,{title:'<b>'+esc(c.title)+'</b>',zh:z||2,cls:'can'});
// on the topic's own page: the question, what it wants, what the essay answers, and the ones it is mistaken for
function askInfo(id){if(!WEQ.has(id))return '';const q=WEQ.q(id),k=WEQ.kind(id),t=weOf(id),al=WEQ.alike(id);
 return qBlock(id,{zh:1,line:true})+'<dl class="wq-i"><dt>要你做</dt><dd>'+esc(k.zh)+'</dd><dt>范文答</dt><dd>'+(q.side?'<b>'+q.side+'</b>　':'')+esc(t.stanceZh)+'</dd></dl>'+(q.also?'<h3>换个说法也考过</h3>'+qBlock('we:'+q.also.id,{zh:1,line:true}):'')+
  (al.length?'<h3>容易看混</h3><ul class="wq-al">'+al.map(a=>'<li data-action="topic:'+a.id+'" role="button" tabindex="0"><b>'+esc(titleOf(a.id))+'</b><small>'+esc(a.theirs)+'</small><span>这题：'+esc(a.mine)+'</span></li>').join('')+'</ul>':'')}
const strongIn=(t,k)=>{const i=k?t.toLowerCase().indexOf(k.toLowerCase()):-1;return i<0?esc(t):esc(t.slice(0,i))+'<strong>'+esc(t.slice(i,i+k.length))+'</strong>'+esc(t.slice(i+k.length))};
const arrows=t=>esc(t).replace(/ → (\S+)/g,' <span class="yx-nb">→ $1</span>'); // an arrow never ends a line
const spk=(a,t)=>'<button class="ear spk" data-action="'+a+'" aria-label="'+(t||'读这句')+'">'+ICON.snd+'</button>';
/* a WE line in short form (its parts light up while its sentence is read), or ns: the sentences themselves */
const weText=(id,k,ns)=>{const ex=k[0]==='E'?'<i class="exi">例</i>':'';if(ns)return ns.map((n,i)=>i?WEP.full(id,n):'<span class="we-s" lang="en" data-sn="'+n+'">'+ex+WEP.sentence(id,n)+'</span>').join('');
 return '<span lang="en" data-sn="'+WEP.SN[k]+'">'+ex+(k==='S'?WEP.stance(id):k[0]==='E'?WEP.example(id,k[1]-1):WEP.chain(id,k-1))+'</span>'};
/* one line of the topic. o: {long: key of the line that stands there as a whole sentence, pics: numbers that may be seen, zh, fresh: key of the line just placed, rec: rounds 5 and 6, with the 漏了 button,
   fold: with a short form for when room is short} */
function goLine(v,i,o){
 const c=v.c,l=c.lines[i],sst=c.section==='SST',mis=v.miss.includes(l.k),key=sst?linesOf(c.topic)[i]:null,n=Number(l.k),
  tag=o.rec?btn('漏了','gomiss:'+l.k,'yx-m'+(mis?' on':'')):mis?'<em>漏了</em>':'',ear=spk('gosay:'+i),
  hd=sst?'<div class="yx-hd"><b class="yx-no">'+YX.pad(i+1)+'</b>'+tag+ear+'</div>':
   l.side?'<div class="yx-hd">'+(o.pics.has(n)?YX.img(c.topic,n,o.fresh===l.k||o.fresh==='E'+l.k?'in':''):'')+'<h4>'+(o.zh?esc(l.sideZh):'')+'<span lang="en">'+esc(l.side)+'</span></h4>'+tag+ear+'</div>':
   '<div class="yx-hd fl">'+tag+ear+'</div>',
  short=sst?'<b>'+YX.pad(i+1)+'</b><span>'+esc(key[4])+(o.zh?'　'+esc(key[5]):'')+'</span>':'<b>'+l.label+'</b>'+(l.side&&o.pics.has(n)?YX.img(c.topic,n):'')+'<span>'+(l.side?(o.zh?esc(l.sideZh)+'　':'')+esc(l.side):esc(o.zh?l.zh:l.k==='S'?l.en:''))+'</span>';
 return '<li data-ln="'+i+'" class="'+[l.k==='S'?'yx-s':l.side?'yx-p':sst?'':'yx-e',mis?'mis':'',o.fresh===l.k?'in':'',!sst&&o.long===l.k?'rd':''].join(' ').trim()+'">'+hd+(o.fold?'<button class="yx-bf" data-action="gofold">'+short+ICON.down+'</button>':'')+
  (sst?'<span lang="en">'+strongIn(l.en,key[4])+'</span>':weText(c.topic,l.k,o.rec?WEP.LINE[l.k]:o.long===l.k?[WEP.SN[l.k]]:null))+(o.zh?'<small>'+(sst?esc(l.zh):arrows(l.zh))+'</small>':'')+'</li>'}
// what has been put together so far; hole: the line asked once more
function goStack(v,ks,hole,o){const ls=v.c.lines.map((l,i)=>l.k===hole?'<li class="hole'+(l.k[0]==='E'?' yx-e':'')+'"><div class="yx-hd"><b class="yx-no">'+(v.c.section==='SST'?YX.pad(i+1):l.label)+'</b><span>？</span></div></li>':ks.includes(l.k)?goLine(v,i,o):'').join('');
 const n=v.c.lines.filter(l=>ks.includes(l.k)).length;return ls?'<ol class="sh-stk">'+(o.fold&&n?'<li class="yx-ba"><button class="yx-bf" data-action="gofold:all"><b>已答 '+n+' 条</b><span>'+(v.c.section==='WE'?[...o.pics].filter(i=>ks.includes(String(i))).map(i=>YX.img(v.c.topic,i)).join(''):'')+'</span>'+ICON.down+'</button></li>':'')+ls+'</ol>':''}
// the three rows on top: where to go, the numbers of the day, how far this question is
function goTop(v,k,row,lab,at,n,seg){const day='<span>今日 <b>'+k.today+'</b> 题</span>';
 return '<header class="yx-h"><button class="yx-b" data-action="menu" aria-label="返回">'+ICON.back+'</button><p class="yx-t"><b>研习阁</b><span><s>/ </s>'+v.c.section+'</span></p><button class="yx-l yx-day" data-action="goday" aria-expanded="'+dayOpen+'">今日 '+k.today+ICON.down+'</button>'+btn('看要点','gopeek','yx-l')+'<i aria-hidden="true">·</i>'+btn(autoName(),'nx','yx-l'+(nextOf()===-1?'':' on'))+'</header>'+
  '<div class="yx-st sh-gn">'+day+'<span>认得 <b>'+(k.kn+k.say+k.ok)+'</b></span><span>说得出 <b>'+(k.say+k.ok)+'</b></span>'+(row>1?'<span class="yx-run">连对 <b>'+row+'</b></span>':'')+
  (window.HOME&&HOME.hallMs?'<button data-action="clock" aria-label="学习时间"><span data-studyclock="hs">'+HOME.fmtSh(HOME.hallMs())+'</span>'+ICON.clock+'</button>':'')+'</div>'+
  '<div class="yx-r sh-what"><b>'+lab+'</b>'+(n?'<div class="sh-dots">'+seg+'</div><span class="yx-nn">'+at+' / '+n+'</span>':'')+muteBtn()+'</div>'}
const GOASK={kind:['这题要你做什么？','What does the question ask you to do?'],topic:['这题讲的是哪件事？','What is the question about?'],answer:['你的范文怎么答？','How does your essay answer it?'],title:['听到这个，是哪一题？','Which lecture is this?'],stance:['你的范文站哪一边？','Which side does your essay take?'],pair:['从哪两面写？','Which two sides does it cover?'],example:['举什么例子？','Which example goes here?']};
const unlike=(id,o)=>{const a=o&&WEQ.alike(id).find(a=>a.id===o);return a?'那一题'+a.theirs:''};
const FROM=(s,o)=>s.t==='ask'?(s.m==='kind'?'题目没有这样问':s.m==='topic'?unlike(goLive().c.topic,o[2]):o[2]?'这是「'+titleOf(o[2])+'」的':'范文没站这边'):s.t==='stance'?'范文没站这边':o[2]==='own'?(s.t==='chain'||s.t==='example'?'这是另一段的':'这条也讲了，在后面'):o[2]&&s.t!=='pair'?'这句是「'+o[2]+'」的':'';
// a closed line in rounds 5 and 6: nothing, the Chinese, or the Chinese and how the English starts
const cueOf=(l,n,c)=>n<1?'':c.section==='WE'?WEP.frame(c.topic,l.k,n):'<span>'+esc(l.zh)+'</span>'+(n>1?'<span lang="en" class="st">'+esc(l.en.split(/\s+/).slice(0,3).join(' '))+' …</span>':'');
const weHead=()=>'<div class="we-h"><p>'+(weFull()?'灰字每篇都一样，<b>绿字</b>是这题的':'这题的框架，念到哪亮到哪')+'</p><div class="sh-seg two">'+btn('范文','wf:full',weFull()?'on':'')+btn('框架','wf:frame',weFull()?'':'on')+'</div></div>';
function goPage(){
 const v=goNow();if(!v){page='home';return board(session())}
 const {c,q}=v,x=session(),k=GO.counts(flowOf(x.opts),records().cards,Date.now()),fin=!!v.done,sst=c.section==='SST',row=goOf(x).row||0,N=c.lines.length;let b='',f='',at=0,n=0,seg='';
 const lab=fin&&gi>=0?'刚才这道，左滑回到现在的题':'第 '+q.lv+' 轮 · '+(q.lv===1&&muted()?'先认一遍':ROUND[c.section][q.lv]);
 if(fin){const e=v,ok=e.grade===3;n=at=q.lv>=5?N:q.steps.length;seg='<i class="on"></i>'.repeat(n);
  b=(sst?goHead(c):qBlock(c.topic,{title:'<b>'+esc(c.title)+'</b>',zh:qz==='-'+c.topic?2:1,cls:'fin'}))+(YX.row(v)?YX.strip(c.topic,YX.seen(v)):'')+(sst?'':weHead())+(sst||!weFull()?'<ol class="sh-stk fin">'+c.lines.map((l,i)=>goLine(v,i,{pics:YX.seen(v),zh:true})).join('')+'</ol>':WEP.essay(c.topic,{img:i=>YX.seen(v).has(i)?YX.img(c.topic,i):'',miss:v.miss,snd:ICON.snd}));
  f='<footer class="yx-f fb '+(ok?'fb-ok':e.grade===2?'fb-mid':'fb-no')+'"><p class="yx-fb">'+(ok?'<i class="sh-ok">'+ICON.ok+'</i>':'')+'<b>'+(ok?(e.skip?'答得很快，跳一轮':WON[c.section][q.lv]):q.lv===1?'见过一次了':e.grade===2?'差一点点':'没事，退一步再来')+'</b>'+pips(ok?q.lv+(e.skip?1:0):q.lv-1,ok&&e.fresh)+(e.when?'<small>'+e.when+'</small>':'')+'</p><div>'+btn(ICON.snd+' 连着听','goread')+btn((gi>=0?'回来':'下一题')+ICON.next,'gonext','pri')+'</div></footer>'}
 else if(q.lv>=5){const op=D&&D.open||[],all=op.length>=N,more=D&&D.hint||0,tier=l=>Math.min(2,(q.eff[l.k]>=6?0:q.eff[l.k]===5?1:2)+more),can=c.lines.some((l,i)=>!op.includes(i)&&tier(l)<2),pics=YX.seen(v,all);
  n=N;at=op.length;seg=c.lines.map((l,i)=>'<i class="'+(i<at?'on':'')+'"></i>').join('');
  b=(sst?goHead(c):qBlock(c.topic,{title:all?'<b>'+esc(c.title)+'</b>':'',zh:2,mark:q.lv===5||all}))+(YX.row(v,all)?YX.strip(c.topic,pics):'')+'<h2 class="sh-gq">'+(q.lv===5?(sst?'看着中文，说出英文':'看着题目和中文，把句子补完整'):sst?'讲了哪几点？':'看着题目，整篇脱稿说')+'<small>'+(all?'没说出来的，点一下“漏了”。':sst?'说个大概就行，不用背原句。点一条开一条。':q.lv===5?'灰字每篇都一样，只补中文那几处。点一条开一条。':'立场，两段，各一个例子。点一条开一条。')+'</small></h2><ol class="sh-stk rec">'+
   c.lines.map((l,i)=>op.includes(i)?goLine(v,i,{pics,zh:true,rec:true,fresh:D.last===i?l.k:''}):'<li class="shut'+(tier(l)?sst?' zh':' zh we':'')+'" role="button" tabindex="0" data-action="gopen:'+i+'"><b>'+(sst?YX.pad(i+1):l.label)+cueOf(l,tier(l),c)+'</b><i>点开</i></li>').join('')+'</ol>';
  f='<footer class="yx-f"><div>'+(all?btn(ICON.snd+' 连着听','goread')+btn(v.miss.length?'漏了 '+v.miss.length+' 条，下一题':'都说出来了','gorate','pri'):(can?btn('给点提示','gohint'):btn('想不起来','goblank'))+btn('打开对答案','gopen:all','pri'))+'</div></footer>'}
 else{const s=q.steps[v.at],w=!!(D&&D.wrong!=null),li=c.lines.findIndex(l=>l.k===s.k),l=c.lines[li],zh=s.e<=3||!!(D&&D.zh),nx=q.steps.some(y=>y.t==='next');
  n=q.steps.length;at=v.at+1;seg=q.steps.map((s,i)=>'<i class="'+(i<v.at?'on':i===v.at?'cur':'')+(s.again?' ag':'')+(D&&D.fresh&&i===v.at-1?' new':'')+'"></i>').join('');
  const before=s.again&&nx?c.lines.map(l=>l.k):s.t==='next'?c.lines.slice(0,li).map(l=>l.k):q.steps.slice(0,v.at).flatMap(t=>t.t==='ask'&&t.m==='stance'?['Q','S']:[t.k]),
   // asked again: what would answer it is put away as well (the paragraphs name the two sides, an example names its chain)
   hide=!s.again?[]:s.k==='P'?['P','1','2','E1','E2']:s.t==='chain'?[s.k,'E'+s.k]:[s.k],got=before.filter(k=>!hide.includes(k)),hole=s.again&&l?s.k:'',pics=YX.seen(v),fresh=D&&D.fresh||'';
  const isA=s.t==='ask',ask=isA?GOASK[s.m==='stance'?'answer':s.m]:s.t==='title'&&muted()?['看到这个，是哪一题？',GOASK.title[1]]:s.t==='next'?['接下来讲哪一点？','What comes next?']:s.again&&s.t==='line'?['刚才漏的这句，再选一次','Once more: which one was it?']:GOASK[s.t]||[li?'还讲了哪一句？':'哪一句是这道题讲的？','Which one belongs to this lecture?'];
  const tag=w?'':D&&D.auto&&(D.zh||D.cut!=null)?'想了一会儿了，'+(D.cut!=null?'去掉一个错的':'先看中文'):!s.again&&s.e<q.lv&&q.dip[s.k]?(isA?'这题上次没看对，先扶一把':'这句上次卡过，先扶一把'):!s.again&&s.e<q.lv&&q.faded?'隔了几天了，先扶一把':s.e===1&&!isA&&!muted()?(sst?'先听一遍，再选出这一句':'先听一遍，再把空补上'):'';
  const lost=new Set();if(sst)c.lines.forEach((l,i)=>{if(v.miss.includes(l.k)&&!pics.has(i+1))lost.add(i+1)});
  // 3.16.0 WE: the line just placed stands there as the whole sentence while it is read out, and the question is a sentence of the essay
  // with the blanks asked for; `short` takes its place when there is no room (f8)
  const long=!sst&&D&&D.said?fresh:'',[a1,a2]=sst?[]:c.pair[0].split(' + '),two=j=>{const g=WEP.parse(c.topic,8).slot(j);return g.from+'-'+g.to};
  const box=()=>{const ch=s.t==='chain',z=ch?WEP.chainZh(c.topic,s.k-1):null,head=l&&(l.side||s.k[0]==='E')?c.lines.find(y=>y.k===s.k.slice(-1)):null;
   return '<div class="sh-from we">'+(head&&ch?'<b>'+(zh?esc(head.sideZh)+' ':'')+'<span lang="en">'+esc(head.side)+'</span></b>':'')+WEP.ask(c.topic,s.k,s.t,{open:w,num:!zh})+(ch&&zh?'<small>'+esc(z[0])+' → '+(w?esc(z[1])+' → '+esc(z[2]):'？ → ？')+'</small>':'')+'</div>'+(ch?'<p class="we-short"><span lang="en">'+esc(l.from)+'</span> → ？</p>':'')};
  const Q=(t,en)=>'<h2 class="sh-gq">'+t+'<small lang="en">'+en+'</small></h2>',cue=s.t==='title'?s.hear[2]:'';
  const seeQ=w||s.e===1||!!(D&&D.zh);
  b=isA?qBlock(c.topic,{zh:seeQ?1:0,mark:seeQ||s.e<3,cls:'big'})+(s.e===1&&!w?WEQ.LEGEND:'')+Q(ask[0],ask[1])+(tag?'<p class="sh-hint sh-tag">'+tag+'</p>':''):(s.t==='title'?'':sst?goHead(c):qHead(c))+(YX.row(v)?YX.strip(c.topic,pics,{fresh:c.lines.findIndex(l=>l.k===fresh)+1,miss:lost}):'')+
   goStack(v,got,hole,{pics,zh:q.lv<=3,fresh,fold:true,long})+(got.includes('P')&&!got.includes('1')?'<p class="yx-two'+(long==='P'?' long':'')+'" data-sn="8">两面<span lang="en">'+(long==='P'?WEP.sentence(c.topic,8):'<span data-w="'+two(1)+'">'+esc(a1)+'</span> + <span data-w="'+two(2)+'">'+esc(a2)+'</span>')+'</span><small>'+esc(c.pair[1])+'</small></p>':'')+
   (s.t==='title'?'<div class="yx-ask">'+Q(ask[0],ask[1])+'<div class="yx-wave">'+YX.wave()+'<button class="sh-hear" data-action="golisten" aria-label="再听一遍">'+ICON.play+'</button>'+YX.wave(1)+'</div><p class="sh-reveal'+(cue.length>60?' long':'')+'" lang="en">'+(s.e<=2||w||muted()?esc(cue):'&nbsp;')+'</p></div>':
    sst?Q(ask[0],ask[1]):Q((s.again?'再来一次，':'')+(s.t==='chain'?'第 '+s.k+' 段，接着往下推':(s.t==='example'?'第 '+s.k[1]+' 段':'')+ask[0]),s.t==='chain'?'What does it lead to?':ask[1])+box())+
   (tag?'<p class="sh-hint sh-tag">'+tag+'</p>':'');
  b+='<div class="sh-opts">'+s.opts.map((o,i)=>{const r=o[0]===s.right[0],me=w&&i===D.wrong;if(w&&!r&&!me||D&&D.cut===i&&!me)return '';const only=s.t==='title'&&s.e===1&&!w,ex=!sst&&s.t==='example',T=s.t==='chain'?arrows:ex?x=>esc(WEP.why(x,s.k)):esc,Z=ex?x=>esc(WEP.whyZh(x)):T;
     return btn('<i class="yx-lt" data-l="'+'ABC'[i]+'">'+(w?r?ICON.ok:ICON.no:'')+'</i><span class="yx-tx">'+(only?esc(o[1]):'<span lang="en">'+T(o[0])+'</span>'+(me?(FROM(s,o)?'<small>'+esc(FROM(s,o))+'</small>':''):zh||w?'<small>'+Z(o[1])+'</small>':''))+'</span>','gotap:'+i,'opt '+(w?(r?'yes':'not'):''))}).join('')+'</div>';
  const h=helpNext(s),au=s.hear||w||goScript(v).length;
  f='<footer class="yx-f"><div>'+(w?btn(ICON.snd+(muted()?' 听':' 再听'),'golisten')+'<p class="sh-hint">点绿色的继续</p>':(au?btn(ICON.snd+(muted()?' 听':' 再听'),'golisten'):'')+btn(h==='say'?'不知道，看答案':h==='zh'?'提示：看中文':'提示：去掉一个错的','gohelp','pri'))+'</div></footer>'}
 return goTop(v,k,row,lab,at,n,seg)+'<main class="sh-ex sh-go'+(fin?' done':'')+'" data-op="'+esc(q.op)+'"'+(fin||sst||q.lv>=5?'':q.steps[v.at].t==='ask'?' data-ask':/^(stance|pair)$/.test(q.steps[v.at].t)?'':' data-fq')+'>'+b+'</main>'+f}
/* the question and all its choices come first. When they do not fit, the page gives way one step at a time: f1 the numbers of the day fold
   into a button, f2 a smaller wave, yx-cut the sentences answered so far, oldest first, show their key phrase only (tap to open), f4 a lower row of
   pictures, f5 no row, f6 the answered ones in a single row, f7 closer choices. Sentences are never cut and never set smaller than
   15 / 13 px; if it still does not fit, the page scrolls, with the question at the top */
function fit(m){if(page==='go')YX.warm((goNow()||{c:{topic:''}}).c.topic);const box=$('.sh-in'),over=()=>m.scrollHeight>m.clientHeight+1,op=m.dataset.op,q=$('.sh-go .sh-opts');
 if(!dayOpen&&(window.innerHeight<700||slim===op))box.classList.add('f1');if(dayOpen)box.classList.add('day');
 if(over()&&!box.classList.contains('f1')&&!dayOpen){box.classList.add('f1');slim=op}
 if(m.dataset.fq!=null||q&&m.dataset.ask==null&&$('.wq.can')&&over())box.classList.add('fq'); // the full question gives way to its title
 if(!q){m.classList.add('airy');if(over())m.classList.remove('airy')}
 else{if(over())box.classList.add('f2');const ls=[...screen.querySelectorAll('.sh-stk>li[data-ln]')];const rd=ls.find(li=>li.matches('.rd')),step=k=>{if(over())box.classList.add(k)};for(const li of ls)if(li!==rd&&over())li.classList.add('yx-cut');
  // 3.16.0 WE: the sentence being read out is the last to go; fc: both sentences set closer, f8: the short form of the question
  if(rd){const c=$('.yx-ba b');if(c)c.textContent='已答 '+(ls.length-1)+' 条';(ls.length>2?['f7','fc','f6','f8']:['f7','fc','f8']).forEach(step);if(over()){rd.classList.add('yx-cut');rd.classList.remove('rd');if(c)c.textContent='已答 '+ls.length+' 条';if(ls.length>1)step('f6')}}else(ls.length>1?['f4','f5','f6','f7','f8']:['f4','f5','f7','f8']).forEach(step);
  // what a later step made needless comes back: the pictures first, then the sentences, newest first
  const back=(e,k)=>{if(e.classList.contains(k)){e.classList.remove(k);if(over())e.classList.add(k)}};if(!over()){back(box,'f5');back(box,'f4');if(!box.classList.contains('f6'))for(const li of ls.reverse())back(li,'yx-cut')}}
 if(q&&m.dataset.ask!=null)for(const k of ['fa','fz'])if(over())box.classList.add(k); // 看题: closer, then without the heading and the Chinese of the grey sentences
 if(q&&over()&&m.dataset.ask==null){const g=$('.sh-gq').getBoundingClientRect().top-m.getBoundingClientRect().top+m.scrollTop-6;m.scrollTop=Math.min(g,m.scrollHeight-m.clientHeight)}
 const st=$('.yx-st');if(st&&st.scrollWidth>st.clientWidth+1)st.classList.add('nar')}
function goClick(a){
 if(a==='go'){gp=[];gi=-1;D=null;const s=goOf(session());hush();if(s.q&&!s.only&&s.day===C.dayOf(Date.now())&&flowOf(session().opts).some(c=>c.id===s.q.id)){page='go';render();speakGo()}else{write(x=>{const g=goOf(x);delete g.only;delete g.end;dealGo(x)});CilingStore.after(()=>speakGo())}return true}
 if(a.startsWith('drill:')){const t=a.slice(6);hush();gp=[];write(x=>{const c=flow.find(c=>c.topic===t);x.opts.section=c.section;if(c.section==='SST'){if(!x.opts.tier||!C.inRange(c,x.opts.tier))x.opts.tier=C.inRange(c,sstTier())?sstTier():'all'}else x.opts.tier='';const g=goOf(x);g.day='';g.only=t;delete g.end;dealGo(x)});CilingStore.after(()=>speakGo());return true}
 if(a.startsWith('gotap:')){goTap(Number(a.slice(6)));return true}
 if(a==='golisten'){hush();const v=goLive();if(v&&D&&D.wrong!=null){const s=v.q.steps[v.at];if(s.hear)voice([[...s.hear,-1]]);else voice(rightSound(v,s))}else speakGo(null,true);return true}
 if(a==='gonext'){if(gi>=0){goBackTo(-1)}else goNext();return true}
 if(a==='goread'){const v=goNow();if(reading&&reading===vk){hush();return true}if(v){hush();voice(v.c.section==='SST'?linesOf(v.c.topic).map((l,i)=>['snd',l[0],l[1],i]):v.done&&weFull()?sens(v.c.topic,[0,1,2,3,4,5,6,7,8,9]):v.c.lines.flatMap((l,j)=>v.done?[[...lineAudio(v.c,l.k),j]]:lineAll(v.c,j)))}return true}
 if(a.startsWith('wf:')){hush();write(()=>setCfg({wf:a.slice(3)}));CilingStore.after(()=>{const m=$('main');if(m)m.scrollTop=0});return true}
 if(a==='gopeek'){const v=goNow();if(!v)return true;hush();if(!v.done&&gi<0&&!(D&&D.done))write(x=>{const s=goOf(x);if(s.q)s.q.peeked=true});CilingStore.after(()=>{backTo='go';page='topic:'+v.c.topic;render()});return true}
 if(a.startsWith('gosay:')){const v=goNow(),i=Number(a.slice(6));hush();if(v)voice(!v.done&&v.q.lv>=5?lineAll(v.c,i):[[...lineAudio(v.c,v.c.lines[i].k),i]]);return true}
 if(a==='goday'){dayOpen=!dayOpen;const y=$('main').scrollTop;render();$('main').scrollTop=y;return true}
 if(gi>=0||D&&D.done)return /^go(help|pen|miss|rate|blank|hint|fold|q$)/.test(a);
 const v=goLive();if(!v)return false;
 if(a==='gohint'){D=D||{};D.hint=(D.hint||0)+1;const op=D.open||[];write(x=>{const s=goOf(x);s.help=[...new Set([...(s.help||[]),...v.c.lines.filter((l,i)=>!op.includes(i)).map(l=>l.k)])]});return true}
 if(a==='gohelp'){hush();goHelp(false);return true}
 if(a.startsWith('gopen:')){D=D||{};const all=a==='gopen:all',i=Number(a.slice(6)),was=(D.open||[]).slice(),li=()=>screen.querySelectorAll('.sh-stk>li')[i],y=all?0:li().getBoundingClientRect().top,sc=$('main').scrollTop;if(!all&&was.includes(i))return true;D.open=all?v.c.lines.map((_,j)=>j):[...was,i];D.last=all?-1:i;render();
  // the line just opened stays under the finger, also when the pictures come in above it
  if(!all){const m=$('main');m.scrollTop=sc;m.scrollTop+=li().getBoundingClientRect().top-y}hush();if(!all)CHEER.step(was.length);
  tell((all?v.c.lines.map((_,j)=>j).filter(j=>!was.includes(j)):[i]).flatMap(j=>lineAll(v.c,j)));return true}
 if(a.startsWith('gomiss:')){const k=a.slice(7),y=$('main').scrollTop;write(x=>{const s=goOf(x);s.miss=s.miss.includes(k)?s.miss.filter(m=>m!==k):[...s.miss,k]});CilingStore.after(()=>{const m=$('main');if(m)m.scrollTop=y});return true}
 // nothing came: everything is opened and marked, and what was known after all can be unmarked
 if(a==='goblank'){D={open:v.c.lines.map((_,i)=>i)};write(x=>{const s=goOf(x);s.miss=v.c.lines.map(l=>l.k)});CilingStore.after(()=>tell(v.c.lines.flatMap((_,j)=>lineAll(v.c,j))));return true}
 if(a==='gorate'){goSettle(GO.gradeOf(v.q,v.miss.length,v.help.length));CilingStore.after(()=>goNext());return true}
 return false}
function goBackTo(i){hush();for(const e of gp)e.fresh=false;gi=i;page='go';render()}

function render(){
 if(!screen||!deck)return;const x=session();if(page==='card'&&pi>=0)x.q=past[pi].q;
 if(page==='card'&&!x.q||page==='lesson'&&!L)page='home';
 const body0=page==='go'?goPage():null; // may fall back to the first page
 screen.className=page==='home'?'home':'';
 screen.innerHTML='<div class="sh-in">'+(body0!=null?body0:page==='card'?card(x):page==='lesson'?lessonPage():page.startsWith('topic:')?topicPage(page.slice(6)):page==='set'?settings(x):page==='essay'?essayPage():page==='done'?donePage(x):page==='ask'?askPage():board(x))+'<div role="status" aria-live="polite"></div></div>';
 const m=$('main');if(page==='home')m.scrollTop=tableTop;paintReading();if(reading)readBtns();
 if((page==='go'||page==='ask')&&m)fit(m);
 // a lesson page fits one screen: the pictures give way first
 else if(page==='lesson'&&m)for(const k of ['yl1','yl2','yl3'])if(m.scrollHeight>m.clientHeight+1)m.classList.add(k);
 if(page==='card'&&m&&$('.sh-ex>.sh-opts')&&m.scrollHeight>m.clientHeight+1)m.classList.add('small');
 if(slideIn){m.style.transform='translateX('+slideIn*35+'%)';m.style.opacity='0';void m.offsetWidth;m.classList.add('swipe-anim');m.style.transform='';m.style.opacity='';slideIn=0}
}
/* 3.11.9 一口气练: everything of the taught topics in one run, each question until it is right (twice at most), with no round
   limit. What is due or newly open comes first and counts as usual; the rest follows as 提前练, which leaves the review dates
   alone. x.did: tries per card, 9 = right. It is part of the session, so a run can be left and taken up again. */
const total=x=>{const t=taught();return use().filter(c=>c.section===x.opts.section&&c.family!==true&&t.has(c.topic)&&C.inRange(c,x.opts.tier)&&(!x.opts.layer||x.opts.layer===c.layer)).length};
const finished=x=>Object.values(x.did||{}).filter(v=>v>1).length;
function dealAll(x){const o=x.opts,skip=new Set(Object.keys(x.did||{}).filter(k=>x.did[k]>1));o.early=false;const c=deal(x,{skip});if(c)return c;o.early=true;return deal(x,{skip})||(x.recent.length?deal(Object.assign({},x,{recent:x.recent.slice(-1)}),{skip})||deal(Object.assign({},x,{recent:[]}),{skip}):undefined)}
function advance(x){
 const o=x.opts,rows=records().cards;x.learn='';
 if(!o.all&&x.n>=(x.max||o.limit)){x.q=null;o.topic='';page='done';return}
 let c=o.all?dealAll(x):deal(x);if(!c&&!o.all&&o.topic&&!o.early&&!x.max){o.early=true;c=deal(x)}
 if(!c){const n=x.n,w=o.wrong;x.q=null;o.topic='';o.wrong=false;page=n?'done':'home';if(!n)setTimeout(()=>report(w?'没有薄弱的了。':'现在没有到点的，刚学的过几分钟会再来。'),60);return}
 pi=-1;x.q=C.issue(c,deck,rows[c.id]);x.n++;x.recent=[...x.recent,c.id].slice(-3);page='card';
}
const wait=ms=>ms<90*60000?Math.max(1,Math.round(ms/60000))+' 分钟后':ms<20*3600000?Math.round(ms/3600000)+' 小时后':Math.max(1,Math.round(ms/86400000))+' 天后';
function settle(g){
 if(!run||run.done)return;run.done=true;if(g>=2)CHEER.done();else CHEER.no();
 // before this answer is recorded: how often this card was right and wrong, for the pause after it
 const c0=records().cards[(session().q||{}).id],ev=c0?Object.values(c0.events||{}):[],bad=ev.filter(e=>e.grade===1).length,pre={hz:PACE.THINK.value(run.op),r:ev.length?{c:ev.length-bad,x:bad,b:c0.fs&&c0.fs.b||0}:null,recall:c0&&c0.fs&&c0.fs.st==='review'?PLAN.recall(c0.fs,Date.now()):null};const miss=[...run.miss];let when='';
 write(x=>{const q=x.q;if(!q||q.receipt||q.op!==run.op)return;if(run.peeked&&g===3)g=2;q.miss=miss;
  const st=records();q.receipt=C.submit(st,q,g,Date.now(),x.opts.early,PLAN.grade);ls().set(C.key,st);const r=st.cards[q.id];
  if(q.receipt.formal&&r.fs)when=wait(r.fs.due-Date.now())+'再见';run.when=when;
  if(x.opts.all){x.did=x.did||{};x.did[q.id]=g===3?9:(x.did[q.id]||0)+1}
  x.round=x.round||{n:0,ok:0,miss:[]};x.round.n++;if(g===3)x.round.ok++;else x.round.miss.push(q.id)});
 const q=session().q,op=run.op;if(!q)return;const e=q.ex;
 past.push({q,run});if(past.length>40)past.shift();
 if(e.t==='build')tellSay(e.hear);
 // right answers move on by themselves; a miss waits, so the answer can be read
 const nx=nextOf();if(g!==3||e.t==='say'||nx===-1)return;const pt=nx!=='auto'?{ms:nx,fixed:1}:QUIZ.paceFor({auto:1,...pre,w:q.id,type:'h-'+e.t,text:[e.right,e.reveal,e.want&&e.want.join(' '),q.parts&&q.parts.map(p=>p.segs.map(y=>typeof y==='string'?y:y.en).join('')).join(' ')].filter(Boolean).join(' ')}),ms=pt.ms;run.pt=pt.fixed?null:{w:q.id,type:'h-'+e.t,top:pt.top,ms,capped:pt.capped,at:Date.now()};if(ms>=0){clearTimeout(timer);timer=setTimeout(()=>{if(run&&run.op===op&&run.done&&page==='card')next(true)},Math.max(450,ms))}
}
function next(auto){clearTimeout(timer);
 const v=run&&run.pt;if(v){run.pt=null;const T=Date.now()-v.at;if(T<60000&&document.visibilityState==='visible')QUIZ.observe({...v,kind:auto===true?'run':'next',T})}
 write(x=>{if(x.q&&x.q.receipt)advance(x)})}
function wrongTap(i,n){CHEER.no();run.wrong++;if(n!=null)run.miss.add(String(n));run.shake=i;try{navigator.vibrate&&navigator.vibrate(30)}catch(e){}render()}
function tap(i){
 const q=session().q,e=q.ex;if(!run||run.done||busy)return;run.shake=-1;
 if(e.t==='pick'){run.used=[i];settle(e.opts[i]===e.right?3:1);return}
 if(e.t==='belong'){if(run.used.includes(i))return;run.early=false;const own=e.items[i][1],ord=e.ord==null?1:e.ord;if(own&&ord&&placeOf(q,e.items[i])!==run.at){run.early=true;wrongTap(i);if(ord===1)run.wrong--;return}run.used.push(i);if(!own){run.wrong++;CHEER.no()}else{run.at++;if(run.at<e.need)CHEER.step(run.at);hush();const k=placeOf(q,e.items[i]);setTimeout(()=>{if(!muted())hearPoint(q.topic,k)},140)}if(run.at>=e.need)settle(C.mark(run.wrong,run.size));else render();return}
 if(e.t==='build'){if(e.pool[i]!==e.want[run.at]){wrongTap(i);return}run.used.push(i);run.at++;if(run.at>=e.want.length)settle(C.mark(run.wrong,run.size));else{CHEER.step(run.at);tellWord(e.pool[i]);render()}return}
 if(e.t==='spell'){const k=e.items[run.k],want=k.w[gaps(k)[run.part.length]];if(k.pool[i]!==want){wrongTap(i,e.ix[run.k]);run.slip=(run.slip||0)+1;if(run.slip%2===0)tell([['snd',k.en,k.en,-1]]);return}run.part.push(i);
  if(run.part.length>=gaps(k).length){hush();run.k++;run.part=[];const nx=e.items[run.k];if(!nx){settle(C.mark(run.wrong,run.size/2));setTimeout(()=>tell([['snd',k.en,k.en,-1]]),380);return}CHEER.done();setTimeout(()=>tell([['snd',k.en,k.en,-1],...((q.lv||1)===1?[['snd',nx.en,nx.en,-1]]:[])]),200)}else CHEER.step(run.part.length);render();return}
 const s=run.slots[run.at],fin=()=>{tellWord(s.g.en);if(run.at+1<run.slots.length)CHEER.step(run.at);run.fill[s.g.n]=1;run.part=[];run.at++;if(run.at>=run.slots.length)settle(C.mark(run.miss.size,run.size));else render()};
 if(e.t==='bank'){const t=e.banks[s.s][i];if(t.toLowerCase()!==s.g.en.toLowerCase()){wrongTap(i,s.g.n);return}run.used.push(s.s+'/'+i);fin();return}
 const set=e.sets[s.g.n];if(set.pool[i]!==set.t[run.part.length]){wrongTap(i,s.g.n);return}run.used.push(s.s+'/'+s.g.n+'/'+i);run.part.push(set.pool[i]);if(run.part.length>=set.t.length)fin();else{tellWord(set.pool[i]);render()}
}
// the phrases a topic is built on, [English, Chinese], so a tapped word can show the phrase it belongs to
const PHR={};
function phrases(id){if(PHR[id])return PHR[id];const o=[];for(const c of deck)if(c.topic===id&&c.parts)for(const p of c.parts)for(const g of p.segs)if(g&&g.en&&g.zh)o.push([g.en,g.zh]);
 if(id.startsWith('sst:')){for(const k of sstOf(id).keywords||[])o.push([k.en,k.zh]);for(const f of data[3].sst[id.slice(4)].f)o.push([f.k,f.z])}
 else if(id.startsWith('we:'))for(const p of weOf(id).body)for(const k of 'ABC')o.push([p.abc[k].en,p.abc[k].zh]);
 return PHR[id]=o}
// a word may be looked up in any English sentence; an answer choice only once the question is answered
function wordHost(t){if(t.closest('.hid,.ear,.shut,.exi,[data-action^="blank:"],.sh-spell,.sh-tiles,header,footer,textarea'))return null;const o=t.closest('.opt');if(o&&(page==='go'||page==='ask'))return null;if(o)return o.matches('.yes,.not,.dim')?o:null;return t.closest('[lang="en"]')}
function topicAt(t){if(page==='lesson'&&L)return L.id;if(page.startsWith('topic:'))return page.slice(6);if(page==='card')return (curQ()||{}).topic||'';if(page==='go'){const v=goNow();return v?v.c.topic:''}if(page==='ask')return ((A&&A.q||askOf(session()).q)||{}).topic||'';const a=t.closest('.pt li,article'),h=a&&a.querySelector('[data-action^="topic:"]');return h?h.dataset.action.slice(6):''}
function click(ev){
 // looking a word up stops the reading and the automatic step to the next screen
 const fo=ev.target.closest('[data-action^="gofold"]');if(fo){WORDTAP.close();(fo.dataset.action==='gofold:all'?fo.closest('ol'):fo.closest('li')).classList.toggle('open');return}
 WORDTAP.close();const hit=WORDTAP.at(ev,wordHost(ev.target));if(hit){hush();const t=topicAt(ev.target);WORDTAP.show(hit,t?phrases(t):[]);return}
 const b=ev.target.closest('[data-action]');if(!b||busy)return;const a=b.dataset.action;
 if(a==='close'){if(window.HOME&&HOME.tick)HOME.tick();close();return}
 if(a==='clock'){clearTimeout(timer);HOME.clockSheet();return}
 if(a.startsWith('read:')){const t=a.slice(5),n=rdNow();if(n&&n.id===t){if(n.on)RD().pause();else RD().resume()}else readTopics(tableIds(),t,true);return}
 if(a==='readall'){const m=$('main'),as=[...m.querySelectorAll('article')],top=m.getBoundingClientRect().top,i=Math.max(0,as.findIndex(e=>e.getBoundingClientRect().bottom>top+40));const e=as[i];if(e.dataset.q!=null)readQs(e.dataset.id);else if(e.dataset.pt!=null)readPoints(e.dataset.pt);else readTopics(tableIds(),e.dataset.id.split(' ')[0]);return}
 if(a==='readpts'){const t=page.slice(6),n=rdNow();if(n&&n.id===t){if(n.on)RD().pause();else RD().resume()}else readTopics(tableIds().includes(t)?tableIds():[t],t,true);return}
 if(a==='rdset'){rdSheet();return}
 if(a.startsWith('readpt:')){const k=a.slice(7),e=b.closest('article');if(e.classList.contains('rd')){if(RD().on())RD().pause();else RD().resume()}else readPoints(k,true);return}
 if(a==='rdtoggle'){if(RD().on())RD().pause();else RD().resume();return}
 if(a==='rdprev'||a==='rdnext'){RD().step(a==='rdnext'?1:-1);return}
 if(a==='rdstop'){RD().stop();paintReading();return}
 // an exercise or a lesson has its own voice: the reading steps aside
 if(/^(go$|drill:|lesson:|learn|resume$|start$|allin$|wrong$|early$)/.test(a)&&RD().on())RD().pause();
 if(a==='wqzh'){const w=b.closest('article,.wq'),q=w.matches('.wq')?w:w.querySelector('.wq'),on=q.classList.toggle('z'),t=w.querySelector('h3 .hid,h3 .was');if(t)t.className=on?'was':'hid';if(w!==q)b.textContent=on?'收起':'中文';else qz=q.matches('.fin')?on?'':'-we:'+q.dataset.q:on?'we:'+q.dataset.q:'';return}
 if(a.startsWith('wqsay:')){const [id,n]=a.slice(6).split('#'),me=reading&&reading===vk;if(RD().on())RD().pause();hush();if(!me||n!=null)voice(WEQ.say(id,n!=null?[Number(n)]:null));return}
 if(a==='mute'){const on=muted();hush();setCfg({mu:on?0:1});const y=$('main').scrollTop;render();$('main').scrollTop=y;report(on?'自动朗读：开':'不再自动朗读，点小喇叭还能听');if(on){if(page==='go')speakGo();else if(page==='lesson')speakStep()}return}
 if(a==='goq'){$('.sh-in').classList.toggle('oq');return}
 if(a.startsWith('readq:')){const t=a.slice(6),n=rdNow();if(n&&n.id===t&&isQ(n)){if(n.on)RD().pause();else RD().resume()}else readQs(t,true);return}
 if(a==='wqv'){hush();setCfg({qv:cfg().qv==='en'?'both':'en'});const y=$('main').scrollTop;tableTop=y;render();return}
 if(a==='askgo'){if(RD().on())RD().pause();hush();const q=askOf(session()).q;if(q&&askOf(session()).day===C.dayOf(Date.now())){A=null;page='ask';render()}else write(x=>askDeal(x));return}
 if(a==='asknext'){askNext();return}
 if(a==='askzh'){A={zh:true};render();return}
 if(a==='asklist'){hush();setCfg({wt:'ask'});tab='table';page='home';tableTop=0;render();return}
 if(a.startsWith('asktap:')){const i=Number(a.slice(7));if(A&&A.q){if(i>=0&&A.q.opts[i][0]===A.q.right[0])askNext();return}askTap(i);return}
 if((a==='go'||page==='go'||a.startsWith('drill:'))&&goClick(a))return;
 if(a.startsWith('tab:')){hush();tab=a.slice(4);tableTop=0;render();return}
 if(a.startsWith('lesson:')){hush();const id=a.slice(7),x=session();backTo='';lesson(id,x.les&&x.les.id===id&&!taught().has(id)?x.les.i:0);page='lesson';enter();return}
 if(a==='skip'){write(x=>{x.les=null;x.skip=(x.skip||0)+1});return}
 if(a==='fwd'){forward();return}
 if(a==='back'){hush();L.i--;enter();return}
 if(a==='again'){speakAgain();return}
 if(a==='runzh'){if(run){run.zh=true;render()}return}
 if(a==='hearspell'){const q=session().q;if(q&&run&&!run.done){const k=q.ex.items[run.k];voice([['snd',k.en,k.en,-1]])}return}
 if(a.startsWith('say:')){voice(sayLine(parseInt(a.slice(4),10),[a.endsWith('e')?'snd':'zsnd']));return}
 if(a==='zhv'){const on=!zhOn();hush();ls().set(C.cfgKey,Object.assign({},ls().get(C.cfgKey,{}),{zhv:on?1:0}));render();if(on)speakStep();return}
 if(a==='listenmine'){if(playing()){PTE.pausePlayer();render();return}hush();PTE.playScope('MY');render();report('开始播放，退出研习阁也会继续。');return}
 if(a==='show'){b.classList.toggle('hid');return}
 if(a.startsWith('jump:')){const t=$('#shg'+a.slice(5));if(t)$('main').scrollTop=t.offsetTop-$('main').offsetTop;return}
 if(a.startsWith('tap:')){if(page==='lesson'){choose(Number(a.slice(4)));return}tap(Number(a.slice(4)));return}
 if(a==='next'){hush();if(pi>=0)ahead();else next();return}
 if(pi>=0&&page==='card'&&/^(tap:|blank:|g[123]$|flip|cover|giveup)/.test(a))return; // an answered question is only looked at
 if(a==='nx'){const i=NEXT.findIndex(n=>n[0]===nextOf());setNext(NEXT[(i+1)%NEXT.length][0]);const y=$('main').scrollTop;render();$('main').scrollTop=y;report(nextOf()===-1?'答对后停住，自己点下一题':nextOf()==='auto'?'答对后按你的熟练程度停一会儿，再自动下一题':'答对后停 '+nextName()+'，再自动下一题');return}
 if(a==='pace'){QUIZ.paceSheet(()=>{if(page==='set')render()});return}
 if(a==='menu'){hush();if(page==='go'){gi=-1;page='home';render();return}if(page==='ask'&&A&&A.q){page='home';write(x=>{if(!askOf(x).q)askDeal(x);page='home'});return}if(page==='card'&&pi>=0){pi=-1;run=live}page=page.startsWith('topic:')&&backTo?backTo:'home';backTo='';render();return}
 if(a==='peek'){if(run&&!run.done)run.peeked=true;hush();backTo='card';page='topic:'+curQ().topic;render();return}
 if(a==='resume'){page='card';render();return}
 if(a==='set'||a==='essay'){page=a;render();return}
 if(a.startsWith('topic:')){hush();if(page==='home')tableTop=$('main').scrollTop;if(page==='ask')backTo='ask';page=a;render();return}
 if(a.startsWith('hearpt:')){const i=Number(a.slice(7)),id=page.slice(6);mark(i);hearPoint(id,i).then(()=>mark(-1));return}
 if(a.startsWith('hear:')){sayTopic(a.slice(5));return}
 if(a==='legacy'){close();QUIZ.open('book:m-essay-38');return}
 if(a==='listen'){const q=curQ();if(q){if(q.ex.hear)say(q.ex.hear);else sayTopic(q.topic)}return}
 // hearing the sentence gives it away: allowed, and counted as done with help
 if(a==='hearhint'){if(run&&!run.done)run.peeked=true;say(session().q.ex.hear);return}
 if(a==='giveup'){const q=session().q;if(q.parts)for(const s of run.slots.slice(run.at))run.miss.add(s.g.n);else if(q.ex.t==='spell')for(const i of q.ex.ix.slice(run.k))run.miss.add(i);settle(1);return}
 if(a==='cover'){run.open=false;run.tried=true;hush();render();return}
 if(a==='flip'){const q=session().q,d=($('#shDraft')||{}).value||'';if(d.trim()){const low=' '+d.toLowerCase().replace(/[^a-z0-9' -]+/g,' ').replace(/\s+/g,' ')+' ';for(const g of C.tested(q))if(!low.includes(' '+g.en.toLowerCase().replace(/[^a-z0-9' -]+/g,' ').trim()+' '))run.miss.add(g.n)}run.open=true;run.tried=true;render();return}
 if(a.startsWith('blank:')){const n=a.slice(6);if(run.miss.has(n))run.miss.delete(n);else run.miss.add(n);const y=$('main').scrollTop;render();$('main').scrollTop=y;return}
 if(/^g[123]$/.test(a)){let g=Number(a[1]);if(g===1&&!run.miss.size)for(const s of C.tested(session().q))run.miss.add(s.n);settle(g===2?C.mark(run.miss.size,run.size||C.tested(session().q).length):g);return}
 if(a.startsWith('wt:')||a==='wev'){const v=['zh','both','hide'];setCfg(a==='wev'?{view:v[(v.indexOf(cfg().view)+1)%3]}:{wt:a.slice(3)});const y=$('main').scrollTop;tableTop=a==='wev'?y:0;render();return}
 if(a.startsWith('pt:')){hush();setCfg({wt:'point'});tab='table';page='home';tableTop=0;render();const e=document.getElementById('pt-'+a.slice(3));if(e)leadTo(e);return}
 // a sentence, or a block, of the essay on the page
 if(a.startsWith('sen:')){const [id,n]=a.slice(4).split('#');if(RD().on())RD().pause();hush();voice(sens(id,[Number(n)]));return}
 if(a.startsWith('para:')){const [id,n]=a.slice(5).split('#');if(n==='all'&&reading&&reading===vk){hush();return}if(RD().on())RD().pause();hush();voice(sens(id,n==='all'?[0,1,2,3,4,5,6,7,8,9]:WEP.BLOCK[n]));return}
 if(a.startsWith('view:')){ls().set(C.cfgKey,Object.assign({},ls().get(C.cfgKey,{}),{view:a.slice(5)}));tableTop=0;render();return}
 write(x=>{
  const go=(o,max)=>{x.max=max||0;Object.assign(x.opts,{wrong:false,early:false,all:false,extra:0},o);x.did={};x.n=0;x.recent=[];x.round=null;x.learn='';x.q=null;run=null;forget();advance(x)};
  if(a==='WE'||a==='SST'){if(x.opts.section!==a){x.opts=Object.assign(defaults(),{section:a,tier:a==='WE'?'':sstTier(),limit:x.opts.limit});x.q=null;x.learn='';x.les=null;x.skip=0;x.recent=[];tableTop=0}return}
  if(a==='start'){go({topic:''});return}
  if(a==='allin'){go({topic:'',all:true});return}
  if(a==='wrong'||a==='early'){go({topic:'',[a]:true});return}
  if(a==='warm'){const t=L.id;hush();if(t.startsWith('sst:')&&!C.inRange(deck.find(c=>c.topic===t),x.opts.tier))x.opts.tier='all';go({section:t.startsWith('sst:')?'SST':'WE',topic:t,layer:0},warm(t));return}
  if(a.startsWith('learn:')){const t=a.slice(6),c=deck.find(c=>c.topic===t);if(c.section==='SST'&&!C.inRange(c,x.opts.tier))x.opts.tier='all';go({topic:t,layer:0})}
 });
}
// what the hesitation clock looks at (quiz.js THINK)
function thinking(){if(!screen||page!=='card'||!run||run.done||run.op==null)return null;const q=session().q;if(!q||q.op!==run.op||q.ex.t==='say')return null;
 return {key:run.op,host:$('main'),size:run.size||1,audio:q.ex.t==='pick'&&q.ex.hear?15000:0}}
let clocked=false,backTo='';
// the model answer (its recording sits with the topic's last sentence), or its sentences when it has none
function sayTopic(topic){const ks=PTE.topicKeys?PTE.topicKeys(topic):[],c=deck.find(c=>c.topic===topic&&(c.dim==='all'||c.dim==='full'));
 if(!c){voice(linesOf(topic).map((l,i)=>['snd',l[0],l[1],i]));return}
 if(ks.length)PTE.sayKey('ssnd',ks[ks.length-1],c.answer);else PTE.speak(c.answer)}
function speakAgain(){speakStep(true)}
async function open(){
 if(screen)return;if(window.HOME&&HOME.tick)HOME.tick();screen=document.createElement('section');screen.id='studyHall';screen.setAttribute('aria-label','专项背诵');document.body.appendChild(screen);document.body.classList.add('sh-open');sysBar('#FFFEF9');WORDTAP.load();if(!clocked){clocked=true;PACE.THINK.add(thinking)}
 screen.innerHTML='<div class="sh-in"><p class="pad">正在读取资料…</p></div>';page='home';run=null;forget();D=null;A=null;qz='';gp=[];gi=-1;dayOpen=false;slim='';
 screen.addEventListener('click',click);screen.addEventListener('error',YX.broken,true);
 PTE.hSwipe(screen,{ok:e=>!e.target.closest('textarea,select')&&(page==='card'||page==='go'||page==='ask'||page==='done'||page==='lesson'||page.startsWith('topic:')),move:dx=>{clearTimeout(timer);const m=$('main');if(m)PTE.dragTo([m],dx)},end:swiped});
 // touching the page holds the automatic step, as in 闯关; a tap on a tile ends one wait
 screen.addEventListener('pointerdown',e=>{if(page!=='card'&&page!=='lesson'&&page!=='go'&&page!=='ask')return;clearTimeout(timer);if(e.target.closest('[data-action^="tap:"]'))PACE.THINK.tap()},true);
 screen.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('[role=button]')){e.preventDefault();e.target.click()}});
 screen.addEventListener('change',e=>{const k=e.target.dataset.select,val=e.target.value;if(!k)return;
  if(k==='next'){setNext(val==='auto'?val:Number(val));render();return}
  if(k==='zhv'){write(()=>{ls().set(C.cfgKey,Object.assign({},ls().get(C.cfgKey,{}),{zhv:Number(val)}))});return}
  if(k==='wr'||k==='mu'){write(()=>setCfg({[k]:Number(val)}));return}
  if(k==='gohelp'||k==='fx'){write(()=>{ls().set(C.cfgKey,Object.assign({},ls().get(C.cfgKey,{}),{[k]:Number(val)}))});if(k==='fx'&&val==='1')CilingStore.after(()=>CHEER.done());return}
  if(k==='kw'){write(x=>{ls().set(C.cfgKey,Object.assign({},ls().get(C.cfgKey,{}),{kw:Number(val)}));if(x.q&&x.q.dim==='kw')x.q=null});return}
  if(k==='cap'){write(x=>{ls().set(C.cfgKey,Object.assign({},ls().get(C.cfgKey,{}),{[x.opts.section]:Number(val)}))});return}
  write(x=>{if(k==='tier')ls().set(C.cfgKey,Object.assign({},ls().get(C.cfgKey,{}),{tier:val}));x.opts[k]=k==='limit'||k==='layer'?Number(val):val;if(k!=='limit'){x.q=null;x.learn='';x.recent=[];tableTop=0}})});
 screen.addEventListener('input',e=>{if(!e.target.matches('textarea'))return;const text=e.target.value;$('[data-count]').textContent=C.words(text)+' 词';const x=session();if(e.target.hasAttribute('data-essay'))x.essayDraft=text;else if(x.q&&!x.q.receipt)x.q.draft=text;ls().set(C.sessionKey,x)});
 try{await load();
  // a question left open by an earlier version, already answered, or whose card has changed is dropped
  const x=session(),c=x.q&&deck.find(c=>c.id===x.q.id);
  if(x.q&&(!c||x.q.receipt||c.semantic!==x.q.semantic||!x.q.ex))CilingStore.atomic(()=>{x.q=null;x.learn='';ls().set(C.sessionKey,x)});
  for(const k of ['SST','WE']){const s=x.go&&x.go[k],c=s&&s.q&&flowCard(s.q.id);if(s&&s.q&&(!c||c.semantic!==s.q.semantic||s.q.sc!==3))CilingStore.atomic(()=>{s.q=null;ls().set(C.sessionKey,x)})}
  {const s=x.go&&x.go.ASK;if(s&&s.q&&!flow.some(c=>c.topic===s.q.topic))CilingStore.atomic(()=>{s.q=null;ls().set(C.sessionKey,x)})}
  // before 3.11.10 the range was 37 topics unless changed by hand, and going to WE and back undid the change
  if(!cfg().tier){const y=session();CilingStore.atomic(()=>{ls().set(C.cfgKey,Object.assign({},ls().get(C.cfgKey,{}),{tier:'week'}));if(y.opts.section==='SST'){y.opts.tier='week';ls().set(C.sessionKey,y)}})}
  render()}
 catch(e){loading=null;if(screen)screen.innerHTML='<div class="sh-in"><p class="pad">资料加载失败。</p>'+btn('关闭后重试','close')+'</div>'}
}
async function load(){loading=loading||Promise.all(['we-v4.2.1-confirmed','sst-v1','we-v1','lesson-v1','we-time','we-question'].map(async n=>{const r=await fetch('materials/'+n+'.json');if(!r.ok)throw Error(n);return r.json()}));data=await loading;if(!deck){WEP.load(data[2],data[4]);WEQ.load(data[5],data[4]);deck=C.makeDeck(...data.slice(0,3));flow=GO.makeCards(data[1],data[2],deck)}}
// for the home page: both boards at a glance
function summary(){if(!deck)return null;const rows=records().cards,now=Date.now();return{SST:C.stats(own('SST',sstTier()),rows,now),WE:C.stats(own('WE'),rows,now),go:{SST:GO.counts(flowOf(defaults()),rows,now),WE:GO.counts(flowOf({section:'WE'}),rows,now)},learnt:{SST:topics(defaults()).filter(t=>taught().has(t)).length,WE:topics({section:'WE'}).filter(t=>taught().has(t)).length}}}
window.addEventListener('ciling-rollback',()=>{busy=false;run=null;D=null;if(page!=='card')page='home';render();report('本次保存失败，已恢复上次记录。')});
window.StudyHall={open,load,summary};
})();
