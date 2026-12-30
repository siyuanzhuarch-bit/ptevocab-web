/* WORDTAP (3.11.0: reads the word out, and works in every example sentence: elements with class wz): tap any English word of a sentence to see what it means there. Meanings come from materials/gloss-v1.json
   (written for the SST / WE texts), other words from the in-app dictionary; a phrase the sentence is built on is shown as a whole.
   A sentence is only split into word spans when it is first tapped, so long pages cost nothing. */
(function(){
'use strict';
const RX=/[A-Za-z]+(?:['’-][A-Za-z]+)*/g;let G=null,P=null,box=null,lit=null;
const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const load=()=>P||(P=fetch('materials/gloss-v1.json').then(r=>r.json()).then(j=>G=j.w).catch(()=>{P=null;return {}}));
function split(host){if(host.dataset.wt)return;host.dataset.wt=1;const w=document.createTreeWalker(host,NodeFilter.SHOW_TEXT),ns=[];while(w.nextNode())if(/[A-Za-z]/.test(w.currentNode.data))ns.push(w.currentNode);
  for(const n of ns){const f=document.createDocumentFragment(),t=n.data;let at=0;for(const m of t.matchAll(RX)){f.append(t.slice(at,m.index));const s=document.createElement('span');s.className='wt';s.textContent=m[0];f.append(s);at=m.index+m[0].length}f.append(t.slice(at));n.replaceWith(f)}}
// the word under the finger inside `host`: {el, word, text, at} or null. Highlighting can cut a word in two, so it is read from the whole text
function at(ev,host){if(!host||!ev.clientX&&!ev.clientY)return null;split(host);const e=document.elementFromPoint(ev.clientX,ev.clientY),el=e&&e.closest('.wt');if(!el||!host.contains(el))return null;
  const r=document.createRange();r.selectNodeContents(host);r.setEndBefore(el);const i=r.toString().length,text=host.textContent;
  for(const m of text.matchAll(RX))if(i>=m.index&&i<m.index+m[0].length)return{el,word:m[0],text,at:i};return null}
function close(){if(!box)return false;box.remove();box=null;if(lit){lit.classList.remove('on');lit=null}return true}
function place(el){const r=el.getBoundingClientRect(),h=box.offsetHeight,vh=window.innerHeight,below=r.bottom+10;box.style.top=Math.max(8,below+h<=vh-8?below:r.top-h-10)+'px'}
// the form itself when it can be read (recording, voice pack, system voice), otherwise its base word's recording
async function say(word,low,b,btn){const ok=await PTE.sayOnce('snd',low,btn);if(ok===true||box!==b)return;const h=window.VOCAB&&VOCAB.headWord&&VOCAB.headWord(word);if(h&&h.toLowerCase()!==low)PTE.sayOnce('snd',h)}
async function show(hit,phrases){close();const {el,word,text}=hit,low=word.toLowerCase().replace(/’/g,"'");
  lit=el;el.classList.add('on');const b=box=document.createElement('div');b.id='wordTap';b.setAttribute('role','dialog');
  // the longest known phrase of the sentence this word belongs to
  let ph=null;const t=text.toLowerCase();for(const [en,zh] of phrases||[]){if(!zh||!/\s/.test(en)||ph&&en.length<=ph[0].length)continue;for(let i=t.indexOf(en.toLowerCase());i>=0;i=t.indexOf(en.toLowerCase(),i+1))if(hit.at>=i&&hit.at<i+en.length){ph=[en,zh];break}}
  const hw0=window.VOCAB&&VOCAB.headWord&&VOCAB.headWord(word),root=hw0&&window.LEARN&&LEARN.rootOf?ROOTP.text(LEARN.rootOf(hw0),hw0):'';
  const draw=(g,ipa,full)=>{b.innerHTML='<div class="wt-h"><b lang="en">'+esc(word)+'</b>'+(ipa?'<i>/'+esc(ipa)+'/</i>':'')+'<button data-wt="say" aria-label="读这个词">▶</button><button data-wt="x" aria-label="关闭">✕</button></div>'+
     (g&&g[0].toLowerCase()!==low?'<small>原形 '+esc(g[0])+'</small>':'')+'<p>'+(g?esc(g[1]):'词典里没有这个词')+'</p>'+(ph?'<p class="wt-p"><span lang="en">'+esc(ph[0])+'</span> '+esc(ph[1])+'</p>':'')+(root?'<p class="wt-r">'+esc(root)+'</p>':'')+(full?'<button data-wt="full">完整词条 ›</button>':'')};
  b.onclick=e=>{e.stopPropagation();const a=e.target.closest('[data-wt]');if(!a)return;if(a.dataset.wt==='x')close();else if(a.dataset.wt==='say')say(word,low,b,a);else{const w=b.dataset.w,h=window.VOCAB&&VOCAB.headWord&&VOCAB.headWord(word);close();if(h)PTE.openWord(h,true);else DICT.open(w,'',true)}};
  say(word,low,b);
  // meaning: the gloss written for the study texts, then the app's own word list, then the dictionary
  const own0=w=>{const h=w&&window.VOCAB&&VOCAB.headWord&&VOCAB.headWord(w),e=h&&PTE.D.W[h];return e?[h,e[2]]:null};
  const g0=(G||await load())[low]||own0(word);if(box!==b)return;draw(g0||['',"…"].map((v,i)=>i?v:word));document.body.appendChild(b);place(el);
  const k=window.DICT?await DICT.lemma(word).catch(()=>null):null;if(box!==b)return;const d=k&&DICT.get(k);
  if(k){b.dataset.w=k;if(window.VOCAB&&VOCAB.has(k))VOCAB.lookup(k,'dict')}
  const own=DICT.get(word);draw(g0||(d?[d.w,String(d.cn||'').split('\n').filter(l=>!/^\s*\[/.test(l)).slice(0,2).join('\n')||d.cn]:null),(own||{}).ipa,!!d);place(el)}
// every example sentence outside 研习阁 and the player sheet (those two handle their own taps)
document.addEventListener('click',e=>{if(box&&box.contains(e.target))return;if(e.target.closest('#studyHall,#lsItem'))return;close();
  const z=e.target.closest('.wz,.lq-s[lang],.lq-cz');if(!z||z.closest('.sent.dict')||e.target.closest('button'))return;const hit=at(e,z);if(hit){e.stopPropagation();e.preventDefault();show(hit)}},true);
window.WORDTAP={at,show,close,load,get open(){return !!box}};
})();
