/* TPL — 背模板 (3.1). Spoken / written answer templates learned one sentence at a time, without typing.
   Each sentence is a card that climbs five levels of fading cues (提示逐渐消失):
     0 熟悉  the whole sentence, read along
     1 挖词  key words hidden
     2 首字母 only first letters
     3 开头  the sentence's role and its first two words
     4 熟练  as 3, with long gaps
   Say it aloud first, then tap 看答案 and judge yourself: 记住了 climbs a level, 没记住 drops one. Review times come from the
   same FSRS model as the words (PLAN.grade). Cards show up in their own page (首页 → 背模板) and between quiz questions.
   Storage pte-tpl: {on:{id:0|1}, c:{cardId:{lv, fs, at}}, day:{d, nw}, per} — synced card by card (newest wins). */
(function(){
'use strict';
const $=id=>document.getElementById(id);
let A=null,DATA=null,LOADING=null;
const LV=['熟悉','挖词','首字母','开头','熟练'];
const esc=s=>A.esc(String(s==null?'':s));
const NOW=()=>Date.now();
const dayKey=()=>window.PLAN&&PLAN.dayKey?PLAN.dayKey():new Date().toISOString().slice(0,10);
function load(){if(DATA)return Promise.resolve(DATA);return LOADING||(LOADING=fetch('materials/templates.json').then(r=>r.json()).then(j=>DATA=j).catch(()=>{LOADING=null;return null}))}
function st(){const v=A.LS.get('pte-tpl',null)||{};v.on=v.on||{};v.c=v.c||{};v.day=v.day&&v.day.d===dayKey()?v.day:{d:dayKey(),nw:0};v.per=v.per||8;return v}
function save(v){A.LS.set('pte-tpl',v)}
const isOn=(v,t)=>v.on[t.id]!=null?!!v.on[t.id]:!!t.on;
function cards(){const v=st(),out=[];if(!DATA)return out;
  for(const t of DATA.templates){if(!isOn(v,t))continue;t.s.forEach(([role,text],i)=>out.push({id:t.id+':'+i,t,i,role,text,rec:v.c[t.id+':'+i]||null}))}return out}
// what to show next: due cards first (most overdue), then new ones up to today's limit, in template order
function nextCards(n,allowNew){const v=st(),now=NOW(),cs=cards();
  const due=cs.filter(c=>c.rec&&c.rec.fs&&(c.rec.fs.due||0)<=now).sort((a,b)=>a.rec.fs.due-b.rec.fs.due);
  const out=due.slice(0,n);
  if(out.length<n&&allowNew!==false){const left=Math.max(0,v.per-v.day.nw);for(const c of cs){if(out.length>=n||out.filter(x=>!x.rec).length>=left)break;if(!c.rec)out.push(c)}}
  return out}
function counts(){const v=st(),now=NOW(),cs=cards();let due=0,fresh=0,done=0;
  for(const c of cs){if(!c.rec)fresh++;else{if((c.rec.fs.due||0)<=now)due++;if(c.rec.lv>=3)done++}}
  return{due,fresh,done,total:cs.length,newLeft:Math.max(0,v.per-v.day.nw)}}

/* ---------- cues ---------- */
const STOP=new Set('the a an of to in on for and or is are be by as at it its this that with from will can which there these those we our has have about also than more most such then into'.split(' '));
// split into placeholder chips and words; key words (hidden at level 1) are picked the same way every time for one card
function parts(text){const out=[];text.replace(/\{([^}]*)\}|([A-Za-z][A-Za-z'’\-\/]*)|([^A-Za-z{]+)/g,(m,ph,wd,other)=>{out.push(ph!=null?{ph}:wd!=null?{w:wd}:{x:other});return ''});return out}
function hash(s){let h=2166136261;for(const c of s){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return h>>>0}
function keyIdx(card,ps){const ws=ps.map((p,i)=>p.w&&p.w.length>=4&&!STOP.has(p.w.toLowerCase())?i:-1).filter(i=>i>=0);
  const want=Math.max(1,Math.round(ws.length*0.5)),h=hash(card.id);return new Set(ws.map((i,k)=>[i,(h>>>(k%24))^(k*2654435761)]).sort((a,b)=>(a[1]>>>0)-(b[1]>>>0)).slice(0,want).map(x=>x[0]))}
const chip=ph=>`<span class="tp-ph">${esc(ph)}</span>`;
function showFull(card,mark){const ps=parts(card.text),keys=mark?keyIdx(card,ps):null;
  return ps.map((p,i)=>p.ph!=null?chip(p.ph):p.w?(keys&&keys.has(i)?`<b class="tp-k">${esc(p.w)}</b>`:esc(p.w)):esc(p.x)).join('')}
function cue(card,lv){const ps=parts(card.text);
  if(lv<=0)return showFull(card,false);
  if(lv===1){const keys=keyIdx(card,ps);return ps.map((p,i)=>p.ph!=null?chip(p.ph):p.w?(keys.has(i)?`<span class="tp-gap">${'_'.repeat(Math.min(10,p.w.length))}</span>`:esc(p.w)):esc(p.x)).join('')}
  if(lv===2)return ps.map(p=>p.ph!=null?chip(p.ph):p.w?`<span class="tp-fl">${esc(p.w[0])}<i>${'_'.repeat(Math.min(6,Math.max(1,p.w.length-1)))}</i></span>`:esc(p.x.replace(/[^\s,.!?;:]/g,''))).join('')
  let lead='',n=0;for(const p of ps){if(n>=2)break;if(p.ph!=null){lead+='＿';continue}if(p.w)n++;lead+=p.w||p.x}
  return `${esc(lead.trim())} <span class="tp-gap">…</span>`}
const spoken=t=>t.replace(/\{[^}]*\}/g,'…').replace(/\s*\/\s*/g,' or ');

/* ---------- one card ---------- */
// render(card, box, done(result)) — result: 'up' | 'down' | 'read'
function render(card,box,done,opt){opt=opt||{};const lv=card.rec?card.rec.lv:0,prev=card.i>0?card.t.s[card.i-1][1]:'';
  let shown=lv===0;
  const draw=()=>{box.innerHTML=`<div class="tp-card">
    <div class="tp-hd"><span>${esc(card.t.name)}</span><span>${card.i+1}/${card.t.s.length} · ${LV[lv]}</span></div>
    ${lv>=2&&prev?`<div class="tp-prev">接上句：…${esc(prev.replace(/\{[^}]*\}/g,'＿').split(' ').slice(-5).join(' '))}</div>`:''}
    <div class="tp-role2">${esc(card.role)}</div>
    <div class="tp-tx">${shown?showFull(card,lv>0):cue(card,lv)}</div>
    ${lv===0?`<div class="tp-tip">先听一遍，跟着读出来。这一阶段只要熟悉，下次开始挖空。</div>`:shown?'':`<div class="tp-tip">先把整句说出来，再看答案。</div>`}
    <div class="tp-bt">${lv===0?`<button class="ib" data-say>▶ 朗读</button><button class="ib pri" data-read>读熟了</button>`:
      !shown?`<button class="ib" data-say>▶</button><button class="ib pri" data-show>看答案</button>`:
      `<button class="ib" data-say>▶</button><button class="ib tp-no" data-no>没记住</button><button class="ib pri" data-yes>记住了</button>`}</div>
    ${opt.skip?`<div class="tp-skip"><button class="ib" data-skip>跳过，回到刷题</button></div>`:''}</div>`};
  draw();
  box.onclick=e=>{const t=e.target;
    if(t.closest('[data-say]')){if(A.speak)A.speak(spoken(card.text));return}
    if(t.closest('[data-show]')){shown=true;draw();return}
    if(t.closest('[data-skip]')){done('skip');return}
    const r=t.closest('[data-read]')?'read':t.closest('[data-yes]')?'up':t.closest('[data-no]')?'down':null;
    if(r){grade(card,r);done(r)}}}
function grade(card,r){const v=st(),now=NOW(),old=v.c[card.id],P=window.PLAN;
  const g=r==='down'?1:3,fs=P&&P.grade?P.grade(old&&old.fs,g,now).card:{due:now+(g===1?5:60)*60000};
  const lv=old?(r==='up'?Math.min(4,old.lv+1):r==='down'?Math.max(1,old.lv-1):old.lv):1;
  if(!old)v.day.nw++;v.c[card.id]={lv,fs,at:now};save(v);window.dispatchEvent(new Event('tpl-change'))}

/* ---------- between quiz questions ---------- */
let since=0;
// called after each answered quiz question: true when a template break is due (about every 6 questions in 大杂烩, 9 elsewhere)
function tick(scope){if(!DATA){load();return false}since++;const gap=scope==='ALL'?6:9;if(since<gap)return false;
  const c=counts();if(!c.due&&!(c.fresh&&c.newLeft))return false;since=0;return true}
function interstitial(onEnd){const list=nextCards(counts().due>=4?2:1);if(!list.length){onEnd();return}
  const m=document.createElement('div');m.className='gm-modal tp-modal';m.innerHTML='<div class="gm-reveal tp-wrap"><div class="tp-ttl">🗣 背模板 · 小憩</div><div class="tp-box"></div></div>';document.body.appendChild(m);
  let k=0;const box=m.querySelector('.tp-box');
  const nxt=r=>{k++;if(r==='skip'||k>=list.length){m.remove();onEnd();return}render(list[k],box,nxt,{skip:true})};
  render(list[0],box,nxt,{skip:true})}

/* ---------- the page ---------- */
const CSS=`
.tp-card{text-align:left}.tp-hd{display:flex;justify-content:space-between;gap:8px;font-size:12.5px;color:var(--sub)}.tp-hd span:first-child{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tp-prev{margin-top:8px;font-size:13px;color:var(--sub);font-family:Inter,sans-serif}
.tp-role2{margin-top:10px;font:700 12px "Noto Sans SC",sans-serif;color:#7a3fc4}
.tp-tx{margin:6px 0 10px;font:500 19px/1.6 Inter,"Noto Sans SC",sans-serif;color:var(--ink);overflow-wrap:anywhere}
.tp-ph{display:inline-block;font:600 13px "Noto Sans SC",sans-serif;color:#2f6f4a;background:#e3f3e8;border-radius:6px;padding:0 6px;margin:0 2px;line-height:22px;vertical-align:1px}
.tp-gap{color:#c07a10;letter-spacing:1px;font-weight:700}.tp-k{color:#c07a10}.tp-fl{white-space:nowrap}.tp-fl i{font-style:normal;color:var(--sub);letter-spacing:1px}
.tp-role{display:inline-block;font:700 13px "Noto Sans SC",sans-serif;color:#fff;background:#7a3fc4;border-radius:6px;padding:0 6px}
.tp-tip{font-size:12.5px;color:var(--sub);margin-bottom:8px}
.tp-bt{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}.tp-bt .ib{height:44px;min-width:56px}.tp-bt .pri{flex:1;max-width:200px}.tp-no{color:#c0392b}
.tp-skip{text-align:center;margin-top:10px}.tp-skip .ib{height:34px;font-size:13px}
.tp-wrap{max-width:460px}.tp-ttl{font:700 15px "Noto Sans SC",sans-serif;margin-bottom:6px}
#tp .panel{max-height:none;height:100%;border-radius:0;display:flex;flex-direction:column;padding-bottom:0}
#tpScroll{flex:1;overflow-y:auto;padding:0 12px calc(18px + env(safe-area-inset-bottom))}
.tp-sum{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:4px 0 12px}.tp-sum div{background:var(--card);border-radius:12px;padding:10px;text-align:center}
.tp-sum b{display:block;font:800 24px Inter,sans-serif;color:var(--ink)}.tp-sum small{font-size:12px;color:var(--sub)}
.tp-go{width:100%;height:50px;font-size:16px;margin-bottom:12px}
.tp-t{background:var(--card);border-radius:12px;padding:10px 12px;margin-bottom:8px}.tp-t .h{display:flex;align-items:center;gap:8px}.tp-t .h b{flex:1;min-width:0;font-size:15px}
.tp-t .n{font-size:12.5px;color:var(--sub);margin-top:2px}.tp-lv{display:flex;height:6px;border-radius:3px;overflow:hidden;background:var(--line);margin-top:6px}.tp-lv i{display:block;height:100%}
.tp-t .row{display:flex;gap:6px;margin-top:8px;flex-wrap:wrap}.tp-t .row .ib{height:32px;font-size:13px}
.tp-sw{position:relative;width:46px;height:28px;flex:none}.tp-sw input{opacity:0;width:0;height:0}.tp-sw span{position:absolute;inset:0;border-radius:14px;background:#c9c9c9;transition:.2s}.tp-sw span::after{content:'';position:absolute;left:3px;top:3px;width:22px;height:22px;border-radius:50%;background:#fff;transition:.2s}
.tp-sw input:checked+span{background:#2f9e47}.tp-sw input:checked+span::after{left:21px}
.tp-ord .tp-pick{display:grid;gap:6px;margin:8px 0}.tp-ord button.tp-op{text-align:left;font:15px/1.45 Inter,sans-serif;padding:8px 10px;border-radius:10px;border:1.5px solid var(--line);background:var(--card);color:var(--ink)}
.tp-ord button.tp-op.ok{border-color:#2f9e47;background:#e3f6e6}.tp-ord button.tp-op.bad{border-color:#e0574a;background:#fde2e0}
@media (prefers-color-scheme:dark){.tp-ph{background:#1f3d2a;color:#bdf0c9}.tp-ord button.tp-op.ok{background:#1f3d2a}.tp-ord button.tp-op.bad{background:#4a1f1c}}
`;
const LVC=['#c9c9c9','#f0b44c','#e8913c','#7a3fc4','#2f9e47'];
let session=null;
function build(){const s=document.createElement('style');s.textContent=CSS;document.head.appendChild(s);
  const d=document.createElement('div');d.className='sheet';d.id='tp';d.setAttribute('aria-hidden','true');
  d.innerHTML=`<div class="panel"><div class="pbar-top"><button class="ib" id="tpBack">‹ 返回</button><h2>🗣 背模板</h2><span style="width:60px"></span></div><div id="tpScroll"><div id="tpBody"></div></div></div>`;
  document.body.appendChild(d);$('tpBack').onclick=back;$('tpBody').addEventListener('click',onClick);$('tpBody').addEventListener('change',onChange);
  window.addEventListener('popstate',e=>{const s=e.state||{};if($('tp').classList.contains('open')&&s.sh!=='tp')A.closeSheet('tp')})}
function open(){load().then(()=>{if(!$('tp').classList.contains('open')){try{history.pushState({sh:'tp'},'')}catch(e){}}A.raise('tp');$('tp').classList.add('open');$('tp').setAttribute('aria-hidden','false');session=null;page()})}
function back(){if(session){session=null;page();return}if(history.state&&history.state.sh==='tp'){try{history.back();return}catch(e){}}A.closeSheet('tp')}
function page(){if(!DATA){$('tpBody').innerHTML='<p class="note2">模板资料没能载入。</p>';return}
  const v=st(),c=counts();
  let h=`<div class="tp-sum"><div><b>${c.due}</b><small>待复习</small></div><div><b>${c.newLeft}</b><small>今天还可新学</small></div><div><b>${c.done}/${c.total}</b><small>背到“开头”级</small></div></div>
   <button class="ib pri tp-go" data-start>${c.due||(c.fresh&&c.newLeft)?'开始背（约 3 分钟）':'今天的都背完了，再来一轮'}</button>
   <p class="note2">每张卡一句话。先说出来，再点“看答案”，然后选“记住了”或“没记住”。记住了的句子提示会越来越少，间隔越来越长。刷题时也会穿插出现，大杂烩里更频繁。</p>
   <div class="sub" style="margin:10px 2px 6px;font:700 14px 'Noto Sans SC',sans-serif">要背的模板 <small style="font-weight:400;color:var(--sub)">每天新学 <select data-per>${[4,6,8,12,16,24].map(n=>`<option${n===v.per?' selected':''}>${n}</option>`).join('')}</select> 句</small></div>`;
  for(const t of DATA.templates){const on=isOn(v,t),lv=[0,0,0,0,0,0];t.s.forEach((_,i)=>{const r=v.c[t.id+':'+i];lv[r?r.lv:5]++});
    const N=t.s.length;h+=`<div class="tp-t"><div class="h"><b>${esc(t.name)}</b><label class="tp-sw"><input type="checkbox" data-on="${t.id}"${on?' checked':''}><span></span></label></div>
      <div class="n">${N} 句 · ${esc(t.note||'')}</div><div class="tp-lv">${[0,1,2,3,4].map(k=>lv[k]?`<i style="width:${lv[k]/N*100}%;background:${LVC[k]}"></i>`:'').join('')}</div>
      <div class="row"><button class="ib" data-view="${t.id}">看全文</button>${t.s.length>2?`<button class="ib" data-order="${t.id}">排顺序</button>`:''}</div></div>`}
  h+=`<p class="note2">资料：${esc(DATA.source||'')}。进度条颜色：灰＝熟悉，黄＝挖词，橙＝首字母，紫＝开头，绿＝熟练。</p>`;
  $('tpBody').innerHTML=h;$('tpScroll').scrollTop=0}
function runSession(){const list=nextCards(12);if(!list.length){const all=cards();if(!all.length){A.toast('先打开至少一个模板',1600);return}
    // nothing due: a free round over the least-known sentences, written to the schedule like any review
    list.push(...all.filter(c=>c.rec).sort((a,b)=>a.rec.lv-b.rec.lv||(a.rec.fs.due||0)-(b.rec.fs.due||0)).slice(0,8))}
  if(!list.length){A.toast('打开的模板都还没开始，先新学几句',1800);return}
  session={list,k:0,up:0,down:0};step()}
function step(){const S=session;if(!S)return;if(S.k>=S.list.length){$('tpBody').innerHTML=`<div class="tp-card" style="text-align:center;margin-top:30px"><div style="font-size:40px">🎉</div><div class="tp-tx">这一轮背完了</div><p class="note2">记住了 ${S.up} 句 · 没记住 ${S.down} 句</p><button class="ib pri tp-go" data-home>回到模板列表</button></div>`;session=null;return}
  const box=document.createElement('div');$('tpBody').innerHTML=`<div class="tp-hd" style="margin:4px 2px 8px"><span>第 ${S.k+1}/${S.list.length} 句</span><span></span></div>`;$('tpBody').appendChild(box);
  render(S.list[S.k],box,r=>{if(r==='up'||r==='read')S.up++;if(r==='down')S.down++;S.k++;step()})}
function viewAll(id){const t=DATA.templates.find(x=>x.id===id);if(!t)return;
  $('tpBody').innerHTML=`<div class="tp-card"><div class="tp-ttl">${esc(t.name)}</div><p class="note2">${esc(t.note||'')}</p>${t.s.map(([r,x],i)=>`<div class="tp-role2">${esc(r)}</div><div class="tp-tx" style="font-size:16px">${showFull({id:t.id+':'+i,text:x},false)}</div>`).join('')}
    <div class="tp-bt"><button class="ib" data-sayall="${id}">▶ 朗读全文</button><button class="ib pri" data-home>返回</button></div></div>`;session={view:1};$('tpScroll').scrollTop=0}
function order(id){const t=DATA.templates.find(x=>x.id===id);if(!t)return;const n=t.s.length,idx=[...Array(n).keys()];
  for(let i=n-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[idx[i],idx[j]]=[idx[j],idx[i]]}
  const O={t,idx,next:0,miss:0};session={order:O};
  const draw=()=>{$('tpBody').innerHTML=`<div class="tp-card tp-ord"><div class="tp-ttl">${esc(t.name)} · 排顺序</div><p class="note2">按模板的顺序依次点句子。${O.next>=n?`完成，点错 ${O.miss} 次。`:`下一句是第 ${O.next+1} 句。`}</p>
    <div class="tp-pick">${idx.map(i=>`<button class="tp-op${i<O.next?' ok':''}" data-op="${i}"${i<O.next?' disabled':''}>${showFull({id:t.id+':'+i,text:t.s[i][1]},false)}</button>`).join('')}</div>
    <div class="tp-bt"><button class="ib pri" data-home>返回</button></div></div>`};
  O.draw=draw;draw()}
function onClick(e){const t=e.target;
  if(t.closest('[data-start]')){runSession();return}
  if(t.closest('[data-home]')){session=null;page();return}
  const v=t.closest('[data-view]');if(v){viewAll(v.dataset.view);return}
  const sa=t.closest('[data-sayall]');if(sa){const T=DATA.templates.find(x=>x.id===sa.dataset.sayall);if(T&&A.speak)A.speak(spoken(T.s.map(x=>x[1]).join(' ')));return}
  const od=t.closest('[data-order]');if(od){order(od.dataset.order);return}
  const op=t.closest('[data-op]');if(op&&session&&session.order){const O=session.order,i=+op.dataset.op;
    if(i===O.next){O.next++;O.draw()}else{O.miss++;op.classList.add('bad');setTimeout(()=>op.classList.remove('bad'),500)}return}}
function onChange(e){const t=e.target,v=st();
  if(t.dataset.on){v.on[t.dataset.on]=t.checked?1:0;save(v);page();return}
  if(t.dataset.per!==undefined){v.per=+t.value;save(v);page()}}
function init(){A=window.PTE;build();load().then(d=>{if(d)window.dispatchEvent(new Event('tpl-change'))})}
window.TPL={open,tick,interstitial,counts,load,render,nextCards,get ready(){return !!DATA}};
if(window.__pteReady)init();else window.addEventListener('pte-ready',init,{once:true});
})();
