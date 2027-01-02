/* 3.15.0 研习阁 D 方案 (docs/gpt-yanxige-ui/out/D): one small picture per point (SST, 3) or per paragraph (WE, 2), drawn by GPT,
   in game/yanxige/<topic>-<n>.svg. A picture is a memory cue and would give answers away, so what may be seen is decided here,
   in one place and without the page, from the attempt under way only, never from how well a topic is known:
     rounds 1, 2   a point's picture after that point was answered right
     round 3       SST the same (the first point is given by the question); WE only once the example of that paragraph is right too
     round 4       none while answering
     rounds 5, 6   none until every line is open
     answered      all
   A point that was missed stays covered until it is answered right when asked again, or the question is over. */
(function(root){
'use strict';
const DIR='game/yanxige/',
 SST=new Set('111009 111013 111021 111024 111026 111043 111046 111047 111050 111053 111054 111072 111092 111093 111096 111097 111100 111103 111107 111110 111111 111112 111114 111116 111121 111122 111123 111126 111127 111128 111129 111130 111131 111134 111135 111136 111139 111143 111146 111147 111181 111183 111184 111185 111186 111189 111194 111195 111196 111199 111202 111206 111260 111266 111049'.split(' ')),
 WE=new Set('101030 101124 101128 101007 101138 101039 101132 101140 101004 101015 101062 101139 101126 101127 101013 101056 101134 101009 101123 101010 101011 101135 101044 101003 101042 101136 101016 101055 101012 101005 101040 101122 101137 101143 101006 101028 101043'.split(' '));
const has=t=>t.startsWith('sst:')?SST.has(t.slice(4)):WE.has(t.slice(3)),count=t=>!has(t)?0:t.startsWith('sst:')?3:2;
const file=(t,n)=>DIR+t.replace(':','-')+'-'+n+'.svg';
// the steps of this attempt that were answered right. A missed one counts once its second asking is right (bad: missed again)
function confirmed(q,at,miss){const o=new Set();for(const s of (q.steps||[]).slice(0,at))if(s.again?!s.bad:!(miss||[]).includes(s.k))o.add(s.k);return o}
/* v: {c: card, q: question, at, miss, done}; all: every line of rounds 5 and 6 is open → the numbers (from 1) that may be seen */
function seen(v,all){const {c,q}=v,o=new Set(),n=count(c.topic);if(!n)return o;
 if(v.done||q.lv>=5&&all){for(let i=1;i<=n;i++)o.add(i);return o}
 if(q.lv>=4)return o;
 const ok=confirmed(q,v.at,v.miss);
 if(c.section==='SST'){if(q.lv===3&&v.at>0)ok.add(c.lines[0].k);c.lines.forEach((l,i)=>{if(i<n&&ok.has(l.k))o.add(i+1)})}
 else for(const i of [1,2])if(ok.has(String(i))&&(q.lv<3||ok.has('E'+i)))o.add(i);
 return o}
// whether the row of three has a place on the page (SST): not while the topic is being named, not in round 4, not before all is open in 5 and 6
const row=(v,all)=>v.c.section==='SST'&&has(v.c.topic)&&(!!v.done||(v.q.lv>=5?!!all:v.q.lv<4&&v.at>0));

const ic=(d,w)=>'<svg class="ic" viewBox="0 0 24 24" width="'+(w||20)+'" height="'+(w||20)+'" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+d+'</svg>';
const ICON={back:ic('<path d="M15 5l-7 7 7 7"/>',24),snd:ic('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4.2 4.2 0 010 6M18 6.5a8 8 0 010 11"/>'),mute:ic('<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>'),clock:ic('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',17),
 next:ic('<path d="M4 12h15M13.5 6.5L19 12l-5.5 5.5"/>'),play:'<svg class="ic" viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true"><path d="M8 5.2v13.6a.8.8 0 001.2.7l10.6-6.8a.8.8 0 000-1.4L9.2 4.5a.8.8 0 00-1.2.7z"/></svg>',
 pause:'<svg class="ic" viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4.2" height="14" rx="1.2"/><rect x="13.8" y="5" width="4.2" height="14" rx="1.2"/></svg>',
 ok:ic('<path d="M5 12.5l4.5 4.5L19 7.5"/>',16),no:ic('<path d="M7 7l10 10M17 7L7 17"/>',16),down:ic('<path d="M7 10l5 5 5-5"/>',16),set:ic('<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',18),x:ic('<path d="M7 7l10 10M17 7L7 17"/>',18),turn:ic('<path d="M17 3.5l3 3-3 3"/><path d="M4 11V9.5a3 3 0 013-3h13M7 20.5l-3-3 3-3"/><path d="M20 13v1.5a3 3 0 01-3 3H4"/>',16)};
const pad=n=>String(n).padStart(2,'0');
// the picture itself says nothing to a screen reader: its sentence is right beside it
const img=(t,n,cls)=>'<img class="yx'+(cls?' '+cls:'')+'" src="'+file(t,n)+'" alt="" draggable="false" width="200" height="144">';
/* the row of three. on: the numbers that may be seen; o.fresh: the one just confirmed; o.miss: numbers missed so far; o.ln: names of the lines
   for reading along (default 0, 1, 2) */
const strip=(t,on,o)=>{o=o||{};const a=[];for(let i=1;i<=count(t);i++)a.push('<span class="yx-c'+(on.has(i)?'':' yx-o'+(o.miss&&o.miss.has(i)?' mis':''))+'" data-ln="'+(o.ln?o.ln(i-1):i-1)+'">'+(on.has(i)?img(t,i,o.fresh===i?'in':''):'<u>'+pad(i)+'</u>')+'</span>');
 return '<div class="yx-strip'+(o.cls?' '+o.cls:'')+'" aria-hidden="true">'+a.join('<svg class="gt" viewBox="0 0 8 14" width="7" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 1.5L6.5 7l-5 5.5"/></svg>')+'</div>'};
// a neutral sound wave, the same for every topic
const BAR=[8,14,20,13,34,60,30,46,24,14,18,10],wave=r=>'<svg class="wv" viewBox="0 0 108 64" aria-hidden="true">'+(r?BAR.slice().reverse():BAR).map((h,i)=>'<rect x="'+(i*9+1)+'" y="'+(32-h/2)+'" width="4" height="'+h+'" rx="2"/>').join('')+'</svg>';
// read into memory when a topic is dealt, so that a picture is there at once when it is its turn. Nothing of it is in the page
let kept=[],at='';const warm=t=>{if(at===t||typeof Image==='undefined')return;at=t;kept=[];for(let i=1;i<=count(t);i++){const m=new Image();m.src=file(t,i);kept.push(m)}};
// a picture that cannot be loaded leaves plain text behind
function broken(e){const i=e.target;if(!i||!i.matches||!i.matches('img.yx'))return;const c=i.closest('.yx-c');if(c){c.classList.add('yx-o');c.innerHTML='<u>'+pad([...c.parentNode.querySelectorAll('.yx-c')].indexOf(c)+1)+'</u>'}else i.remove()}
const api={has,count,file,confirmed,seen,row,ICON,img,strip,wave,pad,warm,broken,SST,WE};
if(typeof module!=='undefined')module.exports=api;else root.YX=api;
})(typeof window!=='undefined'?window:globalThis);
