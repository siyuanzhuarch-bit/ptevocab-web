/* 3.11.3 自适应翻页. How long a right answer stays on screen:
     stay = need (0–1) × the time it takes to read the word, its meaning and its roots × 整体快慢, at most `max`.
   Speed comes first: the answer is glanced at, not read through (GLANCE), a need under 0.2 moves on at once, and stays in a row shorten each other (brake), so a run of new words
   keeps its rhythm. Touching the page holds it for a longer look.
   need joins five signals, each 0–1 with its own weight, as 1 − Π(1 − weight × signal): any strong one is enough to stop,
   and several together add up without running past 1.
     fresh  how new the word is: never answered 1, once 0.6, twice 0.3
     slow   hesitation against the player's own median time: at the median 0, three times it 1 (Butler, Karpicke & Roediger 2008:
            seeing the answer helps right answers that were unsure; response time stands in for how sure, as in ARTS)
     miss   wrong before: 4 or more misses and at least 4 in 10 wrong 1; halved once the word has settled
     look   the player went back to this word, or held it, before (learnt, see below)
     fade   the forgetting curve (FSRS) says it was likely lost: 90 % recall 0, 50 % 1
   Reading: 238 English words (Brysbaert 2019) and 260 Chinese characters a minute.
   The cap is low on purpose: a longer forced look added little (Koval, 3 s against 9 s), and short looks spread out beat one long one.
   The weights are our starting point, not numbers from a paper; the player can change them, and the habits below move them.

   Habits (learn): every answer that was shown leaves one observation.
     run   the pause ran out untouched      → a hair shorter (speed comes first, and going back corrects it)
     next  the player moved on themselves   → well inside the pause: shorter; after holding it: longer
     back  they went back to it and looked  → longer, by how long they looked; under 0.7 s is a slip and is ignored
     lost  a word that was passed at once was then answered wrong → that question type a little longer
   They move, on a log scale and between ×0.4 and ×2.5: the reason the word was stopped for (th), the question type (ty.m),
   the chance that a type stops at all (ty.a), and the word itself (look). One odd answer moves nothing much; 20 alike do. */
(function(root){
const BASE={fresh:.7,slow:.8,miss:.7,look:.65,fade:.4},NAMES={fresh:'第一次见',slow:'犹豫了',miss:'常错',look:'回看过',fade:'快忘了',type:'这类题'};
const DEF={on:1,auto:1,k:{fresh:1,slow:1,miss:1,fade:1},sp:1,max:2000},FLOOR=.2,GLANCE=.65,MID=3;
// Put together piece by piece (letters, pairs, sentence parts): the finished answer appears only with the last tap, and the
// player's eyes are still on the pieces, so even a fluent one stays this long (ms). ty.m moves it like any other pause.
const GLIMPSE={tiles:1000},
// Collocations and sentence parts: several words belong together, so they are read, not glanced at. The least is half the
// reading time of what is on the card, a pause that is needed uses the whole of it, and the longest is half as long again.
PHRASE=new Set(['col','cz','h-build','h-bank','h-belong']);
Object.assign(GLIMPSE,{'h-tiles':1000,'h-spell':1000,'h-build':900,'h-bank':900,'h-belong':900});
const lim=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
// r: the memory record before this answer {c right, x wrong, b box}; recall: 0–1 or null; hard: right only after a swap or a hint
function signals({r,hz,mid,hard,recall,look}){const c=r&&r.c||0,x=r&&r.x||0,n=c+x;
  return{fresh:[1,.6,.3][n]||0,slow:Math.max(hard?.5:0,lim((hz/1000/(mid||MID)-1)/2)),miss:n?lim(x/4)*lim(x/n/.4)*((r.b||0)>=5?.5:1):0,look:look||0,fade:recall==null?0:lim((.9-recall)/.4)}}
function need(sig,k){let p=1,top='',best=0;for(const f in BASE){const v=lim(BASE[f]*(k&&k[f]!=null?k[f]:1),0,.95)*(sig[f]||0);p*=1-v;if(v>best){best=v;top=f}}return{v:1-p,top}}
const readMs=(text,cap=4500)=>{const s=String(text||'').replace(/<[^>]+>/g,' ');return lim(600+(s.match(/[A-Za-z][A-Za-z'’-]*/g)||[]).length*60000/238+(s.match(/[\u4e00-\u9fff]/g)||[]).length*60000/260,2000,cap)};
// recent: the last few stays in ms
const brake=recent=>{const l=(recent||[]).slice(-4);return l.length?1/(1+l.reduce((a,b)=>a+b,0)/l.length/2500):1};
function stay(sig,read,cfg,recent,st,type,multi){const c=cfg||DEF,ph=multi||PHRASE.has(type),top0=c.max*(ph?1.5:1),look=ph?1:GLANCE,h=st&&c.auto!==0?st:null,ty=h&&h.ty[type]||{m:0,a:0},n=need(sig,c.k),v=1-(1-n.v)*(1-ty.a),top=ty.a>n.v?'type':n.top;
  const g0=GLIMPSE[type]||ph?Math.round(lim(Math.max(GLIMPSE[type]||0,ph?read/2:0)*c.sp*Math.exp(ty.m),450,top0)/100)*100:0;
  if(v<FLOOR)return{ms:g0,why:'',top:g0?'':top,need:v,glance:1};
  // learnt factors are averaged by how much each signal adds, so a new word that was also slow uses both
  let g=0,w=0;if(h)for(const f in BASE){const x=BASE[f]*(sig[f]||0);g+=x*(h.th[f]||0);w+=x}
  const f=Math.exp(lim((w?g/w:0)+ty.m,-.95,.95));
  return{ms:Math.max(g0,Math.round(lim(v*read*look*c.sp*f*brake(recent),500,top0)/100)*100),why:top,top,need:v,capped:v*read*look*c.sp*f*brake(recent)>=top0}}
// how long this player usually thinks, from right answers [type, seconds]: per question type once there are 12 of it, before
// that over all types once there are 30, before that 3 s. When the last 12 answers are slower than usual (tired, busy),
// the line moves half-way with them, so a slow evening is not one long row of stops.
const med=v=>{const s=v.slice().sort((a,b)=>a-b);return s[s.length>>1]};
function median(log,type){const l=(Array.isArray(log)?log:[]).filter(Array.isArray),of=t=>{const v=l.filter(x=>x[0]===t).slice(-40).map(x=>x[1]);return v.length>=12?med(v):0},all=l.length>=30?med(l.slice(-200).map(x=>x[1])):MID;
  const m=lim(of(type)||all,of(type)&&GLIMPSE[type]||type==='col'?.7:1.5,8); // a gap between two taps is shorter than a whole question
  if(l.length<30)return m;
  const now=med(l.slice(-12).map(x=>x[1]/Math.max(.5,of(x[0])||all)));return m*Math.sqrt(lim(now,.8,1.8))}

const blank=e=>({v:1,e:e||0,n:{run:0,next:0,hold:0,back:0,lost:0},th:{},ty:{},w:{}});
const total=s=>s&&s.n?Object.values(s.n).reduce((a,b)=>a+b,0):0;
// e: {kind,type,top,ms: the pause given,T: ms looked at,w,capped,at}. Returns the new state.
function learn(st,e){const s=JSON.parse(JSON.stringify(st&&st.v===1?st:blank())),ty=s.ty[e.type]||(s.ty[e.type]={m:0,a:0}),W=s.w[e.w]||[0,0],ms=e.ms||0,T=e.T||0;let kind=e.kind;
  const move=(x,a,b)=>{if(e.top&&e.top!=='type')s.th[e.top]=lim((s.th[e.top]||0)+a*x,-.9,.9);ty.m=lim(ty.m+b*x,-.9,.9)};
  const own=!ms||e.top==='type'; // ty.a answers only for pauses that the type itself caused, or did not
  const longer=want=>{const t=Math.min(want,8000);if(ms){if(!e.capped)move(Math.min(1,Math.log(t/ms)),.07,.05)}else ty.a=lim(ty.a+.06*Math.min(1,t/2000),0,.45);W[0]=lim(W[0]+.2+.5*Math.min(1,T/2500))};
  if(kind==='next'&&(ms?T>Math.max(ms*1.4,ms+700):T>1500))kind='hold';
  if(kind==='run'||kind==='next'&&T>=ms*.85){kind='run';if(ms)move(-1,.004,.003);if(own)ty.a=lim(ty.a-.003,0,.45);W[0]*=.7}
  else if(kind==='next'){move(Math.max(-1.2,Math.log(Math.max(T,300)/ms)),.07,.05);if(own)ty.a=lim(ty.a-.03,0,.45);W[0]*=.5}
  else if(kind==='hold')longer(T);
  else if(kind==='back')longer(ms+T);
  else if(kind==='lost'){ty.a=lim(ty.a+.02,0,.45);W[0]=lim(W[0]+.3)}
  s.n[kind]=(s.n[kind]||0)+1;
  // per word: [how much it wants a look, passed at once last time, when]; only words with something to say, newest 300
  W[0]=W[0]<.05?0:Math.round(W[0]*100)/100;s.w[e.w]=[W[0],kind==='run'&&!ms?1:0,Math.round((e.at||0)/1000)];
  const ws=Object.keys(s.w);if(ws.length>300)for(const k of ws.sort((a,b)=>s.w[a][2]-s.w[b][2]).slice(0,ws.length-300))delete s.w[k];
  for(const o of [s.th,ty])for(const k in o)o[k]=Math.round(o[k]*1000)/1000;return s}

/* How long the player hesitated over the question on screen. Counted only while the question is really in front of them.
   One tap to answer: the whole time. Several taps (letters, pairs, blanks): the longest wait before a tap. Reading time of a
   long question comes off first, and a listening question starts once its recording has been heard.
   A source returns null or {key,host,size: taps needed,audio: longest recording to wait for in ms}. */
const THINK=typeof document==='undefined'?null:(()=>{const SRC=[],T={key:null,gap:0,max:0,n:0,allow:0,size:1,wait:0,heard:false,last:0};
  const read=h=>{const s=h?[...h.children].filter(e=>!e.matches('.note2,header,footer')).map(e=>e.innerText||'').join(' '):'',en=(s.match(/[A-Za-z][A-Za-z'’-]*/g)||[]).length,zh=(s.match(/[\u4e00-\u9fff]/g)||[]).length;return Math.min(8000,Math.max(0,en-8)*250+Math.max(0,zh-40)*120)};
  const net=()=>Math.max(0,T.gap-(T.n?T.allow/T.size:T.allow));
  function tick(){const now=Date.now(),dt=T.last?Math.min(now-T.last,1000):0;T.last=now;
    if(document.visibilityState!=='visible'||document.querySelector('.gm-modal,.qz-pick,#wordTap')){T.last=0;return}
    let s=null;for(const f of SRC)if(s=f())break;if(!s){T.last=0;return}
    if(s.key!==T.key){Object.assign(T,{key:s.key,gap:0,max:0,n:0,size:s.size||1,allow:read(s.host),wait:s.audio||0,heard:false,at:now});return}
    if(T.wait>0){const on=PTE.sounding();if(on)T.heard=true;if(T.heard&&!on||!T.heard&&now-T.at>1000)T.wait=0;else{T.wait-=dt;return}}
    T.gap+=dt}
  setInterval(tick,100);
  return{T,add:f=>SRC.unshift(f),tap(){tick();T.max=Math.max(T.max,net());T.gap=0;T.n++},value(key){tick();return key===T.key?Math.round(Math.max(T.max,net())):0}}})();
const api={GLIMPSE,BASE,NAMES,DEF,signals,need,readMs,brake,stay,median,med,blank,total,learn,THINK};
if(typeof module!=='undefined')module.exports=api;else root.PACE=api;
})(typeof window!=='undefined'?window:globalThis);
