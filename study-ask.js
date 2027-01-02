/* 3.17.0 the WE question itself, as it is asked in the exam.
   Up to now a topic was only known by its short title, so reading the question was never practised. Here every question stands in
   full, and always with the same three colours: green what it is about, orange what has to be done, grey what is said in every
   question ("Support your opinion with examples").
   Data: materials/we-question.json (see scripts/v2/materials/we-question.py). The English is the user's own list, word for word;
   the Chinese, the marks and the sorting into six ways of asking are Claude's.
   Also in here: the quick drill 认题 (read the question, say which essay it wants, then what the essay answers). No page logic. */
(function(root){
'use strict';
const C=typeof module!=='undefined'?require('./study-core.js'):root.StudyCore;
const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
let Q={},K=[],TM={},KEY={},memo={};
const num=id=>String(id).replace(/^we:/,'');
// keys: the recordings of a question, one per sentence, found in listen.json's list ("4weq-101030-1")
function load(j,time){Q={};memo={};K=j.kinds.map(k=>({id:k[0],name:k[1],zh:k[2],en:k[3]}));for(const id in j.q){Q[id]=j.q[id];if(j.q[id].also)Q[j.q[id].also.id]={s:j.q[id].also.s,kind:j.q[id].kind,of:id}}
 TM=(time&&time.q)||{};KEY={};for(const id in j.q)for(const i of [id,(j.q[id].also||{}).id])if(i)KEY[i]=j.q[id].k+'weq-'+i}
const has=id=>!!Q[num(id)],q=id=>Q[num(id)],kind=id=>K.find(k=>k.id===q(id).kind),plain=s=>s.replace(/[{}[\]]/g,'');
/* one sentence, its words numbered as they are spoken (split at spaces): [{m:'t'|'a'|'', out:[' '|[n,text]]}] */
function parse(id,n){const k=num(id)+'#'+n;if(memo[k])return memo[k];const segs=[];let i=-1,glued=false;
 for(const x of q(id).s[n][1].split(/(\{[^}]*\}|\[[^\]]*\])/)){if(!x)continue;const m=x[0]==='{'?'t':x[0]==='['?'a':'',out=[];
  for(const w of (m?x.slice(1,-1):x).split(/(\s+)/)){if(!w)continue;if(/^\s+$/.test(w)){glued=false;out.push(' ');continue}if(!glued)i++;glued=true;out.push([i,w])}segs.push({m,out})}
 return memo[k]={n:i+1,segs,text:plain(q(id).s[n][1])}}
const TAG={t:'sl',a:'ak'},word=w=>w===' '?' ':'<span data-w="'+w[0]+'">'+esc(w[1])+'</span>';
const en=(id,n)=>parse(id,n).segs.map(g=>g.m?'<b class="'+TAG[g.m]+'">'+g.out.map(word).join('')+'</b>':g.out.map(word).join('')).join('');
const zh=s=>s.split(/(\{[^}]*\}|\[[^\]]*\])/).map(x=>x[0]==='{'?'<b class="sl">'+esc(x.slice(1,-1))+'</b>':x[0]==='['?'<b class="ak">'+esc(x.slice(1,-1))+'</b>':esc(x)).join('');
const ln=(id,n)=>'we:'+num(id)+'/q'+n,all=id=>q(id).s.map((_,n)=>n);
// what voice() of study.js plays: one sentence, or all of them
const say=(id,ns)=>(ns||all(id)).map(n=>['we','weq:'+num(id)+'#'+n,'',ln(id,n)]);
// the recording of "weq:101030#0", in the form WEP.play follows
function clip(ref){const m=/^weq:(\d+)#(\d+)$/.exec(ref);if(!m||!Q[m[1]])return null;const t=(TM[m[1]]||[])[m[2]],text=parse(m[1],+m[2]).text;return t?{kind:'snd',key:KEY[m[1]]+'-'+(+m[2]+1),t:t.map(x=>x/100),text,sn:'q'+m[1]+'-'+m[2],a:0,b:null}:{text,sn:'q'+m[1]+'-'+m[2]}}
/* the question as a block. o: {title: html in front (default 题目), zh: 1 the Chinese is open, 2 it can be opened, mark: false = no colours yet,
   snd/down: icons, cls, line: each sentence has its own speaker} */
function block(id,o){o=o||{};const e=q(id);return '<section class="wq'+(o.zh===1?' z':'')+(o.mark===false?' nomark':'')+(o.cls?' '+o.cls:'')+'" data-q="'+num(id)+'"><div class="wq-h">'+(o.title||'<b>题目</b>')+(o.zh?'<button class="wq-z" data-action="wqzh"><i>中文</i><i>只看英文</i></button>':'')+(o.snd?'<button class="ear spk" data-action="wqsay:'+num(id)+'" aria-label="读题目">'+o.snd+'</button>':'')+'</div>'+
 '<div class="wq-b">'+e.s.map((s,n)=>'<p class="wq-s '+s[0]+'" data-sn="q'+num(id)+'-'+n+'" data-ln="'+ln(id,n)+'">'+(o.line&&o.snd?'<button class="ear" data-action="wqsay:'+num(id)+'#'+n+'" aria-label="读这句">'+o.snd+'</button>':'')+'<span class="wqe" lang="en">'+en(id,n)+'</span> '+(o.zh?'<small>'+zh(s[2])+'</small> ':'')+'</p>').join('')+'</div></section>'}
const LEGEND='<p class="wq-l"><b class="sl">绿色</b>讲什么　<b class="ak">橙色</b>要你做什么　<i>灰色</i>每题都有的话</p>';
// the words a question is known by, in its own order: "large shopping malls … replacing … small local shops"
const topicWords=id=>q(id).s.flatMap(s=>(s[1].match(/\{[^}]*\}/g)||[]).map(plain));
// how the questions of one kind ask: every orange phrase once, the most used first
function phrases(ids){const n=new Map();for(const id of ids)for(const s of q(id).s)for(const a of s[1].match(/\[[^\]]*\]/g)||[]){let t=plain(a).replace(/[?.:,]$/,'');if(t.split(' ').length<2)continue;const k=t.toLowerCase();n.set(k,[t,(n.get(k)||[0,0])[1]+1])}
 return [...n.values()].sort((a,b)=>b[1]-a[1]).map(x=>x[0])}
const alike=id=>Object.keys(q(id).alike||{}).map(o=>({id:'we:'+o,mine:q(id).alike[o][0],theirs:q(id).alike[o][1]}));

/* ---------- the step 看题 in 开刷 ---------- */
// what: kind (what has to be done), topic (what it is about), stance (what the essay answers). Returns [right, other answers in order]
function choices(what,card,cards){const id=card.topic,near=C.shuffle(cards.filter(c=>c.section==='WE'&&c.topic!==id)).sort((a,b)=>Number(b.theme===card.theme)-Number(a.theme===card.theme)),al=alike(id).map(a=>cards.find(c=>c.topic===a.id)).filter(Boolean),row=[...C.shuffle(al),...near];
 if(what==='kind'){const k=kind(id),no=q(id).not;return [[k.en,k.zh],C.shuffle(K.filter(x=>x!==k&&!no.includes(x.id))).map(x=>[x.en,x.zh])]}
 if(what==='topic')return [[card.titleEn,card.title],row.map(c=>[c.titleEn,c.title,c.topic])];
 const S=c=>c.lines.find(l=>l.k==='S'),s=S(card);return [[s.en,s.zh],[card.opp,...row.map(c=>[S(c).en,S(c).zh,c.topic])]]}
const WHAT={1:'kind',2:'topic',3:'kind',4:'stance'};

/* ---------- 认题: one tap per question ----------
   1 which essay is it?  2 what does your essay answer?  Right at 1 brings 2 a few questions later; a miss brings 1 back soon. After
   that the review dates decide. Looks-alikes are asked one after the other. Records: cards "<topic>/ask" among the study hall's own */
const events=r=>Object.values(r&&r.events||{}).sort((a,b)=>a.at-b.at),last=r=>{const l=events(r);return l[l.length-1]};
const level=r=>{const e=last(r);return !e||e.grade<3?1:2},state=r=>{const e=last(r);return !e?'':e.grade<3?'no':(e.lv||1)>1?'ok':'kn'};
const askCard=c=>({id:c.topic+'/ask',topic:c.topic,section:'WE',dim:'ask',title:c.title,version:c.version,semantic:JSON.stringify([c.topic,parse(c.topic,0).text])});
function counts(cards,rows,now){const o={n:0,kn:0,ok:0,due:0,met:0};for(const c of cards){const r=rows[c.topic+'/ask'],s=state(r);o.n++;if(s)o.met++;if(s==='kn'||s==='ok')o.kn++;if(s==='ok')o.ok++;if(r&&r.fs&&r.fs.due<=now)o.due++}return o}
function order(cards){const out=[],on=new Set(cards.map(c=>c.topic)),put=id=>{if(!on.has(id)||out.includes(id))return;out.push(id);alike(id).forEach(a=>put(a.id))};cards.forEach(c=>put(c.topic));return out}
function next(cards,rows,s,now){const by=new Map(cards.map(c=>[c.topic,c])),l=(s.last||[]).slice(-1),ok=id=>by.has(id)&&!l.includes(id),back=(s.back||[]).filter(b=>by.has(b.id)).sort((a,b)=>a.at-b.at),hit=back.find(b=>b.at<=s.n&&ok(b.id));if(hit)return by.get(hit.id);
 const held=new Set(back.map(b=>b.id)),row=id=>rows[id+'/ask'],ids=order(cards).filter(id=>ok(id)&&!held.has(id)),due=ids.filter(id=>row(id)&&row(id).fs&&row(id).fs.due<=now).sort((a,b)=>row(a).fs.due-row(b).fs.due),nw=ids.find(id=>!last(row(id)));
 if(due.length&&(!nw||s.n%3!==2))return by.get(due[0]);if(nw)return by.get(nw);const b=back.find(b=>ok(b.id));if(b)return by.get(b.id);
 const rest=ids.sort((a,b)=>level(row(a))-level(row(b))||(row(a).updated||0)-(row(b).updated||0));return by.get(rest[0]||cards[0].topic)}
function deal(card,rows,cards){const lv=level(rows[card.topic+'/ask']),[right,others]=choices(lv===1?'topic':'stance',card,cards),seen=new Set([right[0]]),o=[right];for(const x of others){if(o.length>2)break;if(!seen.has(x[0])){seen.add(x[0]);o.push(x)}}
 return Object.assign(askCard(card),{op:crypto.randomUUID(),method:'ask',lv,right,opts:C.shuffle(o)})}
function after(s,card,lv,grade){s.n=(s.n||0)+1;s.last=[card.topic];s.back=(s.back||[]).filter(b=>b.id!==card.topic);const gap=grade<3?3:lv===1?5:0;if(gap)s.back.push({id:card.topic,at:s.n+gap});return s}

const length=id=>all(id).reduce((n,i)=>n+parse(id,i).text.length,0);
const api={load,has,length,q,kind,parse,en,zh,ln,all,say,clip,block,LEGEND,topicWords,phrases,alike,choices,WHAT,level,state,counts,order,next,deal,after,key:id=>KEY[num(id)],get kinds(){return K},get ids(){return Object.keys(Q).filter(i=>!Q[i].of)}};
if(typeof module!=='undefined')module.exports=api;else root.WEQ=api;
})(typeof window!=='undefined'?window:globalThis);
