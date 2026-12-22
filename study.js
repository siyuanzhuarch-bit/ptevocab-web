(function(){
'use strict';
/* 研习阁. 3.8.0: SST and WE are separate boards, each with its own progress, due list, weak points and daily limit of new
   topics. WE topics and SST model answers are learned with blanks: read once → Chinese + first letters → Chinese only →
   the frame only. No typing: recall, turn over, tap the blanks that were missed. */
const C=StudyCore,ls=()=>CilingStore.ls;
const defaults=()=>({section:'SST',tier:'extreme',topic:'',layer:0,wrong:false,early:false,limit:8});
const session=()=>ls().get(C.sessionKey,{opts:defaults(),recent:[],n:0,q:null});
const records=()=>ls().get(C.key,{schema:1,cards:{}});
const cfg=()=>Object.assign({},C.CAPS,ls().get(C.cfgKey,{}));
let screen=null,deck,data,loading,page='home',busy=false,flash='',listOpen=false;
const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const button=(label,action,main=false,cls='')=>'<button class="'+(main?'sh-primary ':'')+cls+'" data-action="'+action+'">'+esc(label)+'</button>';
const line=(s,lang='')=>'<p lang="'+lang+'">'+esc(s)+'</p>';
const note=s=>'<small>'+esc(s)+'</small>';
function write(fn){
 if(busy)return;
 busy=true;
 try{CilingStore.atomic(()=>{const x=session();fn(x);ls().set(C.sessionKey,x)});CilingStore.after(()=>{busy=false;render()})}
 catch(e){busy=false;report(e.message)}
}
function report(msg){if(screen){let e=screen.querySelector('[role=status]');if(e)e.textContent=msg}}
let localAudio=null;
function forgetAudio(){if(localAudio)URL.revokeObjectURL(localAudio.url);localAudio=null}
function close(){forgetAudio();if(window.PTE)PTE.stopSay();if(screen){screen.remove();screen=null;window.dispatchEvent(new Event('study-close'))}}
const own=(section,tier)=>deck.filter(c=>c.section===section&&c.family!==true&&(!tier||tier==='all'||tier===c.tier));
const pct=(a,b)=>b?Math.round(a/b*1000)/10:0;
function select(label,id,values,current){return '<label>'+esc(label)+'<select data-select="'+id+'">'+values.map(([v,t])=>'<option value="'+esc(v)+'"'+(String(v)===String(current)?' selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label>'}
function bars(s){return '<div class="sh-two">'+[['已接触',s.seen,''],['已熟',s.known,'g']].map(([t,n,k])=>'<div><b class="'+k+'">'+pct(n,s.n)+'<i>%</i></b><span>'+t+'</span><div class="sh-bar '+k+'"><i style="width:'+pct(n,s.n)+'%"></i></div></div>').join('')+'</div>'}
const topicState=(id,rows)=>{const s=C.stats(deck.filter(c=>c.topic===id),rows,Date.now());return !s.seen?['未学','']:s.known===s.n?['已熟','g']:s.due?['到期','d']:s.weak?['薄弱','w']:[pct(s.known,s.n)>0?'熟 '+s.known+'/'+s.n:'在学','']};
const topicsOf=o=>{const m=new Map();for(const c of own(o.section,o.section==='SST'?o.tier:''))if(!m.has(c.topic))m.set(c.topic,c);return [...m.values()]};

/* ---------- board ---------- */
function dashboard(x){
 const o=x.opts,rows=records().cards,we=o.section==='WE',now=Date.now(),s=C.stats(own(o.section,we?'':o.tier),rows,now),k=cfg(),fresh=C.newToday(deck,rows,o.section,now),left=Math.max(0,Math.min(k[o.section]-fresh,s.topics-s.started));
 let h='<nav class="sh-tabs">'+button('SST 听力摘要','SST',!we)+button('WE 大作文','WE',we)+'</nav>'+bars(s);
 h+=note('共 '+s.topics+' 题 · 学过 '+s.started+' 题 · 背熟 '+s.done+' 题。跨两天、不看提示都答对，才算熟。');
 h+=x.q&&!x.q.receipt?button('继续上次：'+x.q.title,'resume',true):'';
 const todo=[s.due?'到期 '+s.due+' 张':'',left?'还可学 '+left+' 道新题':''].filter(Boolean).join('，');
 h+=button(todo?'开始：'+todo:'今天的练完了，再看看有没有到点的','start',!(x.q&&!x.q.receipt));
 h+='<div class="sh-row">'+button('只练薄弱 '+s.weak,'wrong')+button('提前练','early')+(left===0&&s.started<s.topics?button('再学 1 道新题','more'):'')+'</div>';
 if(x.opts.topic||x.opts.layer)h+='<p class="sh-scope">当前只练：'+esc([x.opts.topic&&(deck.find(c=>c.topic===x.opts.topic)||{}).title,x.opts.layer&&(layers(we).find(l=>l[0]===x.opts.layer)||[])[1]].filter(Boolean).join(' · '))+button('改回全部','scope0')+'</p>';
 h+='<details class="sh-list"'+(listOpen?' open':'')+'><summary>按题背</summary>';
 let g='';for(const c of topicsOf(o)){const f=we?c.family:c.tier==='extreme'?'极限题':'额外题';if(f!==g){g=f;h+='<h3>'+esc(f)+(we?'<small>'+esc(famLine(f))+'</small>':'')+'</h3>'}
  const [t,cl]=topicState(c.topic,rows);h+='<button data-action="topic:'+esc(c.topic)+'"><span>'+esc(c.title)+'</span><em class="'+cl+'">'+t+'</em></button>'}
 h+='</details><details><summary>练习设置</summary>';
 if(!we)h+=select('题库范围','tier',[['extreme','极限 37 题'],['weekly_extra','额外 22 题'],['all','全部 59 题']],o.tier);
 h+=select('只练某一步','layer',[[0,'全部，按顺序来'],...layers(we)],o.layer);
 h+=select('每天最多学几道新题','cap',[1,2,3,4,5,6,8,10].map(n=>[n,n+' 道']),k[o.section]);
 h+=select('每轮张数','limit',[[6,6],[8,8],[10,10],[15,15]],o.limit)+'</details>';
 h+=note(we?'想边走边听：随身听的播放范围选“WE 37 题”。':'想边走边听：随身听的播放范围选“SST 讲座要点”。');
 return h+(we?'<div class="sh-row">'+button('自由写一篇','essay')+button('旧版 38 题（只查阅）','legacy')+'</div>':'');
}
const layers=we=>we?[[1,'认八大家族'],[2,'家族两段锚点'],[3,'话题和立场'],[4,'论点和因果'],[5,'例子'],[6,'整篇']]:[[1,'听词认题'],[2,'中文逻辑'],[3,'英文要点'],[4,'整篇摘要']];
const famLine=zh=>{const f=data[0].families.find(f=>f.zh===zh);return f?f.p1.zh+' → '+f.p2.zh:''};

/* ---------- one topic: everything to read ---------- */
function topicPage(id){
 const cs=deck.filter(c=>c.topic===id),rows=records().cards,c0=cs[0],we=c0.section==='WE';
 let h='<h2>'+esc(c0.title)+'</h2>'+bars(C.stats(cs,rows,Date.now()))+'<div class="sh-row">'+button('背这道题','learn:'+id,true)+button('▶ 听范文','hear:'+id)+'</div>';
 h+='<div class="sh-steps">'+cs.map(c=>{const r=rows[c.id];return '<span class="'+(C.known(r)?'g':r&&r.weak?'w':C.begun(r)?'s':'')+'">'+esc(c.label||({recognise:'听词认题',zh:'中文逻辑',enA:'要点 A',enB:'要点 B',enC:'要点 C',enD:'要点 D'}[c.dim]||c.dim))+'</span>'}).join('')+'</div>';
 if(we){const t=data[2].topics.find(t=>'we:'+t.id===id),weak=new Set(cs.flatMap(c=>C.weakSlots(rows[c.id])));
  h+='<p class="sh-st">'+esc(t.stanceZh)+'<span lang="en">'+esc(t.stanceEn)+'</span></p>'+t.body.map((p,i)=>'<h3>第 '+(i+1)+' 段：'+esc(p.anchorZh)+(c0.own&&cs.find(c=>c.parts).own[i]?'<small>家族锚点是 '+esc(cs.find(c=>c.parts).own[i])+'</small>':'')+'</h3><ol class="sh-abc">'+'ABC'.split('').map(k=>'<li>'+esc(p.abc[k].zh)+'<span lang="en">'+esc(p.abc[k].en)+'</span></li>').join('')+'</ol>').join('');
  h+='<h3>范文</h3>'+sentences(cs.find(c=>c.dim==='all').parts,0,weak,new Set(),true)+note('标红的是上次没想起来的空。例子里的机构和比例是练习用的虚构内容。');
 }else{const s=data[1].cards.find(c=>c.id===id);
  h+='<p class="sh-st">'+esc(s.storyZh)+'<span lang="en">'+esc(s.cue)+'</span></p><ol class="sh-abc">'+s.facts.map(f=>'<li>'+esc(f.zh)+'<span lang="en">'+esc(f.en)+'</span></li>').join('')+'</ol>';
  const full=cs.find(c=>c.dim==='full');if(full)h+='<h3>范文</h3>'+(full.parts?sentences(full.parts,0,new Set(C.weakSlots(rows[full.id])),new Set(),true):line(s.answer,'en'));
  if(s.keywords&&s.keywords.length)h+='<h3>要拼对的词</h3><p class="sh-kw">'+s.keywords.map(k=>'<span lang="en">'+esc(k.en)+'<small>'+esc(k.zh)+'</small></span>').join('')+'</p>';
  if(s.similar&&s.similar.length)h+=note('容易混：'+s.similar.map(i=>(data[1].cards.find(c=>c.sourceId===i)||{}).titleZh).filter(Boolean).join('、'));
  h+=note(s.source+' · 来源描述，未核验录音');
 }
 return h+button('返回','menu');
}

/* ---------- sentences with blanks ----------
   lv 0 all shown; 1 Chinese + first letters; 2 Chinese only; 3 frame only. shown: blanks opened; miss: marked as missed */
const initials=s=>s.split(/\s+/).map(w=>w.replace(/[A-Za-z']+/,m=>m[0]+'_'.repeat(Math.min(5,m.length-1)))).join(' ');
function sentences(parts,lv,miss,shown,read){
 return '<div class="sh-es">'+parts.map(p=>'<div><p lang="en">'+p.segs.map(g=>{if(typeof g==='string')return '<span class="f">'+esc(g)+'</span>';
   const open=lv===0||shown.has(g.n)||shown.has('*'),cl='b'+(miss.has(g.n)?' m':'')+(open?' o':'');
   const tx=open?esc(g.en):(g.zh&&lv<3?'<i lang="zh-CN">'+esc(g.zh)+'</i>':'')+(lv===1?' '+esc(initials(g.en)):g.zh&&lv<3?'':'<u>'+'&nbsp;'.repeat(Math.min(22,Math.max(6,Math.round(g.en.length*.9))))+'</u>');
   return read?'<span class="'+cl+'">'+tx+'</span>':'<button class="'+cl+'" data-action="blank:'+g.n+'"'+(open?'':' aria-label="看这个空"')+'>'+tx+'</button>'}).join('')+'</p>'+
   (lv===0||shown.has('*')?(p.segs.some(g=>g.zh)?note(p.segs.filter(g=>g.zh).map(g=>g.zh).join(' / ')):p.note?note(p.note):''):lv<3&&p.note?note(p.note):'')+'</div>').join('')+'</div>';
}
const LV=['先读一遍','中文 + 首字母','只看中文','无提示'];
function blanksCard(x){
 const q=x.q,we=q.section==='WE',open=q.face>=2,intro=q.intro&&q.face===0;
 let h='<p class="sh-lv">'+[1,2,3].map(i=>'<i class="'+(i<=q.lv?'on':'')+'"></i>').join('')+'<span>'+(intro?LV[0]:LV[q.lv])+'</span></p><h2>'+esc(q.title)+'<small>'+esc(q.label||'')+'</small></h2>';
 if(we&&q.at!=null&&(q.lv<3||open||intro))h+='<p class="sh-an">锚点：'+esc(q.anchors[q.at])+(q.own[q.at]?'（家族锚点是 '+esc(q.own[q.at])+'）':'')+'</p>';
 if(we&&q.dim==='stance'&&(q.lv<3||open||intro))h+='<p class="sh-an">'+esc(q.family)+'家族 · 第 1 段 '+esc(q.anchors[0])+' · 第 2 段 '+esc(q.anchors[1])+'</p>';
 const miss=new Set(open?q.miss:q.intro?[]:q.weak);
 h+=sentences(q.parts,intro?0:q.lv,intro?new Set():miss,new Set(open?['*']:q.peek));
 if(intro)return h+'<div class="sh-foot">'+button('▶ 听','say')+button('遮住，试着背','cover',true)+'</div>';
 if(!open){h+=note((q.weak.length?'红框是上次没想起来的空。':'')+'先说出口，再翻开。卡住了可以点单个空看答案，会记作没想起来。');
  if(q.layer===4&&!we)h+='<details class="sh-type"><summary>想打字自测</summary><textarea data-draft>'+esc(q.draft||'')+'</textarea><small data-count>'+C.words(q.draft||'')+' / 50–70 词</small><label>用自己的本题录音（可选）<input type="file" accept="audio/*" data-audio></label>'+(localAudio&&localAudio.topic===q.topic?'<audio controls src="'+esc(localAudio.url)+'"></audio>':'')+'</details>';
  return h+'<div class="sh-foot">'+button('翻开核对','flip',true)+'</div>'}
 h+=note('没想起来的空，点一下标红。');
 if(q.draft)h+='<p class="sh-draft">'+esc(q.draft)+'</p>';
 return h+'<div class="sh-foot">'+button('▶ 听','say')+button('没记住','g1',false,'bad')+(q.miss.length?button('记住大半（错 '+q.miss.length+' 空）','g2',true):button('都记住了','g3',true))+'</div>';
}

/* ---------- choice and plain recall cards ---------- */
function cardView(x){
 const q=x.q,done=q.receipt,sst=q.section==='SST';
 let h='<div class="sh-prog"><i style="width:'+Math.min(100,(x.n-1)/x.opts.limit*100)+'%"></i></div>'+note(x.n+' / '+x.opts.limit+'　'+(sst?'SST 听力摘要':'WE 大作文')+(x.opts.early?' · 提前练，不改复习时间':'')+(flash?'　上一张：'+flash:''));
 if(q.parts)return h+blanksCard(x);
 h+='<h2>'+esc(q.prompt)+'</h2>';
 if(q.opts){
  if(sst&&q.layer===1)h+='<div class="sh-row">'+button('▶ 听识别词','listen')+(q.textCue||done?'':button('显示英文识别词','hint'))+'</div>'+(q.textCue||done?line(q.cue,'en'):'');
  if(!done)h+='<div class="sh-options">'+q.opts.map((t,i)=>button(t,'pick'+i)).join('')+'</div>';
 }else{
  if(sst&&q.layer===3&&q.face>=1)h+=line(q.zh||q.story);
  const reveal=q.face>=2;
  if(!done&&!reveal){
   if(sst&&q.layer===3&&q.face===0)h+=note('先口头回忆，卡住了再看中文。');
   if(q.layer===2&&q.topic==='sst:111116'&&q.story.split('→').length===3)
    h+=note('可选：依讲座的时间线点选，点已选项可撤销。')+(q.order||[]).map((j,i)=>button(q.parts3[j],'undo'+i)).join('')+(q.parts3||[]).map((t,i)=>(q.order||[]).includes(i)?'':button(t,'sort'+i)).join('');
   h+='<div class="sh-row">'+(sst&&q.layer===2?button('改用选择题','storychoice'):'')+(sst&&q.layer===3&&q.face===1?button('看英文首词','wordhint'):'')+(sst&&q.layer===3&&q.face===0?button('看中文提示','peekzh'):'')+'</div>'+(q.hinted&&sst&&q.layer===3?line(q.answer.split(/\s+/)[0]+' …','en'):'');
   h+='<div class="sh-foot">'+button('翻开核对','flip',true)+'</div>'}
  if(reveal&&!done)h+='<div class="sh-feedback">'+line(q.answer)+'</div>'+note('意思对就算，不用一字不差。')+'<div class="sh-foot">'+(sst&&q.layer===3?button('▶ 听','listen'):'')+button('没记住','g1',false,'bad')+button('部分','g2')+button('记住了','g3',true)+'</div>';
 }
 if(done)h+='<div class="sh-feedback">'+note(done.grade===1?'选错了，正确答案是：':'选对了')+line(q.answer)+(q.detail?line(q.detail):'')+(q.cue&&q.layer===1?line(q.cue+' → '+q.title):'')+(q.layer===1&&q.story?line(q.story):'')+'</div><div class="sh-foot">'+button(x.n>=x.opts.limit?'本轮完成':'下一张','next',true)+'</div>';
 return h;
}
let shownAt='';
function render(){
 if(!screen||!deck)return;const x=session(),card=page==='card'&&x.q,id=page.startsWith('topic:')?page.slice(6):'';
 const top=card?x.q.op+x.q.face:page;
 const scroll=top===shownAt?screen.scrollTop:0;shownAt=top;
 screen.innerHTML='<div class="sh-panel"><header>'+(card||id||page==='essay'?button('‹ 返回','menu'):'<h1>研习阁</h1>')+button('退出','close')+'</header><main>'+(card?cardView(x):id?topicPage(id):page==='essay'?essayPage():dashboard(x))+'</main><div role="status" aria-live="polite"></div></div>';
 screen.scrollTop=scroll;
}
function essayPage(){const v=session().essayDraft||'';return '<h2>自由作文</h2>'+note('按自己的题目写作。此处只统计词数，不评分。')+'<textarea data-essay>'+esc(v)+'</textarea><small data-count>'+C.words(v)+' / 200–300 词</small>'}
function advance(x){
 const o=x.opts;
 if(x.n>=o.limit){x.q=null;page='home';setTimeout(()=>report('这一轮练完了。'),60);return}
 const rows=records().cards,c=C.schedule(deck,rows,Object.assign({},o,{cap:cfg()[o.section]+(o.extra||0)}),x,Date.now());
 if(!c){const one=o.topic;x.q=null;o.topic='';page='home';setTimeout(()=>report(o.wrong?'没有薄弱的了。':one?'这道题现在能练的都练了，过几分钟再来巩固。':'现在没有要练的：刚学的过几分钟会再来。也可以提前练，或者再学一道新题。'),60);return}
 x.q=C.issue(c,deck,rows[c.id]);if(c.topic==='sst:111116'&&c.layer===2){x.q.parts3=C.shuffle(c.story.split('→'));x.q.order=[]}
 x.n++;x.recent=[...x.recent,c.id].slice(-3);page='card';
}
const wait=ms=>ms<90*60000?Math.max(1,Math.round(ms/60000))+' 分钟后':ms<20*3600000?Math.round(ms/3600000)+' 小时后':Math.max(1,Math.round(ms/86400000))+' 天后';
function answer(x,g,chosen){const q=x.q;if(!q||q.receipt)return;
 const state=records();q.receipt=C.submit(state,q,g,Date.now(),x.opts.early,PLAN.grade);if(chosen!=null)q.chosen=chosen;ls().set(C.key,state);
 const r=state.cards[q.id];flash=(g===1?'没记住':g===2?'部分记住':'记住了')+(q.receipt.formal&&r.fs?'，'+wait(r.fs.due-Date.now())+'再见':'')}
function sayCard(q){
 if(!window.PTE)return;
 if(q.parts){const id=q.topic.split(':')[1],text=q.answer;
  if(q.section==='WE'&&q.dim==='all'){sayTopic(q.topic);return}
  if(q.section==='SST'){PTE.sayKey('ssnd','1sst-'+id,text);return}
  PTE.speak(text);return}
 const t=q.layer===1?q.cue:q.answer,id=String(q.topic||'').split(':')[1]||'';
 if(q.layer===1&&PTE.sayKey)PTE.sayKey('snd','1sstc-'+id,t);else PTE.speak(t);
}
function sayTopic(topic){const id=topic.split(':')[1],key=topic.startsWith('we:')?PTE.listenKey&&PTE.listenKey('we-'+id):'1sst-'+id,c=deck.find(c=>c.topic===topic&&(c.dim==='all'||c.dim==='full'));
 if(!c){const f=deck.filter(c=>c.topic===topic&&c.layer===3).map(c=>c.answer).join(' ');PTE.sayKey('snd','1sst-'+id,f);return}
 if(key)PTE.sayKey('ssnd',key,c.answer);else PTE.speak(c.answer)}
function click(e){
 const b=e.target.closest('[data-action]');if(!b||busy)return;const a=b.dataset.action;
 if(a==='close'){close();return}
 if(a==='menu'){if(window.PTE)PTE.stopSay();page='home';flash='';render();return}
 if(a==='resume'){page='card';render();return}
 if(a.startsWith('topic:')){page=a;render();return}
 if(a.startsWith('hear:')){sayTopic(a.slice(5));return}
 if(a==='legacy'){close();QUIZ.open('book:m-essay-38');return}
 if(a==='essay'){page='essay';render();return}
 if(a==='listen'||a==='say'){const q=session().q;if(q)sayCard(q);return}
 write(x=>{const q=x.q;
  const go=o=>{Object.assign(x.opts,{wrong:false,early:false,extra:0},o);x.n=0;x.recent=[];flash='';advance(x)};
  if(a==='WE'||a==='SST'){if(x.opts.section!==a){x.opts=Object.assign(defaults(),{section:a,tier:a==='WE'?'':'extreme',limit:x.opts.limit});x.q=null;x.recent=[]}return}
  if(a==='scope0'){x.opts.topic='';x.opts.layer=0;x.q=null;return}
  if(a==='start'){go({});return}
  if(a==='wrong'||a==='early'){go({[a]:true});return}
  if(a==='more'){go({extra:Math.max(0,C.newToday(deck,records().cards,x.opts.section,Date.now())-cfg()[x.opts.section])+1});return}
  if(a.startsWith('learn:')){const t=a.slice(6),c=deck.find(c=>c.topic===t);x.opts.section=c.section;x.opts.tier=c.section==='SST'?(x.opts.tier==='all'?'all':c.tier):'';go({topic:t,layer:0});return}
  if(!q)return;
  if(a==='next'&&q.receipt){advance(x);return}
  if(q.receipt)return;
  if(a==='cover'){q.face=1;return}
  if(a.startsWith('blank:')&&q.parts){const n=a.slice(6);if(q.face>=2)q.miss=q.miss.includes(n)?q.miss.filter(v=>v!==n):[...q.miss,n];else{if(!q.peek.includes(n))q.peek.push(n);if(!q.miss.includes(n))q.miss.push(n)}return}
  if(a==='storychoice'&&q.layer===2&&!q.opts){q.opts=C.shuffle([q.answer,...C.shuffle(deck.filter(c=>c.section==='SST'&&c.layer===2&&c.answer!==q.answer)).slice(0,3).map(c=>c.answer)]);q.method='choice';q.hinted=true;return}
  if(a==='wordhint'&&q.layer===3&&q.face===1){q.hinted=true;return}
  if(a==='hint'){q.textCue=true;return}
  if(a==='peekzh'){q.face=1;return}
  if(a==='flip'){q.face=2;return}
  if(a.startsWith('sort')||a.startsWith('undo')){const i=Number(a.slice(4));if(a.startsWith('undo'))q.order.splice(i,1);else if(!q.order.includes(i))q.order.push(i);
   if(q.order.length===3){const correct=q.order.map(j=>q.parts3[j]).join('→')===q.story;q.method='choice';answer(x,correct?3:1)}return}
  if(a.startsWith('pick')&&q.opts){const i=Number(a.slice(4));answer(x,q.opts[i]===q.answer?3:1,i);return}
  if(/^g[123]$/.test(a)&&!q.opts&&q.face===2){let g=Number(a[1]);if(g===3&&q.miss&&q.miss.length)g=2;
   if(g===1&&q.parts&&!q.miss.length)q.miss=q.parts.flatMap(p=>p.segs).filter(s=>s.n).map(s=>s.n);answer(x,g);advance(x)}
 });
}
async function open(){
 if(screen)return;screen=document.createElement('section');screen.id='studyHall';screen.setAttribute('aria-label','专项背诵');document.body.appendChild(screen);
 screen.innerHTML='<div class="sh-panel">正在读取专项资料…</div>';page='home';flash='';
 screen.addEventListener('click',click);
 screen.addEventListener('toggle',e=>{if(e.target.matches&&e.target.matches('.sh-list'))listOpen=e.target.open},true);
 screen.addEventListener('change',e=>{if(e.target.hasAttribute('data-audio')){const f=e.target.files[0],q=session().q;if(f&&q){forgetAudio();localAudio={topic:q.topic,url:URL.createObjectURL(f)};render()}return}if(!e.target.dataset.select)return;const k=e.target.dataset.select,val=e.target.value;
  if(k==='cap'){write(x=>{ls().set(C.cfgKey,Object.assign({},ls().get(C.cfgKey,{}),{[x.opts.section]:Number(val)}))});return}
  write(x=>{x.opts[k]=k==='limit'||k==='layer'?Number(val):val;if(k==='tier'){x.opts.topic='';x.opts.layer=0}if(k!=='limit'){x.q=null;x.n=0;x.recent=[]}})});
 screen.addEventListener('input',e=>{if(!e.target.matches('textarea'))return;const text=e.target.value;screen.querySelector('[data-count]').textContent=C.words(text)+(e.target.hasAttribute('data-draft')?' / 50–70 词':' / 200–300 词');if(e.target.hasAttribute('data-essay')){const x=session();x.essayDraft=text;ls().set(C.sessionKey,x)}if(e.target.hasAttribute('data-draft')){const x=session();if(x.q&&!x.q.receipt){x.q.draft=text;ls().set(C.sessionKey,x)}}});
 try{await load();
  // a question left open by an earlier version, or one whose card is gone, is dealt again
  const x=session(),c=x.q&&deck.find(c=>c.id===x.q.id);
  if(x.q&&(!c||x.q.receipt||c.semantic!==x.q.semantic||!!c.parts!==!!(x.q.parts&&x.q.lv)))CilingStore.atomic(()=>{if(x.q.receipt&&!x.q.parts&&c)return;x.q=null;ls().set(C.sessionKey,x)});
  render()}
 catch(e){loading=null;if(screen)screen.innerHTML='<div class="sh-panel">资料加载失败。'+button('关闭后重试','close')+'</div>'}
}
async function load(){loading=loading||Promise.all(['we-v4.2.1-confirmed','sst-v1','we-v1'].map(async n=>{const r=await fetch('materials/'+n+'.json');if(!r.ok)throw Error(n);return r.json()}));data=await loading;deck=deck||C.makeDeck(...data)}
// for the home page: both boards at a glance
function summary(){if(!deck)return null;const rows=records().cards,now=Date.now();return{SST:C.stats(own('SST','extreme'),rows,now),WE:C.stats(own('WE'),rows,now)}}
window.addEventListener('ciling-rollback',()=>{busy=false;page=page==='card'?'card':'home';render();report('本次保存失败，已恢复上次记录。')});
window.StudyHall={open,load,summary};
})();
