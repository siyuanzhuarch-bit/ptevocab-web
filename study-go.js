/* 3.12.0 开刷: a question is a whole topic, answered by tapping whole sentences, no lesson needed first and no spelling.
   SST: hear it → which lecture is it → its first, second, third point. WE: topic → stance → the two sides → the two cause chains
   (and their examples from level 2). Level 1 has Chinese beside the English and choices from other topics; level 2 is English
   only, with the topic's own other sentences among the choices; level 3 has no choices: say it, open it, mark what was missed.
   Records are the study hall's own (StudyCore.key), one card per topic with the id "<topic>/go"; events merge between devices
   as before, and the level and the four states are worked out from them. This file has no page in it, so it can be tested alone. */
(function(root){
'use strict';
const C=typeof module!=='undefined'?require('./study-core.js'):root.StudyCore;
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
// up one after a clean answer, down one after a miss; a slip keeps the level. start: 2 for a topic already learnt in a lesson
function level(r,start){const l=events(r);let v=l.length?l[0].lv||1:start||1;for(const e of l)v=e.grade>=3?Math.min(3,Math.max(v,e.lv||1)+1):e.grade===1?Math.max(1,Math.min(v,e.lv||3)-1):v;return v}
// '' never met · go under way · say recalled without choices · ok recalled so on two different days, and not missed since
function state(r){let any=false,days=new Set();for(const e of events(r)){any=true;if(e.lv===3&&e.grade>=3)days.add(C.dayOf(e.at));else if(e.grade===1)days.clear()}return !any?'':days.size>=2?'ok':days.size?'say':'go'}
function counts(cards,rows,now){const o={n:cards.length,go:0,say:0,ok:0,due:0,today:0},d=C.dayOf(now);
 for(const c of cards){const r=rows[c.id],s=state(r);if(s)o[s]++;if(r&&r.fs&&r.fs.due<=now)o.due++;if(r)for(const e of events(r))if(C.dayOf(e.at)===d)o.today++}
 return o}

/* ---------- the question ---------- */
function near(card,cards){const v=c=>card.similar.includes(c.topic.slice(4))?0:c.theme===card.theme?1:2;
 return C.shuffle(cards.filter(c=>c.section===card.section&&c.topic!==card.topic)).sort((a,b)=>v(a)-v(b))}
// n choices: the right one, then others in the order given, no text twice
function pickFrom(right,others,n){const seen=new Set([right[0].toLowerCase()]),o=[right];for(const x of others){if(o.length>=n)break;if(!x||seen.has(x[0].toLowerCase()))continue;seen.add(x[0].toLowerCase());o.push(x)}return C.shuffle(o)}
function steps(card,lv,cards){
 if(lv>=3)return [];
 const nr=near(card,cards),L=card.lines,by=k=>L.find(l=>l.k===k),st=[];
 if(card.section==='SST'){
  // heard first: the key words at level 1, one of its points at level 2
  const h=L[Math.floor(Math.random()*L.length)],n=card.topic.slice(4);
  st.push({k:'T',t:'title',hear:lv===1?['snd','1sstc-'+n,card.titleEn]:['snd',h.hear,h.en],right:[card.titleEn,card.title],opts:pickFrom([card.titleEn,card.title],nr.map(c=>[c.titleEn,c.title]),3)});
  L.forEach((l,i)=>{const own=lv===2?C.shuffle(L.slice(i+1)).map(x=>[x.en,x.zh]).slice(0,1):[],far=nr.slice(0,6).map(c=>{const x=c.lines[Math.min(i,c.lines.length-1)];return [x.en,x.zh]});
   st.push({k:l.k,t:'line',right:[l.en,l.zh],opts:pickFrom([l.en,l.zh],[...own,...far],3)})})}
 else{
  const s=by('S'),far=lv===1?nr.slice().reverse():nr;st.push({k:'S',t:'stance',right:[s.en,s.zh],opts:pickFrom([s.en,s.zh],[card.opp],2)});
  st.push({k:'P',t:'pair',right:card.pair,opts:pickFrom(card.pair,far.map(c=>c.pair),3)});
  for(const n of ['1','2']){const l=by(n),o=by(n==='1'?'2':'1'),e=by('E'+n),r=[l.rest,l.restZh];
   st.push({k:n,t:'chain',right:r,opts:pickFrom(r,[...(lv===2?[[o.rest,o.restZh]]:[]),...far.map(c=>{const x=c.lines.find(y=>y.k===n);return [x.rest,x.restZh]})],3)});
   if(lv===2)st.push({k:'E'+n,t:'example',right:[e.en,e.zh],opts:pickFrom([e.en,e.zh],[[by('E'+(n==='1'?'2':'1')).en,by('E'+(n==='1'?'2':'1')).zh],...nr.map(c=>{const x=c.lines.find(y=>y.k==='E'+n);return [x.en,x.zh]})],3)})}}
 return st}
function issue(card,rows,cards,known){const r=rows[card.id],lv=level(r,known?2:1);
 return {id:card.id,topic:card.topic,section:card.section,dim:'go',version:card.version,semantic:card.semantic,op:crypto.randomUUID(),lv,first:!events(r).length,steps:steps(card,lv,cards),weak:C.weakSlots(r)}}
// what is asked in a question, for the record
const asked=(card,q)=>q.lv>=3?card.lines.map(l=>l.k):q.steps.map(s=>s.k);
// first meeting: a wrong guess is no failure. Otherwise one slip is 2, more is 1
const gradeOf=(q,missed)=>!missed?3:q.first||missed===1?2:1;

/* ---------- what comes next ---------- 
   s = {n: questions so far, back: [{id, at}], last: [ids]}. A topic comes back after a few others until it is said without
   choices, sooner after a miss; that is what makes one sitting enough to get through all three levels. After that the review
   dates decide. At most HOLD topics are under way at a time, so new ones do not pile up. It never runs dry: with nothing
   due and nothing new, the least certain topics are asked early. */
const HOLD=5;
function next(cards,rows,s,now,fresh){
 const on=new Map(cards.map(c=>[c.id,c])),last=(s.last||[]).slice(cards.length>3?-2:-1),ok=id=>on.has(id)&&(cards.length<2||!last.includes(id)),back=(s.back||[]).filter(b=>on.has(b.id)).sort((a,b)=>a.at-b.at);
 const hit=back.find(b=>b.at<=s.n&&ok(b.id));if(hit)return on.get(hit.id);
 const held=new Set(back.map(b=>b.id)),due=cards.filter(c=>{const r=rows[c.id];return r&&r.fs&&r.fs.due<=now&&!held.has(c.id)&&ok(c.id)}).sort((a,b)=>Number(!!rows[b.id].weak)-Number(!!rows[a.id].weak)||rows[a.id].fs.due-rows[b.id].fs.due);
 const nw=back.length<HOLD?(fresh||[]).find(id=>on.has(id)&&!(rows[id]&&rows[id].fs)):null;
 if(due.length&&(!nw||s.n%3!==2))return due[0];
 if(nw)return on.get(nw);
 const b=back.find(b=>ok(b.id));if(b)return on.get(b.id);
 const rk={'':0,go:0,say:1,ok:2},rest=cards.filter(c=>ok(c.id)&&(rows[c.id]||{}).fs).sort((a,b)=>rk[state(rows[a.id])]-rk[state(rows[b.id])]||(rows[a.id].updated||0)-(rows[b.id].updated||0));
 return rest[0]||cards.find(c=>ok(c.id))||cards[0]}
function after(s,q,grade){ // s is changed: the place where this topic comes back in this sitting
 s.n=(s.n||0)+1;s.last=[...(s.last||[]),q.id].slice(-3);s.back=(s.back||[]).filter(b=>b.id!==q.id);
 const gap=grade===1?3:grade===2?4:q.lv===1?5:q.lv===2?7:0;if(gap)s.back.push({id:q.id,at:s.n+gap});return s}
const api={makeCards,level,state,counts,steps,issue,asked,gradeOf,next,after,OPP,HOLD};
if(typeof module!=='undefined')module.exports=api;else root.StudyGo=api;
})(typeof window!=='undefined'?window:globalThis);
