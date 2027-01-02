/* 3.16.0 the WE essays as they are written and as they are read out.
   The recordings read the essay's own sentences; the page used to show a shortened chain (A → B → C), so eye and ear were on two
   different texts. Here both are kept and tied together: every sentence knows which of its words belong to which slot, every
   recording knows when each word is said (materials/we-time.json), and whatever is on the page lights up as it is said: the words
   of a sentence, a blank, or the parts of the short chain.
   All 37 essays share the same ten sentences; only the slots differ. What is the same everywhere is set in grey, what belongs to
   the topic in green. Nothing in here is made up: sentences, chains and shared points all come from we-v1.json. */
(function(root){
'use strict';
const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const FIX=/^(固定|类型词)$/,plain=s=>s.replace(/[{}]/g,'');
// the ten sentences; the sentence each line of a topic is taken from, and the slots a step asks for
const ROLE=['话题','观点','论点','展开','例子','论点','展开','例子','结论','建议'],SN={S:1,P:8,1:3,E1:4,2:6,E2:7},ASK={stance:[0],pair:[1,2],chain:[1,2],example:[2,3]},
 HINT={stance:['立场'],pair:['第 1 面','第 2 面'],chain:['作用','结果'],example:['结果','原因']},LINE={S:[1],1:[2,3],E1:[4],2:[5,6],E2:[7]};
let TP={},TM={},memo={};
function load(we,time){TP={};memo={};for(const t of we.topics)TP['we:'+t.id]=t;TM=(time&&time.t)||{}}
/* one sentence: {n: words, text, segs: [{s: slot number or -1, fix, zh, from, to, out: [' ' | [word number, text]]}]}. Words are numbered as
   the recording is: split at spaces, so "costs" in the slot and the full stop after it are one word */
function parse(id,n){const k=id+'#'+n;if(memo[k])return memo[k];const r=TP[id].essay[n],segs=[];let i=-1,glued=false,s=-1;
 for(const x of r[1].split(/(\{[^}]*\})/)){if(!x)continue;const slot=x[0]==='{',out=[];if(slot)s++;
  for(const w of (slot?x.slice(1,-1):x).split(/(\s+)/)){if(!w)continue;if(/^\s+$/.test(w)){glued=false;out.push(' ');continue}if(!glued)i++;glued=true;out.push([i,w])}
  const ws=out.filter(w=>w!==' '),d=slot?r[2][s]:null;segs.push({s:slot?s:-1,t:slot?x.slice(1,-1):x,fix:!!d&&FIX.test(d[0]),zh:d?d[1]:'',from:ws.length?ws[0][0]:-1,to:ws.length?ws[ws.length-1][0]:-1,out})}
 return memo[k]={n:i+1,text:plain(r[1]),segs,slot:j=>segs.find(g=>g.s===j)}}
const word=w=>w===' '?' ':'<span data-w="'+w[0]+'">'+esc(w[1])+'</span>';
/* the sentence as text. o.gap: {slot: what stands in the blank}; a blank keeps the full stop after it on its line. o.done: slots just filled in */
function sentence(id,n,o){o=o||{};const p=parse(id,n);let h='',skip=0;
 p.segs.forEach((g,i)=>{const out=g.out.slice(skip);skip=0;
  if(g.s<0||g.fix){h+=out.map(word).join('');return}
  if(o.gap&&o.gap[g.s]!=null){const nx=p.segs[i+1];let tail='';if(nx&&nx.out[0]!==' '&&nx.out.length){tail=word(nx.out[0]);skip=1}
   h+='<span class="'+(o.long?'':'yx-nb')+'"><span class="wgap'+(o.long?' zh':'')+'" data-w="'+g.from+'-'+g.to+'">'+o.gap[g.s]+'</span>'+tail+'</span>';return}
  h+='<b class="sl'+(o.done&&o.done.includes(g.s)?' new':'')+(o.weak&&o.weak.has((n+1)+'.'+(g.s+1))?' mk':'')+'">'+out.map(word).join('')+'</b>'});
 return h}
// a phrase of the short form, tied to the words of its slot
const part=(id,n,s,pre)=>{const g=parse(id,n).slot(s),w=g.t.split(' ');return '<span data-w="'+g.from+'-'+g.to+'">'+(pre?'<span class="yx-nb">'+pre+' '+esc(w[0])+'</span>'+(w.length>1?' '+esc(w.slice(1).join(' ')):''):esc(g.t))+'</span>'};
// the chain and the example of a paragraph (m: 0 or 1) in short form, in English. The example's sentence names the result first
const chain=(id,m)=>part(id,3+3*m,0)+' '+part(id,3+3*m,1,'→')+' '+part(id,3+3*m,2,'→');
const example=(id,m)=>part(id,4+3*m,3)+' '+part(id,4+3*m,2,'→');
const stance=id=>{const g=parse(id,1).slot(0);return '<span data-w="'+g.from+'-'+g.to+'">'+esc(TP[id].stanceEn)+'</span>'};
const chainZh=(id,m)=>'ABC'.split('').map(k=>TP[id].body[m].abc[k].zh);
/* the sentences of a line with the Chinese in the blanks (round 5). tier 2 adds the first letter of each English word */
const first=t=>t.split(' ').map(w=>w[0]+'.').join(' ');
function frame(id,k,tier){return LINE[k].map(n=>{const gap={};for(const g of parse(id,n).segs)if(g.s>=0&&!g.fix)gap[g.s]=esc(g.zh)+(tier>1?' <i>'+esc(first(g.t))+'</i>':'');return '<span class="we-s" lang="en" data-sn="'+n+'">'+sentence(id,n,{gap,long:true})+'</span>'}).join('')}
const full=(id,n,cls)=>'<span class="we-s'+(cls?' '+cls:'')+'" lang="en" data-sn="'+n+'">'+sentence(id,n)+'</span>';
/* the blanks of a question. lv 4: no Chinese, so numbers instead of what the blank is */
function ask(id,k,t,o){const n=SN[k],gap={},h=HINT[t];ASK[t].forEach((s,i)=>{gap[s]='<u>'+(o.num?'①②'[i]:h[i])+'</u>'});return '<p lang="en" data-sn="'+n+'">'+(o.open?sentence(id,n,{done:ASK[t]}):sentence(id,n,{gap}))+'</p>'}
// an example as its sentence has it: the result, because of the cause
const why=(x,k)=>{const a=x.split(' → ');return a.length===2?a[1]+(k==='E2'?' as a result of ':' because of ')+a[0]:x},whyZh=x=>{const a=x.split(' → ');return a.length===2?a[1]+'，因为'+a[0]:x};

/* ---------- sound ---------- */
/* "we:101030#3" the whole sentence, "#3<1" up to the blank of slot 1, "#0=0" slot 0 only → what to play, and when each word is said
   (seconds from the start of the recording) */
function clip(ref){if(ref.startsWith('weq:'))return root.WEQ.clip(ref);const m=/^(we:\d+)#(\d+)(?:([<=])(\d))?$/.exec(ref);if(!m||!TP[m[1]])return null;const id=m[1],n=Number(m[2]),p=parse(id,n),t=TM[id.slice(3)];if(!t)return {text:p.text,sn:n};
 const own=n===3||n===6,key=t.k+(n===3?'-1':'-2');let at=0;for(let i=0;i<n;i++)at+=parse(id,i).n;
 const ts=(own?t['c'+(n/3)]:t.e.slice(at,at+p.n)).map(x=>x/100),o={id,sn:n,kind:own?'snd':'ssnd',key,t:ts,text:p.text,a:own?0:t.b[n]/100,b:own?null:t.b[n+1]/100};
 if(m[3]==='<'){const g=p.slot(Number(m[4]));o.b=ts[g.from]-.03;o.text=p.text.split(' ').slice(0,g.from).join(' ');o.cut=true}
 if(m[3]==='='){const g=p.slot(Number(m[4]));o.a=Math.max(0,ts[g.from]-.07);o.b=g.to+1<ts.length?ts[g.to+1]-.02:o.b;o.text=g.t;o.cut=true}
 return o}
let beat=0;
// lights what is being said: everything in a [data-sn] of this sentence whose words include the current one
function follow(host,c,off,alive){clearInterval(beat);let last=-1;const tick=()=>{if(!alive()){stop(host());return}const x=root.PTE.clock();if(x<0)return;let i=-1;while(i+1<c.t.length&&c.t[i+1]<=x+off+.05)i++;if(i===last)return;last=i;paint(host(),c.sn,i)};beat=setInterval(tick,45);tick()}
function paint(h,sn,i){if(!h)return;h.querySelectorAll('.now').forEach(e=>e.classList.remove('now'));if(i<0)return;
 h.querySelectorAll('[data-sn="'+sn+'"] [data-w]').forEach(e=>{const r=e.dataset.w.split('-');if(i>=+r[0]&&i<=+(r[1]||r[0]))e.classList.add('now')})}
function stop(h){clearInterval(beat);beat=0;paint(h,-1,-1)}
async function play(ref,host,alive){const c=clip(ref),P=root.PTE;if(!c)return;if(!c.key)return P.speak(c.text);
 try{if(c.kind==='snd'&&!c.cut){const r=P.sayKey('snd',c.key,c.text);follow(host,c,0,alive);await r}else await P.sayPart(c.kind,c.key,c.a,c.b,c.text,off=>follow(host,c,off,alive))}finally{if(alive())stop(host())}}

/* ---------- the whole essay ---------- */
const btn=(l,a,c)=>'<button class="'+(c||'')+'" data-action="'+a+'">'+l+'</button>';
/* o: {img: the small pictures, miss: lines missed, weak: blanks missed in 细练, snd: the speaker icon}. Each block has its own speaker, each sentence its part in the
   argument in front (tap: that sentence) */
function essay(id,o){o=o||{};const t=TP[id],mis=k=>(o.miss||[]).includes(k),tag=k=>mis(k)?'<em>漏了</em>':'',
  s=(n,k)=>'<p class="we-s'+(k&&mis(k)?' mis':'')+'" data-sn="'+n+'" data-ln="s'+n+'">'+btn(ROLE[n],'sen:'+id+'#'+n,'exi')+(k?tag(k):'')+'<span lang="en">'+sentence(id,n,{weak:o.weak})+'</span></p>',
  ear=(i,l)=>'<button class="ear spk" data-action="para:'+id+'#'+i+'" aria-label="读'+l+'">'+(o.snd||'')+'</button>',
  io=(i,h,ns)=>'<section class="io"><div class="yx-hd"><h4>'+h+'</h4>'+ear(i,h)+'</div>'+ns.map(n=>s(n,n===1?'S':'')).join('')+'</section>',
  pa=m=>{const b=t.body[m],k=String(m+1);return '<section><div class="yx-hd">'+(o.img?o.img(m+1):'')+'<h4>'+esc(b.anchorZh)+'<span lang="en">'+esc(b.anchorEn)+'</span></h4>'+ear(m+1,'第 '+k+' 段')+'</div><p class="we-c">'+chainZh(id,m).map(esc).join(' → ')+'</p>'+s(2+3*m)+s(3+3*m,k)+s(4+3*m,'E'+k)+'</section>'};
 return '<div class="we-es">'+io(0,'开头',[0,1])+pa(0)+pa(1)+io(3,'结尾',[8,9])+'</div>'}
const BLOCK=[[0,1],[2,3,4],[5,6,7],[8,9]];

/* ---------- what the essays share ---------- */
const same=(a,b)=>[0,1].every(m=>chainZh(a,m).join()===chainZh(b,m).join());
// every point argued in the 74 paragraphs: [{zh, en, m: paragraph, items: [{id, m}]}], the most used first, then the single ones
function points(ids){const g=new Map();for(const id of ids)for(const m of [0,1]){const b=TP[id].body[m],k=b.claim.shareKey||id+m;if(!g.has(k))g.set(k,{key:k,zh:b.claim.zh,en:b.claim.en,items:[]});g.get(k).items.push({id,m})}
 const l=[...g.values()];return [...l.filter(p=>p.items.length>1).sort((a,b)=>b.items.length-a.items.length),...l.filter(p=>p.items.length===1)]}
// what all texts begin or end with (two words or more in English, two characters or more in Chinese), to show what changes and what does not
function common(ts,zh){if(new Set(ts).size<2)return ['',''];const a=ts.map(t=>zh?[...t]:t.split(' ')),n=Math.min(...a.map(x=>x.length));let p=0,q=0;while(p<n-1&&a.every(x=>x[p]===a[0][p]))p++;while(q<n-p-1&&a.every(x=>x[x.length-1-q]===a[0][a[0].length-1-q]))q++;
 const j=zh?'':' ',min=2;return [p>=min?a[0].slice(0,p).join(j):'',q>=min?a[0].slice(a[0].length-q).join(j):'']}
const mark=(t,[p,q])=>(p?'<s>'+esc(p)+'</s>':'')+esc(t.slice(p.length,q?-q.length:undefined))+(q?'<s>'+esc(q)+'</s>':'');

const api={load,parse,sentence,part,chain,example,stance,chainZh,frame,full,ask,why,whyZh,clip,play,stop,essay,points,same,common,mark,topic:id=>TP[id],SN,LINE,ASK,ROLE,BLOCK,get timed(){return Object.keys(TM).length}};
if(typeof module!=='undefined')module.exports=api;else root.WEP=api;
})(typeof window!=='undefined'?window:globalThis);
