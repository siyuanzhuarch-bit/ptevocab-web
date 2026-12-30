/* 3.12.1 what a right answer sounds and looks like in 研习阁: a short note per step that climbs with the row of right ones, the
   chime of 闯关 at the end of a question, a line of text and a few sparks when something was reached. A miss is one soft low
   note. Nothing here waits or blocks; all of it is off when 设置 → 音效和动画 is off (pte-special-cfg.fx). */
(function(){
'use strict';
let AC=null;const files={},on=()=>{try{return (CilingStore.ls.get('pte-special-cfg',{})||{}).fx!==0}catch(e){return true}};
function note(f,at,len,vol,type){const t=AC.currentTime+at,o=AC.createOscillator(),g=AC.createGain();o.type=type||'sine';o.frequency.value=f;o.connect(g);g.connect(AC.destination);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+len);o.start(t);o.stop(t+len+.02)}
function play(list){if(!on())return;try{AC=AC||new (window.AudioContext||window.webkitAudioContext)();if(AC.state==='suspended')AC.resume();for(const n of list)note(...n)}catch(e){}}
function file(n){if(!on())return;try{const a=files[n]||(files[n]=new Audio('game/sfx/'+n+'.ogg'));a.volume=.6;a.currentTime=0;const p=a.play();if(p&&p.catch)p.catch(()=>{})}catch(e){}}
const SCALE=[523,587,659,784,880,1047,1175,1319],log=[],did=k=>{log.push(k);if(log.length>60)log.shift()};
const still=()=>window.matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches;
const css=document.createElement('style');css.textContent=`
.ch-pop{position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 58px);z-index:10060;transform:translateX(-50%);pointer-events:none;background:#1f6a37;color:#fff;border-radius:999px;padding:10px 20px;font:700 18px "Noto Sans SC",sans-serif;white-space:nowrap;max-width:92vw;overflow:hidden;text-overflow:ellipsis;box-shadow:0 6px 20px #1f6a3744;animation:chPop 1.5s ease-out forwards}
.ch-pop.big{background:#c9771c;box-shadow:0 6px 24px #c9771c55;font-size:20px;animation-duration:2s}
.ch-dot{position:fixed;width:8px;height:8px;border-radius:4px;z-index:10055;pointer-events:none;animation:chDot .75s ease-out forwards}
@keyframes chPop{0%{opacity:0;transform:translate(-50%,14px) scale(.8)}14%{opacity:1;transform:translate(-50%,0) scale(1.06)}22%{transform:translate(-50%,0) scale(1)}78%{opacity:1;transform:translate(-50%,0)}100%{opacity:0;transform:translate(-50%,-16px)}}
@keyframes chDot{to{transform:translate(var(--dx),var(--dy)) scale(.2);opacity:0}}
@media(prefers-reduced-motion:reduce){.ch-pop{animation:none}}`;document.head.appendChild(css);
let lastPop=null;
window.CHEER={on,log,
 step(n){did('step');play([[SCALE[Math.min(Math.max(0,n|0),SCALE.length-1)],0,.16,.14]])},
 no(){did('no');play([[220,0,.2,.1,'triangle'],[185,.07,.2,.08,'triangle']])},
 done(){did('done');file('answer_correct')},
 up(){did('up');file('level_up')},
 pop(text,big){did('pop:'+text);if(!on())return;if(lastPop)lastPop.remove();const d=lastPop=document.createElement('div');d.className='ch-pop'+(big?' big':'');d.setAttribute('role','status');d.textContent=text;document.body.appendChild(d);setTimeout(()=>d.remove(),big?2000:1500);if(big)this.sparks(d,22)},
 sparks(el,n){if(!on()||still()||!el)return;const r=el.getBoundingClientRect(),K=['#f2b84b','#5cc97f','#7db8ff','#ff9d7a'];for(let i=0;i<n;i++){const p=document.createElement('i'),a=Math.random()*Math.PI*2,d=36+Math.random()*80;p.className='ch-dot';p.style.cssText=`left:${r.left+r.width/2}px;top:${r.top+r.height/2}px;background:${K[i%4]};--dx:${Math.cos(a)*d}px;--dy:${Math.sin(a)*d}px`;document.body.appendChild(p);setTimeout(()=>p.remove(),800)}},
 clear(){document.querySelectorAll('.ch-pop,.ch-dot').forEach(e=>e.remove())}};
})();
