(function(){
'use strict';
const C=StudyCore,ls=()=>CilingStore.ls;
const defaults=()=>({section:'SST',tier:'extreme',topic:'',layer:0,wrong:false,early:false,limit:8});
const session=()=>ls().get(C.sessionKey,{opts:defaults(),recent:[],n:0,q:null});
const records=()=>ls().get(C.key,{schema:1,cards:{}});
let screen=null,deck,loading,menu=true,busy=false;
const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const button=(label,action,main=false)=>'<button class="'+(main?'sh-primary':'')+'" data-action="'+action+'">'+esc(label)+'</button>';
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
function close(){forgetAudio();if(window.PTE)PTE.stopSay();if(screen){screen.remove();screen=null}}
function group(o){return deck.filter(c=>c.section===o.section&&(!o.tier||o.tier==='all'||o.tier===c.tier)&&(!o.topic||o.topic===c.topic))}
function select(label,id,values,current){return '<label>'+esc(label)+'<select data-select="'+id+'">'+values.map(([v,t])=>'<option value="'+esc(v)+'"'+(String(v)===String(current)?' selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label>'}
function dashboard(x){
 const o=x.opts,rows=records().cards,unit=group(o),we=o.section==='WE';
 const topics=group(Object.assign({},o,{topic:''})).filter(c=>c.layer===1);
 let h='<nav>'+button('WE 大作文','WE',we)+button('SST 听力摘要','SST',!we)+'</nav>';
 h+=line(we?'从第二段锚点找家族，再回忆第一段。气候题按设问顺序。':'先用识别词辨认讲座，再回忆中文逻辑和三组英文信息。');
 h+=note(we?'V4.2.1 顺序修订 · 八大家族已确认。37 题逐题冻结稿待补齐。':'V0.9.2 试背稿 · 37 道极限、22 道额外周预测。尚未通过真题录音或官方评分验证。');
 if(!we)h+=select('题库范围','tier',[['extreme','极限 37 题'],['weekly_extra','额外周预测 22 题'],['all','全部 59 题']],o.tier);
 h+=select(we?'家族':'题目','topic',[['','混合练习'],...topics.map(c=>[c.topic,c.title])],o.topic);
 h+=select('学习环节','layer',[[0,'先识别，再主动回忆'],[1,'识别选择'],[2,we?'段落锚点':'中文逻辑'],...we?[]:[[3,'英文信息分组'],...(o.tier==='weekly_extra'?[]:[[4,'摘要还原']])]],o.layer);
 h+=select('每轮张数','limit',[[6,6],[8,8],[10,10]],o.limit);
 const counts=unit.filter(c=>rows[c.id]&&rows[c.id].fs&&rows[c.id].fs.due<=Date.now()).length;
 h+=line('已识别 '+unit.filter(c=>c.layer===1&&rows[c.id]&&rows[c.id].fs&&rows[c.id].fs.c>0).length+' / '+topics.filter(c=>!o.topic||o.topic===c.topic).length+'　到期 '+counts+'　薄弱 '+unit.filter(c=>rows[c.id]&&rows[c.id].weak).length);
 return h+(x.q?button('继续上次 · '+(x.q.layer===1?'识别练习':x.q.title),'resume',true):'')+button('开始本轮','start',!x.q)+button('只练薄弱点','wrong')+button('提前练习','early')+(we?button('旧版参考 · 38 题原词书（只查阅，不进复习）','legacy')+button('自由作文 · 200–300 词','essay'):'');
}
function cardView(x){
 const q=x.q,done=q.receipt,sst=q.section==='SST';
 let h=note(x.n+' / '+x.opts.limit+'　'+(sst?'SST 听力摘要':'WE 大作文')+(x.opts.early?' · 提前练习':''))+'<h2>'+esc(q.prompt)+'</h2>';
 if(q.opts){
  if(sst&&q.layer===1)h+=button('听识别词','listen')+button('显示英文识别词','hint')+(q.textCue||done?line(q.cue,'en'):'');
  if(!done)h+='<div class="sh-options">'+q.opts.map((t,i)=>button(t,'pick'+i)).join('')+'</div>';
 }else{
  if(sst&&q.layer>=3&&q.face===0)h+=note('先口头回忆；按需展开中文，再翻到英文核对。');
  if(sst&&q.face>=1&&q.layer>=3)h+=line(q.story);
  if(q.layer===4&&!done)h+='<label>使用我自己的本题录音（可选）<input type="file" accept="audio/*" data-audio></label>'+(localAudio&&localAudio.topic===q.topic?'<audio controls src="'+esc(localAudio.url)+'"></audio>':'');
  if(q.layer===4&&!done)h+='<label>可选：写下摘要<textarea data-draft>'+esc(q.draft||'')+'</textarea></label><small data-count>'+C.words(q.draft||'')+' / 50–70 词</small>';
  const reveal=q.face>=2;
  if(!done&&!reveal){if(sst&&q.layer===2)h+=button('改用选择题辨认中文链','storychoice');if(sst&&q.layer===3&&q.face===1)h+=button('需要英文首词提示','wordhint')+(q.hinted?line(q.answer.split(/\s+/)[0],'en'):'');if(q.layer===2&&q.topic==='sst:111116'&&q.story.split('→').length===3){
    h+=note('可选：依讲座的时间线点选，点已选项可撤销。')+(q.order||[]).map((j,i)=>button(q.parts[j],'undo'+i)).join('')+(q.parts||[]).map((t,i)=>(q.order||[]).includes(i)?'':button(t,'sort'+i)).join('');
   }
   h+=button(sst&&q.layer>=3&&q.face===0?'翻到中文逻辑':'翻面核对','flip',true)}
  if(reveal&&!done)h+=line(q.answer)+note('按翻面前的回忆自评；同义表达也可以。')+button('✓ 记住了','g3',true)+button('部分记住','g2')+button('× 没记住','g1');
 }
 if(done){h+='<div class="sh-feedback">'+note(done.kind==='choice'?(done.grade===1?'再辨认一次':'选对了'):'已记下自评')+line(q.answer)+(q.detail?line(q.detail):'')+(q.cue&&q.layer===1?line(q.cue+' → '+q.title):'')+note(done.formal?'已安排此知识点的复习':'此次为练习，复习间隔保持原值')+'</div>'+button(x.n>=x.opts.limit?'本轮完成':'下一张','next',true)}
 if((done||q.face>=2)&&sst&&q.layer>=3)h+=button('听英文','listen');
 if((done||q.face>=2)&&q.source)h+=note(q.source+' · 来源描述，未核验录音');
 return h+button('返回研习阁','menu');
}
function render(){
 if(!screen||!deck)return;const x=session();
 screen.innerHTML='<div class="sh-panel"><header><h1>研习阁</h1>'+button('退出','close')+'</header><main>'+(menu||!x.q?dashboard(x):cardView(x))+'</main><div role="status" aria-live="polite"></div></div>';
}
function advance(x){
 if(x.n>=x.opts.limit){x.q=null;menu=true;return}
 const c=C.schedule(deck,records().cards,x.opts,x,Date.now());
 if(!c){x.q=null;menu=true;setTimeout(()=>report('当前范围已练完。新题请先完成识别；也可切换范围或提前练习。'),100);return}
 x.q=C.issue(c,deck);if(c.topic==='sst:111116'&&c.layer===2){x.q.parts=C.shuffle(c.story.split('→'));x.q.order=[]}
 x.n++;x.recent=[...x.recent,c.id].slice(-3);menu=false;
}
function answer(x,g,chosen){const q=x.q;if(!q||q.receipt)return;
 const state=records();q.receipt=C.submit(state,q,g,Date.now(),x.opts.early,PLAN.grade);if(chosen!=null)q.chosen=chosen;ls().set(C.key,state)}
function click(e){
 const b=e.target.closest('[data-action]');if(!b||busy)return;const a=b.dataset.action;
 if(a==='close'){close();return}if(a==='menu'||a==='resume'){menu=a==='menu';render();return}
 if(a==='legacy'){close();QUIZ.open('book:m-essay-38');return}
 if(a==='essay'){screen.querySelector('main').innerHTML='<h2>自由作文</h2>'+note('按自己的题目写作。此处只统计词数，不评分。')+'<textarea data-essay></textarea><small data-count>0 / 200–300 词</small>'+button('返回','menu');const field=screen.querySelector('[data-essay]');field.value=session().essayDraft||'';screen.querySelector('[data-count]').textContent=C.words(field.value)+' / 200–300 词';return}
 if(a==='listen'){const q=session().q;if(q){const t=q.layer===1?q.cue:q.answer;
  // 3.4.0: the recorded cue / model answer when there is one, else the system voice
  const id=String(q.topic||'').split(':')[1]||'',it=PTE.listenItem&&PTE.listenItem('1sst-'+id),
    key=q.layer===1?['snd','1sstc-'+id]:it&&String(t||'').trim()&&String(it[2]).endsWith(String(t).trim())?['ssnd','1sst-'+id]:null;
  if(key&&PTE.sayKey)PTE.sayKey(key[0],key[1],t);else if(PTE.NATIVE||window.speechSynthesis)PTE.speak(t);else report('此设备没有合成语音，可显示英文识别词。')}return}
 write(x=>{const q=x.q;
  if(a==='WE'||a==='SST'){if(x.opts.section!==a){x.opts=Object.assign(defaults(),{section:a,tier:a==='WE'?'':'extreme'});x.q=null;x.recent=[]}return}
  if(['start','wrong','early'].includes(a)){x.opts.wrong=a==='wrong';x.opts.early=a==='early';x.n=0;x.recent=[];advance(x);return}
  if(!q)return;
  if(a==='next'&&q.receipt){advance(x);return}
  if(q.receipt)return;
  if(a==='storychoice'&&q.layer===2&&!q.opts){q.opts=C.shuffle([q.answer,...C.shuffle(deck.filter(c=>c.section==='SST'&&c.layer===2&&c.answer!==q.answer)).slice(0,3).map(c=>c.answer)]);q.method='choice';q.hinted=true;return}
  if(a==='wordhint'&&q.layer===3&&q.face===1){q.hinted=true;return}
  if(a==='hint'){q.textCue=true;return}
  if(a==='flip'){q.face=q.section==='SST'&&q.layer>=3&&q.face===0?1:2;return}
  if(a.startsWith('sort')||a.startsWith('undo')){const i=Number(a.slice(4));if(a.startsWith('undo'))q.order.splice(i,1);else if(!q.order.includes(i))q.order.push(i);
   if(q.order.length===3){const correct=q.order.map(j=>q.parts[j]).join('→')===q.story;q.method='choice';answer(x,correct?3:1)}return}
  if(a.startsWith('pick')&&q.opts){const i=Number(a.slice(4));answer(x,q.opts[i]===q.answer?3:1,i);return}
  if(/^g[123]$/.test(a)&&!q.opts&&q.face===2)answer(x,Number(a[1]));
 });
}
async function open(){
 if(screen)return;screen=document.createElement('section');screen.id='studyHall';screen.setAttribute('aria-label','专项背诵');document.body.appendChild(screen);
 screen.innerHTML='<div class="sh-panel">正在读取专项资料…</div>';menu=true;
 screen.addEventListener('click',click);
 screen.addEventListener('change',e=>{if(e.target.hasAttribute('data-audio')){const f=e.target.files[0],q=session().q;if(f&&q){forgetAudio();localAudio={topic:q.topic,url:URL.createObjectURL(f)};render()}return}if(!e.target.dataset.select)return;const k=e.target.dataset.select,val=e.target.value;write(x=>{x.opts[k]=k==='limit'||k==='layer'?Number(val):val;if(k==='tier'){x.opts.topic='';x.opts.layer=0}x.q=null;x.n=0;x.recent=[]})});
 screen.addEventListener('input',e=>{if(!e.target.matches('textarea'))return;const text=e.target.value;screen.querySelector('[data-count]').textContent=C.words(text)+(e.target.hasAttribute('data-draft')?' / 50–70 词':' / 200–300 词');if(e.target.hasAttribute('data-essay')){const x=session();x.essayDraft=text;ls().set(C.sessionKey,x)}if(e.target.hasAttribute('data-draft')){const x=session();if(x.q&&!x.q.receipt){x.q.draft=text;ls().set(C.sessionKey,x)}}});
 try{loading=loading||Promise.all(['we-v4.2.1-confirmed','sst-v0.9.2'].map(async n=>{const r=await fetch('materials/'+n+'.json');if(!r.ok)throw Error(n);return r.json()}));deck=deck||C.makeDeck(...await loading);render()}
 catch(e){loading=null;if(screen)screen.innerHTML='<div class="sh-panel">资料加载失败。'+button('关闭后重试','close')+'</div>'}
}
window.addEventListener('ciling-rollback',()=>{busy=false;render();report('本次保存失败，已恢复上次记录。')});
window.StudyHall={open};
})();
