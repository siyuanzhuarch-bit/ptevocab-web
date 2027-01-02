/* 3.12.0 开刷: a question is a whole topic, answered by tapping whole sentences, no lesson needed first and no spelling.
   Rounds (3.12.2), each with less help than the one before:
     1 听着选    the right sentence is read out first; two choices, both languages. A wrong tap costs nothing
     2 看着选    not read out first; two choices, both languages
     3 排顺序    SST: the first point is given, what comes next is picked from the topic's own points. WE: the examples join in
     4 只看英文  no Chinese; three choices, the topic's own other sentences among them
     5 看中文说  no choices: the Chinese is there, say the English, open it and mark what was missed
     6 脱稿说    no Chinese either
   3.17.0 WE: rounds 1 to 4 begin with the question itself, as it is asked in the exam (step Q, study-ask.js): what it wants done, with
   the Chinese under it; what it is about, in English; what it wants done, in English; what the essay answers. In rounds 5 and 6 the
   question stands in place of the title.
   A topic gets no further than round 3 on the day it is met. On top of the round, help is kept per sentence (dips): one that was
   missed gets the help of two rounds earlier, one that needed a hint that of one earlier, and loses it again with clean answers;
   after a long gap everything gets one step more. Wrong choices are never read out: hearing them is learning them.
   Records are the study hall's own (StudyCore.key), one card per topic with the id "<topic>/go"; round, help and state are all
   worked out from the events, so two devices agree. No page in here, so it can be tested alone. */
(function(root){
'use strict';
const C=typeof module!=='undefined'?require('./study-core.js'):root.StudyCore,A=typeof module!=='undefined'?require('./study-ask.js'):root.WEQ;
// the stance the model essay does not take, written by Claude: it is only ever the wrong choice
const OPP={
101030:['This is a negative development.','这是消极的发展'],101124:['Governments should build more roads rather than improve public transport.','政府应优先多修路而非改善公共交通'],
101128:['Electric vehicles have done more harm than good to society.','电动汽车对社会弊大于利'],101007:['Tourism brings only advantages to less developed countries.','旅游业对欠发达国家只有好处'],
101138:['Building modern housing deserves support instead of historic building restoration.','更该支持建现代住房，而非修复历史建筑'],101039:['Longer life expectancy has only positive effects.','预期寿命延长只有正面影响'],
101132:['A shorter working week does not suit young workers.','缩短工时不适合年轻员工'],101140:['There should be a maximum wage.','应该设置最高工资'],
101004:['Employee involvement in decision-making has only drawbacks.','员工参与决策只有弊端'],101015:['Companies should focus on short-term discounts rather than corporate reputation.','企业应重视短期折扣而非声誉'],
101062:['Living in the city is better than living in the countryside.','住在城市比住在乡村好'],101139:['Children face fewer challenges in the 21st century.','21世纪的儿童面临的挑战更少'],
101126:['Work-life imbalance is rare in modern cities.','工作生活失衡在现代城市很少见'],101127:['Work-life balance is important and easy to achieve.','工作生活平衡很重要，也容易实现'],
101013:['Television makes people more stressed and lonely.','电视让人压力更大、更孤独'],101056:['Building design has little effect on work and life.','建筑设计对工作与生活几乎没有影响'],
101134:['Celebrities should give up their privacy.','名人应该放弃隐私'],101009:['Digital media have only advantages.','数字媒体只有好处'],
101123:['Buying digital books has only advantages for universities.','采购电子书对大学只有好处'],101010:["Mass media have little influence on people's opinions.",'大众传媒对人们的观点影响很小'],
101011:["Mass media have little influence on young people's opinions.",'大众传媒对年轻人的观点影响很小'],101135:['Working hours may increase.','工时可能增加'],
101044:['Combining work and study is unrealistic.','兼顾工作与学习不现实'],101003:['Human behavior cannot be changed by laws.','法律改变不了人的行为'],
101042:["Parents should not bear legal responsibility for their children's actions.",'父母不应对子女行为承担法律责任'],101136:['There should be no minimum driving age.','不应设最低驾驶年龄'],
101016:['Global warming should not be a priority in climate research.','全球变暖不必成为气候研究的重点'],101055:['Unemployment is the most pressing issue, and action is needed to address it.','失业是最紧迫的问题，需要采取行动应对'],
101012:['Individuals should take primary responsibility for tackling climate change.','个人应对解决气候变化问题负主要责任'],101005:["Written examinations alone can fully assess students' learning.",'仅靠笔试就足以全面评估学生的学习情况'],
101040:['Learning through experience has little benefit.','通过经验学习没什么益处'],101122:['Books are a better teacher than life experience.','书本是比人生经验更好的老师'],
101137:['Foreign language learning should be optional.','外语学习应该是选修的'],101143:['AI translation makes learning a foreign language unnecessary.','有了 AI 翻译，就没必要学外语了'],
101006:['Travel is not necessary for a quality education.','优质教育不需要旅行'],101028:['Studying classical plays has only drawbacks.','学习古典戏剧只有弊端'],
101043:['Universities should not penalise late assignments.','大学不应处罚迟交作业']};
const arrow=a=>a.join(' → ');
/* one card per topic: {id, topic, section, title, titleEn, lines:[{k, label, en, zh, ...}]}. Lines are what is to be recalled. */
function makeCards(sst,we,deck){
 const out=[],info={};for(const c of deck)if(c.family!==true&&!info[c.topic])info[c.topic]=c;
 for(const c of sst.cards){const i=info[c.id];if(!i)continue;
  out.push({id:c.id+'/go',topic:c.id,section:'SST',dim:'go',tier:i.tier,band:i.band,order:i.order,theme:i.theme||C.themeOf(c.sourceId),similar:c.similar||[],title:c.titleZh,titleEn:c.cue,version:sst.version,
   lines:c.facts.map((f,n)=>({k:f.id,label:'第 '+(n+1)+' 点',en:f.en,zh:f.zh,hear:'1sstf-'+c.sourceId+'-'+f.id.toLowerCase()}))})}
 for(const t of we.topics){const id='we:'+t.id,i=info[id];if(!i)continue;
  out.push({id:id+'/go',topic:id,section:'WE',dim:'go',tier:'',order:i.order,theme:t.familyId,similar:[],title:t.titleZh,titleEn:(/\{([^}]*)\}/.exec(t.essay[0][1])||[])[1]||'',version:we.version,
   pair:[arrow2(t.body[0].anchorEn,t.body[1].anchorEn),arrow2(t.body[0].anchorZh,t.body[1].anchorZh)],opp:OPP[t.id],
   lines:[{k:'S',label:'立场',en:t.stanceEn,zh:t.stanceZh,say:0},...t.body.flatMap((b,n)=>{const v=['A','B','C'].map(k=>b.abc[k]);return [
    {k:String(n+1),label:'第 '+(n+1)+' 段',side:b.anchorEn,sideZh:b.anchorZh,en:arrow(v.map(x=>x.en)),zh:arrow(v.map(x=>x.zh)),from:v[0].en,fromZh:v[0].zh,rest:arrow(v.slice(1).map(x=>x.en)),restZh:arrow(v.slice(1).map(x=>x.zh)),say:n+1},
    {k:'E'+(n+1),label:'例子 '+(n+1),en:b.example.en,zh:b.example.zh}]})]})}
 for(const c of out)c.semantic=JSON.stringify([c.title,c.titleEn,c.lines.map(l=>[l.en,l.zh])]);
 return out}
function arrow2(a,b){return a+' + '+b}

/* ---------- level and state, from the answer events ---------- */
const events=r=>Object.values(r&&r.events||{}).sort((a,b)=>a.at-b.at);
// the round an answer was given in, in today's numbers: 3.12.0 had three levels (no sc), 3.12.1 five rounds (sc 2)
const roundOf=e=>e.sc===3?e.lv||1:e.sc===2?({1:1,2:2,3:3,4:5,5:6})[e.lv||1]:({1:1,2:2,3:6})[e.lv||1];
const TOP=6,DAY1=3;
// up one after a clean answer (two when every tap was quick), down one after a miss or after two slips running.
// start: 2 for a topic already learnt in a lesson
function level(r,start,now){const l=events(r);let v=l.length?roundOf(l[0]):start||1,slip=0;
 for(const e of l){const k=roundOf(e);if(e.grade>=3){v=Math.min(TOP,Math.max(v,k)+(e.fast?2:1));slip=0}else if(e.grade===1||++slip>1&&k>1){v=Math.max(1,Math.min(v,k)-1);slip=0}}
 return now&&v>DAY1&&(!l.length||C.dayOf(l[0].at)===C.dayOf(now))?DAY1:v}
// extra help per sentence: {key: rounds back}. T, S, P and the points or chains each have their own
function dips(r){const o={};for(const e of events(r))for(const k of e.asked||[]){const v=(e.miss||[]).includes(k)?2:(e.help||[]).includes(k)?Math.max(1,o[k]||0):Math.max(0,(o[k]||0)-1);if(v)o[k]=v;else delete o[k]}return o}
// '' never met · go under way · kn through rounds 1 and 2 · say said without choices · ok said with no help on two different days
function state(r){const l=events(r),days=new Set();let said=false;for(const e of l){const k=roundOf(e);if(e.grade===1){days.clear();said=false}else if(e.grade>=3&&k>=5){said=true;if(k===6)days.add(C.dayOf(e.at))}}
 return !l.length?'':days.size>=2?'ok':said?'say':level(r)>=3?'kn':'go'}
function counts(cards,rows,now){const o={n:cards.length,go:0,kn:0,say:0,ok:0,due:0,today:0},d=C.dayOf(now);
 for(const c of cards){const r=rows[c.id],s=state(r);if(s)o[s]++;if(r&&r.fs&&r.fs.due<=now)o.due++;if(r)for(const e of events(r))if(C.dayOf(e.at)===d)o.today++}
 return o}

/* ---------- the question ---------- */
function near(card,cards){const v=c=>card.similar.includes(c.topic.slice(4))?0:c.theme===card.theme?1:2;
 return C.shuffle(cards.filter(c=>c.section===card.section&&c.topic!==card.topic)).sort((a,b)=>v(a)-v(b))}
// n choices: the right one, then others in the order given, no text twice
function pickFrom(right,others,n){const seen=new Set([right[0].toLowerCase()]),o=[right];for(const x of others){if(o.length>=n)break;if(!x||seen.has(x[0].toLowerCase()))continue;seen.add(x[0].toLowerCase());o.push(x)}return C.shuffle(o)}
const ownLine=l=>[l.en,l.zh,'own'],farLine=(c,l)=>[l.en,l.zh,c.title]; // the third entry says where a wrong choice comes from
/* a step: {k, t, right:[en,zh], opts:[[en,zh,from]], e: the round whose help it gets} */
function steps(card,lv,cards,eff){
 if(lv>=5)return [];
 const nr=near(card,cards),far=nr.slice().reverse(),from=lv===1?far:nr,L=card.lines,by=k=>L.find(l=>l.k===k),st=[],E=k=>eff[k]||lv,N=k=>E(k)<=2?2:3;
 const add=(k,t,right,others,x)=>st.push(Object.assign({k,t,e:E(k),right,opts:pickFrom(right,others,N(k))},x));
 if(card.section==='SST'){
  // heard first: the key words in round 1, one of its points after that
  const h=L[Math.floor(Math.random()*L.length)],n=card.topic.slice(4);
  add('T','title',[card.titleEn,card.title],from.map(c=>[c.titleEn,c.title]),{hear:E('T')===1?['snd','1sstc-'+n,card.titleEn]:['snd',h.hear,h.en]});
  const others=i=>from.slice(0,8).map(c=>farLine(c,c.lines[Math.min(i,c.lines.length-1)]));
  if(lv===3)for(let i=1;i<L.length-1;i++)st.push({k:L[i].k,t:'next',e:E(L[i].k),right:ownLine(L[i]),opts:C.shuffle(L.slice(i).map(ownLine))});
  else L.forEach((l,i)=>add(l.k,'line',ownLine(l),[...(lv===4?C.shuffle(L.slice(i+1)).slice(0,1).map(ownLine):[]),...others(i)]))}
 else{
  if(A&&A.has(card.topic)){const m=A.WHAT[lv],[right,others]=A.choices(m,card,cards);add('Q','ask',right,others,{m,read:A.length(card.topic)})}
  const s=by('S');if(lv<3){add('S','stance',[s.en,s.zh],[card.opp]);add('P','pair',card.pair,from.map(c=>c.pair))}
  for(const n of ['1','2']){const l=by(n),m=n==='1'?'2':'1',o=by(m),e=by('E'+n),e2=by('E'+m),line=(c,k)=>c.lines.find(y=>y.k===k);
   add(n,'chain',[l.rest,l.restZh],[...(lv>=3?[[o.rest,o.restZh,'own']]:[]),...from.map(c=>{const x=line(c,n);return [x.rest,x.restZh,c.title]})]);
   if(lv>=3)add('E'+n,'example',[e.en,e.zh],[[e2.en,e2.zh,'own'],...nr.map(c=>{const x=line(c,'E'+n);return [x.en,x.zh,c.title]})])}}
 return st}
// a sentence missed in this question is asked once more at its end, with the help of the round before and other wrong choices
function again(card,s,cards){const old=new Set(s.opts.map(o=>o[0])),i=card.lines.findIndex(l=>l.k===s.k),nr=near(card,cards),of=c=>{const l=s.t==='line'||s.t==='next'?c.lines[Math.min(i,c.lines.length-1)]:c.lines.find(l=>l.k===s.k);return !l?null:s.t==='chain'?[l.rest,l.restZh,c.title]:farLine(c,l)};
 return {k:s.k,t:s.t==='next'?'line':s.t,e:Math.max(2,Math.min(3,s.e-1)),right:s.right,again:true,opts:pickFrom(s.right,s.t==='stance'?[card.opp]:nr.map(c=>s.t==='pair'?c.pair:of(c)).filter(o=>o&&!old.has(o[0])),2)}}
// opts: known (learnt in a lesson), now, faded (likely forgotten since the last time), shift (设置: more or less help)
function issue(card,rows,cards,o){const r=rows[card.id],lv=level(r,o.known?2:1,o.now||Date.now()),d=dips(r),eff={};
 for(const k of ['T','Q','S','P',...card.lines.map(l=>l.k)])eff[k]=Math.max(1,Math.min(TOP,lv-(d[k]||0)-(o.faded?1:0)+(o.shift||0)));
 return {id:card.id,topic:card.topic,section:card.section,dim:'go',version:card.version,semantic:card.semantic,op:crypto.randomUUID(),lv,sc:3,dip:d,faded:!!o.faded,first:!events(r).length,eff,steps:steps(card,lv,cards,eff),weak:C.weakSlots(r)}}
// what is asked in a question, for the record
const asked=(card,q)=>q.lv>=5?card.lines.map(l=>l.k):q.steps.map(s=>s.k);
// round 1: a wrong guess is no failure. After that a slip (up to a third of what was asked) or a hint is 2, more is 1
const gradeOf=(q,missed,helped)=>!missed?(helped?2:3):q.first||q.lv===1||missed<=Math.max(1,Math.floor((q.asked||[]).length/3))?2:1;
/* time: r = time taken / what reading the choices should take. Quick: under 1. Stuck: well over the user's own usual r, so a slow
   reader is not hurried and a fast one is not left waiting. */
const budget=s=>1500+20*s.opts.reduce((n,o)=>n+o[0].length,0)+30*(s.read||0);
const stuckAfter=(s,tp)=>{const l=(tp||[]).slice().sort((a,b)=>a-b),m=l.length>=8?l[l.length>>1]:1;return Math.round(budget(s)*Math.min(5,Math.max(2,2.6*m)))};

/* ---------- what comes next ---------- 
   s = {n: questions so far, back: [{id, at}], last: [ids]}. A topic comes back after a few others until it has
   been through the first three rounds, sooner after a miss. After that the review dates decide. At most HOLD topics are under way at a time, so new ones do not pile up. It never runs dry: with nothing
   due and nothing new, the least certain topics are asked early. */
const HOLD=5;
function next(cards,rows,s,now,fresh){
 const on=new Map(cards.map(c=>[c.id,c])),last=(s.last||[]).slice(cards.length>3?-2:-1),ok=id=>on.has(id)&&(cards.length<2||!last.includes(id)),back=(s.back||[]).filter(b=>on.has(b.id)).sort((a,b)=>a.at-b.at);
 const hit=back.find(b=>b.at<=s.n&&ok(b.id));if(hit)return on.get(hit.id);
 const held=new Set(back.map(b=>b.id)),due=cards.filter(c=>{const r=rows[c.id];return r&&r.fs&&r.fs.due<=now&&!held.has(c.id)&&ok(c.id)}).sort((a,b)=>Number(!!rows[b.id].weak)-Number(!!rows[a.id].weak)||rows[a.id].fs.due-rows[b.id].fs.due);
 // 3.15.0: a new topic just put off by a swipe waits like the others (it used to come straight back)
 const nw=back.length<HOLD?(fresh||[]).find(id=>ok(id)&&!held.has(id)&&!(rows[id]&&rows[id].fs)):null;
 if(due.length&&(!nw||s.n%3!==2))return due[0];
 if(nw)return on.get(nw);
 const b=back.find(b=>ok(b.id));if(b)return on.get(b.id);
 const rk={'':0,go:0,kn:1,say:2,ok:3},rest=cards.filter(c=>ok(c.id)&&(rows[c.id]||{}).fs).sort((a,b)=>rk[state(rows[a.id])]-rk[state(rows[b.id])]||(rows[a.id].updated||0)-(rows[b.id].updated||0));
 return rest[0]||cards.find(c=>ok(c.id))||cards[0]}
function after(s,q,grade){ // s is changed: the place where this topic comes back in this sitting
 s.n=(s.n||0)+1;s.last=[...(s.last||[]),q.id].slice(-3);s.back=(s.back||[]).filter(b=>b.id!==q.id);
 const gap=grade===1?3:grade===2?4:q.lv===1?5:q.lv===2?7:q.lv===4?8:0;if(gap)s.back.push({id:q.id,at:s.n+gap});return s}
const api={TOP,DAY1,roundOf,dips,again,budget,stuckAfter,makeCards,level,state,counts,steps,issue,asked,gradeOf,next,after,OPP,HOLD};
if(typeof module!=='undefined')module.exports=api;else root.StudyGo=api;
})(typeof window!=='undefined'?window:globalThis);
