/* 「词灵」：做题和听音推动的收集养成 + 肉鸽远征
   局外：主线章节（听音挂机推进）、收集 / 升级 / 升星 / 进化、天赋（魂晶）、羁绊（编队属性）、觉醒（掌握铭刻词）
   局内：远征（12 步地图，有终点的首领战；战斗、精英、篝火、书商、宝箱、奇遇、碑文；生命在一次远征里延续；祝福由你来选）
   数值来自 game/*.json（economy/creatures/skills/relics/talents），世界观和场景画来自 world.js。
   结算规则：答题奖励只在 GAME.settle 里结算（v2-store 的单题发放与收据，ADR-002/003）；远征只由玩家操作推进，
   不再在答题结算时偷偷进行，所以祝福不会“莫名出现”。 */
(function(){
'use strict';
const $=id=>document.getElementById(id);
let A=null,CR=null,SK=null,RL=null,TL=null,EC=null,BYID={},SKID={},RLID={};
const W_=()=>window.CL_WORLD;
const ELEM_OF_SEC={RA:'fire',FIB:'water',WFD:'wind',SST:'thunder',DRAG:'earth'};
const EL_NAME={fire:'火',water:'水',wind:'风',thunder:'雷',earth:'土'};
const EL_COLOR={fire:'#e8613c',water:'#3a8fd8',wind:'#3fb08a',thunder:'#8a6be0',earth:'#a5753f'};
const ELS=['fire','water','wind','thunder','earth'];
const RAR_NAME=['','普通','稀有','史诗','传说','神话'];
const RAR_COLOR=['','#9aa3ad','#3a8fd8','#9a5fd6','#e0a21b','#e2473b'];
const TIER_NAME=['','普通','稀有','传奇'],TIER_COLOR=['','#8b98a5','#3a8fd8','#e0a21b'];
const ROOT='game/';
const AWK_PCT=0.04,AWK_MAX=9;

/* ---------- state ---------- */
const G0=()=>({v:2,gold:0,gf:0,keys:0,soul:0,insight:0,bank:0,listenSeen:null,correct:0,ids:[],started:{},wrongW:{},insW:{},streak:0,
  coll:{},pity:{e:0,l:0},stage:0,best:0,talents:{},autoTalent:true,sound:true,log:[],lastMain:null,
  stats:{battles:0,caught:0,floors:0,runs:0,wins:0},formation:[],teamMode:'power',exp:null,expBest:{},autoExp:false,lastRun:null,lastExpBattle:null,
  chapSeen:0,story:[],supply:0,shard:0,stageClaims:{}});
let G=null;
let rewardRandom=()=>Math.random();
function seeded(seed){return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)}
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v);
function load(){
  const raw=A.LS.get('pte-game',{}),d=G0(),src=obj(raw)?raw:{},rep=[];
  G=Object.assign({},d,src);
  for(const k of ['pity','stats'])G[k]=Object.assign({},d[k],obj(src[k])?src[k]:{});
  for(const k of ['coll','started','wrongW','insW','talents','expBest'])if(!obj(G[k])){if(G[k]!==undefined)rep.push([k,G[k]]);G[k]={}}
  for(const k of ['ids','log','formation','story'])if(!Array.isArray(G[k])){if(G[k]!==undefined)rep.push([k,G[k]]);G[k]=[]}
  for(const id of Object.keys(G.coll))G.coll[id]=Object.assign({lv:1,xp:0,dup:0,paid:0,awk:0},obj(G.coll[id])?G.coll[id]:{});
  for(const k of ['gold','gf','keys','soul','insight','bank','correct','streak','stage','best','chapSeen'])if(!(typeof G[k]==='number'&&Number.isFinite(G[k])&&G[k]>=0)){rep.push([k,G[k]]);G[k]=d[k]}
  if(!['power','counter','manual'].includes(G.teamMode))G.teamMode='power';
  if(G.exp&&!(obj(G.exp)&&Array.isArray(G.exp.map)&&Array.isArray(G.exp.team))){rep.push(['exp',G.exp]);G.exp=null}
  if(G.exp&&G.exp.paid===undefined)G.exp.paid=1; // a run started before 2.5 keeps the old payout
  if(G.stageClaimMax===undefined){const ks=Object.keys(G.stageClaims||{}).map(Number).filter(Number.isFinite);G.stageClaimMax=ks.length?Math.max(...ks):0}
  // v1 save: the endless rift becomes the expedition. An unfinished v1 rift run is settled once with the old formula.
  if(G.v===1||src.rift){
    const R=src.rift;
    // same formula as v1 settleRift: talents and this run's relics (soulPct) both count
    if(obj(R)&&R.active&&R.floor>0&&EC&&RL){const s=v1RiftSoul(R);G.soul+=s;log(`旧版秘境结算：通过 ${R.floor} 层，魂晶 +${s}`);G.v1migrated=1}
    else if(obj(R)&&R.active&&R.floor>0){G.pendingV1Rift={floor:R.floor,relics:Array.isArray(R.relics)?R.relics.slice():[]}}
    delete G.rift;delete G.lastRift;delete G.autoRelic;G.chapSeen=Math.floor(G.stage/10);G.v=2;
  }
  if(rep.length)G.v2repairs=(Array.isArray(src.v2repairs)?src.v2repairs:[]).concat(rep.map(([f,v])=>({f,v,at:Date.now()})));
}
function v1RiftSoul(R){const S=EC.rift.soulSettlement,rp=relicTotals(Array.isArray(R.relics)?R.relics:[]).soulPct||0;return Math.floor(S.coefficient*Math.pow(R.floor,S.exponent)*(1+talentVal('soulPct')+rp))}
function save(){A.LS.set('pte-game',G)}
function refreshUI(){window.dispatchEvent(new Event('pte-game-change'));badge();if(isOpen())render()}
function changed(){save();CilingStore.after(refreshUI);return true}
function log(s){const d=new Date();G.log.unshift(`${d.getMonth()+1}/${d.getDate()} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}  ${s}`);if(G.log.length>150)G.log.length=150}

/* ---------- numbers ---------- */
const P_=()=>EC.progression;
const xpStep=L=>Math.ceil(P_().xpToNextLevel.base*Math.pow(P_().xpToNextLevel.mult,L-1));
const goldStep=L=>Math.ceil(P_().goldToNextLevel.base*Math.pow(P_().goldToNextLevel.mult,L-1));
const CUM=[0,0];function cumXp(L){while(CUM.length<=L){const k=CUM.length;CUM.push(CUM[k-1]+xpStep(k-1))}return CUM[L]}
function starOf(dup){let s=1;for(const r of P_().stars)if(dup>=r.duplicatesTotal)s=r.star;return s}
function starMul(dup){let m=1;for(const r of P_().stars)if(dup>=r.duplicatesTotal)m=r.atkHpMultiplier;return m}
const MAXDUP=()=>P_().stars[P_().stars.length-1].duplicatesTotal;
function baseStats(id,lv,dup,awk,evo){const c=BYID[id],m=starMul(dup||0)*(1+AWK_PCT*(awk||0))*(1+EVO_STAT*(evo==null?evoOf(id):evo));return{atk:c.base.atk*Math.pow(c.growth.atk,lv-1)*m,hp:c.base.hp*Math.pow(c.growth.hp,lv-1)*m,spd:c.base.spd}}
const pw=s=>EC.combat.powerWeights.atk*s.atk+EC.combat.powerWeights.hp*s.hp+EC.combat.powerWeights.spd*s.spd;
function powerOf(id){const o=G.coll[id];return pw(baseStats(id,o.lv,o.dup,o.awk))}
function tl(id){return G.talents[id]||0}
function talentVal(type){let v=0;for(const t of (TL||[]))if(t.effect.type===type)v+=t.effect.perLevel*tl(t.id);return v}
const knee=x=>x/(1+x/EC.combat.talentChanceSoftKnee);
const goldMul=extra=>1+talentVal('goldPct')+(extra||0);
function fmt(n){n=Math.floor(n);if(n<1e4)return String(n);if(n<1e8)return (n/1e4).toFixed(n<1e5?2:1).replace(/\.?0+$/,'')+'万';return (n/1e8).toFixed(2).replace(/\.?0+$/,'')+'亿'}
const pct=x=>(x*100).toFixed(x*100%1?1:0)+'%';
function addGold(x){G.gf+=x;const n=Math.floor(G.gf);G.gold+=n;G.gf-=n;return n}
function elemMul(a,b){const e=EC.elements;if(e.advantageOver[a]===b)return e.advantageMultiplier;if(e.advantageOver[b]===a)return e.disadvantageMultiplier;return 1}
const beats=el=>EC.elements.advantageOver[el];
const counterOf=el=>ELS.find(x=>EC.elements.advantageOver[x]===el);

/* ---------- world: chapters ---------- */
const REG=()=>W_().REGIONS;
const chapterOf=stage=>Math.max(1,Math.ceil(stage/10));
const regionOfChapter=c=>REG()[(c-1)%5];
const cycleOf=c=>Math.floor((c-1)/5)+1;
const stageName=stage=>regionOfChapter(chapterOf(stage)).stages[(stage-1)%10];
// a region opens with main-line progress, or once the region before it has been cleared on any depth
const regionUnlocked=i=>i===0||G.stage>=i*5||(G.expBest&&(G.expBest[REG()[i-1].el]||0)>=1);

/* ---------- collection ---------- */
function own(id){return !!G.coll[id]}
const INS_COUNT=[0,1,1,2,3,3];
function inscribedAll(){const s=new Set();for(const o of Object.values(G.coll))for(const w of (o.ins||[]))s.add(w);return s}
function inscribe(id,have){
  const V=window.VOCAB;if(!V||!V.ready)return have||[];
  const o=G.coll[id]||{},paid=new Set(o.awkW||[]),n=INS_COUNT[(BYID[id]||{}).rarity||1]||1,keep=(have||[]).filter(w=>V.has(w)&&!V.learned(w)&&!paid.has(w));
  if(keep.length>=n)return keep.slice(0,n);
  return keep.concat(V.pickWeak(n-keep.length,new Set([...inscribedAll(),...keep,...paid])));
}
// A word the player has mastered (quiz box ≥ 4) awakens its creature (+4% atk/hp each, up to 9) and is replaced.
function refreshInscriptions(){
  if(!CR||!window.VOCAB||!VOCAB.ready)return;let ch=false;const woke=[];
  for(const id of Object.keys(G.coll)){if(!BYID[id])continue;const o=G.coll[id],before=JSON.stringify(o.ins||[]);
    o.awkW=o.awkW||[];
    for(const w of (o.ins||[]))if(VOCAB.learned(w)&&!o.awkW.includes(w)&&(o.awk||0)<AWK_MAX){o.awk=(o.awk||0)+1;o.awkW.push(w);woke.push([id,w,o.awk]);log(`掌握「${w}」，${BYID[id].name} 觉醒 ✦${o.awk}`)}
    o.ins=inscribe(id,o.ins);if(JSON.stringify(o.ins)!==before)ch=true}
  if(window.VOCAB.setFocus)VOCAB.setFocus(inscribedAll());
  if(ch){changed();if(woke.length)CilingStore.after(()=>{A.toast(woke.length===1?`你掌握了「${woke[0][1]}」，${BYID[woke[0][0]].name} 觉醒到 ✦${woke[0][2]}`:`掌握了 ${woke.length} 个铭刻词，${woke.length} 次觉醒`,3500);playSfx('level_up')})}
}
const insHtml=(id,center)=>{const o=G.coll[id];return o&&o.ins&&o.ins.length&&window.VOCAB?`<div class="gm-ins"${center?' style="justify-content:center"':''}>${o.ins.map(w=>VOCAB.chip(w,'ins')).join('')}</div>`:''};
function addCreature(id){
  const c=G.coll[id];
  if(!c){G.coll[id]={lv:1,xp:0,dup:0,paid:0,awk:0,ins:inscribe(id,[])};G.stats.caught++;return{id,isNew:true,star:1}}
  if(c.dup>=MAXDUP()){const g=addGold(EC.capture.duplicateGoldAtMaxStars*goldMul());return{id,isNew:false,maxed:true,gold:g,star:starOf(c.dup)}}
  const before=starOf(c.dup);c.dup++;return{id,isNew:false,star:starOf(c.dup),up:starOf(c.dup)>before}
}
function capture(el){
  const pr=EC.capture.rarityProbabilitiesByElement[el],pity=EC.capture.pity;let rar;
  if(G.pity.l+1>=pity.legendaryAt)rar=4;
  else if(G.pity.e+1>=pity.epicOrHigherAt){const a=pr[3]||0,b=pr[4]||0;rar=rewardRandom()*(a+b)<a?3:4}
  else{let r=rewardRandom(),acc=0;rar=1;for(const k of [1,2,3,4,5]){acc+=pr[k]||0;if(r<acc){rar=k;break}}}
  if(rar>=4){G.pity.l=0;G.pity.e=0}else if(rar>=3){G.pity.e=0;G.pity.l++}else{G.pity.e++;G.pity.l++}
  // 2.6: the ball is not tied to the word's section any more: about half the time it rolls another element,
  // leaning toward elements you own fewer of; inside the rarity, creatures you do not have yet are twice as likely
  el=rollElement(el,rewardRandom,0.4);
  let poolIds=CR.filter(c=>c.element===el&&c.rarity===rar).map(c=>c.id);
  if(!poolIds.length)poolIds=CR.filter(c=>c.element===el&&c.rarity<=4).map(c=>c.id);
  const id=pickOwnedLess(poolIds,rewardRandom);
  const r=addCreature(id);r.rar=rar;return r;
}
// rewards outside the quiz (expedition / events): a fixed rarity, no pity change
function grant(el,rar){el=rollElement(el,Math.random,0.35);const pool=CR.filter(c=>c.element===el&&c.rarity===rar).map(c=>c.id);const r=addCreature(pickOwnedLess(pool,Math.random));r.rar=rar;return r}
function rollElement(el,r,keep){if(r()<(keep==null?0.55:keep))return el;const w={};for(const e of ELS){const own=CR.filter(c=>c.element===e&&G.coll[c.id]).length,tot=CR.filter(c=>c.element===e).length;w[e]=1+2*(1-own/tot)}return wpick(r,w)}
function pickOwnedLess(ids,r){const w={};for(const id of ids)w[id]=G.coll[id]?1:2;return wpick(r,w)}

/* ---------- team: formation, synergy ---------- */
function autoTeam(scoreFn){
  const ids=Object.keys(G.coll).filter(id=>BYID[id]).sort((a,b)=>scoreFn(b)-scoreFn(a)||(a<b?-1:1)).slice(0,EC.combat.teamSize);
  return ids.sort((a,b)=>baseStats(b,G.coll[b].lv,G.coll[b].dup,G.coll[b].awk).hp-baseStats(a,G.coll[a].lv,G.coll[a].dup,G.coll[a].awk).hp); // sturdiest in front
}
function team(){
  if(!CR)return[];
  if(G.teamMode==='manual'){const f=G.formation.filter(id=>id&&G.coll[id]&&BYID[id]);if(f.length)return f.slice(0,EC.combat.teamSize)}
  if(G.teamMode==='counter'){const ens=mainEnemies(G.stage+1);return autoTeam(id=>powerOf(id)*ens.reduce((a,e)=>a+elemMul(BYID[id].element,e.el),0)/ens.length)}
  return autoTeam(powerOf);
}
const SYN_STEPS=[[5,0.25],[4,0.18],[3,0.12],[2,0.06]];
function synergy(ids){
  const cnt={};ids.forEach(id=>{const e=BYID[id].element;cnt[e]=(cnt[e]||0)+1});
  const per={};for(const e in cnt){per[e]=0;for(const [n,v] of SYN_STEPS)if(cnt[e]>=n){per[e]=v;break}}
  return{cnt,per,rainbow:Object.keys(cnt).length>=5};
}
function relicTotals(list){
  const t={},byEl={};
  for(const id of (list||[])){const r=RLID[id];if(!r)continue;const k=r.effect.type+(r.effect.element?':'+r.effect.element:'');t[k]=(t[k]||0)+r.effect.value;if(r.effect.element)byEl[r.effect.element]=(byEl[r.effect.element]||0)+1}
  // resonance: 3 relics of one element → that element +15% atk/hp; 5 → also +20% damage against what it beats
  for(const e in byEl){if(byEl[e]>=3){t['teamAtkPct:'+e]=(t['teamAtkPct:'+e]||0)+0.15;t['teamHpPct:'+e]=(t['teamHpPct:'+e]||0)+0.15}if(byEl[e]>=5)t['elementBonus:'+e]=(t['elementBonus:'+e]||0)+0.2}
  t._byEl=byEl;return t;
}
function mods(kind,el,ctx){ // kind: 'main' | 'rift'
  ctx=ctx||{};const R=ctx.relics||{},g=k=>(R[k]||0)+(R[k+':'+el]||0),C=EC.combat,S=ctx.syn||{per:{}},sy=(S.per[el]||0)+(S.rainbow?0.1:0);
  return{
    atk:talentVal('teamAtkPct')+(kind==='rift'?talentVal('riftAtkPct'):0)+g('teamAtkPct')+sy,
    hp:talentVal('teamHpPct')+g('teamHpPct')+sy,
    spd:talentVal('teamSpdPct')+g('teamSpdPct')+(S.rainbow?0.05:0),
    crit:Math.min(C.maxCritChance,C.baseCritChance+knee(talentVal('critPct'))+g('critPct')),
    ls:Math.min(C.maxLifestealPct,knee(talentVal('lifestealPct'))+g('lifestealPct')),
    shield:Math.min(C.maxShieldPct,knee(talentVal('shieldStart'))+g('shieldStart')),
    elem:g('elementBonus'),
    boss:kind==='main'?talentVal('bossDmgPct'):0,
    syn:sy
  };
}
function makeUnit(id,lv,dup,awk,slot,kind,ctx,evo){
  const c=BYID[id],n=evo==null?evoOf(id):evo,s=baseStats(id,lv,dup,awk,n),m=mods(kind,c.element,ctx),P=evoMods(id,n),C=EC.combat,hp=s.hp*(1+m.hp+P.hp);
  return{side:0,slot,id,img:imgOf(id),name:c.name,el:c.element,atk:s.atk*(1+m.atk+P.atk),maxHp:hp,hp,spd:s.spd*(1+m.spd+P.spd),sk:skillAt(id,n),
    crit:Math.min(C.maxCritChance,m.crit+P.crit),ls:Math.min(C.maxLifestealPct,m.ls+P.ls),shield0:Math.min(C.maxShieldPct,m.shield+P.shield),elem:m.elem,bossDmg:m.boss+P.boss}
}
function unitFromCreature(id,slot,kind,ctx){const o=G.coll[id];return makeUnit(id,o.lv,o.dup,o.awk,slot,kind,ctx)}
function expEnemiesR(el,depth,row,type,r){
  const R=EC.rift,F=floorOf(depth,row)+(type==='elite'?1:type==='boss'?2:0),sc=Math.pow(R.enemyScale.mult,F-1),B=R.enemyScale.base;
  const any=a=>{if(!a.length)throw Error('empty enemy pool');return a[Math.floor(r()*a.length)]};
  const mk=(c,i,m)=>enemyUnit({id:c.id,name:c.name,img:c.img,el:c.element,atk:B.atk*sc*(m.atk||1),maxHp:B.hp*sc*(m.hp||1),spd:B.spd*(m.spd||1),sk:m.sk?SKID[c.skill]||null:null,boss:!!m.boss,elite:!!m.elite},i);
  const other=()=>{let e;do e=any(ELS);while(e===el);return e};
  // 2.7.2: the other element is rolled once per group (it used to be re-rolled inside filter(), which could leave nothing)
  if(type==='boss'){const oe=other(),b=any(CR.filter(c=>c.element===el&&c.rarity===5)),mn=CR.filter(c=>c.element===el&&c.rarity>=2&&c.rarity<=3);
    const out=[mk(b,0,{atk:1.75*b.base.atk/22,hp:3.3*b.base.hp/119,spd:1.3*b.base.spd/13,sk:1,boss:1}),mk(any(mn),1,{sk:1}),mk(any(CR.filter(c=>c.element===oe&&c.rarity===2)),2,{sk:1})];
    affix(out[2],r);return out} // the boss itself keeps its tuned numbers (manual fight); a minion carries the trait
  if(type==='elite'){const pool=CR.filter(c=>c.element===el&&(c.rarity===3||c.rarity===4)),oe=other(),p2=CR.filter(c=>c.element===oe&&c.rarity===2);
    const out=[mk(any(pool),0,{atk:1.2,hp:1.5,sk:1,elite:1}),mk(any(pool),1,{atk:1.2,hp:1.5,sk:1,elite:1}),mk(any(p2),2,{sk:1})];affix(out[0],r);if(r()<0.5)affix(out[1],r);return out}
  const n=R.enemyCount,maxR=depth>=3?2:1,out=[];
  for(let i=0;i<n;i++){const e=r()<0.6?el:other();out.push(mk(any(CR.filter(c=>c.element===e&&c.rarity<=maxR)),i,{sk:depth>=2&&r()<0.3?1:0}))}
  if(r()<0.35)affix(out[Math.floor(r()*n)],r);
  return out;
}
function enemyUnit(o,slot){return Object.assign({side:1,slot,crit:EC.combat.baseCritChance,ls:0,shield0:0,elem:0,bossDmg:0,sk:null},o,{hp:o.maxHp})}

/* ---------- enemies ---------- */
function mainEnemies(stage){
  const M=EC.mainline,sc=Math.pow(M.enemyScale.mult,stage);
  if(stage%M.bossEveryStages===0){
    const id=M.bossCycle[(stage/M.bossEveryStages-1)%M.bossCycle.length],c=BYID[id],bm=M.bossMultipliers,ref=M.bossProfileReference;
    return[enemyUnit({id,name:c.name,img:c.img,el:c.element,boss:true,sk:SKID[c.skill]||null,
      atk:M.enemyScale.base.atk*sc*bm.atk*c.base.atk/ref.atk,maxHp:M.enemyScale.base.hp*sc*bm.hp*c.base.hp/ref.hp,spd:M.enemyScale.base.spd*bm.spd*c.base.spd/ref.spd},0)];
  }
  const ch=chapterOf(stage),rel=regionOfChapter(ch).el,off=M.enemyElementOffsets[(stage-1)%M.enemyElementOffsets.length],maxR=cycleOf(ch)>1?2:1;
  return Array.from({length:M.normalEnemyCount},(_,i)=>{
    let el=i<3?rel:M.enemyElementOrder[(i+off)%5];if(i>=3&&el===rel)el=M.enemyElementOrder[(i+off+1)%5];
    const pool=CR.filter(c=>c.element===el&&c.rarity<=maxR),c=pool[(stage+i)%pool.length];
    return enemyUnit({id:c.id,name:c.name,img:c.img,el,atk:M.enemyScale.base.atk*sc,maxHp:M.enemyScale.base.hp*sc,spd:M.enemyScale.base.spd},i)});
}
const floorOf=(depth,row)=>(depth-1)*4+Math.ceil(row*0.75);
// random enemy traits (2.6): every elite and every boss fight gets one (on a minion; the manual boss keeps its tuned numbers), a normal fight sometimes has one marked enemy
const AFFIX=[{n:'狂暴',f:o=>{o.atk*=1.25}},{n:'坚甲',f:o=>{o.shield0=0.2}},{n:'迅捷',f:o=>{o.spd*=1.25}},{n:'巨型',f:o=>{o.maxHp*=1.35;o.spd*=0.9}},{n:'吸魂',f:o=>{o.ls=0.15}},{n:'锐利',f:o=>{o.crit=0.25}}];
function affix(u,r){const a=AFFIX[Math.floor(r()*AFFIX.length)];a.f(u);u.hp=u.maxHp;u.name=a.n+'·'+u.name;u.aff=a.n;return u}
function expEnemies(el,depth,row,type,r){
  if(r){const list=expEnemiesR(el,depth,row,type,r);return list}
  const R=EC.rift,F=floorOf(depth,row)+(type==='elite'?1:type==='boss'?2:0),sc=Math.pow(R.enemyScale.mult,F-1),B=R.enemyScale.base;
  const mk=(c,i,m)=>enemyUnit({id:c.id,name:c.name,img:c.img,el:c.element,atk:B.atk*sc*(m.atk||1),maxHp:B.hp*sc*(m.hp||1),spd:B.spd*(m.spd||1),sk:m.sk?SKID[c.skill]||null:null,boss:!!m.boss,elite:!!m.elite},i);
  if(type==='boss'){const b=BYID[[el+'_13',el+'_14',el+'_15'][(depth-1)%3]],mn=CR.filter(c=>c.element===el&&c.rarity===2);
    return[mk(b,0,{atk:1.75*b.base.atk/22,hp:3.3*b.base.hp/119,spd:1.3*b.base.spd/13,sk:1,boss:1}),mk(mn[depth%mn.length],1,{sk:1}),mk(mn[(depth+1)%mn.length],2,{sk:1})];}
  if(type==='elite'){const pool=CR.filter(c=>c.element===el&&c.rarity===3),o=ELS[(ELS.indexOf(el)+1+row)%5],p2=CR.filter(c=>c.element===o&&c.rarity===2);
    return[mk(pool[row%pool.length],0,{atk:1.2,hp:1.5,sk:1,elite:1}),mk(pool[(row+1)%pool.length],1,{atk:1.2,hp:1.5,sk:1,elite:1}),mk(p2[row%p2.length],2,{sk:1})];}
  return Array.from({length:R.enemyCount},(_,i)=>{const e=i<3?el:ELS[(ELS.indexOf(el)+i+row)%5===ELS.indexOf(el)?(ELS.indexOf(el)+i+row+1)%5:(ELS.indexOf(el)+i+row)%5],
    pool=CR.filter(c=>c.element===e&&c.rarity<=(depth>=3?2:1)),c=pool[(F*3+i)%pool.length];return mk(c,i,{})});
}

/* ---------- battle (pure: randomness from ctx.rng; every event has an id, round, and target HP/shield after it) ---------- */
function battle(P1,P2,ctx){
  ctx=ctx||{};const rng=ctx.rng||rewardRandom,cap=ctx.maxEvents||700;
  const C=EC.combat,all=[...P1,...P2],ev=[];let rnd=0;
  const L=o=>{if(ev.length>=cap)return;o.id=ev.length;o.rd=rnd;const k=o.d!==undefined?o.d:o.r!==undefined?o.r:o.hl;const t=k!==undefined?all[k]:null;if(t){o.hp=Math.round(t.hp);o.sh=Math.round(t.shield)}ev.push(o)};
  let relicRevive=ctx.revive||0,relicReviveUsed=false;
  all.forEach((u,i)=>{u.k=i;u.shield=0;u.dots=[];u.buffs=[];u.stun=0;u.stunRun=0;u.revived=false;u.lowDone=false;u.dead=u.hp<=0;u.taunt=0;u.hp0=u.hp});
  const alive=s=>all.filter(u=>u.side===s&&!u.dead);
  const foes=u=>alive(1-u.side);
  const bsum=(u,k)=>u.buffs.filter(b=>b.k===k&&b.from<=rnd&&b.to>=rnd).reduce((a,b)=>a+b.p,0);
  const atkOf=u=>u.atk*Math.max(0.3,1+bsum(u,'atk'));
  const spdOf=u=>u.spd*Math.max(0.3,1+bsum(u,'spd'));
  // team debuffs from expedition blessings (2.6): weaker, slower, exposed enemies; opening burn and stun; execute; thorns
  const D=ctx.dbf||{},cp=(v,m)=>Math.min(m,Math.max(0,v||0));
  const DB={atk:cp(D.foeAtkPct,0.4),hp:cp(D.foeHpPct,0.3),spd:cp(D.foeSpdPct,0.35),vuln:cp(D.foeVulnPct,0.5),burn:cp(D.foeBurnPct,0.06),stun:cp(D.foeStunPct,0.35),exec:cp(D.executePct,0.6),thorns:cp(D.thornsPct,0.5)};
  const addShield=(u,x)=>{u.shield=Math.min(u.maxHp*C.maxShieldPct,u.shield+x)};
  const heal=(u,x)=>{if(u.dead)return;u.hp=Math.min(u.maxHp,u.hp+x)};
  const hurt=(u,x)=>{x=Math.max(0,x);let s=Math.min(u.shield,x);u.shield-=s;const lost=Math.min(u.hp,x-s);u.hp-=lost;return lost};
  const direct=(src,tg,x)=>{let m=elemMul(src.el,tg.el);if(m>1)m*=1+(src.elem||0);if(tg.boss&&src.side===0)m*=1+(src.bossDmg||0);
    m*=1+Math.max(0,bsum(tg,'vuln'))+(tg.side===1?DB.vuln:0);if(src.side===0&&tg.side===1&&DB.exec&&tg.hp<0.3*tg.maxHp)m*=1+DB.exec;return x*m};
  function effect(u,e,tg){
    const t=e.type;if(u.sk&&u.sk.effect===e)L({sk:u.k,name:u.sk.name,type:t});
    if(t==='guardNext'){const f=alive(u.side).find(v=>v.slot>u.slot)||u;addShield(f,e.pct*f.maxHp);L({hl:f.k,by:u.k})}
    else if(t==='mendOne'){const f=alive(u.side).sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp||a.slot-b.slot)[0];if(f){heal(f,e.pct*f.maxHp);L({hl:f.k,by:u.k})}}
    else if(t==='shield'){addShield(u,e.pct*u.maxHp);L({hl:u.k})}
    else if(t==='heal'){heal(u,e.pct*u.maxHp);L({hl:u.k})}
    else if(t==='buffAtk')u.buffs.push({k:'atk',p:e.pct,from:rnd||1,to:(rnd||1)+(e.turns||1)-1});
    else if(t==='buffSpd')u.buffs.push({k:'spd',p:e.pct,from:rnd||1,to:(rnd||1)+(e.turns||1)-1});
    else if(t==='taunt')u.taunt=(rnd||1)+(e.turns||1)-1;
    else if(t==='dmg'&&tg&&!tg.dead){const d=hurt(tg,direct(u,tg,atkOf(u)*e.pct));L({a:u.k,d:tg.k,v:Math.round(d),x:1})}
    else if(t==='aoe'){for(const f of foes(u)){const d=hurt(f,direct(u,f,atkOf(u)*e.pct));L({a:u.k,d:f.k,v:Math.round(d),x:1})}}
    else if(t==='dot'&&tg&&!tg.dead){const dmg=atkOf(u)*e.pct,old=tg.dots.find(x=>x.src===u.k);if(old){old.v=Math.max(old.v,dmg);old.to=Math.max(old.to,rnd+e.turns)}else tg.dots.push({src:u.k,v:dmg,from:rnd+1,to:rnd+e.turns,el:u.el})}
    else if(['weaken','slow','expose','weakenAll','slowAll','breakShield'].includes(t)){
      const key={weaken:'atk',weakenAll:'atk',slow:'spd',slowAll:'spd',expose:'vuln',breakShield:'vuln'}[t],sign=key==='vuln'?1:-1;
      const tgs=t.endsWith('All')||!tg?foes(u):[tg];
      for(const f of tgs){if(f.dead)continue;if(t==='breakShield'&&f.shield>0){f.shield=0;L({hl:f.k})}f.buffs.push({k:key,p:sign*e.pct,from:rnd||1,to:(rnd||1)+(e.turns||2)-1});L({db:f.k,by:u.k,k:key})}}
    else if(t==='stun'&&tg&&!tg.dead){if(rng()<e.pct&&tg.stunRun<C.maxConsecutiveStunSkips){tg.stun=1;L({st:tg.k,by:u.k})}}
    // 2.9.1 team and finisher effects (one skill per creature, no two alike)
    else if(t==='healAll'){for(const f of alive(u.side)){heal(f,e.pct*f.maxHp);L({hl:f.k})}}
    else if(t==='shieldAll'){for(const f of alive(u.side)){addShield(f,e.pct*f.maxHp);L({hl:f.k})}}
    else if(t==='rally'||t==='haste'){for(const f of alive(u.side))f.buffs.push({k:t==='rally'?'atk':'spd',p:e.pct,from:rnd||1,to:(rnd||1)+(e.turns||1)-1})}
    else if(t==='drain'&&tg&&!tg.dead){const d=hurt(tg,direct(u,tg,atkOf(u)*e.pct));L({a:u.k,d:tg.k,v:Math.round(d),x:1});if(d>0&&!u.dead&&u.hp>0){heal(u,d);L({hl:u.k})}}
    else if(t==='execute'&&tg&&!tg.dead){const low=tg.hp<C.lowHpThreshold*tg.maxHp,d=hurt(tg,direct(u,tg,atkOf(u)*e.pct*(low?2:1)));L({a:u.k,d:tg.k,v:Math.round(d),x:1})}
    else if(t==='chain'){const fs=foes(u),o=fs.filter(f=>f!==tg),f=o.length?o[Math.floor(rng()*o.length)]:(tg&&!tg.dead?tg:null);
      if(f){const d=hurt(f,direct(u,f,atkOf(u)*e.pct));L({a:u.k,d:f.k,v:Math.round(d),x:1})}}
    else if(t==='cleanse'&&!u.dead&&u.hp>0){u.dots=[];u.buffs=u.buffs.filter(b=>(b.k==='atk'||b.k==='spd')&&b.p>0);heal(u,e.pct*u.maxHp);L({hl:u.k})}
  }
  // faints settle as a wave (see ADR notes): revive-or-fall for everyone at 0 HP, then on-faint area hits, then the units those knocked out
  function faints(){const aoes=settleFaints(true);for(const u of aoes)effect(u,u.sk.effect,null);if(aoes.length)settleFaints(false);
    for(const u of all){if(!u.dead&&!u.lowDone&&u.hp<=C.lowHpThreshold*u.maxHp){u.lowDone=true;if(u.sk&&u.sk.trigger==='lowHp')effect(u,u.sk.effect,null)}}}
  function settleFaints(allowAoe){const aoes=[];
    for(const u of all.filter(x=>!x.dead&&x.hp<=0)){const sk=u.sk;
      if(sk&&sk.trigger==='onFaint'&&sk.effect.type==='revive'&&!u.revived){u.revived=true;u.hp=sk.effect.pct*u.maxHp;u.shield=0;u.dots=[];u.stun=0;L({r:u.k,v:Math.round(u.hp),sk:1});continue}
      if(u.side===0&&relicRevive>0&&!relicReviveUsed&&!u.revived){relicReviveUsed=true;u.revived=true;u.hp=Math.min(C.maxRelicReviveHpPct,relicRevive)*u.maxHp;u.shield=0;u.dots=[];u.stun=0;L({r:u.k,v:Math.round(u.hp)});continue}
      u.dead=true;L({f:u.k});if(allowAoe&&sk&&sk.trigger==='onFaint'&&sk.effect.type!=='revive')aoes.push(u)}
    return aoes}
  const over=()=>!alive(0).length||!alive(1).length;
  rnd=1;
  for(const u of all){if(u.side!==1||u.dead)continue;if(DB.atk)u.atk*=1-DB.atk;if(DB.spd)u.spd*=1-DB.spd;if(DB.hp){const f=u.hp/u.maxHp;u.maxHp*=1-DB.hp;u.hp=u.maxHp*f}}
  const firstAlly=all.find(u=>u.side===0&&!u.dead);
  for(const u of all){if(u.side!==1||u.dead)continue;if(DB.burn&&firstAlly)u.dots.push({src:firstAlly.k,v:DB.burn*u.maxHp,from:1,to:3,el:firstAlly.el})}
  for(const u of all){if(u.dead)continue;if(u.shield0){addShield(u,u.shield0*u.maxHp);L({hl:u.k})}if(u.sk&&u.sk.trigger==='battleStart')effect(u,u.sk.effect,null)}
  L({start:1});
  if(DB.stun)for(const u of all)if(u.side===1&&!u.dead&&rng()<DB.stun){u.stun=1;L({st:u.k,by:firstAlly?firstAlly.k:u.k})}
  let paused=false;
  for(rnd=1;rnd<=C.turnLimit;rnd++){
    if(ctx.stopAt&&rnd>ctx.stopAt){paused=true;break}
    L({round:rnd});
    const wb=ctx.waves&&ctx.waves[rnd];
    if(wb){L({wave:wb.i,ok:wb.ok?1:0});if(wb.ok)for(const u of alive(0)){u.buffs.push({k:'atk',p:wb.atk,from:rnd,to:rnd+wb.len-1});if(wb.sh){addShield(u,wb.sh*u.maxHp);L({hl:u.k})}}}
    for(const u of all){if(u.dead)continue;for(const d of u.dots)if(d.from<=rnd&&d.to>=rnd){const x=hurt(u,d.v);L({d:u.k,v:Math.round(x),dot:1,src:d.src})}u.dots=u.dots.filter(d=>d.to>rnd)}
    faints();if(over())break;
    for(const u of all)if(!u.dead&&u.sk&&u.sk.trigger==='turnStart')effect(u,u.sk.effect,null);
    const order=all.filter(u=>!u.dead).sort((a,b)=>spdOf(b)-spdOf(a)||a.side-b.side||a.slot-b.slot);
    for(const u of order){
      if(u.dead)continue;if(over())break;
      if(u.stun){u.stun=0;u.stunRun++;L({s:u.k});continue}
      u.stunRun=0;
      const fs=foes(u);const tg=fs.find(f=>f.taunt>=rnd)||fs[0];if(!tg)break;
      let crit=u.crit+(u.sk&&u.sk.effect.type==='crit'?u.sk.effect.pct:0);crit=Math.min(C.maxCritChance,crit);
      const isCrit=rng()<crit;
      const lost=hurt(tg,direct(u,tg,atkOf(u))*(isCrit?C.critDamageMultiplier:1));
      L({a:u.k,d:tg.k,v:Math.round(lost),c:isCrit?1:0,m:elemMul(u.el,tg.el)});
      const ls=Math.min(C.maxLifestealPct,(u.ls||0)+(u.sk&&u.sk.effect.type==='lifesteal'?u.sk.effect.pct:0));if(ls>0&&lost>0){heal(u,lost*ls);L({hl:u.k})}
      if(DB.thorns&&u.side===1&&tg.side===0&&lost>0&&!u.dead){const back=hurt(u,lost*DB.thorns);L({a:tg.k,d:u.k,v:Math.round(back),x:1,th:1})}
      const killed=tg.hp<=0;
      if(lost>0&&!killed&&tg.sk&&tg.sk.trigger==='onHurt')effect(tg,tg.sk.effect,u);
      if(!u.dead&&u.hp>0&&u.sk&&u.sk.trigger==='onHit'&&!['crit','lifesteal'].includes(u.sk.effect.type))effect(u,u.sk.effect,tg);
      if(killed&&u.hp>0&&u.sk&&u.sk.trigger==='onKill')effect(u,u.sk.effect,tg);
      faints();
    }
    if(over())break;
  }
  const win=!paused&&!alive(1).length&&alive(0).length>0;
  if(!paused)L({end:win?1:0});
  return{win,paused,rounds:Math.min(rnd,C.turnLimit),ev,units:all.map(u=>({id:u.id,img:u.img,name:u.name,el:u.el,side:u.side,maxHp:u.maxHp,hp0:u.hp0,hp:Math.max(0,u.hp),dead:u.dead,boss:!!u.boss,elite:!!u.elite,sk:u.sk?u.sk.name:''}))};
}
function teamUnits(ids,kind,ctx){return ids.map((id,i)=>unitFromCreature(id,i,kind,ctx))}
function fightMain(stage){const tm=team();if(!tm.length)return null;return battle(teamUnits(tm,'main',{syn:synergy(tm)}),mainEnemies(stage),{})}
// light record for replays: keep units + events only
const rec=(b,title,extra)=>Object.assign({title,win:b.win,b},extra||{});

/* ---------- idle: listening time → mainline battles; chapter rewards ---------- */
let idleBusy=false;
function processIdle(quiet){
  if(idleBusy||!CR)return;idleBusy=true;
  try{
    const M=EC.mainline.idle,total=A.listenTotal();
    if(!Number.isFinite(total)||total<0)return;
    if(G.listenSeen==null){G.listenSeen=total;changed();return}
    if(total<G.listenSeen)return;
    const d=(total-G.listenSeen)/1000;
    if(d<=0)return;
    G.listenSeen=total;
    G.bank=Math.min(M.bankCapSeconds,G.bank+d*M.earnedSecondsPerAudioSecond);
    let n=0,gold=0,last=null,lastStage=0;const st0=G.stage;
    if(team().length)while(G.bank>=M.secondsPerBattle&&n<800){
      G.bank-=M.secondsPerBattle;n++;
      gold+=addGold((M.goldBasePerMinute+M.goldPerMinutePerClearedStage*G.stage)*goldMul(talentVal('idleGoldPct')));
      lastStage=G.stage+1;last=fightMain(lastStage);G.stats.battles++;
      if(last&&last.win)G.stage++;
      autoUpgrade();
    }
    if(n){G.lastMain=last?rec(last,`第 ${lastStage} 关 · ${stageName(lastStage)}`,{stage:lastStage,el:regionOfChapter(chapterOf(lastStage)).el}):G.lastMain;log(`听音挂机打了 ${n} 场，主线 ${st0} → ${G.stage} 关，灵石 +${fmt(gold)}`)}
    chapterRewards();
    if(changed()&&n&&!quiet&&n>=3)CilingStore.after(()=>A.toast(`听音挂机：打了 ${n} 场，推进到第 ${G.stage} 关`,3500));
  }finally{idleBusy=false}
}
function chapterRewards(){
  while(G.chapSeen<Math.floor(G.stage/10)){
    G.chapSeen++;const c=G.chapSeen,R=regionOfChapter(c),k=2,soul=3*c;
    G.keys+=k;G.insight+=1;G.soul+=soul;
    G.story.push({k:'clear',c});G.story.push({k:'intro',c:c+1});
    log(`第 ${c} 章「${R.name}」通关：钥匙 +${k}，领悟 +1，魂晶 +${soul}`);
  }
}
function autoUpgrade(){
  let ups=0;const tm=team();
  for(let guard=0;guard<500;guard++){
    const cands=Object.keys(G.coll).filter(id=>BYID[id]&&canLevel(id));if(!cands.length)break;
    cands.sort((a,b)=>(tm.includes(b)-tm.includes(a))||G.coll[a].lv-G.coll[b].lv||powerOf(b)-powerOf(a)||(a<b?-1:1));
    const id=cands[0],o=G.coll[id],cost=goldStep(o.lv);G.gold-=cost;o.paid+=cost;o.lv++;ups++;
  }
  if(ups)sfx('level_up');
  return ups;
}
function giveXp(total,tm){
  if(!tm.length)return;
  const n=tm.length,each=Math.floor(total/n);let rem=total-each*n;
  tm.forEach(id=>G.coll[id].xp+=each);
  if(rem>0){const order=tm.slice().sort((a,b)=>G.coll[a].xp-G.coll[b].xp||(a<b?-1:1));for(let i=0;i<rem;i++)G.coll[order[i%n]].xp++}
}
function canLevel(id){const o=G.coll[id];return o.xp>=cumXp(o.lv+1)&&G.gold>=goldStep(o.lv)}

/* ---------- expedition (roguelike with an end) ---------- */
const NODE={battle:{n:'战斗',ic:'crossed-swords',key:1,c:'#c0563c'},elite:{n:'精英',ic:'horned-skull',key:1,c:'#8a3fb8'},boss:{n:'首领',ic:'dragon-head',key:1,c:'#c22d2d'},
  rest:{n:'篝火',ic:'campfire',key:0,c:'#e08a2c'},shop:{n:'书商',ic:'swap-bag',key:0,c:'#2f8a5b'},chest:{n:'宝箱',ic:'open-treasure-chest',key:0,c:'#c79a1b'},
  event:{n:'奇遇',ic:'scroll-unfurled',key:0,c:'#3a7fc0'},tablet:{n:'碑文',ic:'stone-tablet',key:0,c:'#6d7a86'},mystery:{n:'迷雾',ic:'dice-six-faces-five',key:0,c:'#5b5f97'}};
const NODE_EN={battle:['confront','the enemy'],elite:['Challenge','an elite'],boss:['confront','the boss'],rest:['sustain','the team'],shop:['Trade','with a merchant'],chest:['Unlock','a chest'],event:['Explore','the unknown'],tablet:['Decipher','an inscription'],mystery:['Investigate','the mist']};
// only nodes whose action word is a real dictionary word get an English line (tap it to hear / look it up)
const enTag=t=>{const [w,rest]=NODE_EN[t];if(!(window.VOCAB&&VOCAB.has(w)&&A.D.W[w]))return'';return `<span class="gm-en">${VOCAB.chip(w,'route')} ${rest}</span>`};
const NODE_TIP={battle:'普通战斗，赢了选 1 个祝福',elite:'更强的敌人，赢了的祝福品质更高',boss:'打赢就通关这次远征',rest:'回复生命，或冥想换一个稀有祝福',shop:'用灵石买祝福、治疗',chest:'免费选 1 个祝福',event:'随机事件，选项写明得失',tablet:'读几个你的词书里的词，拿魂晶和小祝福',mystery:'走进去才知道：多半是奇遇，也可能是宝箱、篝火，或者一场不花钥匙的伏击'};
const ROWS=12;
function wpick(r,w){const ks=Object.keys(w),t=ks.reduce((a,k)=>a+w[k],0);let x=r()*t;for(const k of ks){x-=w[k];if(x<0)return k}return ks[0]}
function genMap(seed){
  const r=seeded(seed),rows=[];
  for(let i=1;i<=ROWS;i++){
    // 2.6: the first row always has a fight and one free node, but which free node varies; rows hold 2–4 choices
    if(i===1){const free=wpick(r,{event:45,tablet:20,mystery:25,chest:10});rows.push(r()<0.5?['battle',free]:[free,'battle']);continue}
    if(i===ROWS){rows.push(['boss']);continue}
    if(i===ROWS-1){const a=wpick(r,{rest:50,shop:30,mystery:20});let b;do b=wpick(r,{rest:30,shop:40,event:15,mystery:15});while(b===a);rows.push([a,b]);continue}
    if(i===6){rows.push([wpick(r,{chest:45,event:25,mystery:20,shop:10}),'elite']);continue}
    const n=r()<0.3?2:r()<0.8?3:4,opts=[];let guard=0;
    while(opts.length<n&&guard++<60){const t=wpick(r,i>=4?{battle:36,elite:14,event:16,rest:8,shop:7,tablet:9,mystery:12,chest:4}:{battle:46,event:20,tablet:12,shop:8,mystery:12,chest:4});if(!opts.includes(t))opts.push(t)}
    if(!opts.some(t=>t==='battle'||t==='elite'))opts[0]='battle';
    rows.push(opts);
  }
  return rows;
}
const EXP_TIERS={battle:{1:.65,2:.28,3:.07},elite:{1:.25,2:.55,3:.2},chest:{1:.4,2:.45,3:.15},rare:{1:0,2:.75,3:.25},legend:{1:0,2:0,3:1},swap:{1:0,2:.6,3:.4}};
function drawOffer(weights,teamIds,n,exclude,kind){
  const els=new Set(teamIds.map(id=>BYID[id].element)),out=[];
  const ok=x=>!x.id.startsWith('x_')&&(!x.effect.element||els.has(x.effect.element))&&(!kind||x.kind===kind);
  for(let k=0;k<(n||3);k++){
    const tier=+wpick(Math.random,weights);
    const ex=x=>!out.includes(x.id)&&!(exclude||[]).includes(x.id);
    let pool=RL.filter(x=>ok(x)&&x.tier===tier&&ex(x));if(!pool.length)pool=RL.filter(x=>ok(x)&&ex(x));
    if(!pool.length)break;out.push(pool[Math.floor(Math.random()*pool.length)].id);
  }
  return out;
}
const DBF_KEYS=['foeAtkPct','foeHpPct','foeSpdPct','foeVulnPct','foeBurnPct','foeStunPct','executePct','thornsPct'];
function dbfOf(R){const o={};for(const k of DBF_KEYS)if(R[k])o[k]=R[k];return o}
function expCtx(E){return{syn:synergy(E.team),relics:relicTotals(E.relics)}}
function bookCoverage(bookId){if(!window.VOCAB||!VOCAB.ready)return{seen:0,learned:0,n:0};return VOCAB.coverage(bookId)}
function startExp(el,depth,bookId,goal){
  const tm=team();if(!tm.length)return'先答一道题领到初始词灵';
  if(G.exp)return'已经有一次远征在进行';
  const seed=(Date.now()&0x7fffffff)^Math.floor(Math.random()*1e9);
  const cov=bookCoverage(bookId);
  const sw=cov.seen>=0.6?EXP_TIERS.elite:cov.seen>=0.25?EXP_TIERS.chest:EXP_TIERS.battle;
  const sup=G.supply>0?1:0;if(sup)G.supply--;
  G.exp={el,depth,book:bookId,seed,map:genMap(seed),row:0,path:[],team:tm.slice(),hp:Object.fromEntries(tm.map(id=>[id,1])),relics:[],gold:0,soul:0,words:[],wins:0,
    learn:{goal:goal||30,n:0,ok:0,words:[],types:{},retry:[]},
    pending:{k:'relic',opts:drawOffer(sw,tm),from:'start',why:`出发祝福（行囊词书见过 ${pct(cov.seen)} 的词，覆盖率越高，品质越好）`,more:sup,moreTier:'rare',moreWhy:'远征补给：额外一个稀有祝福'},startedAt:Date.now()};
  log(`出发远征：${W_().regionOf(el).name} · 深度 ${depth} · 学习目标 ${goal||30} 题${sup?' · 用掉 1 份远征补给':''}`);
  return null;
}
function eventAnswer(ok){const E=G.exp,P=E&&E.pending;if(!P||P.k!=='event'||!P.q||P.qs.counted)return;P.qs.done=true;P.qs.ok=ok;learnAnswer(E,P.q,P.qs,ok,'event');
  P.boost=ok?1.5:1;P.bonus=ok?'答对了：下面每个选项的回复、灵石、魂晶 ×1.5，祝福多一个可选':'答错了：选项按原效果'}
const expAlive=E=>E.team.filter(id=>(E.hp[id]||0)>0&&G.coll[id]);
function expHurt(E,x){for(const id of expAlive(E))E.hp[id]=Math.max(0.01,E.hp[id]-x)}
function expHeal(E,x,rev){for(const id of E.team){if(!G.coll[id])continue;if((E.hp[id]||0)<=0){if(rev)E.hp[id]=rev}else E.hp[id]=Math.min(1,E.hp[id]+x)}}
function expWords(E,n){if(!window.VOCAB||!VOCAB.ready)return[];const ws=VOCAB.pickWeak(n,new Set(E.words),E.book);E.words.push(...ws);return ws}
// choose the next node. Returns {battle} when a fight happened (for the viewer) or an error string.
function expGo(i){
  const E=G.exp;if(!E)return{err:'没有进行中的远征'};if(E.pending||E.fight||E.bossf)return{err:'先处理当前的选择'};
  let t=(E.map[E.row]||[])[i];if(!t)return{err:'没有这个节点'};
  if(NODE[t].key&&G.keys<NODE[t].key)return{err:`需要 1 把秘境钥匙（每答对 ${EC.quiz.riftKeyEveryCorrect} 题得 1 把）`};
  const row=E.row+1;E.path.push(i);
  if(NODE[t].key){G.keys-=NODE[t].key;if(!E.paid){E.paid=1;releaseHeld(E)}if(t==='boss')bossStart(E,row);else fightStart(E,t,row);return{fight:t}}
  if(t==='mystery'){t=wpick(Math.random,{event:42,chest:18,rest:14,ambush:16,tablet:10});E.mystery=t;
    if(t==='ambush'){fightStart(E,'battle',row);E.fight.ambush=1;log('迷雾里冲出一群敌人（不花钥匙）');return{fight:'battle'}}}
  E.row=row;
  if(t==='rest')E.pending={k:'rest'};
  else if(t==='chest')E.pending={k:'relic',opts:drawOffer(EXP_TIERS.chest,E.team),from:'chest',why:'宝箱'};
  else if(t==='shop'){const m=1+0.3*(E.depth-1),price=[0,45,100,200];E.pending={k:'shop',items:drawOffer(EXP_TIERS.chest,E.team).map(id=>({id,p:Math.round(price[RLID[id].tier]*m),sold:0})),heal:Math.round(30*m),healed:0}}
  else if(t==='tablet')E.pending={k:'stele',words:steleWords(E),prog:{},why:'古语灵碑',reward:{soul:2+E.depth,relic:'x_rubbing'}};
  else if(t==='event'){const pool=W_().EVENTS.filter(ev=>!(E.seenEv||[]).includes(ev.id));const L=pool.length?pool:W_().EVENTS;const ev=L[Math.floor(Math.random()*L.length)];(E.seenEv=E.seenEv||[]).push(ev.id);
    E.pending={k:'event',ev:ev.id,q:newQ(E),qs:{}}}
  return{};
}
// economy rule (2.5): the first row costs no key, so nothing earned there is permanent until the run spends a key.
// Event gold and creatures wait in E.held and are paid when the first key node starts; a retreat before that pays no
// soul and drops what is held. Learning evidence from those questions is kept either way.
// gold earned before the run has spent a key (free first row, free ambush) waits in E.held like event gains
function payOrHold(E,v){if(E.paid){const g=addGold(v);E.gold+=g;return g}(E.held=E.held||{gold:0,cr:0}).gold+=Math.floor(v);return Math.floor(v)}
function releaseHeld(E){const H=E.held;if(!H)return;if(H.gold){const g=addGold(H.gold);E.gold+=g;log(`寄存的奇遇灵石到账 +${g}`)}
  for(let i=0;i<(H.cr||0);i++){const r=grant(E.el,1);E.reveal=(E.reveal||[]).concat([r])}if(H.cr)log(`寄存的奇遇词灵到账 ×${H.cr}`);E.held=null}
function evVal(E,kind,n){return kind==='g'?Math.round((20+8*E.depth)*(n||1)):2+E.depth}
// resolve the pending choice. Returns an error string or null.
function expResolve(choice){
  const E=G.exp;if(!E||!E.pending)return'没有待处理的选择';const P=E.pending;
  if(P.k==='relic'){
    if(choice==='skip'){if(P.from==='battle'||P.from==='elite'){const g=payOrHold(E,10+4*E.depth);log(`放弃祝福，灵石 +${g}`)}else log('放弃这次祝福')}
    else{if(!P.opts.includes(choice))return'不在选项里';E.relics.push(choice);log(`远征祝福：${RLID[choice].name}（${RLID[choice].desc}）`)}
    E.pending=P.more>0?{k:'relic',opts:drawOffer(EXP_TIERS[P.moreTier||'battle'],E.team),from:P.from,why:P.moreWhy||P.why,more:P.more-1}:null;if(E.pending)E.pending.newRelic=1;return null}
  if(P.k==='rest'){if(choice==='heal'){expHeal(E,0.4,0.3);E.pending=null;log('篝火休整：全队恢复 40%')}else{E.pending={k:'relic',opts:drawOffer(EXP_TIERS.rare,E.team),from:'rest',why:'冥想'}}return null}
  if(P.k==='shop'){
    if(choice==='leave'){E.pending=null;return null}
    if(choice==='heal'){if(P.healed)return'已经买过了';if(G.gold<P.heal)return'灵石不够';G.gold-=P.heal;P.healed=1;expHeal(E,0.3,0.15);return null}
    const it=P.items[+choice];if(!it||it.sold)return'已售出';if(G.gold<it.p)return'灵石不够';G.gold-=it.p;it.sold=1;E.relics.push(it.id);log(`买下祝福：${RLID[it.id].name}（${it.p} 灵石）`);return null}
  if(P.k==='words'){const R=P.reward||{};if(R.soul){E.soul+=R.soul}if(R.relic)E.relics.push(R.relic);E.pending=P.then||null;return null}
  if(P.k==='stele'){if(choice==='claim'){if(P.words.length<3)return'碑文不足三个词，这块碑无法领取';if(!steleOk(P))return'三个词都完成才能领取';if(P.claimed)return'已经领过了';P.claimed=true;const R=P.reward||{};if(R.soul)E.soul+=R.soul;if(R.relic)E.relics.push(R.relic);log(`古语灵碑：读完 ${P.words.join('、')}，魂晶 +${R.soul||0}`);E.pending=null;return null}
    if(choice==='leave'){E.pending=null;log('离开灵碑（没有领取）');return null}return'未知的选择'}
  if(P.k==='event'){
    if(choice==='leave'){if(P.q&&!P.qs.done)return'先答上面的题，再做选择';E.pending=null;log('奇遇：什么也没选，继续走');return null}
    const ev=W_().EVENTS.find(x=>x.id===P.ev),o0=ev&&ev.opts[+choice];if(!o0)return'没有这个选项';if(P.q&&!P.qs.done)return'先答上面的题，再做选择';
    const bo=P.boost||1,fx=Object.assign({},o0.fx);
    // random outcome options (2.6): one branch is rolled, then the answer bonus applies to it as usual
    if(fx.lottery){const L=fx.lottery,ix=+wpick(Math.random,Object.fromEntries(L.map((x,i)=>[i,x.w])));delete fx.lottery;Object.assign(fx,L[ix].fx);log(`「${ev.name}」：${L[ix].t}`);const msg=L[ix].t;CilingStore.after(()=>A.toast('🎲 '+msg,2800))}if(bo>1){for(const k of ['heal','revive','gold','soul'])if(fx[k])fx[k]=k==='revive'||k==='heal'?Math.min(1,fx[k]*bo):fx[k]*bo}
    const o=Object.assign({},o0,{fx});let next=null;
    if(fx.pay){if(G.gold<evVal(E,'g',fx.pay))return'灵石不够';G.gold-=evVal(E,'g',fx.pay)}
    if(fx.loseRelic&&E.relics.length)E.relics.splice(Math.floor(Math.random()*E.relics.length),1);
    if(fx.heal||fx.revive)expHeal(E,fx.heal||0,fx.revive||0);
    if(fx.hurt)expHurt(E,fx.hurt);
    if(typeof fx.relic==='string')E.relics.push(fx.relic);
    if(typeof fx.relic==='number')next={k:'relic',opts:drawOffer(EXP_TIERS.battle,E.team),from:'event',why:ev.name,more:fx.relic-1};
    if(fx.relicTier)next={k:'relic',opts:drawOffer(EXP_TIERS.rare,E.team),from:'event',why:ev.name,more:fx.relicMore||0,moreTier:'rare'};
    if(fx.relicId)E.relics.push(fx.relicId);
    if(fx.dupRelic&&E.relics.length)E.relics.push(E.relics[Math.floor(Math.random()*E.relics.length)]);
    if(fx.relicKind)next={k:'relic',opts:drawOffer(EXP_TIERS.chest,E.team,3,null,fx.relicKind),from:'event',why:ev.name};
    // before the first key is spent (the free first row) gold and creatures from events are held, not paid out
    if(fx.gold){const v=evVal(E,'g',fx.gold);if(E.paid){const g=addGold(v);E.gold+=g}else{(E.held=E.held||{gold:0,cr:0}).gold+=v}}
    if(fx.creature){if(E.paid){const r=grant(E.el,1);E.reveal=(E.reveal||[]).concat([r])}else (E.held=E.held||{gold:0,cr:0}).cr++}
    if(fx.swap){if(E.relics.length)E.relics.splice(Math.floor(Math.random()*E.relics.length),1);next={k:'relic',opts:drawOffer(EXP_TIERS.swap,E.team),from:'event',why:ev.name}}
    if(fx.gamble){if(Math.random()<0.5)next={k:'relic',opts:drawOffer(EXP_TIERS.legend,E.team),from:'event',why:'骰子：赢了！'};else{expHurt(E,0.25);log('骰子：输了，全队受伤')}}
    if(fx.upgrade&&E.relics.length){const old=RLID[E.relics.shift()],up=RL.filter(x=>!x.id.startsWith('x_')&&x.effect.type===old.effect.type&&x.tier>old.tier&&(!x.effect.element||E.team.some(id=>BYID[id].element===x.effect.element)));
      const pick=up.length?up[Math.floor(Math.random()*up.length)]:RL.filter(x=>x.tier===3&&!x.effect.element)[0];E.relics.push(pick.id);log(`铭刻炉：${old.name} → ${pick.name}`)}
    if(fx.bookRelic){const cov=bookCoverage(E.book),id=cov.seen>=0.6?'x_quill':cov.seen>=0.25?'x_bookmark':'x_rubbing';next={k:'words',words:expWords(E,fx.words||4),why:ev.name,reward:{relic:id},note:`词书见过 ${pct(cov.seen)} 的词 → ${RLID[id].name}：${RLID[id].desc}`}}
    else if(fx.words)next={k:'words',words:expWords(E,fx.words),why:ev.name,reward:{soul:fx.soul?evVal(E,'s'):0}};
    log(`奇遇「${ev.name}」：${o.t}`);
    if(next&&next.k==='relic'&&bo>1){const more=drawOffer(EXP_TIERS.rare,E.team,1,next.opts);next.opts=next.opts.concat(more)} // drawn from what is left, never a repeat
    if(next&&next.k==='words'&&next.reward&&next.reward.soul&&bo>1)next.reward.soul=Math.round(next.reward.soul*bo);
    E.pending=next;if(!expAlive(E).length){finishExp(false)}return null}
  return'未知的选择';
}
function finishExp(win,retreat){
  const E=G.exp;if(!E)return;
  const S=EC.rift.soulSettlement,R=relicTotals(E.relics),cleared=floorOf(E.depth,win?ROWS:E.row)*(E.row>0||win?1:0);
  let soul=cleared>0?Math.floor(S.coefficient*Math.pow(cleared,S.exponent)*(1+talentVal('soulPct')+(R.soulPct||0))):0;
  if(win)soul=Math.floor(soul*1.6)+5*E.depth;
  soul+=E.soul;
  const free=!E.paid&&!win;if(free){if(soul||E.held)log('没进过钥匙战斗就结束：不结算魂晶，寄存的奇遇奖励放弃');soul=0;E.held=null}
  G.soul+=soul;
  let creature=null;
  if(win){const first=(G.expBest[E.el]||0)<E.depth;G.expBest[E.el]=Math.max(G.expBest[E.el]||0,E.depth);G.stats.wins++;creature=grant(E.el,E.depth>=3?3:first?3:2);if(E.depth>G.best)G.best=E.depth}
  G.stats.runs++;
  const Ln=learnState(E);
  G.lastRun={win,retreat:!!retreat,free,el:E.el,depth:E.depth,row:E.row,soul,gold:E.gold,relics:E.relics.slice(),words:E.words.slice(),creature,reveal:E.reveal||[],at:Date.now(),seen:0,
    learn:{goal:Ln.goal,n:Ln.n,ok:Ln.ok,words:Ln.words.slice(),types:Ln.types}};
  log(`远征${win?'通关':retreat?'撤退':'失败'}：${W_().regionOf(E.el).name} 深度 ${E.depth}，走到第 ${E.row} 步，魂晶 +${soul}`);
  sfx(win?'capture_rare':'rift_failed');
  G.exp=null;autoTalents();autoUpgrade();
}
/* ---------- 学习战斗：小怪＝自动战棋 + 每波必答一题；首领＝手动回合制 ----------
   所有战斗状态都存进 G.exp：开战时把双方数值快照下来，每一波的题目和首答结果也存下来。
   回放某一波时用同一个种子和同样的首答结果从头重算，所以退出、重启后看到的是同一场战斗；答案改不了，奖励也不会重复。 */
const REG_SEC={fire:'RA',water:'FIB',wind:'WFD',thunder:'SST',earth:'DRAG'};
const WAVE_ROUNDS=1,MAX_WAVES=5,WAVE_ATK=0.15,WAVE_SH=0.08;
function learnState(E){return E.learn||(E.learn={goal:30,n:0,ok:0,words:[],types:{},retry:[]})}
function learnWord(E){if(!window.LEARN||!window.VOCAB||!VOCAB.ready)return null;const L=learnState(E);LEARN.tickRetry(L.retry);L.recent=L.recent||[];return LEARN.pickSrc({book:E.book,retry:L.retry,recent:L.recent})}
// a word first met as a preview in this run stays a preview for every later question on it (retry, drill, restart)
const isPreview=(E,w)=>!!(learnState(E).pv||{})[w];
function newQ(E,ctx){const src=learnWord(E);if(!src)return null;const w=src.w,L=learnState(E);const last=L.lastTypes||[];
  const q=LEARN.makeFor(w,Object.assign({region:REG_SEC[E.el],avoid:last.slice(-2)},ctx||{}));
  if(q){L.lastTypes=last.concat(q.type).slice(-4);if(src.preview||isPreview(E,w)){q.preview=1;(L.pv=L.pv||{})[w]=1}}return q}
// first answer of any expedition question: counts toward the run's learning goal and is written as evidence once
// 2.7.3: one answer = one transaction: first-answer mark, run tallies, retry list (with its preview flag), the optional
// extra writes of the caller (drill reward), the dimension record and the memory-model review. If anything throws,
// the store drops its writes and the run object and currencies in memory are put back; the error reaches the question,
// which opens again. Preview words (q.preview or met as preview in this run) are never recorded.
function learnAnswer(E,q,st,ok,src,extra){
  if(!q||st.counted)return;
  const TOUCH=['learn','words','gold','hp','drillPaid'],snapE=JSON.stringify(TOUCH.map(k=>[k,k in E,E[k]])),snapG={gold:G.gold,gf:G.gf,keys:G.keys,soul:G.soul,insight:G.insight},snapSt=JSON.stringify(st);
  try{CilingStore.atomic(()=>{st.counted=true;const L=learnState(E),pv=!!q.preview||isPreview(E,q.w);if(pv)(L.pv=L.pv||{})[q.w]=1;
    L.n++;if(ok)L.ok++;if(!L.words.includes(q.w))L.words.push(q.w);L.types[q.type]=(L.types[q.type]||[0,0]);L.types[q.type][ok?0:1]++;
    if(!ok)L.retry.push({w:q.w,left:3,pv:pv?1:0});
    if(!E.words.includes(q.w))E.words.push(q.w);
    if(extra)extra();
    if(!pv)LEARN.record(q,ok,src,st);
    save()})}
  catch(e){for(const [k,had,v] of JSON.parse(snapE)){if(had)E[k]=v;else delete E[k]}Object.assign(G,snapG);
    const s0=JSON.parse(snapSt);for(const k of Object.keys(st))delete st[k];Object.assign(st,s0);st.done=false;delete st.ok;throw e}
}
const snapUnit=u=>({id:u.id,img:u.img,name:u.name,el:u.el,atk:u.atk,maxHp:u.maxHp,hp:u.hp,spd:u.spd,crit:u.crit,ls:u.ls,shield0:u.shield0,elem:u.elem,bossDmg:u.bossDmg||0,sk:u.sk?u.sk.id:null,skn:u.sk&&u.sk.evo||0,boss:!!u.boss,elite:!!u.elite,slot:u.slot,side:u.side});
const unsnap=o=>Object.assign({},o,{sk:o.sk?scaleSkill(SKID[o.sk],o.skn||0):null}); // skn: evolution stage of the skill (2.8)
function fightStart(E,t,row){
  const ctx=expCtx(E);
  const units=E.team.map((id,s)=>{const u=unitFromCreature(id,s,'rift',ctx);u.hp=u.maxHp*(E.hp[id]||0);return u}).filter(u=>u.hp>0);
  E.fight={t,row,seed:(Math.random()*2147483647)|0,us:units.map(snapUnit),en:expEnemies(E.el,E.depth,row,t,seeded((E.seed^(row*2654435761))>>>0)).map(snapUnit),revive:ctx.relics.reviveOnce||0,dbf:dbfOf(ctx.relics),waves:[],played:0,evShown:0};
  E.fight.waves.push({q:newQ(E),st:{}});
}
function fightSim(F,uptoWave){
  const waves={};for(let k=0;k<=uptoWave;k++){const W=F.waves[k];if(!W)break;waves[k*WAVE_ROUNDS+1]={i:k,ok:!!(W.st&&W.st.ok),atk:WAVE_ATK,sh:WAVE_SH,len:WAVE_ROUNDS}}
  const stopAt=uptoWave<MAX_WAVES-1?(uptoWave+1)*WAVE_ROUNDS:0;
  return battle(F.us.map(o=>Object.assign(unsnap(o),{side:0})),F.en.map(o=>enemyUnit(unsnap(o),o.slot)),{rng:seeded(F.seed),waves,stopAt,revive:F.revive,dbf:F.dbf||null});
}
// 3.1: the learning goal (15 / 30 / 60) sets the pace. While the run is behind goal × (row / 12), a wave asks up to 3
// more questions and a boss turn up to 2 (连答; a right answer on a boss turn also gives +1 灵力). They count toward the goal.
const EX_MAX={wave:3,boss:2};
function behind(E){const L=learnState(E);return L.n<L.goal*Math.min(1,Math.max(1,E.row||1)/12)}
function nextExtra(E,host,kind){host.ex=host.ex||[];const p=host.ex.find(x=>!x.st.done);if(p)return p;
  if(host.ex.length>=EX_MAX[kind]||!behind(E))return null;const q=newQ(E);if(!q)return null;const x={q,st:{}};host.ex.push(x);save();return x}
function fightAnswer(k,ok){const E=G.exp,F=E&&E.fight;if(!F)return;const W=F.waves[k];if(!W||W.st.counted)return;W.st.done=true;W.st.ok=ok;learnAnswer(E,W.q,W.st,ok,'battle')}
// play wave k (its question must be answered). Returns {b, from, over}
function fightRun(k){
  const E=G.exp,F=E&&E.fight;if(!F)return null;const W=F.waves[k];if(!W||(W.q&&!W.st.done))return null;
  const b=fightSim(F,k),from=F.evShown||0;F.evShown=b.ev.length;F.played=Math.max(F.played,k+1);
  if(b.paused){if(F.waves.length===k+1)F.waves.push({q:newQ(E),st:{}});return{b,from,over:false}}
  // battle over: apply the result once
  b.units.forEach(u=>{if(u.side===0)E.hp[u.id]=u.dead?0:Math.max(0.01,u.hp/u.maxHp)});G.stats.battles++;
  const t=F.t,row=F.row;E.fight=null;
  G.lastExpBattle=rec(b,`${W_().regionOf(E.el).name} · 第 ${row} 步 · ${NODE[t].n}`,{el:E.el});
  if(!b.win){finishExp(false);return{b,from,over:true,win:false}}
  E.row=row;E.wins++;G.stats.floors++;
  const ctx=expCtx(E),F2=floorOf(E.depth,row),gp=EC.rift.goldPerClearedFloor,g=payOrHold(E,(gp.base+gp.perFloor*F2)*goldMul(ctx.relics.goldPct||0)*(t==='elite'?1.5:1));
  E.pending={k:'relic',opts:drawOffer(EXP_TIERS[t],E.team),from:t,why:(t==='elite'?'精英掉落（稀有以上更常见）':'战斗胜利')+` · 灵石 +${g}${E.paid?'':'（寄存，花第一把钥匙后到账）'}`};
  return{b,from,over:true,win:true,gold:g};
}
/* boss: real turn-based. Each turn: intent → one question (+1 灵力, +1 more if right first time) → pick an action → both sides resolve. */
// tuning knobs for the manual boss (see evidence/v2/learncombat/boss-balance.md)
const BT={hp:1.8,strike:2.2,heavy:1.5,enr:1.25,mult:{attack:1,guard:0.6,heal:0.5,interrupt:0.8,burst:2.3},guardSh:0.4,reflect:0.3,heal:0.3};
const MP_MAX=5;
const BOSS_WORD={guard:'immune',heal:'remedy',interrupt:'intervene',burst:'erupt'};
const BOSS_ACTS={attack:{n:'攻击',en:'Attack',cost:0,ic:'broadsword',d:'全队普通攻击'},guard:{n:'护盾',en:'Shield',cost:1,ic:'checked-shield',d:'每只上 40% 护盾，吸收的伤害反弹 30%，再打 0.6 倍'},
  heal:{n:'治疗',en:'Heal',cost:2,ic:'heart-plus',d:'全队回复 30% 生命，再打 0.5 倍'},interrupt:{n:'打断',en:'Interrupt',cost:1,ic:'fist',d:'打断首领蓄力（狂暴免疫时无效），再打 0.8 倍'},burst:{n:'爆发',en:'Burst',cost:3,ic:'fire-ring',d:'全队 2.3 倍伤害'}};
function bossStart(E,row){
  const ctx=expCtx(E),bu=expEnemies(E.el,E.depth,row,'boss',seeded((E.seed^(row*2654435761))>>>0))[0];
  const us=E.team.map((id,s)=>{const u=unitFromCreature(id,s,'rift',ctx);u.hp=u.maxHp*(E.hp[id]||0);return u}).filter(u=>u.hp>0).map(u=>Object.assign(snapUnit(u),{sh:0}));
  const dbf=dbfOf(ctx.relics),bh=bu.maxHp*BT.hp*(1-Math.min(0.3,dbf.foeHpPct||0));
  E.bossf={row,dbf,seed:(Math.random()*2147483647)|0,turn:1,mp:2,boss:Object.assign(snapUnit(bu),{atk:bu.atk*(1-Math.min(0.4,dbf.foeAtkPct||0)),maxHp:bh,hp:bh}),us,charge:false,phase:'q',q:newQ(E),qs:{},log:[],revive:ctx.relics.reviveOnce||0,revUsed:false};
}
function bossIntent(B){
  const enr=B.boss.hp<B.boss.maxHp*0.4;
  if(B.charge)return{k:'heavy',enr,text:'A massive blast will hit everyone.',zh:'蓄满的能量会打全队（1.5 倍）'};
  const c=(B.turn-1)%3;
  if(c===2)return{k:'charge',enr,immune:enr,text:enr?'It will accumulate energy — and it is immune to interruption.':'It will accumulate energy for a blast.',zh:enr?'蓄力（狂暴：免疫打断）':'蓄力，下回合打全队；可以打断'};
  return{k:'strike',enr,text:'It will strike your front line.',zh:'重击前排一只（2.2 倍）'};
}
function bossAnswer(ok){const E=G.exp,B=E&&E.bossf;if(!B||B.phase!=='q'||B.qs.counted)return;B.qs.done=true;B.qs.ok=ok;learnAnswer(E,B.q,B.qs,ok,'boss');B.mp=Math.min(MP_MAX,B.mp+1+(ok?1:0));B.gain=1+(ok?1:0);B.phase='act'}
function teamHit(B,mult,r){const D=B.dbf||{},vm=(1+Math.min(0.5,D.foeVulnPct||0))*(B.boss.hp<0.3*B.boss.maxHp?1+Math.min(0.6,D.executePct||0):1);
  let tot=0,crits=0;for(const u of B.us){if(u.hp<=0)continue;let d=u.atk*elemMul(u.el,B.boss.el)*(elemMul(u.el,B.boss.el)>1?1+(u.elem||0):1)*mult*vm;if(r()<u.crit){d*=EC.combat.critDamageMultiplier;crits++}tot+=d}return{d:tot,crits}}
// one full turn. Returns a summary for the animation, or an error string.
function bossAct(k){
  const E=G.exp,B=E&&E.bossf;if(!B||B.phase!=='act')return{err:'先答题'};const A_=BOSS_ACTS[k];if(!A_)return{err:'未知行动'};if(B.mp<A_.cost)return{err:'灵力不够'};
  const r=seeded(B.seed+B.turn*7919),it=bossIntent(B),out={act:k,turn:B.turn,intent:it.k,dealt:0,taken:[],healed:0,interrupted:false,reflect:0};
  B.mp-=A_.cost;
  // player
  const mult=BT.mult[k],h=teamHit(B,mult,r);out.dealt=Math.round(h.d);out.crits=h.crits;B.boss.hp=Math.max(0,B.boss.hp-h.d);
  if(k==='guard')for(const u of B.us)if(u.hp>0)u.sh=Math.min(u.maxHp*0.6,(u.sh||0)+u.maxHp*BT.guardSh);
  if(k==='heal')for(const u of B.us)if(u.hp>0){const x=Math.min(u.maxHp-u.hp,u.maxHp*BT.heal);u.hp+=x;out.healed+=Math.round(x)}
  if(k==='interrupt'&&it.k==='charge'&&!it.immune){out.interrupted=true}
  // boss
  if(B.boss.hp>0){
    const atk=B.boss.atk*(it.enr?BT.enr:1),alive=B.us.filter(u=>u.hp>0);
    const hit=(u,x)=>{x*=elemMul(B.boss.el,u.el);const s=Math.min(u.sh||0,x);u.sh=(u.sh||0)-s;const lost=Math.min(u.hp,x-s);u.hp-=lost;out.taken.push({id:u.id,v:Math.round(lost),abs:Math.round(s)});if(k==='guard')out.reflect+=s*BT.reflect;if(lost>0&&B.dbf&&B.dbf.thornsPct)out.reflect+=lost*Math.min(0.5,B.dbf.thornsPct);
      if(u.hp<=0&&B.revive>0&&!B.revUsed){B.revUsed=true;u.hp=u.maxHp*Math.min(EC.combat.maxRelicReviveHpPct,B.revive);out.revived=u.id}};
    if(it.k==='strike'&&alive[0])hit(alive[0],atk*BT.strike);
    if(it.k==='heavy')alive.forEach(u=>hit(u,atk*BT.heavy));
    if(it.k==='charge')B.charge=!out.interrupted;else B.charge=false;
    if(B.dbf&&B.dbf.foeBurnPct&&B.turn<=3){const bd=B.boss.maxHp*Math.min(0.06,B.dbf.foeBurnPct);out.reflect+=bd;out.burn=Math.round(bd)}
    if(out.reflect){B.boss.hp=Math.max(0,B.boss.hp-out.reflect);out.reflect=Math.round(out.reflect)}
  }
  for(const u of B.us)if(k!=='guard')u.sh=Math.max(0,(u.sh||0)*0.5); // shields fade
  B.log.unshift(out);if(B.log.length>30)B.log.length=30;
  const won=B.boss.hp<=0,lost=!B.us.some(u=>u.hp>0);
  if(won||lost){
    for(const u of B.us)E.hp[u.id]=u.hp<=0?0:Math.max(0.01,u.hp/u.maxHp);G.stats.battles++;E.bossf=null;
    if(won){E.row=B.row;E.wins++;const F2=floorOf(E.depth,B.row),gp=EC.rift.goldPerClearedFloor,g=addGold((gp.base+gp.perFloor*F2)*2*goldMul(expCtx(E).relics.goldPct||0));E.gold+=g;finishExp(true)}
    else finishExp(false);
    out.over=true;out.win=won;return out;
  }
  B.turn++;B.phase='q';B.q=newQ(E);B.qs={};B.gain=0;B.ex=null;
  return out;
}
/* stele: three different words; each needs a full listen or a 3-second read on its word page. Claimed once. */
function steleWords(E){if(!window.VOCAB||!VOCAB.ready)return[];const ws=VOCAB.pickWeak(3,new Set(E.words.concat((learnState(E).words||[]))),E.book,true);const u=[...new Set(ws)];if(u.length<3)for(const w of VOCAB.pickWeak(6,new Set(u),null,true)){if(u.length>=3)break;if(!u.includes(w))u.push(w)}return u.slice(0,3)}
// the word page already counts its own lookup when it opens, so finishing the read does not count a second one
// when the third word is done the rubbing is taken automatically (no extra tap)
function steleMark(w,how){const E=G.exp,P=E&&E.pending;if(!P||P.k!=='stele'||!P.words.includes(w)||P.prog[w])return false;
  let auto=false;CilingStore.atomic(()=>{P.prog[w]=how;if(steleOk(P)&&!P.claimed&&!expResolve('claim'))auto=true;changed()});
  if(auto)CilingStore.after(()=>A.toast(`灵碑三个词都完成了：魂晶 +${(P.reward||{}).soul||0}，得到「${RLID['x_rubbing'].name}」`,3000));return true}
const steleOk=P=>P.words.length===3&&new Set(P.words).size===3&&P.words.every(w=>P.prog[w]);

// automatic play (opt-in): only when the player turned it on; every choice is logged
function talentCost(t){return Math.ceil(t.cost.base*Math.pow(t.cost.mult,tl(t.id)))}
function buyTalent(id){const t=TL.find(x=>x.id===id),c=talentCost(t);if(G.soul<c)return false;G.soul-=c;G.talents[id]=tl(id)+1;return true}
function autoTalents(){if(!G.autoTalent)return;for(let i=0;i<200;i++){const t=TL.slice().sort((a,b)=>talentCost(a)-talentCost(b))[0];if(!t||G.soul<talentCost(t))break;buyTalent(t.id)}}

/* ---------- evolution ---------- */
/* ---------- 进化（2.8）：同一只词灵原地进化，原技能保留 ----------
   每只最多进化 2 次（Ⅰ→Ⅱ→Ⅲ）。每次：攻击和生命 +10%，原技能的数值 ×1.2（Ⅱ）/ ×1.4（Ⅲ），再新增一条被动。
   第一条被动看属性，第二条看技能定位（输出 / 守护 / 控制）。以前的“进化后形态”都是独立的词灵，照常捕获。 */
const EVO_MAX=2,EVO_STAT=0.10,EVO_SK=[1,1.2,1.4],EVO_NAME=['Ⅰ','Ⅱ','Ⅲ'];
const evoCost=(c,n)=>({level:n===0?10:20,insight:(n===0?3:6)+((c&&c.rarity)||1)-1}); // n = the stage it is at now
const EVO_P1={fire:{n:'炽心',d:'攻击 +8%',m:{atk:0.08}},water:{n:'润泽',d:'吸血 +5%',m:{ls:0.05}},wind:{n:'疾风',d:'速度 +8%',m:{spd:0.08}},
  thunder:{n:'电眼',d:'暴击率 +6 个百分点',m:{crit:0.06}},earth:{n:'厚土',d:'生命 +10%',m:{hp:0.10}}};
const SK_ROLE={guardNext:'guard',mendOne:'guard',execute:'atk',chain:'atk',drain:'atk',rally:'ctrl',haste:'ctrl',healAll:'guard',shieldAll:'guard',cleanse:'guard',dmg:'atk',dot:'atk',aoe:'atk',buffAtk:'atk',crit:'atk',expose:'atk',breakShield:'atk',shield:'guard',heal:'guard',lifesteal:'guard',revive:'guard',taunt:'guard',
  stun:'ctrl',slow:'ctrl',slowAll:'ctrl',weaken:'ctrl',weakenAll:'ctrl',buffSpd:'ctrl'};
const EVO_P2={atk:{n:'锋锐',d:'攻击 +6%，对首领伤害 +10%',m:{atk:0.06,boss:0.10}},guard:{n:'护体',d:'开场护盾：最大生命的 8%',m:{shield:0.08}},ctrl:{n:'先机',d:'速度 +6%，生命 +5%',m:{spd:0.06,hp:0.05}}};
function evoOf(id){const o=G&&G.coll&&G.coll[id];return Math.max(0,Math.min(EVO_MAX,(o&&o.evo)||0))}
function evoPassives(id,n){const c=BYID[id];if(!c)return[];const sk=SKID[c.skill],out=[];if(n>=1)out.push(EVO_P1[c.element]);if(n>=2)out.push(EVO_P2[SK_ROLE[sk&&sk.effect.type]||'atk']);return out.filter(Boolean)}
function evoMods(id,n){const P={atk:0,hp:0,spd:0,crit:0,ls:0,shield:0,boss:0};for(const p of evoPassives(id,n))for(const k in p.m)P[k]+=p.m[k];return P}
// the creature's own skill with its numbers raised for the stage; the description is rewritten with the new numbers
function skillAt(id,n){const c=BYID[id];return scaleSkill(c&&SKID[c.skill],n)}
function scaleSkill(sk,n){if(!sk)return null;if(!n)return sk;const e=Object.assign({},sk.effect);
  if(typeof e.pct==='number')e.pct=Math.round(e.pct*EVO_SK[n]*1000)/1000;if(e.type==='stun')e.pct=Math.min(0.5,e.pct);if(e.type==='taunt')e.turns=(e.turns||1)+n;
  return Object.assign({},sk,{effect:e,desc:skDesc(sk,e),evo:n})}
function skDesc(sk,e){const o=sk.effect,p=v=>String(Math.round(v*1000)/10);let d=sk.desc;
  if(typeof o.pct==='number'&&e.pct!==o.pct){const a=p(o.pct).replace('.','\\.');d=d.replace(new RegExp('(^|[^\\d.])'+a+'(%|个百分点)'),(m,pre,suf)=>pre+p(e.pct)+suf)}
  if(o.turns!==e.turns)d=d.replace(o.turns+'轮',e.turns+'轮');return d}
// the picture of an owned creature follows its evolution stage (stage II / III art in creatures/evo/)
const imgOf=id=>{const c=BYID[id];if(!c)return '';const n=evoOf(id);return n?`creatures/evo/${id}_${n+1}.svg`:c.img};
const evoTag=o=>o&&o.evo?`<span class="gm-evn">进化${EVO_NAME[o.evo]}</span>`:'';
function evoNext(id){const c=BYID[id],n=evoOf(id);if(n>=EVO_MAX)return null;const sk=skillAt(id,n+1),ps=evoPassives(id,n+1);return{n:n+1,cost:evoCost(c,n),sk,passive:ps[ps.length-1]}}
function canEvolve(id){const c=BYID[id],o=G.coll[id];if(!c||!o||evoOf(id)>=EVO_MAX)return false;const k=evoCost(c,evoOf(id));return o.lv>=k.level&&G.insight>=k.insight}
function evolve(id){
  if(!canEvolve(id))return null;const c=BYID[id],o=G.coll[id],nx=evoNext(id);G.insight-=nx.cost.insight;o.evo=nx.n;
  log(`${c.name} 进化到 ${EVO_NAME[nx.n]} 阶：${nx.sk?nx.sk.name+' 强化，':''}新增被动「${nx.passive.n}」`);sfx('capture_rare');changed();return nx;
}
function evoReveal(id,nx){const c=BYID[id];if(!nx)return;
  modal(`<div class="gm-reveal" style="--glow:${RAR_COLOR[c.rarity]}"><div class="rr" style="color:var(--sub)">进化成功</div><img class="big" src="${ROOT+imgOf(id)}" alt="">
   <div class="nm">${A.esc(c.name)} ${elTag(c.element)} <span class="gm-evn">进化${EVO_NAME[nx.n]}</span></div>
   <div class="ds" style="margin-top:8px;text-align:left">${nx.sk?`<b>${A.esc(nx.sk.name)}</b>（技能不变，数值 ×${EVO_SK[nx.n]}）<br>${A.esc(nx.sk.desc)}<br>`:''}新增被动 <b>「${A.esc(nx.passive.n)}」</b>：${A.esc(nx.passive.d)}<br>攻击和生命 +${EVO_STAT*100}%</div>
   <div><button class="ib pri" data-x style="margin-top:12px">好</button></div></div>`)}

/* ---------- answer events (from quiz.js, inside the settlement transaction) ---------- */
const RULES_VERSION='v2-world';
function snap(){return{gold:G.gold+G.gf,keys:G.keys,soul:G.soul,insight:G.insight,streak:G.streak,pity:{...G.pity},stage:G.stage,best:G.best,
  exp:{row:G.exp?G.exp.row:0,active:!!G.exp},coll:Object.fromEntries(Object.entries(G.coll).map(([k,o])=>[k,{lv:o.lv,xp:o.xp,dup:o.dup,paid:o.paid}]))}}
function makeReceipt(d,b,a,x){
  const xpByCreature={},levelUps=[];let levelCost=0;
  for(const id of Object.keys(a.coll)){const o=a.coll[id],p=b.coll[id]||{lv:0,xp:0,paid:0};
    if(o.xp!==p.xp)xpByCreature[id]=o.xp-p.xp;
    if(b.coll[id]&&o.lv!==p.lv){levelUps.push({id,from:p.lv,to:o.lv,cost:o.paid-p.paid});levelCost+=o.paid-p.paid}}
  return{v:2,questionId:d.id,word:d.w,sec:d.sec,correct:!!d.correct,rulesVersion:RULES_VERSION,teamBefore:x.teamBefore,starter:x.starter||null,
    gold:{gross:x.goldGross,levelCost,delta:Math.round((a.gold-b.gold)*1000)/1000,after:G.gold},
    xp:{total:x.xp||0,byCreature:xpByCreature},levelUps,
    streak:{before:b.streak,after:a.streak,multiplier:x.mult||1},
    capture:x.capture?{id:x.capture.id,rarity:x.capture.rar,isNew:!!x.capture.isNew,up:!!x.capture.up,star:x.capture.star,maxed:!!x.capture.maxed,gold:x.capture.gold||0}:null,
    pity:{before:b.pity,after:a.pity},keys:{earned:x.keysEarned,spent:b.keys+x.keysEarned-a.keys,after:a.keys},insight:{gained:a.insight-b.insight},
    progress:{correct:G.correct,toKey:EC.quiz.riftKeyEveryCorrect-G.correct%EC.quiz.riftKeyEveryCorrect,toCapture:EC.quiz.captureEveryCorrect-G.correct%EC.quiz.captureEveryCorrect}};
}
function onAnswer(e){
  const d=e.detail;if(!CR||!d||!d.id)return;
  if(G.ids.includes(d.id))return;
  G.ids.push(d.id);if(G.ids.length>500)G.ids.splice(0,G.ids.length-500);
  const before=snap(),x={teamBefore:team(),keysEarned:0,goldGross:0};
  const el=ELEM_OF_SEC[d.sec]||'fire',out=[],reveals=[];
  if(!G.started[d.sec]){G.started[d.sec]=1;const sid=EC.capture.starterByElement[el];if(!own(sid)){addCreature(sid);x.starter=sid;reveals.push({id:sid,isNew:true,star:1,starter:true});out.push(`获得初始词灵 ${BYID[sid].name}`)}}
  if(!d.correct){if(!d.dontKnow)G.streak=0;G.wrongW[d.w]=1;out.unshift(d.dontKnow?'不知道：先记住答案，过几题再考你（连对保留）':'连对中断');
    d.reward=out;d.receipt=makeReceipt(d,before,snap(),x);changed();
    CilingStore.after(()=>{sfx('answer_wrong');reveals.forEach(showReveal)});return}
  G.streak++;
  let m=1;for(const r of EC.quiz.streakGoldMultipliers)if(G.streak>=r.minStreak)m=r.multiplier;x.mult=m;
  const g=addGold(EC.quiz.goldPerCorrect*m*goldMul());x.goldGross=g;
  const xp=x.teamBefore.length?Math.round(EC.quiz.xpPerCorrect*(1+talentVal('xpPct'))):0;giveXp(xp,x.teamBefore);x.xp=xp;
  out.unshift(`+${g} 灵石`,`+${xp} 经验`);if(G.streak>=2)out.push(`连对 ${G.streak}${m>1?' ×'+m:''}`);
  if(G.wrongW[d.w]&&!G.insW[d.w]){G.insW[d.w]=1;G.insight+=EC.quiz.insightPerRecoveredWrong;out.push('错题答对，领悟 +1')}
  G.correct++;
  if(G.correct%EC.quiz.riftKeyEveryCorrect===0){G.keys++;x.keysEarned=1;out.push('秘境钥匙 +1')}
  if(G.correct%EC.quiz.captureEveryCorrect===0){const r=capture(el);x.capture=r;reveals.push(r);out.push(r.isNew?`抓到新词灵 ${BYID[r.id].name}！`:r.maxed?`${BYID[r.id].name} 已满星，灵石 +${r.gold}`:`${BYID[r.id].name} 重复，升星进度 +1`)}
  else out.push(`捕灵球 ${G.correct%EC.quiz.captureEveryCorrect}/${EC.quiz.captureEveryCorrect}`);
  const ups=autoUpgrade();if(ups)out.push(`词灵升级 ×${ups}`);
  d.reward=out;d.receipt=makeReceipt(d,before,snap(),x);changed();
  CilingStore.after(()=>{sfx('answer_correct');reveals.forEach(showReveal)});
}

/* ---------- sounds ---------- */
const SFX={};
function sfx(n){if(!G||!G.sound)return;CilingStore.after(()=>playSfx(n))}
function playSfx(n){if(G&&!G.sound)return;try{const a=SFX[n]||(SFX[n]=new Audio(ROOT+'sfx/'+n+'.ogg'));a.currentTime=0;const p=a.play();if(p&&p.catch)p.catch(()=>{})}catch(e){}}

/* ---------- UI ---------- */
const CSS=`
#gm .panel{max-height:none;height:100%;border-radius:0;display:flex;flex-direction:column;padding-bottom:0;background:var(--bg)}
.gi{width:1em;height:1em;fill:currentColor;flex:none;vertical-align:-.15em}
.gm-res{display:flex;padding:0 12px 6px}.gm-res:empty{display:none}
.gm-rc{display:flex;align-items:center;border:0;border-radius:16px;background:var(--card);padding:4px 10px 4px 6px;margin-right:6px}
.gm-rc img{width:22px;height:22px;margin-right:5px}.gm-rc b{font:800 15px Inter,sans-serif;color:var(--ink);font-variant-numeric:tabular-nums}.gm-rc small{font:600 11px 'Noto Sans SC',sans-serif;color:var(--sub);margin-left:4px}
.gm-tabs{display:flex;gap:4px;padding:0 12px 8px;overflow-x:auto;scrollbar-width:none}.gm-tabs::-webkit-scrollbar{display:none}
.gm-tabs button{flex:none;height:34px;padding:0 12px;border-radius:17px;border:1px solid var(--line);background:var(--card);color:var(--ink);font:600 14px "Noto Sans SC",sans-serif;position:relative;display:flex;align-items:center;gap:5px}
.gm-tabs button.on{background:var(--ink);border-color:var(--ink);color:var(--bg)}
.gm-tabs button.dot::after,#gmOpen.dot::after{content:'';position:absolute;top:3px;right:3px;width:8px;height:8px;border-radius:4px;background:#e0412f;box-shadow:0 0 0 2px var(--bg)}
#gmOpen{position:relative}
#gmScroll{flex:1;overflow-y:auto;padding:0 12px calc(18px + env(safe-area-inset-bottom));touch-action:pan-y}
.gm-hero{position:relative;border-radius:18px;overflow:hidden;min-height:170px;background-size:cover;background-position:center;color:#fff;padding:14px;display:flex;flex-direction:column;justify-content:flex-end;margin-bottom:10px;box-shadow:0 6px 18px rgba(0,0,0,.18)}
.gm-hero::before{content:'';position:absolute;left:0;right:0;bottom:0;height:75%;background:linear-gradient(transparent,rgba(0,0,0,.55))}
.gm-hero>*{position:relative}
.gm-hero .t1{font:800 22px "Noto Sans SC",sans-serif;text-shadow:0 2px 6px rgba(0,0,0,.4);display:flex;align-items:center;gap:8px}
.gm-hero .t2{font:600 13.5px "Noto Sans SC",sans-serif;opacity:.95;margin-top:2px}
.gm-hero .t3{font-size:13.5px;line-height:1.55;opacity:.92;margin-top:6px}
.gm-steps{display:flex;gap:4px;margin-top:10px}.gm-steps i{flex:1;height:8px;border-radius:4px;background:rgba(255,255,255,.3)}.gm-steps i.on{background:#fff}.gm-steps i.cur{background:#ffd76a;box-shadow:0 0 8px #ffd76a}.gm-steps i.boss{flex:1.6}
.gm-card{background:var(--card);border-radius:14px;padding:10px;display:flex;gap:10px;align-items:center;margin-bottom:8px;position:relative}
.gm-card img.cr{width:64px;height:64px;flex:none;border-radius:12px;background:var(--bg)}
.gm-card .nm{font:700 16px "Noto Sans SC",sans-serif;display:flex;align-items:center;flex-wrap:wrap;gap:3px}
.gm-card .sub{font-size:12.5px;color:var(--sub);margin-top:2px;font-variant-numeric:tabular-nums;line-height:1.45}
.gm-card .bar{height:5px;border-radius:3px;background:var(--line);margin-top:6px;overflow:hidden}.gm-card .bar i{display:block;height:100%;background:var(--blue)}
.gm-el{display:inline-block;font:700 11px "Noto Sans SC",sans-serif;color:#fff;border-radius:6px;padding:1px 5px;vertical-align:2px}
.gm-star{color:#e0a21b;font-size:12px;letter-spacing:-1px}.gm-awk{color:#9a5fd6;font:700 12px Inter,sans-serif}
.gm-evo{position:absolute;top:8px;right:8px;background:#7a4fd0;color:#fff;font:700 11px "Noto Sans SC",sans-serif;border-radius:8px;padding:2px 6px}
.gm-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(74px,1fr));gap:8px}
.gm-cell{background:var(--card);border-radius:12px;padding:6px 4px;text-align:center;font-size:11.5px;line-height:1.25;border:2px solid transparent}
.gm-cell img{width:56px;height:56px;display:block;margin:0 auto 2px}.gm-cell.gm-no img{filter:brightness(0);opacity:.18}
.gm-h{font:700 15px "Noto Sans SC",sans-serif;margin:14px 2px 8px;display:flex;align-items:center;gap:8px}.gm-h{white-space:nowrap}.gm-h small{font-weight:400;color:var(--sub);font-size:12.5px}.gm-h small{white-space:normal;min-width:0;flex:1 1 auto}
.gm-box{background:var(--card);border-radius:14px;padding:12px;margin-bottom:8px;font-size:14px;line-height:1.6}.gm-box b{font-variant-numeric:tabular-nums}
.gm-btn{height:44px;border-radius:12px;padding:0 14px}
.gm-row{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.gm-ene{display:flex;gap:6px;margin-top:8px;flex-wrap:wrap}.gm-ene span{position:relative}.gm-ene img{width:44px;height:44px;background:rgba(255,255,255,.85);border-radius:10px}.gm-ene .gm-el{position:absolute;right:-3px;bottom:-3px}
.gm-relic{display:inline-flex;align-items:center;gap:4px;border-radius:10px;padding:4px 8px;margin:3px 4px 0 0;font:600 12.5px "Noto Sans SC",sans-serif;background:var(--bg);border:1.5px solid var(--line)}
.gm-relic .gi{font-size:15px}
.gm-pick{display:grid;gap:8px}
.gm-pick button{display:flex;gap:10px;align-items:center;text-align:left;padding:10px 12px;border-radius:14px;border:2px solid var(--line);background:var(--card);font:500 14px/1.45 "Noto Sans SC",sans-serif;color:var(--ink)}
.gm-pick button .gi{font-size:34px;padding:6px;border-radius:12px;background:var(--bg)}
.gm-pick button b{font-size:15.5px}.gm-pick button small{display:block;color:var(--sub);font-size:12.5px}
.gm-pick button:disabled{opacity:.5}
.gm-pick button:disabled{opacity:.45}
.gm-pend{border:2px solid #e0a21b;background:linear-gradient(var(--card),var(--card)) padding-box;border-radius:16px;padding:12px;margin:8px 0}
.gm-pend .ttl{font:800 17px "Noto Sans SC",sans-serif;display:flex;align-items:center;gap:8px;margin-bottom:4px}
.gm-pend .why{font-size:13px;color:var(--sub);margin-bottom:8px;line-height:1.5}
.gm-nodes{display:grid;grid-template-columns:repeat(auto-fit,minmax(96px,1fr));gap:8px}
.gm-node{border:none;border-radius:16px;padding:12px 6px 10px;color:#fff;font:700 15px "Noto Sans SC",sans-serif;display:flex;flex-direction:column;align-items:center;gap:4px;box-shadow:0 4px 12px rgba(0,0,0,.18)}
.gm-node .gi{font-size:34px}.gm-node small{font:500 11.5px "Noto Sans SC",sans-serif;opacity:.92;line-height:1.3;text-align:center}
.gm-trail{display:flex;gap:3px;align-items:center;flex-wrap:wrap;margin-top:8px}
.gm-trail span{width:24px;height:24px;border-radius:8px;display:flex;align-items:center;justify-content:center;color:#fff;font-size:15px;background:rgba(255,255,255,.25)}
.gm-trail span.f{opacity:.45;background:rgba(255,255,255,.15)}
.gm-hp{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
.gm-hp>div{width:58px;text-align:center;font-size:11px;color:#fff}
.gm-hp img{width:46px;height:46px;border-radius:10px;background:rgba(255,255,255,.85)}
.gm-hp .hb{height:5px;border-radius:3px;background:rgba(255,255,255,.3);overflow:hidden;margin-top:3px}.gm-hp .hb i{display:block;height:100%;background:#59d38a}
.gm-hp .dead img{filter:grayscale(1);opacity:.4}
.gm-form{display:grid;grid-template-columns:repeat(5,1fr);gap:6px}
.gm-slot{background:var(--card);border-radius:14px;padding:6px 2px;text-align:center;font-size:11.5px;border:2px dashed var(--line);min-height:96px;position:relative}
.gm-slot img{width:100%;max-width:58px;height:auto;display:block;margin:0 auto}
.gm-slot.f{border-style:solid}
.gm-slot .pos{position:absolute;top:2px;left:4px;font:700 10px Inter,sans-serif;color:var(--sub);z-index:2}
.gm-seg{display:flex;background:var(--card);border-radius:12px;padding:3px;gap:3px;margin-bottom:8px}
.gm-seg button{flex:1;height:36px;border:none;border-radius:10px;background:none;color:var(--ink);font:600 13.5px "Noto Sans SC",sans-serif}
.gm-seg button.on{background:var(--ink);color:var(--bg)}
.gm-syn{display:flex;gap:6px;flex-wrap:wrap}
.gm-syn span{border-radius:10px;padding:4px 8px;font:600 12.5px "Noto Sans SC",sans-serif;color:#fff}
.gm-syn span.off{opacity:.4}
.gm-stat{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:8px}
.gm-stat div{background:var(--bg);border-radius:10px;padding:6px 4px;text-align:center;font-size:11.5px;color:var(--sub)}.gm-stat b{display:block;font:700 15px Inter,sans-serif;color:var(--ink)}
.gm-tbl{width:100%;border-collapse:collapse;font-size:12.5px;margin-top:8px;text-align:left}.gm-tbl td{padding:4px 3px;border-bottom:1px solid var(--line)}.gm-tbl td:last-child{text-align:right;font-variant-numeric:tabular-nums}
.gm-tal{display:flex;align-items:center;gap:10px;background:var(--card);border-radius:12px;padding:10px;margin-bottom:6px}
.gm-tal .tx{flex:1;font-size:13.5px;line-height:1.45}.gm-tal .tx b{font-size:15px}
.gm-log{font:12.5px/1.7 ui-monospace,Menlo,monospace;color:var(--sub);white-space:pre-wrap;background:var(--card);border-radius:12px;padding:10px}
.gm-ins{display:flex;flex-wrap:wrap;gap:5px;margin-top:6px}
.gm-reg{display:flex;gap:10px;align-items:stretch;background:var(--card);border-radius:14px;overflow:hidden;margin-bottom:8px}
.gm-reg .pic{width:96px;flex:none;background-size:cover;background-position:center}
.gm-reg .tx{padding:10px 10px 10px 0;font-size:13px;line-height:1.5;color:var(--sub)}.gm-reg .tx b{color:var(--ink);font-size:15px}
.gm-reg.lock{opacity:.5}.gm-reg.sel{outline:3px solid var(--blue)}
.gm-cell{position:relative}.gm-evb{position:absolute;top:4px;right:5px;font:700 11px "Noto Sans SC",sans-serif;font-style:normal;color:#fff;background:#c4621d;border-radius:6px;padding:0 4px;line-height:16px}
.gm-chain{display:flex;align-items:center;justify-content:center;gap:2px;margin:8px 0 4px}.gm-chain span{display:flex;flex-direction:column;align-items:center;padding:4px 4px 2px;border-radius:10px;border:1.5px solid transparent;min-width:0}.gm-chain span.on{border-color:#e3a06a;background:rgba(227,160,106,.14)}.gm-chain span.nx img{opacity:.55;filter:saturate(.6)}.gm-chain img{width:56px;height:56px}.gm-chain small{font-size:11px;color:var(--sub);white-space:nowrap}.gm-chain b{color:var(--sub);font-weight:400}
.gm-evn{display:inline-block;color:#c4621d;border:1px solid #e3a06a;border-radius:6px;padding:0 4px;font:700 11px "Noto Sans SC",sans-serif;margin-left:2px;vertical-align:1px}.gm-skpop{position:fixed;inset:0;z-index:9500;background:rgba(10,8,20,.45);display:flex;align-items:center;justify-content:center;padding:24px}.gm-skpop .in{background:var(--card,#fff);color:var(--ink,#222);border-radius:16px;padding:16px;width:min(340px,100%);box-shadow:0 10px 30px rgba(0,0,0,.3)}.gm-skpop .hd{display:flex;gap:12px;align-items:center}.gm-skpop .hd img{width:64px;height:64px}.gm-skpop .hd small{display:block;color:var(--sub);margin-top:4px;line-height:1.5}.gm-skpop .sk{margin-top:12px;padding:10px 12px;border-radius:12px;background:rgba(127,127,160,.12)}.gm-skpop .sk p{margin:6px 0 0;line-height:1.55}.gm-skpop .ft{margin-top:10px;color:var(--sub);font-size:12px;text-align:center}.gm-slot,.gm-pick button{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
.gm-fx{position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 8px);transform:translateX(-50%);z-index:8900;pointer-events:none;display:flex;align-items:center;gap:8px;padding:4px 14px 4px 6px;border-radius:26px;background:var(--card);color:var(--ink);border:2px solid var(--glow);box-shadow:0 4px 14px rgba(0,0,0,.18);animation:gmfx 1.3s ease both;white-space:nowrap}
.gm-fx.up{animation-duration:1.9s;box-shadow:0 0 18px var(--glow)}.gm-fx img{width:40px;height:40px}.gm-fx b{display:block;font:700 14px "Noto Sans SC",sans-serif}.gm-fx small{font-size:12.5px;color:var(--sub)}.gm-fx.up small{color:#b7791f;font-weight:700}
.gm-fx i{position:absolute;left:26px;top:26px;width:6px;height:6px;border-radius:50%;background:#ffc93c;animation:gmfxs .8s .15s ease-out both}.gm-fx i:nth-of-type(1){--x:-26px;--y:-14px}.gm-fx i:nth-of-type(2){--x:-20px;--y:24px}.gm-fx i:nth-of-type(3){--x:14px;--y:30px}.gm-fx i:nth-of-type(4){--x:60px;--y:28px}.gm-fx i:nth-of-type(5){--x:96px;--y:24px}
@keyframes gmfx{0%{opacity:0;transform:translate(-50%,-24px) scale(.9)}14%{opacity:1;transform:translate(-50%,0) scale(1.05)}22%,82%{opacity:1;transform:translate(-50%,0) scale(1)}100%{opacity:0;transform:translate(-50%,-16px)}}
@keyframes gmfxs{0%{opacity:1;transform:none}100%{opacity:0;transform:translate(var(--x),var(--y))}}
@media (prefers-reduced-motion:reduce){.gm-fx,.gm-fx i{animation:none}.gm-fx i{display:none}}
.gm-modal{position:fixed;inset:0;top:0;left:0;right:0;bottom:0;z-index:9000;background:rgba(10,8,20,.66);display:flex;align-items:center;justify-content:center;padding:20px}
.gm-reveal{background:var(--card);border-radius:22px;padding:20px 18px 16px;width:min(340px,100%);text-align:center;animation:gmPop .35s ease;max-height:88vh;overflow-y:auto}
.gm-reveal img.big{width:150px;height:150px;filter:drop-shadow(0 6px 18px var(--glow,#0003))}
.gm-reveal .nm{font:800 22px "Noto Sans SC",sans-serif;margin-top:6px}
.gm-reveal .rr{font:700 14px "Noto Sans SC",sans-serif;margin-top:4px}
.gm-reveal .ds{color:var(--sub);font-size:13.5px;margin-top:6px;line-height:1.55}
.gm-story{background-size:cover;background-position:center;color:#fff;text-align:left;position:relative;overflow:hidden}
.gm-story::before{content:'';position:absolute;inset:0;top:0;left:0;right:0;bottom:0;background:linear-gradient(rgba(0,0,0,.05),rgba(0,0,0,.65) 55%)}
.gm-story>*{position:relative}.gm-story .ds{color:#fff;font-size:15px}
@keyframes gmPop{0%{transform:scale(.6) rotate(-6deg);opacity:0}70%{transform:scale(1.05)}100%{transform:none;opacity:1}}
/* arena */
.gm-arena{position:fixed;inset:0;top:0;left:0;right:0;bottom:0;z-index:9000;background-size:cover;background-position:center;display:flex;flex-direction:column;color:#fff}
.gm-arena::before{content:'';position:absolute;inset:0;top:0;left:0;right:0;bottom:0;background:linear-gradient(rgba(0,0,0,.35),rgba(0,0,0,.1) 40%,rgba(0,0,0,.45))}
.gm-arena>*{position:relative}
.ga-top{display:flex;align-items:center;gap:8px;padding:calc(10px + env(safe-area-inset-top)) 12px 6px;font:700 15px "Noto Sans SC",sans-serif;text-shadow:0 1px 4px #000}
.ga-top .sp{flex:1}.ga-top button{height:34px;min-width:44px;border-radius:17px;border:1px solid rgba(255,255,255,.5);background:rgba(0,0,0,.3);color:#fff;font:700 13px Inter,"Noto Sans SC",sans-serif;padding:0 10px}
.ga-top button.on{background:#fff;color:#222}
.gm-combat .ga-top{gap:5px;padding-left:10px;padding-right:8px}.gm-combat .ga-ttl{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:14px}
.gm-combat .ga-top button{min-width:38px;height:32px;padding:0 8px;white-space:nowrap;flex:none}@media (max-width:400px){.ga-top{gap:4px}.ga-top button{min-width:30px;height:30px;padding:0 6px;font-size:12px}.ga-top .skt{display:none}.ga-top [data-sp]:not(.on){display:none}.ga-ttl{font-size:13px}}
.gm-locked button{opacity:.45;pointer-events:none}
.gm-combat .ga-field{position:relative}
.gm-evdone{margin-top:6px;font:700 14px 'Noto Sans SC',sans-serif;color:var(--sub)}
.ga-wt{position:absolute;left:50%;bottom:100%;transform:translateX(-50%);margin-bottom:2px;display:flex;flex-direction:column;align-items:center;background:rgba(25,12,45,.72);border-radius:9px;padding:1px 7px 2px;white-space:nowrap;pointer-events:none;z-index:5;animation:gaWT 1.9s ease both}
.ga-wt b{font:800 13px Inter,sans-serif;color:#f3e6ff;text-shadow:none}.ga-wt i{font:600 10px "Noto Sans SC",sans-serif;color:#fff;font-style:normal;opacity:.9;text-shadow:none}
@keyframes gaWT{0%{opacity:0;margin-bottom:-4px}12%{opacity:1;margin-bottom:2px}80%{opacity:1;margin-bottom:6px}100%{opacity:0;margin-bottom:9px}}
.ga-word{position:absolute;left:50%;top:46%;transform:translate(-50%,-50%);text-align:center;background:rgba(25,12,45,.5);border-radius:12px;padding:3px 12px 4px;pointer-events:none;z-index:6;animation:gaWord 2.6s ease both;white-space:nowrap}
.ga-word .en{font:900 19px 'Arial Black',Impact,Inter,sans-serif;letter-spacing:.5px;color:#f3e6ff;-webkit-text-stroke:1px #3a1a6a;paint-order:stroke fill}
.ga-word .zh{font:700 12.5px "Noto Sans SC",sans-serif;color:#fff;margin-top:0}
@keyframes gaWord{0%{opacity:0;transform:translate(-50%,-30%) scale(.8)}12%{opacity:1;transform:translate(-50%,-50%) scale(1.05)}20%{transform:translate(-50%,-50%) scale(1)}85%{opacity:1}100%{opacity:0;transform:translate(-50%,-62%)}}
.ga-field{flex:1;display:flex;flex-direction:column;justify-content:space-around;padding:6px 6px}
.ga-side{display:flex;justify-content:center;gap:4px;flex-wrap:wrap}
.ga-u{width:19%;max-width:86px;text-align:center;position:relative;transition:transform .14s ease,opacity .4s}
.ga-u .sp{width:100%;height:0;padding-bottom:100%;position:relative}
.ga-u img{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 4px 6px rgba(0,0,0,.45));animation:gaBob 2.4s ease-in-out infinite}
.ga-u.e img{transform:scaleX(-1)}
.ga-u .nm{font:600 10.5px "Noto Sans SC",sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 1px 3px #000}
.ga-u .hb{height:6px;border-radius:3px;background:rgba(0,0,0,.45);overflow:hidden;position:relative;margin-top:2px}
.ga-u .hb i{position:absolute;left:0;top:0;bottom:0;background:#4fd17e;transition:width .25s}.ga-u.e .hb i{background:#ff5b4a}
.ga-u .hb s{position:absolute;left:0;top:0;bottom:0;background:rgba(255,255,255,.85);transition:width .25s}
.ga-u.dead{opacity:.18;filter:grayscale(1)}
.ga-u.boss{width:30%;max-width:130px}.ga-u .tag{position:absolute;top:-12px;left:50%;transform:translateX(-50%);z-index:3;white-space:nowrap;font:800 10px "Noto Sans SC",sans-serif;background:#c22d2d;border-radius:6px;padding:0 5px}
.ga-u.lunge-up{transform:translateY(-26px) scale(1.06)}.ga-u.lunge-dn{transform:translateY(26px) scale(1.06)}
.ga-u.hit .sp{animation:gaHit .25s}
.ga-u.glow .sp::after{content:'';position:absolute;inset:-6px;top:-6px;left:-6px;right:-6px;bottom:-6px;border-radius:50%;background:radial-gradient(rgba(255,230,120,.75),transparent 65%);animation:gaFade .6s forwards}
.ga-fl{position:absolute;left:50%;top:20%;transform:translateX(-50%);font:900 19px 'Arial Black',Impact,Inter,sans-serif;letter-spacing:.5px;color:#fff;-webkit-text-stroke:1.2px #4a1a00;paint-order:stroke fill;white-space:nowrap;pointer-events:none;text-shadow:0 2px 3px #000,0 0 2px #000;animation:gaFloat 1s ease-out forwards;z-index:3}
.ga-fl.c{font-size:26px;color:#ffd84d;-webkit-text-stroke:1.5px #7a2a00}.ga-fl.wd{font:900 20px 'Arial Black',Impact,Inter,sans-serif;color:#e8d4ff;-webkit-text-stroke:1.4px #3a1a6a;letter-spacing:1px;animation-duration:1.6s;z-index:4}.ga-fl.h{color:#7dffaa}.ga-fl.x{color:#d9b3ff}.ga-fl.d{color:#ffad66;font-size:14px}.ga-fl.t{font:800 13px "Noto Sans SC",sans-serif;color:#fff;background:rgba(0,0,0,.55);padding:1px 6px;border-radius:8px}
.ga-mid{text-align:center;font:800 14px "Noto Sans SC",sans-serif;text-shadow:0 1px 4px #000;min-height:22px}
.ga-log{min-height:40px;padding:6px 14px;font:13px/1.45 "Noto Sans SC",sans-serif;text-align:center;text-shadow:0 1px 3px #000;background:rgba(0,0,0,.35)}
.ga-end{position:absolute;inset:0;top:0;left:0;right:0;bottom:0;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.55);animation:gaFade .3s reverse}
.ga-end .bx{background:var(--card);color:var(--ink);border-radius:20px;padding:16px;width:min(340px,90%);text-align:center}
.ga-end .big{font:900 30px "Noto Sans SC",sans-serif}
.ga-mid.pop{animation:gaPop .35s}
.gm-arena.shake{animation:gaShake .3s}
.ga-log .vw{background:rgba(255,255,255,.95);color:#222}.ga-log .vw,.ga-log .vw *,.gb-int .vw,.gb-int .vw *,.ga-word *{text-shadow:none}.ga-log .vw i,.gb-int .vw i{color:#555;opacity:1}
.gm-spark{position:fixed;width:8px;height:8px;border-radius:4px;z-index:9600;pointer-events:none;animation:gmSpark .8s ease-out forwards}
@keyframes gmSpark{to{transform:translate(var(--dx),var(--dy)) scale(.3);opacity:0}}
@keyframes gaPop{0%{transform:scale(1.5);opacity:.2}100%{transform:none;opacity:1}}
@keyframes gaShake{0%,100%{transform:none}25%{transform:translate(-6px,3px)}50%{transform:translate(5px,-4px)}75%{transform:translate(-3px,2px)}}
.gm-spell .sp-w{font:800 38px/1.15 Inter,sans-serif;color:#6a3fd0;margin-top:8px;word-break:break-word}
.gm-spell.sp-ok{box-shadow:0 0 0 3px #b58cff,0 0 30px #b58cff}
.gm-nodew{display:flex;flex-direction:column;gap:4px}
.gm-en{font:500 12px Inter,"Noto Sans SC",sans-serif;color:var(--sub);text-align:center;display:block}.gm-en .vw{font-size:12px}
.gm-goal{position:relative;margin-top:8px;font:700 12.5px "Noto Sans SC",sans-serif;background:rgba(0,0,0,.28);border-radius:10px;padding:4px 8px;overflow:hidden}
.gm-goal i{position:absolute;left:0;top:0;bottom:0;background:rgba(125,224,160,.35);z-index:-1}
.gm-stele{display:flex;align-items:center;gap:6px;flex-wrap:wrap;background:var(--bg);border-radius:12px;padding:8px;margin-top:6px}
.gm-stele .st{margin-left:auto;font:700 12px "Noto Sans SC",sans-serif;color:var(--sub)}.gm-stele.done{background:#e3f6e6}.gm-stele.done .st{color:#2f9e47}
.gm-stele .ib{height:34px;font-size:13px}
.gm-report{margin-top:8px;background:var(--bg);border-radius:12px;padding:8px 10px;font-size:13.5px;line-height:1.6}
.gm-rt{display:flex;flex-wrap:wrap;gap:4px;margin:4px 0}.gm-rt span{background:var(--card);border-radius:8px;padding:1px 6px;font-size:12px}
.gm-combat .ga-field{flex:0 0 auto;min-height:36%;padding:2px 6px}
.gm-combat .ga-u{max-width:62px}.gm-combat .ga-u.boss{max-width:96px}
.gm-combat .ga-log{min-height:30px;font-size:12.5px;padding:4px 10px}
.ga-learn .lq-after .lq-row{position:sticky;bottom:-14px;margin:8px -10px -14px;padding:8px 10px calc(10px + env(safe-area-inset-bottom));background:var(--bg);box-shadow:0 -6px 12px -6px rgba(0,0,0,.15)}
.ga-learn .lq-after .lq-row button{flex:1;height:48px;font-size:16px}
.ga-learn .lq-o button{min-height:44px}
.ga-learn{flex:1;overflow-y:auto;background:var(--bg);color:var(--ink);border-radius:18px 18px 0 0;padding:10px 10px calc(14px + env(safe-area-inset-bottom));position:relative}
.ga-wait{text-align:center;padding:30px 10px;font:700 15px "Noto Sans SC",sans-serif;color:var(--sub)}.ga-wait small{font-weight:400}
.gb-boss{text-align:center;padding-top:4px}
.gb-name{font:800 16px "Noto Sans SC",sans-serif;text-shadow:0 1px 4px #000}.gb-enr{background:#c22d2d;border-radius:6px;padding:0 6px;font-size:12px}
.gb-img{width:110px;height:110px;transform:scaleX(-1);filter:drop-shadow(0 6px 8px rgba(0,0,0,.5));animation:gaBob 2.4s infinite}
.gb-img.hit{animation:gbHit .4s}
@keyframes gbHit{30%{transform:scaleX(-1) translateX(-10px) rotate(8deg);filter:brightness(2.5)}100%{transform:scaleX(-1)}}
.gb-hp{position:relative;height:16px;line-height:16px;border-radius:8px;background:rgba(0,0,0,.45);margin:2px 20px;overflow:hidden}.gb-hp i{position:absolute;left:0;top:0;bottom:0;background:#ff5b4a;transition:width .4s}.gb-hp span{position:relative;font:700 10.5px Inter,sans-serif}
.gb-int{margin:6px 12px 0;background:rgba(0,0,0,.45);border-radius:12px;padding:6px 10px;font:600 13.5px/1.45 Inter,"Noto Sans SC",sans-serif;text-align:left}.gb-int small{display:block;color:#ffd76a;font-size:12px}
.gb-int .vw{background:rgba(255,255,255,.92);color:#222}
.gb-team{display:flex;justify-content:center;gap:4px;margin-top:8px}.gb-team>div{width:52px}.gb-team img{width:48px;height:48px}.gb-team .dead{opacity:.25;filter:grayscale(1)}
.gb-team .hb{height:5px;border-radius:3px;background:rgba(0,0,0,.45);position:relative;overflow:hidden}.gb-team .hb i{position:absolute;left:0;top:0;bottom:0;background:#4fd17e}.gb-team .hb s{position:absolute;left:0;top:0;bottom:0;background:rgba(255,255,255,.85)}
.gb-mp{text-align:center;margin-top:6px;font:700 13px "Noto Sans SC",sans-serif;text-shadow:0 1px 3px #000}.gb-mp i{display:inline-block;width:14px;height:14px;border-radius:7px;background:rgba(255,255,255,.25);margin:0 2px;vertical-align:-2px}.gb-mp i.on{background:#7db8ff;box-shadow:0 0 6px #7db8ff}
.gb-acts{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.gb-acts button{border:2px solid var(--line);background:var(--card);color:var(--ink);border-radius:14px;padding:8px;text-align:left;display:flex;flex-direction:column;gap:2px;position:relative}
.gb-acts button .gi{font-size:24px;color:#c0563c}.gb-acts button b{font:800 15px "Noto Sans SC",sans-serif}.gb-acts button b small{font:600 11px Inter,sans-serif;color:var(--sub)}
.gb-acts button .c{position:absolute;right:8px;top:8px;font:800 11px "Noto Sans SC",sans-serif;color:#3a7fc0}.gb-acts button>small{font-size:11.5px;color:var(--sub);line-height:1.35}
.gb-acts button:disabled{opacity:.4}
.gb-w{display:block;margin-top:2px}.gb-w .vw{font-size:12px}
.gm-rw .vw{font-size:15px;padding:3px 9px}.gm-rw .vw b{font-size:16px}
.gm-rb{min-width:0;flex:1}.gm-rt{display:flex;align-items:center;flex-wrap:wrap;min-width:0}.gm-rt .gm-rw{max-width:100%;min-width:0}.gm-rt .vw{max-width:100%;overflow:hidden}.gm-rt .vw i{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}.gm-rt em{font:700 11.5px 'Noto Sans SC',sans-serif;font-style:normal;border:1.5px solid;border-radius:8px;padding:0 6px;margin-left:6px;line-height:18px}.gm-rn{font-size:13px;color:var(--ink)}
.gm-rp{display:block;margin-top:3px;font-size:12px;color:var(--sub)}.gm-rp .vw{font-size:12.5px;padding:1px 7px}.gm-rp .vw b{font-size:13px}
.ga-rev{margin-top:12px;text-align:left}.ga-rev h4{margin:0 0 6px;font:800 14px 'Noto Sans SC',sans-serif;color:var(--ink)}.ga-rev .gm-ins{margin-bottom:8px}
.ga-card{background:var(--card);border-radius:14px;padding:12px;text-align:center;margin-top:8px}.ga-card .en{font:800 24px Inter,sans-serif;color:var(--blue)}.ga-card .zh{font:600 15px 'Noto Sans SC',sans-serif;margin:6px 0;min-height:22px}
@keyframes gaBob{50%{top:-4px}}
@keyframes gaHit{0%,100%{transform:none}30%{transform:translateX(-5px) rotate(-4deg);filter:brightness(2.2)}60%{transform:translateX(4px)}}
@keyframes gaFloat{0%{opacity:0;margin-top:8px}15%{opacity:1}100%{opacity:0;margin-top:-34px}}
@keyframes gaFade{to{opacity:0}}
`;
let movingSlot=null;
let tab='world',expSel={el:'fire',depth:1,book:'pte',goal:30},labSel={kind:'main',stage:1,el:'fire',depth:1},labRes=null;
function isOpen(){return $('gm')&&$('gm').classList.contains('open')}
const ic=n=>`<img src="${ROOT}icons/${n}.svg" alt="">`;
const gi=(n,cls,st)=>W_()?W_().icon(n,cls,st):'';
const elTag=el=>`<span class="gm-el" style="background:${EL_COLOR[el]}">${EL_NAME[el]}</span>`;
const stars=dup=>'<span class="gm-star">'+'★'.repeat(starOf(dup))+'</span>';
const awkTag=o=>evoTag(o)+(o&&o.awk?`<span class="gm-awk">✦${o.awk}</span>`:'');
// 词即名字：效果用词书里的词命名（内置词库有的词可以点读、计入呈现；没有的只作标签）
const EFF_WORD={teamAtkPct:['enhance','增强'],teamHpPct:['durable','耐久的'],teamSpdPct:['accelerate','加速'],critPct:['critical','关键的'],lifestealPct:['extract','提取'],shieldStart:['immune','免疫的'],
  reviveOnce:['sustain','维持'],elementBonus:['magnify','放大'],goldPct:['accumulate','积累'],soulPct:['essence','精华'],
  healAll:['restore','恢复'],shieldAll:['shelter','庇护'],rally:['inspire','激励'],haste:['hasten','催促'],drain:['absorb','吸收'],execute:['execute','执行'],chain:['chain','链条'],cleanse:['purify','净化'],
  dot:['ignite','点燃'],heal:['vital','生命的'],shield:['immune','免疫的'],buffAtk:['enhance','增强'],buffSpd:['accelerate','加速'],taunt:['provoke','激怒'],dmg:['strike','追击'],aoe:['sweep','横扫'],stun:['stun','眩晕'],revive:['sustain','维持'],crit:['critical','关键的'],lifesteal:['extract','提取']};
const wordTag=type=>{const w=EFF_WORD[type];if(!w)return'';return window.VOCAB&&VOCAB.has(w[0])?VOCAB.chip(w[0],'name'):`<span class="vw"><b>${w[0]}</b><i>${w[1]}</i></span>`};
const RELIC_IC={teamAtkPct:'broadsword',teamHpPct:'heart-plus',teamSpdPct:'wingfoot',critPct:'bullseye',lifestealPct:'vampire-dracula',shieldStart:'checked-shield',reviveOnce:'angel-wings',elementBonus:'magic-swirl',goldPct:'coins',soulPct:'crystal-growth',
  foeAtkPct:'broken-skull',foeHpPct:'heart-drop',foeSpdPct:'hourglass',foeVulnPct:'skull-crossed-bones',foeBurnPct:'cauldron',foeStunPct:'lightning-storm',executePct:'crowned-skull',thornsPct:'shield'};
const relicChip=id=>{const r=RLID[id];if(!r)return'';const c=r.effect.element?EL_COLOR[r.effect.element]:TIER_COLOR[r.tier];return `<span class="gm-relic" data-relic="${id}" style="border-color:${TIER_COLOR[r.tier]}">${gi(RELIC_IC[r.effect.type]||'sparkles','',`color:${c}`)}${A.esc(r.name)}${r.zh?' '+A.esc(r.zh):''}</span>`};
// a blessing without its own word carries a random word for exposure (a weak word from the run's book when possible);
// it stays the same for that blessing until the app restarts
const RW={};
const relicWord=id=>{const r=RLID[id];if(!r)return null;if(r.w)return r.w;if(RW[id])return RW[id];
  let w=null;if(window.VOCAB&&VOCAB.ready){const L=VOCAB.pickWeak(1,new Set(Object.values(RW)),G.exp&&G.exp.book,true);w=L[0]||null}
  if(!w){const ks=Object.keys(A.D.W);w=ks[Math.floor(Math.random()*ks.length)]}return RW[id]=w};
// one layout for every blessing card (2.6.6): the English word always on the first line (its own word, or a practice
// word for blessings named in Chinese) with the rarity tag; then the Chinese name (if any) and the effect
const relicBtn=(id,extra,attr)=>{const r=RLID[id],c=r.effect.element?EL_COLOR[r.effect.element]:TIER_COLOR[r.tier];
  const w=r.w&&window.VOCAB&&VOCAB.has(r.w)?r.w:relicWord(id);
  return `<button ${attr} style="border-color:${TIER_COLOR[r.tier]}">${gi(RELIC_IC[r.effect.type]||'sparkles','',`color:${c}`)}<span class="gm-rb"><span class="gm-rt">${w&&window.VOCAB?`<span class="gm-rw">${VOCAB.chip(w,'relic')}</span>`:''}<em style="color:${TIER_COLOR[r.tier]};border-color:${TIER_COLOR[r.tier]}">${TIER_NAME[r.tier]}</em></span><small>${r.w?'':`<b class="gm-rn">${A.esc(r.name)}</b> · `}${A.esc(r.desc)}</small>${extra||''}</span></button>`};

function build(){
  const st=document.createElement('style');st.textContent=CSS;document.head.appendChild(st);
  const d=document.createElement('div');d.className='sheet';d.id='gm';d.setAttribute('aria-hidden','true');
  d.innerHTML=`<div class="panel" id="gmp">
   <div class="pbar-top"><button class="ib" id="gmBack">‹ 返回</button><h2>词灵</h2><button class="ib pri" id="gmQuiz">去闯关</button></div>
   <div class="gm-res" id="gmRes"></div><div class="gm-tabs" id="gmTabs"></div>
   <div id="gmScroll"><div id="gmBody"></div></div></div>`;
  document.body.appendChild(d);
  $('gmBack').onclick=close;
  $('gmQuiz').onclick=()=>{if(window.QUIZ)QUIZ.open()};
  $('gmTabs').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.t==='book'){window.VOCAB&&VOCAB.openManager();return}tab=b.dataset.t;labRes=tab==='lab'?labRes:null;render();$('gmScroll').scrollTop=0};
  $('gmBody').addEventListener('click',onBodyClick);
  onLongPress($('gmBody'),'.gm-slot[data-cid]',t=>skillPop(t.dataset.cid));
  $('gmRes').onclick=e=>{const rc=e.target.closest('[data-res]');if(rc)A.toast(RES_TIP[rc.dataset.res]||'',3800)};
  $('gmBody').addEventListener('change',onBodyChange);
  window.addEventListener('popstate',e=>{const s=e.state||{};if(isOpen()&&!['gm','qz','ws','vb'].includes(s.sh))A.closeSheet('gm')});
}
function open(t){
  if(t)tab=t;
  if(!isOpen()){try{history.pushState({sh:'gm'},'')}catch(e){}}
  A.raise('gm');$('gm').classList.add('open');$('gm').setAttribute('aria-hidden','false');
  processIdle(false);refreshInscriptions();render();
  CilingStore.after(showPendingModals);
}
function close(){if(history.state&&history.state.sh==='gm'){try{history.back();return}catch(e){}}A.closeSheet('gm')}
function attention(){if(!G||!CR)return 0;return (G.exp&&G.exp.pending?1:0)+(G.story.length?1:0)+(G.lastRun&&!G.lastRun.seen?1:0)}
function badge(){const b=$('gmOpen');if(b)b.classList.toggle('dot',attention()>0)}
function resHtml(){
  // 2.6.2: each page shows only what it spends. In a run: 灵石 and 钥匙; expedition start: 钥匙; 养成: 灵石 (魂晶 and 领悟 are on the page).
  // The capture ball lives on the 闯关 stage, so it is not repeated here. Tap a chip for what it is for.
  const it=(k,icon,name,val)=>`<button class="gm-rc" data-res="${k}">${ic(icon)}<b>${val}</b><small>${name}</small></button>`;
  const gold=it('gold','gold','灵石',fmt(G.gold)),keys=it('keys','rift_key','钥匙',G.keys);
  if(tab==='exp')return G.exp?gold+keys:keys;
  if(tab==='grow')return gold;
  return ''}
const RES_TIP={gold:'灵石：答题、战斗、宝箱都会给。用来给词灵升级（经验够了会自动升）。',keys:'秘境钥匙：闯关每答对 4 题得 1 把，宝箱的钥匙碎片 3 片合 1 把。远征里的战斗、精英、首领各要 1 把。',
  ball:'捕灵球：闯关每答对一题装一格，装满就抓一只词灵。',soul:'魂晶：远征结算时得到。在「养成」里点天赋。',insight:'领悟：答错的词后来答对、宝箱、章节奖励会给。用来让词灵进化。',idle:'挂机：播放器听音的时间会攒成主线战斗，自动推进主线关卡。'};
function render(){
  if(!CR){$('gmBody').innerHTML='<div class="gm-box">正在载入词灵世界…</div>';return}
  $('gmRes').innerHTML=resHtml();
  const T=[['world','世界','compass'],['team','队伍','guards'],['exp','远征','portal'],['grow','养成','upgrade'],['dex','图鉴','book-cover'],['lab','演武','sword-clash'],['book','词书 ›','open-book'],['log','记录','quill-ink']];
  $('gmTabs').innerHTML=T.map(([k,n,i])=>`<button data-t="${k}" class="${k===tab?'on':''}${k==='exp'&&G.exp&&G.exp.pending?' dot':''}">${gi(i)}${n}</button>`).join('');
  const f={world:rWorld,team:rTeam,exp:rExp,grow:rGrow,dex:rDex,lab:rLab,log:rLog}[tab]||rWorld;
  $('gmBody').innerHTML=f();badge();mountDyn();
}
function enemyRow(ens){return `<div class="gm-ene">${ens.map(u=>`<span><img src="${ROOT+u.img}" title="${A.esc(u.name)}">${elTag(u.el)}</span>`).join('')}</div>`}
function rWorld(){
  const tm=team(),next=G.stage+1,ch=chapterOf(next),R=regionOfChapter(ch),cyc=cycleOf(ch),ens=mainEnemies(next),M=EC.mainline.idle;
  const inCh=(next-1)%10;let steps='';for(let i=0;i<10;i++)steps+=`<i class="${i<inCh?'on':i===inCh?'cur':''}${i===9?' boss':''}"></i>`;
  const mainEl=ens[0].el,ctr=counterOf(mainEl);
  let h=`<div class="gm-hero" style="background-image:${W_().sceneURL(R.el,ch)}">
    <div class="t2">第 ${ch} 章${cyc>1?' · '+W_().CYCLE_NAME(cyc):''}</div><div class="t1">${gi(R.icon)}${R.name}</div>
    <div class="t3">下一关：第 ${next} 关「${stageName(next)}」${next%10===0?' · 首领关':''}</div>
    <div class="gm-steps">${steps}</div>${enemyRow(ens)}</div>`;
  if(!tm.length)h+=`<div class="gm-box"><b>欢迎来到词灵世界。</b><br>${A.esc(W_().REGIONS[0].blurb)}<br><br>答一道题就会领到这个板块的初始词灵：RA 火、FIB 水、WFD 风、SST 雷、拖拽 土。之后每答对 ${EC.quiz.captureEveryCorrect} 题抓一只：多半是你正在练的板块的属性，也常常会抓到别的属性，没收集到的词灵更容易出现。</div>`;
  h+=`<div class="gm-box">${gi('sound-waves','',`color:${EL_COLOR[R.el]}`)} <b>听音推进主线</b>：随身听真正播放 1 分钟 = 挂机 1 分钟，每 ${M.secondsPerBattle} 秒自动打一关，每场 +${fmt((M.goldBasePerMinute+M.goldPerMinutePerClearedStage*G.stage)*goldMul(talentVal('idleGoldPct')))} 灵石。<br>
    敌人主要是 ${elTag(mainEl)} 属性，${elTag(ctr)} 属性的词灵打它们伤害 ×${EC.elements.advantageMultiplier}。${G.teamMode!=='counter'?'<a href="#" data-mode="counter" onclick="return false">让队伍自动克制 ›</a>':'队伍已在自动克制。'}
    <br>每通关一章：钥匙 +2、领悟 +1、魂晶 +章数×3。</div>
    <div class="gm-row">${G.lastMain?`<button class="ib gm-btn pri" data-replay="main">${gi('sword-clash')} 观看最近一场（${A.esc(G.lastMain.title)} · ${G.lastMain.win?'胜':'负'}）</button>`:''}<button class="ib gm-btn" data-story="${ch}">${gi('scroll-unfurled')} 本章故事</button></div>`;
  h+=`<div class="gm-h">${gi('treasure-map')} 世界地图 <small>主线到达对应章节解锁远征地域</small></div>`;
  REG().forEach((r,i)=>{const done=G.stage>=(i+1)*10,cur=chapterOf(next)%5===(i+1)%5&&!done,lock=!regionUnlocked(i);
    h+=`<div class="gm-reg${lock?' lock':''}"><div class="pic" style="background-image:${W_().sceneURL(r.el,i+1)}"></div><div class="tx"><b>${gi(r.icon,'',`color:${EL_COLOR[r.el]}`)} ${r.name}</b> ${elTag(r.el)} <small>练 ${r.sec==='DRAG'?'拖拽':r.sec}</small> ${done?'✓ 已通关':cur?'· 进行中':lock?`· 第 ${i+1} 章解锁`:''}<br>${A.esc(r.blurb)}${G.expBest[r.el]?`<br>远征最深：深度 ${G.expBest[r.el]}`:''}</div></div>`});
  if(G.stage>=50)h+=`<div class="gm-box" style="font-style:italic">${A.esc(W_().EPILOGUE)}</div>`;
  h+=`<p class="note2">累计战斗 ${G.stats.battles} 场。输了留在原关，继续做题让词灵升级后会自动再打。</p>`;
  return h;
}
function rTeam(){
  const tm=team();if(!Object.keys(G.coll).length)return `<div class="gm-box">还没有词灵，先去答一道题吧。</div>`;
  const syn=synergy(tm),ctx={syn};
  let h=`<div class="gm-seg">${[['power','自动·最强'],['counter','自动·克制'],['manual','手动编队']].map(([k,n])=>`<button data-mode="${k}" class="${G.teamMode===k?'on':''}">${n}</button>`).join('')}</div>`;
  h+=`<div class="gm-h">${gi('guards')} 出战阵容 <small>${G.teamMode==='manual'?'点两格换位；再点原格选候补；队首优先承伤':'自动编队，血最厚的站 1 号位；长按看技能'} · 战力 ${fmt(tm.reduce((a,id)=>a+powerOf(id),0))}</small></div><div class="gm-form">`;
  const slots=G.teamMode==='manual'?Array.from({length:5},(_,i)=>G.formation[i]&&G.coll[G.formation[i]]?G.formation[i]:null):Array.from({length:5},(_,i)=>tm[i]||null);
  slots.forEach((id,i)=>{h+=id?`<div class="gm-slot f" data-slot="${i}" data-cid="${id}" style="border-color:${EL_COLOR[BYID[id].element]}"><span class="pos">${i+1}${movingSlot===i?" ✓":""}</span><img src="${ROOT+imgOf(id)}"><div>${A.esc(BYID[id].name)}</div><div>Lv${G.coll[id].lv} ${awkTag(G.coll[id])}</div></div>`:`<div class="gm-slot" data-slot="${i}"><span class="pos">${i+1}</span><div style="margin-top:34px;color:var(--sub)">${G.teamMode==='manual'?'+ 上阵':'空'}</div></div>`});
  h+=`</div><div class="gm-h">${gi('star-formation')} 羁绊 <small>同属性越多加成越高；五种属性齐全另有加成</small></div><div class="gm-syn">`;
  for(const e of ELS){const n=syn.cnt[e]||0;h+=`<span style="background:${EL_COLOR[e]}" class="${n>=2?'':'off'}">${EL_NAME[e]} ${n}/5${n>=2?' · 攻血 +'+pct(syn.per[e]):''}</span>`}
  h+=`<span style="background:linear-gradient(90deg,${ELS.map(e=>EL_COLOR[e]).join(',')})" class="${syn.rainbow?'':'off'}">五行俱全 · 攻血 +10% 速 +5%</span></div>`;
  h+=`<div class="gm-h">出战词灵属性 <small>已计入星级、觉醒、天赋、羁绊；点开看明细</small></div>`;
  h+=tm.map(id=>cardHtml(id,true,ctx)).join('');
  const rest=Object.keys(G.coll).filter(id=>BYID[id]&&!tm.includes(id)).sort((a,b)=>powerOf(b)-powerOf(a));
  if(rest.length)h+=`<div class="gm-h">候补 <small>${rest.length} 只 · 不拿经验，灵石够时也会自动升级</small></div>`+rest.map(id=>cardHtml(id,false,ctx)).join('');
  return h;
}
function cardHtml(id,inTeam,ctx){
  const c=BYID[id],o=G.coll[id],u=unitFromCreature(id,0,'main',inTeam?ctx:{}),need=cumXp(o.lv+1),prev=cumXp(o.lv),p=Math.max(0,Math.min(1,(o.xp-prev)/(need-prev))),sk=skillAt(id,evoOf(id)),ps=evoPassives(id,evoOf(id));
  return `<div class="gm-card" data-c="${id}"><img class="cr" src="${ROOT+imgOf(id)}" alt="" style="box-shadow:0 0 0 2px ${RAR_COLOR[c.rarity]}">
   <div style="flex:1;min-width:0"><div class="nm">${A.esc(c.name)} ${elTag(c.element)} ${stars(o.dup)} ${awkTag(o)}</div>
   <div class="sub">Lv ${o.lv} · 攻 ${fmt(u.atk)} · 血 ${fmt(u.maxHp)} · 速 ${u.spd.toFixed(1)} · 暴击 ${pct(u.crit)}</div>
   <div class="sub">${sk?`<b>${A.esc(sk.name)}</b>：${A.esc(sk.desc)}`:''}</div>${ps.length?`<div class="sub">被动 ${ps.map(x=>`<b>「${A.esc(x.n)}」</b>${A.esc(x.d)}`).join('；')}</div>`:''}${insHtml(id)}
   ${inTeam?`<div class="bar"><i style="width:${(p*100).toFixed(0)}%"></i></div><div class="sub">升级还需经验 ${Math.max(0,need-o.xp)} · 灵石 ${goldStep(o.lv)}</div>`:''}
   </div>${canEvolve(id)?'<span class="gm-evo">可进化</span>':''}</div>`;
}
function rExp(){
  const E=G.exp;
  if(!E)return rExpStart();
  const R=W_().regionOf(E.el),opts=E.map[E.row]||[],ctx=expCtx(E);
  let trail='';for(let i=0;i<ROWS;i++){const t=i<E.row?E.map[i][E.path[i]]:null;trail+=t?`<span style="background:${NODE[t].c}">${gi(NODE[t].ic)}</span>`:`<span class="f">${i===ROWS-1?gi('dragon-head'):i+1}</span>`}
  let h=`<div class="gm-hero" style="background-image:${W_().sceneURL(E.el,E.seed%97)}"><div class="t2">远征 · 深度 ${E.depth} · 第 ${E.row}/${ROWS} 步${E.spells?` · 词咒 ${E.spellOk}/${E.spells}`:''}${E.spellStreak>=2?` · 🔥连中 ${E.spellStreak}`:''}</div><div class="t1">${gi(R.icon)}${R.name}</div>
    <div class="gm-trail">${trail}</div>
    <div class="gm-hp">${E.team.filter(id=>G.coll[id]).map(id=>{const f=E.hp[id]||0;return `<div class="${f<=0?'dead':''}" data-c="${id}"><img src="${ROOT+imgOf(id)}"><div class="hb"><i style="width:${(f*100).toFixed(0)}%"></i></div>${f<=0?'倒下':Math.round(f*100)+'%'}</div>`}).join('')}</div></div>`;
  const Ln=learnState(E);
  // an event question that could not be made earlier (word list still loading) is made now, so the event stays gated
  {const P=E.pending;if(P&&P.k==='event'&&!P.q&&!(P.qs&&P.qs.done)){const q=newQ(E);if(q){P.q=q;P.qs={};save()}}}
  const held=E.held&&!E.paid&&(E.held.gold||E.held.cr)?`<div class="why" style="margin:4px 0">🔒 寄存：${E.held.gold?`灵石 ${E.held.gold}`:''}${E.held.gold&&E.held.cr?'、':''}${E.held.cr?`词灵 ×${E.held.cr}`:''}。用钥匙进入第一场战斗时到账，在那之前撤退会放弃。</div>`:'';
  h=h.replace('<div class="gm-trail">',held+`<div class="gm-goal">📚 学习 ${Ln.n}/${Ln.goal} 题 · 首答正确 ${Ln.n?Math.round(Ln.ok/Ln.n*100):0}%<i style="width:${Math.min(100,Ln.n/Ln.goal*100)}%"></i></div><div class="gm-trail">`);
  if(E.fight||E.bossf){h+=`<div class="gm-pend" style="border-color:#c0563c"><div class="ttl">${gi(E.bossf?'dragon-head':'crossed-swords','','color:#c0563c')} ${E.bossf?'首领战进行中':'战斗进行中'}</div><div class="why">${E.bossf?`第 ${E.bossf.turn} 回合 · 灵力 ${E.bossf.mp}`:`第 ${(E.fight.played||0)+1} 波`}。题目和已答结果都保存着，回来接着打。</div><button class="ib pri gm-btn" data-resume style="width:100%">${gi('sword-clash')} 继续战斗</button></div>`}
  else if(E.pending)h+=pendHtml(E);
  else{h+=`<div class="gm-h">${gi('footprint')} 选择下一步 <small>钥匙 ${G.keys} · 战斗节点各需 1 把</small></div><div class="gm-nodes">`+
    opts.map((t,i)=>`<div class="gm-nodew"><button class="gm-node" data-go="${i}" style="background:${NODE[t].c}${NODE[t].key&&G.keys<1?';opacity:.45':''}">${gi(NODE[t].ic)}${NODE[t].n}<small>${NODE_TIP[t]}${NODE[t].key?'<br>🔑 1':''}</small></button>${enTag(t)}</div>`).join('')+`</div>`;
    if(opts.some(t=>NODE[t].key)&&G.keys<1)h+=`<div class="gm-box" style="margin-top:8px">钥匙用完了。去<a href="#" data-quiz onclick="return false">做几道题</a>（每答对 ${EC.quiz.riftKeyEveryCorrect} 题 +1），远征会停在这里等你。</div>`}
  h+=`<div class="gm-h">${gi('sparkles')} 本次祝福 <small>${E.relics.length} 个 · 点开看效果</small></div><div class="gm-box">${E.relics.length?E.relics.map(relicChip).join(''):'还没有。打赢战斗、开宝箱、在书商那里都能拿到。'}`;
  const be=relicTotals(E.relics)._byEl;const res=Object.keys(be).filter(e=>be[e]>=2);
  if(res.length)h+=`<div class="sub" style="margin-top:6px;font-size:12.5px;color:var(--sub)">共鸣：${res.map(e=>`${EL_NAME[e]} ${be[e]}/3${be[e]>=3?' ✓ 攻血+15%':''}${be[e]>=5?' · 克制伤害+20%':''}`).join('；')}</div>`;
  h+=`</div><div class="gm-h">${gi('guards')} 远征队伍属性 <small>含祝福、羁绊、天赋</small></div>`+E.team.filter(id=>G.coll[id]).map(id=>{const u=unitFromCreature(id,0,'rift',ctx);return `<div class="gm-card" data-c="${id}"><img class="cr" src="${ROOT+BYID[id].img}"><div style="flex:1"><div class="nm">${A.esc(BYID[id].name)} ${elTag(BYID[id].element)}</div><div class="sub">攻 ${fmt(u.atk)} · 血 ${fmt(u.maxHp)} · 速 ${u.spd.toFixed(1)}<br>暴击 ${pct(u.crit)} · 吸血 ${pct(u.ls)} · 开场护盾 ${pct(u.shield0)}${u.elem?' · 克制加伤 '+pct(u.elem):''}</div></div></div>`}).join('');
  h+=`<div class="gm-row" style="margin-top:8px">${G.lastExpBattle?`<button class="ib gm-btn" data-replay="exp">${gi('sword-clash')} 回放上一场</button>`:''}<button class="ib gm-btn" data-retreat>${gi('run')} 撤退并结算</button></div>
   <label class="tog">选择后自动朗读（选祝福、路线、行动、答题后读出对应的词）<input type="checkbox" data-learncfg="readOnPick"${window.LEARN&&LEARN.cfg().readOnPick?' checked':''}></label>
   <p class="note2">小怪战：每一波开始前必答一题，答对本波攻击 +${WAVE_ATK*100}%、护盾 +${WAVE_SH*100}%，然后自动打。首领战：每回合答一题拿灵力，再由你选行动。</p>`;
  return h;
}
function pendHtml(E){
  const P=E.pending;let h='<div class="gm-pend">';
  if(P.k==='relic'){h+=`<div class="ttl">${gi('sparkles','','color:#e0a21b')} 选择一个祝福</div><div class="why">${A.esc(P.why||'')}${P.more?` · 之后还能再选 ${P.more} 次`:''}</div><div class="gm-pick">`+P.opts.map(id=>relicBtn(id,'',`data-pick="${id}"`)).join('')+`</div><div class="gm-row" style="margin-top:8px"><button class="ib" data-pick="skip">都不要，换 ${10+4*E.depth} 灵石</button></div>`}
  else if(P.k==='rest')h+=`<div class="ttl">${gi('campfire','','color:#e08a2c')} 篝火</div><div class="why">火光很暖。你可以休息，也可以静下心来冥想。</div><div class="gm-pick"><button data-pick="heal">${gi('heart-plus','','color:#2f9e47')}<span><b>休整</b><small>全队恢复 40% 生命，倒下的以 30% 复起</small></span></button><button data-pick="meditate">${gi('crystal-ball','','color:#9a5fd6')}<span><b>冥想</b><small>不回复生命，从 3 个稀有以上的祝福里选 1 个</small></span></button></div>`;
  else if(P.k==='shop'){h+=`<div class="ttl">${gi('swap-bag','','color:#2f8a5b')} 游方书商</div><div class="why">你有 ${fmt(G.gold)} 灵石。买下的祝福只在这次远征有效。</div><div class="gm-pick">`+P.items.map((it,i)=>relicBtn(it.id,`<small style="color:var(--ink);font-weight:700">${it.sold?'已买下':it.p+' 灵石'+(G.gold<it.p?`（还差 ${fmt(it.p-G.gold)}）`:'')}</small>`,`data-pick="${i}"${it.sold||G.gold<it.p?' disabled':''}`)).join('')+
    `<button data-pick="heal"${P.healed||G.gold<P.heal?' disabled':''}>${gi('heart-drop','','color:#e0574a')}<span><b>草药包</b><small>全队恢复 30%，倒下的以 15% 复起 · ${P.heal} 灵石</small></span></button></div><div class="gm-row" style="margin-top:8px"><button class="ib pri" data-pick="leave">离开</button></div>`}
  else if(P.k==='words'){const R=P.reward||{};h+=`<div class="ttl">${gi('rune-stone','','color:#6d7a86')} ${A.esc(P.why||'碑文')}</div><div class="why">点一下词听读音。这些词来自你的行囊词书，正是你还不熟的那些。${P.note?'<br>'+A.esc(P.note):''}</div><div class="gm-ins" style="justify-content:center;margin:10px 0">${(P.words||[]).map(w=>window.VOCAB?VOCAB.chip(w,'exp'):A.esc(w)).join('')||'（词书还没载入）'}</div>
    <div class="why">收获：${[R.soul?`魂晶 +${R.soul}`:'',R.relic?`祝福「${RLID[R.relic].name}」：${RLID[R.relic].desc}`:''].filter(Boolean).join('；')||'—'}</div><button class="ib pri gm-btn" data-pick="ok">收下，继续</button>`}
  else if(P.k==='stele'){const n=P.words.filter(w=>P.prog[w]).length;
    h+=`<div class="ttl">${gi('rune-stone','','color:#6d7a86')} 古语灵碑 · ${n}/3</div><div class="why">碑上刻着三个词（来自你的行囊词书）。每个词：<b>完整听一遍录音</b>，或<b>打开词档读 3 秒</b>。三个都完成后自动领取拓片。</div>`+
      (P.words.some(w=>!P.prog[w]&&(A.canSay?A.canSay(w):A.D.W[w]))?`<button class="ib pri gm-btn" data-stall style="width:100%;margin:6px 0">▶ 依次听完全部</button>`:'')+
      P.words.map(w=>{const d=P.prog[w];return `<div class="gm-stele${d?' done':''}">${window.VOCAB?VOCAB.chip(w,'stele'):A.esc(w)}<span class="st">${d?(d==='listen'?'✓ 已听完':'✓ 已读完'):'待完成'}</span>${d?'':`${(A.canSay?A.canSay(w):A.D.W[w])?`<button class="ib" data-stl="${A.esc(w)}">▶ 听完整</button>`:''}<button class="ib" data-str="${A.esc(w)}">📖 读词档</button>`}</div>`}).join('')+
      (P.words.length<3?`<div class="why" style="margin-top:8px;color:#c0563a">你的词书里能刻上碑的词不足三个，这块碑无法领取。可以直接继续走，或回去导入更多词。</div><div class="gm-row"><button class="ib pri gm-btn" data-pick="leave">继续走</button></div>`:
      `<div class="why" style="margin-top:8px">完成后得到：魂晶 +${(P.reward||{}).soul||0}、祝福「${RLID['x_rubbing'].name}」${P.words.some(w=>!(A.canSay?A.canSay(w):A.D.W[w]))?'。导入词没有录音，用“读词档”完成':''}</div><div class="gm-row"><button class="ib gm-btn" data-pick="leave">不读了，继续走</button></div>`)}
  else if(P.k==='event'){const ev=W_().EVENTS.find(x=>x.id===P.ev);h+=`<div class="ttl">${gi(ev.icon,'','color:#3a7fc0')} ${A.esc(ev.name)}</div><div class="why">${A.esc(ev.text)}</div>${P.q?`<div class="why" style="margin-top:6px">${P.qs.done?`<b style="color:${P.qs.ok?'#2f9e47':'var(--sub)'}">${A.esc(P.bonus||'')}</b>`:'先答一题再选择：答对的话，下面每个选项的回复、灵石、魂晶都 ×1.5，祝福多一个可选。'}</div><div id="gmEvQ"></div>`:''}`+
    // the choices appear only after the question is answered; paying options you cannot afford are greyed out; you can always walk away
    (P.q&&!P.qs.done?`<div class="why" style="text-align:center;margin-top:8px;color:var(--sub)">🔒 答完上面的题，选项才会出现</div>`:
    `<div class="gm-pick" style="margin-top:8px">`+ev.opts.map((o,i)=>{const cost=o.fx.pay?evVal(E,'g',o.fx.pay):0,poor=cost>G.gold;
      return `<button data-pick="${i}"${poor?' disabled':''}>${gi(i?'wooden-sign':'footprint','','color:#3a7fc0')}<span><b>${A.esc(o.t)}</b><small>${A.esc(o.d.replace('{g}',evVal(E,'g',o.fx.gold)).replace('{p}',cost).replace('{s}',evVal(E,'s')))}${poor?`（灵石不够，还差 ${fmt(cost-G.gold)}）`:''}</small></span></button>`}).join('')+
    `<button data-pick="leave">${gi('run','','color:#6d7a86')}<span><b>都不选，继续走</b><small>什么也不发生</small></span></button></div>`)}
  return h+'</div>';
}
function rExpStart(){
  const tm=team();let h='';
  if(G.lastRun&&!G.lastRun.seen)h+=runSummary(G.lastRun);
  h+=`<div class="gm-box">${gi('portal','','color:#9a5fd6;font-size:20px')} <b>远征</b>：一次 ${ROWS} 步，终点是首领。打赢首领就通关，拿到大量魂晶和一只稀有以上的词灵；中途可以随时撤退，按走到的步数结算。<br>
    战斗、精英、首领节点各需 1 把钥匙（每答对 ${EC.quiz.riftKeyEveryCorrect} 题 +1）；篝火、书商、宝箱、奇遇、碑文不需要。生命在一次远征里不会自动回满，祝福全部由你来选。</div>`;
  if(!tm.length)return h+`<div class="gm-box">先去答一道题领到初始词灵。</div>`;
  h+=`<div class="gm-h">${gi('treasure-map')} 1. 选地域</div>`;
  REG().forEach((r,i)=>{const lock=!regionUnlocked(i);h+=`<div class="gm-reg${lock?' lock':''}${expSel.el===r.el?' sel':''}" ${lock?'':`data-sel-el="${r.el}"`}><div class="pic" style="background-image:${W_().sceneURL(r.el,i+11)}"></div><div class="tx"><b>${r.name}</b> ${elTag(r.el)} ${lock?`· 主线第 ${i+1} 章解锁`:''}<br>敌人多为${EL_NAME[r.el]}属性，带${EL_NAME[counterOf(r.el)]}属性词灵更轻松。${G.expBest[r.el]?`<br>已通关深度 ${G.expBest[r.el]}`:''}</div></div>`});
  const maxD=Math.min(10,(G.expBest[expSel.el]||0)+1);if(expSel.depth>maxD)expSel.depth=maxD;
  h+=`<div class="gm-h">${gi('stone-pile')} 2. 选深度 <small>通关一个深度解锁下一个；越深敌人越强、奖励越多</small></div><div class="gm-seg">${Array.from({length:maxD},(_,i)=>`<button data-sel-depth="${i+1}" class="${expSel.depth===i+1?'on':''}">${i+1}</button>`).join('')}</div>`;
  const books=window.VOCAB&&VOCAB.ready?VOCAB.books().filter(b=>VOCAB.cfg().active.includes(b.id)):[{id:'pte',name:'PTE 生词本'}];
  if(!books.length)books.push({id:'pte',name:'PTE 生词本（内置）'});
  if(!books.find(b=>b.id===expSel.book))expSel.book=books[0].id;
  h+=`<div class="gm-h">${gi('book-cover')} 3. 行囊词书 <small>碑文、书库奇遇里出现的词来自这本书；见过的词越多，出发祝福越好</small></div><div class="gm-pick">`+
    books.map(b=>{const cv=bookCoverage(b.id);return `<button data-sel-book="${b.id}" style="${expSel.book===b.id?'border-color:var(--blue)':''}">${gi('open-book','','color:#1f5fd1')}<span><b>${A.esc(b.name)}</b><small>见过 ${pct(cv.seen)} · 已掌握 ${pct(cv.learned)} · 出发祝福：${cv.seen>=0.6?'精英品质':cv.seen>=0.25?'宝箱品质':'普通品质'}</small></span></button>`}).join('')+`</div>`;
  h+=`<div class="gm-h">${gi('quill-ink')} 4. 学习目标 <small>这次远征打算答多少题。目标越高，每波战斗和首领每回合连着出的题越多</small></div><div class="gm-seg">${[[15,'轻量 15'],[30,'标准 30'],[60,'强化 60']].map(([n,t])=>`<button data-sel-goal="${n}" class="${expSel.goal===n?'on':''}">${t}</button>`).join('')}</div>
   ${G.supply?`<div class="gm-box">🎒 你有 ${G.supply} 份远征补给（闯关宝箱得来），这次出发会用掉 1 份：多选一个稀有祝福。</div>`:''}
  <div class="gm-h">${gi('guards')} 出征队伍 <small>就是“队伍”页的阵容</small></div><div class="gm-ene">${tm.map(id=>`<span><img src="${ROOT+imgOf(id)}">${elTag(BYID[id].element)}</span>`).join('')}</div>
   <div class="gm-row" style="margin-top:12px"><button class="ib pri gm-btn" data-start style="flex:1;height:52px;font-size:16px">${gi('portal')} 出发</button></div>

   <p class="note2">远征记录：出发 ${G.stats.runs} 次，通关 ${G.stats.wins} 次。</p>`;
  return h;
}
function runSummary(L){
  const R=W_().regionOf(L.el);
  return `<div class="gm-pend" style="border-color:${L.win?'#2f9e47':'#c0563c'}"><div class="ttl">${gi(L.win?'trophy':'broken-skull','',`color:${L.win?'#e0a21b':'#c0563c'}`)} ${L.win?'远征通关！':L.retreat?'撤退结算':'远征结束'}</div>
   <div class="why">${R.name} · 深度 ${L.depth} · 走到第 ${L.row} 步 · 魂晶 +${L.soul} · 灵石 +${fmt(L.gold)}${L.creature?` · 获得 ${A.esc(BYID[L.creature.id].name)}（${RAR_NAME[L.creature.rar]}）`:''}</div>${L.free?'<div class="why">没有用钥匙进过战斗，这次只保留学习记录。</div>':''}
   ${L.relics.length?`<div>${L.relics.map(relicChip).join('')}</div>`:''}
   ${L.words.length?`<div class="why" style="margin-top:8px">这次远征里读到的词：</div><div class="gm-ins">${L.words.map(w=>window.VOCAB?VOCAB.chip(w,'exp'):A.esc(w)).join('')}</div>`:''}
   ${L.learn?`<div class="gm-report"><b>学习报告</b>　目标 ${L.learn.goal} 题，完成 <b>${L.learn.n}</b> 题，首答正确 <b>${L.learn.ok}</b>（${L.learn.n?Math.round(L.learn.ok/L.learn.n*100):0}%），涉及 ${L.learn.words.length} 个不同的词
     <div class="gm-rt">${Object.entries(L.learn.types||{}).map(([t,v])=>`<span>${A.esc((window.LEARN&&LEARN.TYPE_NAME[t])||t)} ${v[0]}/${v[0]+v[1]}</span>`).join('')}</div>${L.learn.n<L.learn.goal?`<div style="color:var(--sub);font-size:12.5px">还差 ${L.learn.goal-L.learn.n} 题到目标，可以去闯关补上，也可以就到这里。</div>`:''}</div>`:''}
   <button class="ib pri" data-seen style="margin-top:10px">知道了</button></div>`;
}
function rGrow(){
  let h=`<div class="gm-box">${gi('crystal-growth','','color:#9a5fd6')} <b>魂晶 ${fmt(G.soul)}</b>：来自远征结算和主线章节奖励，用来点天赋（永久，所有词灵共享）。</div>
   <label class="tog">有魂晶时自动买最便宜的天赋<input type="checkbox" data-opt="autoTalent"${G.autoTalent?' checked':''}></label>`;
  h+=TL.map(t=>{const lv=tl(t.id),c=talentCost(t),v=t.effect.perLevel*lv,soft=['critPct','lifestealPct','shieldStart'].includes(t.effect.type);
    return `<div class="gm-tal"><div class="tx"><b>${A.esc(t.name)}</b> Lv ${lv}<br>${A.esc(t.desc)}<br><span style="color:var(--sub)">当前 +${((soft?knee(v):v)*100).toFixed(1)}%</span></div><button class="ib${G.soul>=c?' pri':''}" data-tal="${t.id}" ${G.soul>=c?'':'disabled'}>${fmt(c)} 魂晶</button></div>`}).join('');
  // in-place evolution: the team first, then anyone that can evolve now; the skill never changes
  const tmE=team(),evo=Object.keys(G.coll).filter(id=>BYID[id]&&evoOf(id)<EVO_MAX&&(tmE.includes(id)||canEvolve(id))).sort((a,b)=>(canEvolve(b)-canEvolve(a))||(tmE.includes(b)-tmE.includes(a))||powerOf(b)-powerOf(a));
  h+=`<div class="gm-h">${gi('upgrade')} 进化 <small>领悟 ${G.insight}：技能不变，数值变强 + 新被动 · 错题后来答对 +1，每章通关 +1</small></div>`;
  h+=evo.length?evo.map(id=>{const c=BYID[id],o=G.coll[id],nx=evoNext(id);return `<div class="gm-card" data-c="${id}"><img class="cr" src="${ROOT+imgOf(id)}"><div style="flex:1;min-width:0"><div class="nm">${A.esc(c.name)} ${evoTag(o)} → 进化${EVO_NAME[nx.n]}</div><div class="sub">${nx.sk?A.esc(nx.sk.name)+' ×'+EVO_SK[nx.n]+' · ':''}新被动「${A.esc(nx.passive.n)}」${A.esc(nx.passive.d)}</div><div class="sub">需要 Lv ${nx.cost.level}（现在 ${o.lv}）· 领悟 ${nx.cost.insight}</div></div><img class="cr" src="${ROOT}creatures/evo/${id}_${nx.n+1}.svg" style="width:56px;height:56px;${canEvolve(id)?'':'opacity:.55'}">${canEvolve(id)?'<span class="gm-evo">可进化</span>':''}</div>`}).join(''):'<div class="gm-box">队伍里的词灵都已进化到最高阶。</div>';
  const insN=inscribedAll().size,awk=Object.values(G.coll).reduce((a,o)=>a+(o.awk||0),0);
  h+=`<div class="gm-h">${gi('rune-stone')} 铭刻与觉醒</div><div class="gm-box">每只词灵身上刻着 1–3 个你还不熟的词（来自勾选的词书）。在测验里把它答到“已掌握”（连续答对，复习阶段到 4），这只词灵就<b>觉醒一次</b>：攻击和生命 +${AWK_PCT*100}%，最多 ✦${AWK_MAX}，然后换上一个新词。<br>
    现在共有 <b>${insN}</b> 个铭刻词，累计觉醒 <b>${awk}</b> 次。测验的“范围”里选“铭刻词”可以专门练它们。</div>`;
  return h;
}
function rDex(){
  let h=`<div class="gm-box">已收集 <b>${CR.filter(c=>own(c.id)).length}</b> / ${CR.length}<br>保底：再 <b>${EC.capture.pity.epicOrHigherAt-G.pity.e}</b> 只必出史诗以上，再 <b>${EC.capture.pity.legendaryAt-G.pity.l}</b> 只必出传说。神话级只在主线首领关和远征首领里出现。</div>`;
  for(const el of ELS){const cs=CR.filter(c=>c.element===el),R=W_().regionOf(el);
    h+=`<div class="gm-h">${elTag(el)} ${R.name} <small>练 ${R.sec==='DRAG'?'拖拽':R.sec} 时更常出现 · ${cs.filter(c=>own(c.id)).length}/${cs.length}</small></div><div class="gm-grid">`+
      cs.map(c=>`<div class="gm-cell${own(c.id)?'':' gm-no'}" data-c="${own(c.id)?c.id:''}" style="border-color:${own(c.id)?RAR_COLOR[c.rarity]:'transparent'}"><img src="${ROOT+(own(c.id)?imgOf(c.id):c.img)}" alt="">${own(c.id)&&evoOf(c.id)?`<i class="gm-evb">${EVO_NAME[evoOf(c.id)]}</i>`:''}${own(c.id)?A.esc(c.name):'？？？'}<br><small style="color:${RAR_COLOR[c.rarity]}">${RAR_NAME[c.rarity]}</small></div>`).join('')+`</div>`}
  return h;
}
function rLab(){
  const tm=team();if(!tm.length)return `<div class="gm-box">先领到词灵再来演武场。</div>`;
  const S=labSel;
  let h=`<div class="gm-box">${gi('sword-clash','','color:#c0563c')} <b>演武场</b>：用当前阵容和任意对手打模拟战，看胜率、看回放。不消耗任何东西，也不会改变存档。改阵容请去“队伍”。</div>
   <div class="gm-seg">${[['main','主线关卡'],['exp','远征首领']].map(([k,n])=>`<button data-lab-kind="${k}" class="${S.kind===k?'on':''}">${n}</button>`).join('')}</div>`;
  if(S.kind==='main')h+=`<div class="gm-box">关卡：<button class="ib" data-lab-st="-10">-10</button> <button class="ib" data-lab-st="-1">-1</button> <b style="font-size:18px;margin:0 6px">第 ${S.stage} 关</b> <button class="ib" data-lab-st="1">+1</button> <button class="ib" data-lab-st="10">+10</button><br><small>${A.esc(stageName(S.stage))}${S.stage%10===0?' · 首领':''}</small>${enemyRow(mainEnemies(S.stage))}</div>`;
  else h+=`<div class="gm-box">地域：${ELS.map(e=>`<button class="ib${S.el===e?' pri':''}" data-lab-el="${e}">${EL_NAME[e]}</button>`).join(' ')}<br>深度：<button class="ib" data-lab-dp="-1">-</button> <b style="margin:0 6px">${S.depth}</b> <button class="ib" data-lab-dp="1">+</button>${enemyRow(expEnemies(S.el,S.depth,ROWS,'boss'))}<small>远征首领战（不带祝福，满血）</small></div>`;
  h+=`<div class="gm-row"><button class="ib pri gm-btn" data-lab-run>模拟 30 场</button><button class="ib gm-btn" data-lab-watch>看一场</button></div>`;
  if(labRes)h+=`<div class="gm-box" style="margin-top:8px">胜率 <b style="font-size:20px">${pct(labRes.wins/labRes.n)}</b>（${labRes.wins}/${labRes.n}）· 平均 ${labRes.rounds.toFixed(1)} 轮<br>${labRes.wins/labRes.n>=0.8?'稳赢。':labRes.wins/labRes.n>=0.4?'有机会，带克制属性或者先升级会更稳。':'现在打不过：多做题升级，或换克制属性的词灵。'}</div>`;
  return h;
}
function labBattle(seed,tm=team()){const S=labSel,syn=synergy(tm);
  if(S.kind==='main')return battle(teamUnits(tm,'main',{syn}),mainEnemies(S.stage),{rng:seeded(seed)});
  return battle(teamUnits(tm,'rift',{syn}),expEnemies(S.el,S.depth,ROWS,'boss'),{rng:seeded(seed)})}
function rLog(){return `<label class="tog">音效<input type="checkbox" data-opt="sound"${G.sound?' checked':''}></label><div class="gm-log">${G.log.length?G.log.map(A.esc).join('\n'):'还没有记录'}</div>
  <p class="note2">图标来自 game-icons.net（CC BY 3.0，作者 Lorc、Delapouite 等）；词灵和场景为本项目原创。</p>`}

function onBodyChange(e){const lc=e.target.closest('input[data-learncfg]');if(lc&&window.LEARN){LEARN.setCfg(lc.dataset.learncfg,lc.checked);return}const cb=e.target.closest('input[data-opt]');if(!cb)return;G[cb.dataset.opt]=cb.checked;if(cb.dataset.opt==='autoTalent'&&cb.checked)autoTalents();changed()}
function onBodyClick(e){
  const t=e.target;
  if(t.closest('input'))return;
  const md=t.closest('[data-mode]');if(md){movingSlot=null;if(md.dataset.mode==='manual'&&!G.formation.some(id=>id&&G.coll[id]))G.formation=team().slice();G.teamMode=md.dataset.mode;changed();if(tab!=='team'){A.toast('队伍改为自动克制',1500)}return}
  const sl=t.closest('[data-slot]');if(sl){if(G.teamMode!=='manual'){A.toast('切到“手动编队”就能自己排阵',1800);return}const i=+sl.dataset.slot,j=movingSlot;movingSlot=null;
    if(j===i||j===null&&!G.formation[i]){render();pickFor(i);return}
    if(j===null){movingSlot=i;render();A.toast('点队友交换，点空格移动，再点原格选候补');return}
    const f=G.formation.slice();while(f.length<5)f.push(null);[f[i],f[j]]=[f[j],f[i]];G.formation=f;changed();render();return}
  const tb=t.closest('[data-tal]');if(tb){if(buyTalent(tb.dataset.tal)){log(`天赋 ${TL.find(x=>x.id===tb.dataset.tal).name} 升到 ${tl(tb.dataset.tal)} 级`);changed()}return}
  const rc=t.closest('[data-relic]');if(rc){relicInfo(rc.dataset.relic);return}
  const rp=t.closest('[data-replay]');if(rp){const r=rp.dataset.replay==='main'?G.lastMain:G.lastExpBattle;if(r&&r.b)arena(r.b,r.title,r.el);return}
  const sto=t.closest('[data-story]');if(sto){storyModal({k:'intro',c:+sto.dataset.story});return}
  if(t.closest('[data-quiz]')){window.QUIZ&&QUIZ.open();return}
  if(t.closest('[data-seen]')){if(G.lastRun)G.lastRun.seen=1;changed();return}
  // expedition setup
  const se=t.closest('[data-sel-el]');if(se){expSel.el=se.dataset.selEl;render();return}
  const sd=t.closest('[data-sel-depth]');if(sd){expSel.depth=+sd.dataset.selDepth;render();return}
  const sb=t.closest('[data-sel-book]');if(sb){expSel.book=sb.dataset.selBook;render();return}
  const sg=t.closest('[data-sel-goal]');if(sg){expSel.goal=+sg.dataset.selGoal;render();return}
  if(t.closest('[data-resume]')){openCombat();return}
  const stl=t.closest('[data-stl]');if(stl){const w=stl.dataset.stl;stl.disabled=true;stl.textContent='播放中…';A.sayFull('snd',w).then(ok=>{if(ok&&steleMark(w,'listen')){A.toast('听完了 ✓',1200)}else if(!ok){A.toast('没有完整听完（被打断、没有录音或页面不在前台）。可以再听一次，或用“读词档”',2400);render()}});return}
  const sall=t.closest('[data-stall]');if(sall){sall.disabled=true;sall.textContent='播放中…';(async()=>{const P=G.exp&&G.exp.pending;if(!P||P.k!=='stele')return;
    for(const w of P.words.slice()){const P2=G.exp&&G.exp.pending;if(!P2||P2.k!=='stele')break;if(P2.prog[w]||!(A.canSay?A.canSay(w):A.D.W[w]))continue;const ok=await A.sayFull('snd',w);if(!ok){A.toast('没有完整听完（被打断或页面不在前台），可以再点一次',2400);break}steleMark(w,'listen');await new Promise(r=>setTimeout(r,350))}
    render()})();return}
  const str=t.closest('[data-str]');if(str){const w=str.dataset.str;window.READGATE={w,ms:3000,cb:()=>{if(steleMark(w,'read'))A.toast('读完了 ✓',1200);window.READGATE=null}};A.openWord(w,true);return}
  if(t.closest('[data-start]')){const err=startExp(expSel.el,expSel.depth,expSel.book,expSel.goal);if(err){A.toast(err,2500);return}if(G.lastRun)G.lastRun.seen=1;changed();$('gmScroll').scrollTop=0;return}
  const go=t.closest('[data-go]');if(go){/* 2.9.1: the node's word is no longer read here: a question follows at once and the extra word sounded like part of it */const r=expGo(+go.dataset.go);if(r.err){A.toast(r.err,2600);return}changed();if(r.fight)CilingStore.after(openCombat);else{const P=G.exp&&G.exp.pending;if(P&&P.k==='stele')CilingStore.after(()=>queueWords(P.words))}return}
  const pk=t.closest('[data-pick]');if(pk&&!pk.disabled){const P0=G.exp&&G.exp.pending;if(P0&&window.LEARN){let w=null;if(P0.k==='relic'&&RLID[pk.dataset.pick])w=relicWord(pk.dataset.pick);else if(P0.k==='shop'&&P0.items[+pk.dataset.pick])w=relicWord(P0.items[+pk.dataset.pick].id);if(w)LEARN.readWord(w)}const err=expResolve(pk.dataset.pick);if(err){A.toast(err,2000);return}const rv=G.exp&&G.exp.reveal;if(rv){delete G.exp.reveal}changed();if(rv)CilingStore.after(()=>rv.forEach(showReveal));return}
  if(t.closest('[data-retreat]')){A.ask(G.exp&&!G.exp.paid?'还没用钥匙进过战斗：撤退不结算魂晶，寄存的奇遇奖励也会放弃（学习记录保留）。确定撤退吗？':'撤退会按已走的步数结算魂晶，祝福清空。确定撤退吗？','撤退并结算','继续远征').then(ok=>{if(ok&&G.exp){finishExp(false,true);changed()}});return}
  // lab
  const lk=t.closest('[data-lab-kind]');if(lk){labSel.kind=lk.dataset.labKind;labRes=null;render();return}
  const ls=t.closest('[data-lab-st]');if(ls){labSel.stage=Math.max(1,labSel.stage+(+ls.dataset.labSt));labRes=null;render();return}
  const le=t.closest('[data-lab-el]');if(le){labSel.el=le.dataset.labEl;labRes=null;render();return}
  const ld=t.closest('[data-lab-dp]');if(ld){labSel.depth=Math.max(1,Math.min(10,labSel.depth+(+ld.dataset.labDp)));labRes=null;render();return}
  if(t.closest('[data-lab-run]')){let w=0,r=0;for(let i=0;i<30;i++){const b=labBattle(1000+i);if(b.win)w++;r+=b.rounds}labRes={n:30,wins:w,rounds:r/30};render();return}
  if(t.closest('[data-lab-watch]')){const b=labBattle(Math.floor(Math.random()*1e9));arena(b,labSel.kind==='main'?`演武 · 第 ${labSel.stage} 关`:`演武 · ${W_().regionOf(labSel.el).name}首领 · 深度 ${labSel.depth}`,labSel.kind==='main'?regionOfChapter(chapterOf(labSel.stage)).el:labSel.el);return}
  const c=t.closest('[data-c]');if(c&&c.dataset.c)showCreature(c.dataset.c);
}
function modal(html,onClose,cls){const m=document.createElement('div');m.className='gm-modal';m.innerHTML=html;document.body.appendChild(m);
  const done=()=>{if(m.parentNode){m.remove();onClose&&onClose()}};m.addEventListener('click',e=>{if(e.target===m||e.target.closest('[data-x]'))done()});return{m,done}}
function relicInfo(id){const r=RLID[id];if(!r)return;const c=r.effect.element?EL_COLOR[r.effect.element]:TIER_COLOR[r.tier];
  modal(`<div class="gm-reveal">${gi(RELIC_IC[r.effect.type]||'sparkles','',`font-size:72px;color:${c}`)}<div class="nm">${r.w&&window.VOCAB&&VOCAB.has(r.w)?VOCAB.chip(r.w,'relic'):A.esc(r.name)}</div>${!r.w&&window.VOCAB&&relicWord(r.id)?`<div style="margin:4px 0">📖 ${VOCAB.chip(relicWord(r.id),'relic')}</div>`:''}<div class="rr" style="color:${TIER_COLOR[r.tier]}">${TIER_NAME[r.tier]}祝福${r.effect.element?' · '+EL_NAME[r.effect.element]+'属性':''}</div><div class="ds">${A.esc(r.desc)}</div><div class="ds">同属性祝福集齐 3 个触发共鸣（该属性攻血 +15%），5 个再加克制伤害 +20%。只在本次远征有效。</div><button class="ib" data-x style="margin-top:10px">关闭</button></div>`)}
// long press (about half a second) on a creature opens its skill card; the click that would follow is swallowed
function onLongPress(root,sel,fn){if(!root||root.__lpOn)return;root.__lpOn=1;let tm=0,x=0,y=0;const clear=()=>{if(tm){clearTimeout(tm);tm=0}};
  root.addEventListener('pointerdown',e=>{const t=e.target.closest(sel);if(!t||!root.contains(t))return;x=e.clientX;y=e.clientY;clear();
    tm=setTimeout(()=>{tm=0;root.__lp=Date.now();try{navigator.vibrate&&navigator.vibrate(15)}catch(_){}fn(t)},450)});
  root.addEventListener('pointermove',e=>{if(tm&&(Math.abs(e.clientX-x)>10||Math.abs(e.clientY-y)>10))clear()});
  for(const k of ['pointerup','pointercancel','pointerleave'])root.addEventListener(k,clear);
  root.addEventListener('contextmenu',e=>{if(e.target.closest(sel))e.preventDefault()});
  root.addEventListener('click',e=>{if(root.__lp&&Date.now()-root.__lp<900){root.__lp=0;e.stopPropagation();e.preventDefault()}},true)}
function skillPop(id){const c=BYID[id],o=G.coll[id];if(!c||!o)return;const sk=skillAt(id,evoOf(id)),ps=evoPassives(id,evoOf(id)),tm=team(),u=unitFromCreature(id,0,'main',tm.includes(id)?{syn:synergy(tm)}:{});
  document.querySelectorAll('.gm-skpop').forEach(x=>x.remove());const d=document.createElement('div');d.className='gm-skpop';
  d.innerHTML=`<div class="in"><div class="hd"><img src="${ROOT+imgOf(id)}"><div><b>${A.esc(c.name)}</b> ${elTag(c.element)} ${awkTag(o)}<small>Lv ${o.lv} · 战力 ${fmt(powerOf(id))}<br>攻 ${fmt(u.atk)} · 血 ${fmt(u.maxHp)} · 速 ${u.spd.toFixed(1)}</small></div></div>
    <div class="sk"><b>${sk?A.esc(sk.name):'没有技能'}</b> ${sk?wordTag(sk.effect.type):''}<p>${sk?A.esc(sk.desc):''}</p></div>${ps.map(x=>`<div class="sk" style="margin-top:6px"><b>被动「${A.esc(x.n)}」</b><p>${A.esc(x.d)}</p></div>`).join('')}
    <div class="ft">克制${EL_NAME[beats(c.element)]} · 被${EL_NAME[counterOf(c.element)]}克 · 点任意处关闭</div></div>`;
  const t0=Date.now();d.onclick=e=>{e.stopPropagation();if(Date.now()-t0<400)return;d.remove()};document.body.appendChild(d)}
function pickFor(slot){
  const ids=Object.keys(G.coll).filter(id=>BYID[id]).sort((a,b)=>powerOf(b)-powerOf(a));
  const cur=G.formation[slot];
  const {m,done}=modal(`<div class="gm-reveal" style="text-align:left;width:min(380px,100%)"><div class="nm" style="text-align:center;font-size:18px">${slot+1} 号位${slot===0?'（最先挨打）':''}</div><div style="text-align:center;color:var(--sub);font-size:12px;margin-top:2px">长按词灵看技能</div><select data-filter><option value="">全部定位</option><option value="fav">收藏</option><option value="atk">输出</option><option value="guard">守护</option><option value="ctrl">控制与支援</option></select><input data-skillsearch aria-label="搜索词灵或技能" placeholder="搜索名字、护盾、治疗、灼烧…" style="width:100%;padding:8px">
    <div class="gm-pick" style="margin-top:10px">${cur?`<button data-p="">${gi('cog-lock','','color:#999')}<span><b>空出这个位置</b></span></button>`:''}${ids.map(id=>{const o=G.coll[id],c=BYID[id],at=G.formation.indexOf(id);return `<button data-p="${id}" data-cid="${id}" style="${id===cur?'border-color:var(--blue)':''}"><img src="${ROOT+imgOf(id)}" style="width:44px;height:44px"><span><b>${A.esc(c.name)}</b> ${elTag(c.element)} ${awkTag(o)}<small>Lv ${o.lv} · 战力 ${fmt(powerOf(id))}${SKID[c.skill]?' · '+A.esc(SKID[c.skill].name):''}${at>=0&&at!==slot?` · 在 ${at+1} 号位（会交换）`:''}</small></span></button>`}).join('')}</div>
    <div style="text-align:center"><button class="ib" data-x style="margin-top:10px">取消</button></div></div>`);
  const filter=m.querySelector('[data-filter]'),search=m.querySelector('[data-skillsearch]');filter.onchange=search.oninput=()=>{const key=search.value.trim().toLowerCase(),fav=A.LS.get('pte-favorites',{});for(const b of m.querySelectorAll('[data-cid]')){const c=BYID[b.dataset.cid],sk=skillAt(c.id,evoOf(c.id));const role=SK_ROLE[sk.effect.type]||'atk';b.style.display=(!filter.value||(filter.value==='fav'?fav[c.id]:role===filter.value))&&[c.name,c.nameEn,EL_NAME[c.element],sk.name,sk.desc].join(' ').toLowerCase().includes(key)?'':'none'}};
  onLongPress(m.querySelector('.gm-pick'),'[data-cid]',b=>skillPop(b.dataset.cid));
  m.querySelector('.gm-pick').onclick=e=>{const b=e.target.closest('[data-p]');if(!b)return;const id=b.dataset.p,F=G.formation.slice(0,5);while(F.length<5)F.push(null);
    if(id){const at=F.indexOf(id);if(at>=0)F[at]=F[slot];F[slot]=id}else F[slot]=null;
    const current=team(),next=F.filter(Boolean);
    if(!next.length){A.toast('请保留至少一名队员');return}
    const summary=ids=>{const syn=synergy(ids);return Object.keys(syn.cnt).filter(el=>syn.cnt[el]>0).map(el=>EL_NAME[el]+syn.cnt[el]).join(' · ')};
    const line=x=>x?A.esc(BYID[x].name)+' · '+A.esc(skillAt(x,evoOf(x)).desc):'空位';
    const dlg=modal('<div class="gm-reveal"><b>比较 '+(slot+1)+' 号位</b><p>当前：'+line(cur)+'</p><p>换入：'+line(id)+'</p><p>'+summary(current)+' → '+summary(next)+'</p><button class="ib" data-star>收藏切换</button><button class="ib" data-sim>同条件试战 30 场</button><p data-result></p><button class="ib pri" data-use>确认调整</button><button class="ib" data-x>返回筛选</button></div>');
    dlg.m.querySelector('[data-star]').onclick=e=>{if(id)e.target.textContent=favorite(id)?'已收藏':'收藏'};
    dlg.m.querySelector('[data-sim]').onclick=()=>{const run=ids=>{let wins=0,rounds=0;for(let i=0;i<30;i++){const b=labBattle(1000+i,ids);wins+=Number(b.win);rounds+=b.rounds}return wins+'胜 / 平均'+(rounds/30).toFixed(1)+'轮'};dlg.m.querySelector('[data-result]').textContent='演武场当前对手 · 原阵 '+run(current)+'，新阵 '+run(next)};
    dlg.m.querySelector('[data-use]').onclick=()=>{G.formation=F;changed();dlg.done();done()}};
}
function showCreature(id){
  const c=BYID[id],o=G.coll[id];if(!o)return;const n=evoOf(id),sk=skillAt(id,n),ps=evoPassives(id,n),nx=evoNext(id),tm=team(),inT=tm.includes(id),syn=synergy(tm);
  const b=baseStats(id,o.lv,0,0,0),st=starMul(o.dup),aw=1+AWK_PCT*(o.awk||0),m=mods('main',c.element,inT?{syn}:{}),u=unitFromCreature(id,0,'main',inT?{syn}:{});
  const row=(k,v)=>`<tr><td>${k}</td><td>${v}</td></tr>`;
  const {m:mm,done}=modal(`<div class="gm-reveal" style="--glow:${RAR_COLOR[c.rarity]}"><img class="big" src="${ROOT+imgOf(id)}" alt=""><div class="nm">${A.esc(c.name)} ${elTag(c.element)}</div>
   <div class="rr" style="color:${RAR_COLOR[c.rarity]}">${RAR_NAME[c.rarity]} ${stars(o.dup)} ${awkTag(o)}</div>
   <div class="gm-chain">${[0,1,2].map(k=>`<span class="${k===n?'on':k>n?'nx':''}"><img src="${ROOT+(k?`creatures/evo/${id}_${k+1}.svg`:c.img)}" alt=""><small>${EVO_NAME[k]} 阶${k===n?' · 当前':''}</small></span>`).join('<b>›</b>')}</div>
   <div class="ds">${A.esc(c.desc||'')}</div>
   <div class="gm-stat"><div>攻击<b>${fmt(u.atk)}</b></div><div>生命<b>${fmt(u.maxHp)}</b></div><div>速度<b>${u.spd.toFixed(1)}</b></div><div>暴击<b>${pct(u.crit)}</b></div><div>吸血<b>${pct(u.ls)}</b></div><div>开场护盾<b>${pct(u.shield0)}</b></div></div>
   <table class="gm-tbl">${row(`等级 ${o.lv} 基础`,`攻 ${b.atk.toFixed(1)} · 血 ${b.hp.toFixed(0)}`)}${row(`星级 ★${starOf(o.dup)}（重复 ${o.dup}/${MAXDUP()}）`,'×'+st.toFixed(2))}${row(`觉醒 ✦${o.awk||0}`,'×'+aw.toFixed(2))}${row(`进化 ${EVO_NAME[n]} 阶`,'×'+(1+EVO_STAT*n).toFixed(2))}${row('天赋',`攻 +${pct(talentVal('teamAtkPct'))} · 血 +${pct(talentVal('teamHpPct'))}`)}${row(inT?'羁绊（在队伍里）':'羁绊（不在队伍里）',`+${pct(m.syn)}`)}${row('克制',`打${EL_NAME[beats(c.element)]} ×${EC.elements.advantageMultiplier} · 被${EL_NAME[counterOf(c.element)]}克`)}</table>
   <div class="ds" style="margin-top:8px"><b>${sk?A.esc(sk.name):''}</b> ${sk?wordTag(sk.effect.type):''} ${sk?A.esc(sk.desc):''}${n?`（进化后 ×${EVO_SK[n]}）`:''}</div>
   ${ps.map(x=>`<div class="ds" style="margin-top:4px">被动 <b>「${A.esc(x.n)}」</b>：${A.esc(x.d)}</div>`).join('')}
   ${insHtml(id)?'<div class="ds" style="margin-top:8px">铭刻词（掌握一个就觉醒一次；点一下听读音）</div>'+insHtml(id,true):''}
   ${nx?`<div class="ds gm-evbox" style="margin-top:10px;text-align:left">进化到 <b>${EVO_NAME[nx.n]} 阶</b>（技能保持不变）：<br>· ${nx.sk?`${A.esc(nx.sk.name)} 数值 ×${EVO_SK[nx.n]}：${A.esc(nx.sk.desc)}`:'攻击和生命提升'}<br>· 新增被动「${A.esc(nx.passive.n)}」：${A.esc(nx.passive.d)}<br>· 攻击和生命 +${EVO_STAT*100}%<br>需要 Lv ${nx.cost.level}（现在 ${o.lv}）、领悟 ${nx.cost.insight}（现有 ${G.insight}）</div><button class="ib${canEvolve(id)?' pri':''}" style="margin-top:8px;height:44px" data-evo ${canEvolve(id)?'':'disabled'}>进化</button>`:`<div class="ds" style="margin-top:10px">已进化到最高 ${EVO_NAME[EVO_MAX]} 阶</div>`}
   <div><button class="ib" data-x style="margin-top:10px">关闭</button></div></div>`);
  const eb=mm.querySelector('[data-evo]');if(eb)eb.onclick=()=>{const r=evolve(id);done();if(r)evoReveal(id,r)};
}
function favorite(id){const fav=A.LS.get('pte-favorites',{});if(fav[id])delete fav[id];else fav[id]=1;A.LS.set('pte-favorites',fav);return !!fav[id]}
let revQ=[],revOn=false;
// 3.11.4: only a creature that is new opens a card. A repeat, a new star or a full one shows a small badge at the top that
// takes no touches and leaves by itself.
let fxQ=[],fxOn=false;
function showReveal(r){if(!r.isNew&&!r.starter){fxQ.push(r);if(!fxOn)nextFx();return}revQ.push(r);if(!revOn)nextReveal()}
function nextFx(){const r=fxQ.shift();if(!r){fxOn=false;return}fxOn=true;const c=BYID[r.id],d=document.createElement('div');playSfx(c.rarity>=3?'capture_rare':'capture_common');
  d.className='gm-fx'+(r.up?' up':'');d.setAttribute('role','status');d.style.setProperty('--glow',RAR_COLOR[c.rarity]);
  d.innerHTML=`<img src="${ROOT+imgOf(r.id)}" alt=""><span><b>${A.esc(c.name)}</b><small>${r.maxed?'已满星，换成灵石':r.up?'升星 '+'★'.repeat(r.star):'重复 +1'}</small></span>${r.up?'<i></i><i></i><i></i><i></i><i></i>':''}`;
  document.body.appendChild(d);setTimeout(()=>{d.remove();nextFx()},r.up?1900:1300)}
function nextReveal(){const r=revQ.shift();if(!r){revOn=false;return}revOn=true;const c=BYID[r.id];
  if(!r.starter)playSfx(c.rarity>=3?'capture_rare':'capture_common');
  const reveal=modal(`<div class="gm-reveal" style="--glow:${RAR_COLOR[c.rarity]}"><div class="rr" style="color:var(--sub)">${r.starter?'初始词灵':'捕灵球揭晓'}</div><img class="big" src="${ROOT+imgOf(r.id)}" alt="">
   <div class="nm">${A.esc(c.name)} ${elTag(c.element)}</div>${insHtml(r.id,true)}<div class="ds"><b>${A.esc(skillAt(r.id,evoOf(r.id)).name)}</b> · ${A.esc(skillAt(r.id,evoOf(r.id)).desc)} · 自动作战</div><div class="rr" style="color:${RAR_COLOR[c.rarity]}">${RAR_NAME[c.rarity]} · ${r.isNew?'新词灵！':r.maxed?'已满星，换成灵石':r.up?'升星！'+'★'.repeat(r.star):'重复 +1'}</div>
   <div class="ds">${A.esc(c.desc||'')}</div><button class="ib pri" data-x style="margin-top:12px;height:44px;min-width:120px">收下</button><button class="ib" data-fav>收藏切换</button></div>`,nextReveal);reveal.m.querySelector('[data-fav]').onclick=e=>{e.target.textContent=favorite(r.id)?'已收藏':'收藏'};
}
function storyModal(s,onClose){
  const c=s.c,R=regionOfChapter(c),cyc=cycleOf(c);
  const txt=s.k==='clear'?R.clear:(c%10===0?R.boss:R.intro);
  modal(`<div class="gm-reveal gm-story" style="background-image:${W_().sceneURL(R.el,c)};min-height:300px;display:flex;flex-direction:column;justify-content:flex-end"><div class="rr" style="color:#ffd76a">${s.k==='clear'?`第 ${c} 章 通关`:`第 ${c} 章${cyc>1?' · '+W_().CYCLE_NAME(cyc):''}`}</div><div class="nm">${gi(R.icon)} ${R.name}</div>
   <div class="ds">${A.esc(s.k==='clear'?txt:R.blurb+'\n\n'+txt)}</div>${s.k==='clear'?'<div class="ds" style="color:#ffd76a">奖励：钥匙 +2 · 领悟 +1 · 魂晶 +'+3*c+'</div>':''}<button class="ib pri" data-x style="margin-top:12px;height:44px">继续</button></div>`,onClose);
}
function showPendingModals(){
  if(!isOpen()||!G.story.length)return;const s=G.story.shift();changed();storyModal(s,()=>CilingStore.after(showPendingModals));
}

/* ---------- dynamic pieces inside the expedition page (event question) ---------- */
function mountDyn(){
  const E=G.exp,P=E&&E.pending,box=$('gmEvQ');
  // once answered, the question shrinks to one line so the choices sit right under it
  if(box&&P&&P.k==='event'&&P.q&&P.qs.done&&window.VOCAB){box.innerHTML=`<div class="gm-evdone">${P.qs.ok?'✓':'✗'} ${VOCAB.chip(P.q.w,'event')}</div>`;return}
  if(box&&P&&P.k==='event'&&P.q&&window.LEARN)LEARN.render(box,P.q,P.qs,{label:'奇遇',onChange:()=>save(),onFirst:ok=>{eventAnswer(ok);changed()}});
}
/* ---------- auto pronunciation queue: rewards and stele words are read once, in order; never counts as study ---------- */
let AQ=[],aqOn=false;
function queueWords(ws){if(!window.LEARN||!LEARN.cfg().readOnPick)return;for(const w of ws)if((A.canSay?A.canSay(w):A.D.W[w])&&!AQ.includes(w))AQ.push(w);if(!aqOn)aqNext()}
function aqNext(){const w=AQ.shift();if(!w||(A.P&&A.P.on)||document.visibilityState!=='visible'){aqOn=false;AQ=[];return}aqOn=true;A.sayOnce('snd',w).then(()=>setTimeout(aqNext,400))}

/* ---------- combat screen: shared field (sprites, hp bars, floating numbers, playback) ---------- */
function makeField(ar,U,el){
  const uh=(u,i)=>`<div class="ga-u${u.side?' e':''}${u.boss?' boss':''}${u.hp0<=0?' dead':''}" id="ga${i}">${u.boss?'<span class="tag">首领</span>':u.elite?'<span class="tag" style="background:#8a3fb8">精英</span>':''}<div class="sp"><img src="${ROOT+u.img}" alt=""></div><div class="nm">${A.esc(u.name)}</div><div class="hb"><i style="width:${Math.max(0,u.hp0/u.maxHp*100)}%"></i><s style="width:0"></s></div></div>`;
  const side=s=>U.map((u,i)=>[u,i]).filter(([u])=>u.side===s).map(([u,i])=>uh(u,i)).join('');
  ar.querySelector('.ga-field').innerHTML=`<div class="ga-side">${side(1)}</div><div class="ga-mid" id="gaMid"></div><div class="ga-side">${side(0)}</div>`;
  const hp=U.map(u=>u.hp0),sh=U.map(()=>0),insIx={};let speed=+(A.LS.get('pte-battle-speed',1))||1,timer=null,stopFn=null,lastHit=0,combo=0,lastSide=-1;
  const el_=k=>ar.querySelector('#ga'+k);
  const bar=k=>{const e=el_(k);if(!e)return;e.querySelector('.hb i').style.width=Math.max(0,hp[k]/U[k].maxHp*100)+'%';e.querySelector('.hb s').style.width=Math.min(100,sh[k]/U[k].maxHp*100)+'%'};
  const float=(k,txt,cls)=>{const e=el_(k);if(!e)return;const f=document.createElement('div');f.className='ga-fl '+(cls||'');f.textContent=txt;e.appendChild(f);setTimeout(()=>f.remove(),cls==='wd'?1600:1000)};
  // 2.6: a small word tag rises over our attacker on most hits (words of this run, see 2.9.1 below).
  // Real-time pacing, independent of battle speed: at most one new tag every 0.42 s (one per unit at a time), each stays 1.9 s.
  // 2.6.6: the words change from battle to battle: this run's missed words (twice as likely), words from the last
  // rounds of questions, recent 闯关 mistakes and the team's inscriptions; the last few shown are not repeated
  // 2.9.1: only words met in this run (missed ones twice as likely), so the tags change with what was studied, not with
  // the team; the creatures' inscribed words are no longer used. Few run words (start of a run, main-line battles):
  // today's studied words, then recent 闯关 mistakes
  const E0=G.exp,L0=E0&&E0.learn||{},miss=[...new Set((L0.retry||[]).map(r=>r.w))],runW=[...new Set([...(L0.words||[]),...(E0&&E0.words||[])])];
  let pool=[...miss,...miss,...runW];
  if(new Set(pool).size<6){const pd=(CilingStore.ls.get('pte-plan',{})||{}).day||{};pool=pool.concat(Object.keys(pd.w||{}).slice(-40))}
  if(new Set(pool).size<6&&window.QUIZ&&QUIZ.wrongWords)pool=pool.concat(QUIZ.wrongWords(12));
  const WPOOL=pool.filter(w=>A.D.W[w]||(window.VOCAB&&VOCAB.entry(w)));const recentW=[];let lastTag=0;
  const tagWord=k=>{const u=U[k];if(!u||u.side!==0||!WPOOL.length)return;const n=Date.now();if(n-lastTag<420)return;
    let w,g=0;do w=WPOOL[Math.floor(Math.random()*WPOOL.length)];while(recentW.includes(w)&&g++<12);recentW.push(w);if(recentW.length>4)recentW.shift();
    lastTag=n;showTag(k,w)};
  const showTag=(k,w)=>{const e=A.D.W[w]||(window.VOCAB&&VOCAB.entry(w));if(!e)return;
    const host=el_(k);if(!host)return;const old=host.querySelector('.ga-wt');if(old)old.remove();
    const t=document.createElement('div');t.className='ga-wt';t.innerHTML=`<b>${A.esc(e[0])}</b><i>${A.esc(window.LEARN?LEARN.short(w):'')}</i>`;host.appendChild(t);requestAnimationFrame(()=>{const r=t.getBoundingClientRect(),dx=r.left<4?4-r.left:r.right>innerWidth-4?innerWidth-4-r.right:0;if(dx)t.style.marginLeft=dx+'px'});setTimeout(()=>t.remove(),1900);
    if(window.VOCAB)VOCAB.present(w,'battle')};
  const mid=t=>{const x=ar.querySelector('#gaMid');if(!x)return;x.innerHTML=t;x.classList.remove('pop');void x.offsetWidth;x.classList.add('pop')};
  const say=h=>{const x=ar.querySelector('#gaLog');if(x)x.innerHTML=h};
  const nm=k=>A.esc(U[k].name);
  const hitSfx=c=>{const n=Date.now();if(n-lastHit<70)return;lastHit=n;synth(c?'crit':'hit')};
  const skillWord=k=>{const u=U[k];if(u.side===0&&G.coll[u.id]&&(G.coll[u.id].ins||[]).length&&window.VOCAB){const L=G.coll[u.id].ins;insIx[k]=((insIx[k]||0)+1)%L.length;return VOCAB.chip(L[insIx[k]],'battle')}return ''};
  function apply(e,anim){
    let wait=380;
    if(e.round){if(anim)mid(`第 ${e.round} 轮`);wait=260}
    else if(e.wave!==undefined){if(anim){mid(e.ok?`${gi('magic-swirl')} 第 ${e.wave+1} 波 · 答对加成：攻击 +${WAVE_ATK*100}%`:`第 ${e.wave+1} 波`);if(e.ok){synth('spell');burst(ar.querySelector('.ga-side:last-child'),['#b58cff','#ffd76a'],14)}}wait=e.ok?700:300}
    else if(e.start){wait=200}
    else if(e.a!==undefined&&e.d!==undefined){hp[e.d]=e.hp;sh[e.d]=e.sh;bar(e.d);
      if(anim){const a=el_(e.a),d=el_(e.d);if(!e.x&&a){a.classList.add(U[e.a].side?'lunge-dn':'lunge-up');setTimeout(()=>a.classList.remove('lunge-dn','lunge-up'),170)}
        setTimeout(()=>{if(d){d.classList.remove('hit');void d.offsetWidth;d.classList.add('hit')}},e.x?0:120);
        if(e.c)float(e.d,'暴击','c');hitSfx(e.c);
        if(e.c){ar.classList.remove('shake');void ar.offsetWidth;ar.classList.add('shake')}
        if(!e.x){const sd=U[e.a].side;combo=sd===lastSide?combo+1:1;lastSide=sd;if(sd===0&&combo>=3)mid(`<span style="color:#ffd76a">连击 ×${combo}</span>`);tagWord(e.a)}
        if(e.th)float(e.d,'反伤','t');
        say(`${nm(e.a)} ${e.x?'追加伤害':'攻击'} ${nm(e.d)}，造成 ${fmt(e.v)}${e.c?'（暴击）':''}${e.m>1?' · 克制！':e.m<1?' · 被克制':''}`)}}
    else if(e.dot){hp[e.d]=e.hp;sh[e.d]=e.sh;bar(e.d);wait=200}
    else if(e.db!==undefined){if(anim)float(e.db,{atk:'虚弱',spd:'减速',vuln:'易伤'}[e.k]||'削弱','t');wait=anim?160:0}
    else if(e.sk!==undefined&&e.name){if(anim){const u=el_(e.sk);if(u){u.classList.remove('glow');void u.offsetWidth;u.classList.add('glow')}const wd=skillWord(e.sk)||wordTag(e.type);const m=/data-vw="([^"]+)"/.exec(wd||'');float(e.sk,e.name,'t');if(m)showTag(e.sk,m[1]);synth('skill');say(`${nm(e.sk)} 发动「${A.esc(e.name)}」${wd?' · '+wd:''}`)}wait=520}
    else if(e.hl!==undefined){const up=e.hp-hp[e.hl],su=e.sh-sh[e.hl];hp[e.hl]=e.hp;sh[e.hl]=e.sh;bar(e.hl);if(anim){if(up>=1)synth('heal')}wait=up>=1||su>=1?240:0}
    else if(e.st!==undefined){if(anim){float(e.st,'眩晕','t');say(`${nm(e.st)} 被 ${nm(e.by)} 电晕了`)}wait=300}
    else if(e.s!==undefined){if(anim)float(e.s,'眩晕中…','t');wait=300}
    else if(e.r!==undefined){hp[e.r]=e.hp;sh[e.r]=0;const u=el_(e.r);if(u)u.classList.remove('dead');bar(e.r);if(anim){float(e.r,'复起！','h');say(`${nm(e.r)} 重新站了起来`)}wait=520}
    else if(e.f!==undefined){hp[e.f]=0;sh[e.f]=0;bar(e.f);const u=el_(e.f);if(u){if(anim){burst(u,U[e.f].side?['#ff8a5b','#ffd76a','#fff']:['#9aa3ad','#fff'],U[e.f].boss?30:12);synth('ko');say(`${nm(e.f)} 倒下了`)}u.classList.add('dead')}wait=U[e.f].boss?900:420}
    else wait=0;
    return wait;
  }
  return{
    jump(ev,to){for(let i=0;i<to&&i<ev.length;i++)apply(ev[i],false)},
    play(ev,from,done){let i=from;const step=()=>{if(i>=ev.length||ev[i].end!==undefined){stopFn=null;done&&done();return}const w=apply(ev[i++],true);timer=setTimeout(step,w/speed)};
      stopFn=()=>{clearTimeout(timer);while(i<ev.length&&ev[i].end===undefined)apply(ev[i++],false);stopFn=null;done&&done()};step()},
    skip(){if(stopFn)stopFn()},
    get busy(){return !!stopFn},
    speed(x){speed=x;A.LS.set('pte-battle-speed',x)},get spd(){return speed},mid,say,float,bar,hp,sh
  };
}
// narrow screens show only the current speed; tapping it moves to the next one (1× → 2× → 4× → 1×)
function spCycle(ar,b){const all=[...ar.querySelectorAll('[data-sp]')];if(!b.classList.contains('on')||all.every(x=>x===b||getComputedStyle(x).display!=='none'))return b;return all[(all.indexOf(b)+1)%all.length]}
function combatShell(title,el){
  document.querySelectorAll('.gm-combat').forEach(x=>x.remove()); // never two battle screens on top of each other
  const ar=document.createElement('div');ar.className='gm-arena gm-combat';ar.style.backgroundImage=W_().sceneURL(el||'fire',(title||'').length);
  ar.innerHTML=`<div class="ga-top"><span>${gi('sword-clash')}</span><span class="ga-ttl">${A.esc(title||'战斗')}</span>${[1,2,4].map(x=>`<button data-sp="${x}" class="${(+(A.LS.get('pte-battle-speed',1))||1)===x?'on':''}">${x}×</button>`).join('')}<button data-skipw>⏭<span class="skt"> 跳过</span></button><button data-x2>✕</button></div>
   <div class="ga-field"></div><div class="ga-log" id="gaLog">&nbsp;</div><div class="ga-learn" id="gaLearn"></div>`;
  document.body.appendChild(ar);return ar;
}
function openCombat(){const E=G.exp;if(!E)return;if(E.bossf)openBoss();else if(E.fight)openFight()}
/* blank space under the battle: words of this run (tap English to hear, Chinese to open), a recall card, and an optional
   post-battle drill on missed words (a real question: counts toward the goal, evidence written once) */
function runWordLists(){const E=G.exp||{},L=E.learn||{words:[],retry:[]};const missed=[...new Set((L.retry||[]).map(r=>r.w))];const recent=(L.words||[]).slice(-8).reverse();return{missed,recent}}
function reviewPanel(after){
  const {missed,recent}=runWordLists();if(!window.VOCAB||(!missed.length&&!recent.length))return '';
  const card=missed[0]||recent[0];
  return `<div class="ga-rev">${missed.length?`<h4>❤️ 这次答错的词 · ${missed.length}</h4><div class="gm-ins">${missed.map(w=>VOCAB.chip(w,'review')).join('')}</div>`:''}
    ${recent.length?`<h4>📚 这次学过的词</h4><div class="gm-ins">${recent.map(w=>VOCAB.chip(w,'review')).join('')}</div>`:''}
    ${after&&missed.length?`<div id="gaDrill"><button class="ib pri gm-btn" data-drill style="width:100%">🔁 复习错题：再练一遍（答对回血 + 灵石）</button></div>`:card?`<div class="ga-card" data-card="${A.esc(card)}"><div class="lq-z">趁战斗时回想一下</div><div class="en">${A.esc((A.D.W[card]||VOCAB.entry(card)||[card])[0])}</div><div class="zh">？</div><button class="ib" data-reveal>想好了，看意思</button></div>`:''}</div>`;
}
function bindReview(box){
  const c=box.querySelector('[data-card]');if(c){c.querySelector('[data-reveal]').onclick=()=>{const w=c.dataset.card;c.querySelector('.zh').textContent=window.LEARN?LEARN.short(w):'';if(window.LEARN)LEARN.readWord(w);if(window.VOCAB)VOCAB.lookup(w,'recall');c.querySelector('[data-reveal]').remove()}}
  const d=box.querySelector('[data-drill]');if(d)d.onclick=()=>{const E=G.exp;if(!E||!window.LEARN)return;
    // the open drill question is saved with the run: leaving and reopening shows the same question with its first miss
    let D=E.drill&&E.drill.row===E.row&&!E.drill.st.done?E.drill:null;
    if(!D){const {missed}=runWordLists();const w=missed[0];if(!w)return;const q=LEARN.makeFor(w,{avoid:['mean']});if(!q)return;if(isPreview(E,w))q.preview=1;D=E.drill={row:E.row,w,q,st:{}};save()}
    const {w,q,st}=D,host=box.querySelector('#gaDrill');
    LEARN.render(host,q,st,{label:'战后巩固',untilRight:true,onChange:()=>save(),onFirst:ok=>{if(!E)return;let msg='';
      // dropping the word from the retry list and the review reward are written with the answer itself
      learnAnswer(E,q,st,!st.firstWrong,'drill',()=>{const L=learnState(E);L.retry=L.retry.filter(r=>r.w!==w);
        E.drillPaid=E.drillPaid||{};if(!E.drillPaid[E.row]){E.drillPaid[E.row]=1;const first=!st.firstWrong,g=addGold(evVal(E,'g',first?0.5:0.25));E.gold+=g;expHeal(E,first?0.15:0.08,0);msg=`复习奖励：全队回复 ${first?15:8}%，灵石 +${g}`}});st.done=true;
      changed();if(msg){A.toast(msg,2600);synth('heal')}const more=runWordLists().missed.length;const row=document.createElement('div');row.className='gm-row';row.style.marginTop='8px';
      row.innerHTML=`${more?`<button class="ib gm-btn" data-more>再练下一个（还有 ${more} 个）</button>`:''}<button class="ib pri gm-btn" data-end>继续 ›</button>`;host.appendChild(row);
      const mb=row.querySelector('[data-more]');if(mb)mb.onclick=()=>{host.innerHTML='<button class="ib pri gm-btn" data-drill style="width:100%">🔁</button>';bindReview(box);box.querySelector('[data-drill]').click()};
      setTimeout(()=>row.scrollIntoView({block:'nearest',behavior:'smooth'}),80)}})};
}
function openFight(){
  const E=G.exp,F=E&&E.fight;if(!F)return;
  const R=W_().regionOf(E.el),ar=combatShell(`${R.name} ${F.row}/12 · ${NODE[F.t].n}`,E.el);
  const U=F.us.map((o,i)=>Object.assign({},o,{side:0,hp0:o.hp})).concat(F.en.map(o=>Object.assign({},o,{side:1,hp0:o.maxHp})));
  // our side was listed first in battle(), enemies after: same index order as the engine
  const fld=makeField(ar,U,E.el);
  const learn=ar.querySelector('#gaLearn');
  // restore what was already played
  if(F.played>0){const b=fightSim(F,F.played-1);fld.jump(b.ev,b.ev.length);fld.mid(`已打完 ${F.played} 波`)}
  const close=()=>{ar.remove();render()};
  ar.addEventListener('click',e=>{let sp=e.target.closest('[data-sp]');if(sp){sp=spCycle(ar,sp);fld.speed(+sp.dataset.sp);ar.querySelectorAll('[data-sp]').forEach(x=>x.classList.toggle('on',x===sp));return}
    if(e.target.closest('[data-skipw]')){fld.skip();return}if(e.target.closest('[data-x2]')&&!fld.busy){close();return}});
  function showWave(){
    const F2=G.exp&&G.exp.fight;if(!F2){return}
    const k=F2.played,W=F2.waves[k];if(!W){return}
    const Ln=learnState(G.exp);
    if(!W.q){learn.innerHTML=`<div class="lq"><div class="lq-z">没有可出的题（词书为空），本波直接开打。</div><div class="lq-row"><button class="pri" data-go2>${gi('crossed-swords')} 开打</button></div></div>`;W.st.done=true;learn.querySelector('[data-go2]').onclick=()=>playWave(k);return}
    LEARN.render(learn,W.q,W.st,{onChange:()=>save(),label:`第 ${k+1} 波 · 必答`,right:`学习 ${Ln.n}/${Ln.goal}`,continueText:'自动战斗 ›',
      onFirst:ok=>{fightAnswer(k,ok);changed();if(ok){synth('spell');burst(learn,['#b58cff','#ffd76a','#7de0ff'],18)}setTimeout(()=>{const n=learn.querySelector('[data-next]');if(n)n.scrollIntoView({block:'end',behavior:'smooth'})},60)},
      onDone:()=>afterMain(k)});
  }
  function afterMain(k){const E=G.exp,F2=E&&E.fight;if(!F2)return;const W=F2.waves[k];if(!W)return;const x=nextExtra(E,W,'wave');if(!x){playWave(k);return}
    const Ln=learnState(E),i=W.ex.indexOf(x)+1;
    LEARN.render(learn,x.q,x.st,{onChange:()=>save(),label:`第 ${k+1} 波 · 连答 ${i}`,right:`学习 ${Ln.n}/${Ln.goal}`,continueText:'继续 ›',
      onFirst:ok=>{x.st.done=true;learnAnswer(E,x.q,x.st,ok,'battle');changed();if(ok)synth('spell')},onDone:()=>afterMain(k)})}
  function playWave(k){
    const r=fightRun(k);if(!r)return;changed();
    learn.innerHTML=`<div class="ga-wait" style="padding:12px 6px 4px">⚔ 第 ${k+1} 波自动战斗中…<br><small>可以调速或跳过动画；下一道题不能跳过</small></div>`+reviewPanel();
    bindReview(learn);
    fld.play(r.b.ev,r.from,()=>{
      if(!r.over){showWave();return}
      const won=r.win;learn.innerHTML=`<div class="lq" style="text-align:center"><div style="font:900 28px 'Noto Sans SC',sans-serif;color:${won?'#2f9e47':'#e0574a'}">${won?'胜利':'失败'}</div>
        <div class="lq-z">${won?`灵石 +${r.gold} · 接下来选一个祝福`:'这次远征到此为止，按走到的步数结算'}</div><div class="lq-row"><button class="pri" data-end>继续</button></div></div>`+reviewPanel(true);
      bindReview(learn);
      if(won){synth('win');burst(learn,['#ffd76a','#7de0a0','#7db8ff'],30)}else playSfx('rift_failed');
      // delegated: the drill adds its own 继续 under the answer once it is done
      learn.addEventListener('click',e=>{if(!e.target.closest('[data-end]'))return;ar.remove();if(G.exp&&G.exp.pending&&G.exp.pending.k==='relic'){render();$('gmScroll').scrollTop=0}else{render()}});
    });
  }
  showWave();
}
function openBoss(){
  const E=G.exp,B=E&&E.bossf;if(!B)return;
  const R=W_().regionOf(E.el),ar=combatShell(`${R.name} · 首领战`,E.el);ar.classList.add('boss');
  const draw=(anim)=>{
    const B=G.exp&&G.exp.bossf;if(!B)return;
    const it=bossIntent(B),b=B.boss;
    const chip=w=>window.VOCAB&&VOCAB.has(w)?VOCAB.chip(w,'boss'):w;
    const text=it.text.replace('accumulate',chip('accumulate')).replace('immune',chip('immune'));
    ar.querySelector('.ga-field').innerHTML=`<div class="gb-boss"><div class="gb-name">${A.esc(b.name)} ${elTag(b.el)}${it.enr?' <span class="gb-enr">狂暴</span>':''}</div><img src="${ROOT+b.img}" alt="" class="gb-img${anim==='hit'?' hit':''}"><div class="gb-hp"><i style="width:${b.hp/b.maxHp*100}%"></i><span>${fmt(b.hp)} / ${fmt(b.maxHp)}</span></div>
       <div class="gb-int">⚠ ${text}<small>${A.esc(it.zh)}</small></div></div>
      <div class="gb-team">${B.us.map(u=>`<div class="${u.hp<=0?'dead':''}" data-uid="${u.id}"><img src="${ROOT+u.img}"><div class="hb"><i style="width:${Math.max(0,u.hp/u.maxHp*100)}%"></i><s style="width:${Math.min(100,(u.sh||0)/u.maxHp*100)}%"></s></div></div>`).join('')}</div>
      <div class="gb-mp">灵力 ${'<i class="on"></i>'.repeat(B.mp)}${'<i></i>'.repeat(MP_MAX-B.mp)} <span>第 ${B.turn} 回合</span></div>`;
    const learn=ar.querySelector('#gaLearn'),Ln=learnState(G.exp);
    if(B.phase==='q'&&B.q){LEARN.render(learn,B.q,B.qs,{onChange:()=>save(),label:`第 ${B.turn} 回合 · 必答`,right:`学习 ${Ln.n}/${Ln.goal}`,continueText:'选择行动 ›',
        onFirst:ok=>{bossAnswer(ok);changed();ar.querySelector('.gb-mp').innerHTML=`灵力 ${'<i class="on"></i>'.repeat(G.exp.bossf.mp)}${'<i></i>'.repeat(MP_MAX-G.exp.bossf.mp)} <span>+${G.exp.bossf.gain}${ok?'（答对 +1）':''}</span>`;if(ok)synth('spell');setTimeout(()=>{const n=learn.querySelector('[data-next]');if(n)n.scrollIntoView({block:'end',behavior:'smooth'})},60)},
        onDone:()=>draw()});return}
    if(B.phase==='act'){const x=nextExtra(G.exp,B,'boss');if(x){const i=B.ex.indexOf(x)+1;
      LEARN.render(learn,x.q,x.st,{onChange:()=>save(),label:`第 ${B.turn} 回合 · 连答 ${i}`,right:`学习 ${Ln.n}/${Ln.goal} · 答对 +1 灵力`,continueText:'继续 ›',
        onFirst:ok=>{x.st.done=true;learnAnswer(G.exp,x.q,x.st,ok,'boss');if(ok)B.mp=Math.min(MP_MAX,B.mp+1);changed();if(ok)synth('spell')},onDone:()=>draw()});return}}
    // no question yet (word list was still loading): try again now; only a book with no usable word skips the question
    if(B.phase==='q'&&!B.q){const q2=newQ(G.exp);if(q2){B.q=q2;B.qs={};save();return draw()}B.phase='act';B.mp=Math.min(MP_MAX,B.mp+1);B.gain=1;save()}
    const alive=B.us.filter(u=>u.hp>0),team=teamHit(B,1,()=>1).d,expect=BT.mult;
    const incoming=it.k==='strike'?b.atk*(it.enr?BT.enr:1)*BT.strike:it.k==='heavy'?b.atk*(it.enr?BT.enr:1)*BT.heavy*alive.length:0;
    learn.innerHTML=`<div class="gb-acts">${Object.entries(BOSS_ACTS).map(([k,a])=>`<button data-act="${k}" ${B.mp<a.cost?'disabled':''}>${gi(a.ic)}<b>${a.n} <small>${a.en}</small></b>${BOSS_WORD[k]&&window.VOCAB&&VOCAB.has(BOSS_WORD[k])?`<span class="gb-w">${VOCAB.chip(BOSS_WORD[k],'boss')}</span>`:''}<span class="c">${a.cost?a.cost+' 灵力':'免费'}</span><small>${a.d}${k==='attack'||k==='burst'||k==='interrupt'?` · 约 ${fmt(team*expect[k])}`:''}${k==='interrupt'&&it.k==='charge'?(it.immune?' · 现在免疫打断':' · 能打断这次蓄力'):''}</small></button>`).join('')}</div>
      <div class="lq-z" style="margin-top:6px">${it.k==='charge'?'这回合首领在蓄力，没有伤害；不打断的话下回合打全队。':`预计受到约 ${fmt(incoming)} 伤害${it.k==='heavy'?'（全队）':'（前排）'}。`}</div>`;
    learn.querySelectorAll('[data-act]').forEach(btn=>btn.onclick=()=>{
      const r=bossAct(btn.dataset.act);if(r.err){A.toast(r.err,1600);return}changed();
      // feedback
      synth(r.crits?'crit':'hit');ar.classList.remove('shake');void ar.offsetWidth;ar.classList.add('shake');
      const msg=[`${BOSS_ACTS[r.act].n}：造成 ${fmt(r.dealt)}${r.crits?`（${r.crits} 次暴击）`:''}`];
      if(r.healed)msg.push(`回复 ${fmt(r.healed)}`);if(r.interrupted)msg.push('打断了蓄力！');if(r.reflect)msg.push(`反弹 ${fmt(r.reflect)}`);
      const tk=r.taken.reduce((a,x)=>a+x.v,0),ab=r.taken.reduce((a,x)=>a+x.abs,0);if(r.intent!=='charge'||tk)msg.push(`受到 ${fmt(tk)}${ab?`（护盾吸收 ${fmt(ab)}）`:''}`);
      if(r.revived)msg.push('祝福让一只词灵复起');
      ar.querySelector('#gaLog').innerHTML=msg.join(' · ');
      if(r.over){const won=r.win;ar.querySelector('#gaLearn').innerHTML=`<div class="lq" style="text-align:center"><div style="font:900 30px 'Noto Sans SC',sans-serif;color:${won?'#2f9e47':'#e0574a'}">${won?'首领倒下了！':'队伍倒下了'}</div><div class="lq-z">${won?'远征通关！':'这次远征到此为止'}</div><div class="lq-row"><button class="pri" data-end>看结算</button></div></div>`;
        if(won){synth('win');burst(ar.querySelector('.ga-field'),['#ffd76a','#7de0a0','#7db8ff','#ff8a8a'],50)}else playSfx('rift_failed');
        ar.querySelector('[data-end]').onclick=()=>{ar.remove();render();$('gmScroll').scrollTop=0;const L=G.lastRun;if(L&&L.creature)showReveal(L.creature)};return}
      draw('hit');
    });
  };
  ar.addEventListener('click',e=>{if(e.target.closest('[data-x2]')){ar.remove();render()}});
  ar.querySelectorAll('[data-sp],[data-skipw]').forEach(x=>x.style.display='none');
  draw();
}

/* tiny synth for hits, crits, skills, knockouts (no extra audio files) */
let AC=null;
function synth(kind){
  if(G&&!G.sound)return;try{AC=AC||new (window.AudioContext||window.webkitAudioContext)();if(AC.state==='suspended')AC.resume();
  const t=AC.currentTime,o=AC.createOscillator(),g=AC.createGain();o.connect(g);g.connect(AC.destination);
  const P={hit:['triangle',180,70,0.12,0.22],crit:['square',520,140,0.16,0.18],skill:['sine',660,990,0.25,0.16],ko:['sawtooth',300,60,0.35,0.12],heal:['sine',520,780,0.2,0.12],spell:['sine',740,1480,0.4,0.18],win:['triangle',523,1046,0.5,0.2]}[kind];if(!P)return;
  o.type=P[0];o.frequency.setValueAtTime(P[1],t);o.frequency.exponentialRampToValueAtTime(P[2],t+P[3]);g.gain.setValueAtTime(P[4],t);g.gain.exponentialRampToValueAtTime(0.001,t+P[3]);o.start(t);o.stop(t+P[3]+0.02);
  if(kind==='hit'||kind==='crit'){const n=AC.createBufferSource(),b=AC.createBuffer(1,AC.sampleRate*0.06,AC.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*(1-i/d.length);n.buffer=b;const ng=AC.createGain();ng.gain.value=kind==='crit'?0.25:0.14;n.connect(ng);ng.connect(AC.destination);n.start(t)}
  if(kind==='win'){const o2=AC.createOscillator(),g2=AC.createGain();o2.type='triangle';o2.frequency.setValueAtTime(659,t+0.12);o2.frequency.setValueAtTime(784,t+0.24);g2.gain.setValueAtTime(0.001,t);g2.gain.setValueAtTime(0.16,t+0.12);g2.gain.exponentialRampToValueAtTime(0.001,t+0.6);o2.connect(g2);g2.connect(AC.destination);o2.start(t);o2.stop(t+0.62)}
  }catch(e){}
}
function burst(host,colors,n){
  const r=host.getBoundingClientRect();
  for(let i=0;i<n;i++){const p=document.createElement('i');p.className='gm-spark';const a=Math.random()*Math.PI*2,d=40+Math.random()*90;
    p.style.cssText=`left:${r.left+r.width/2}px;top:${r.top+r.height/2}px;background:${colors[i%colors.length]};--dx:${Math.cos(a)*d}px;--dy:${Math.sin(a)*d}px`;document.body.appendChild(p);setTimeout(()=>p.remove(),800)}
}

/* ---------- arena: animated battle viewer ---------- */
function arena(b,title,el,onEnd,spell){
  const U=b.units,ar=document.createElement('div');ar.className='gm-arena';ar.style.backgroundImage=W_().sceneURL(el||'fire',(title||'').length);
  const uh=(u,i)=>`<div class="ga-u${u.side?' e':''}${u.boss?' boss':''}${u.hp0<=0?' dead':''}" id="ga${i}">${u.boss?'<span class="tag">首领</span>':u.elite?'<span class="tag" style="background:#8a3fb8">精英</span>':''}<div class="sp"><img src="${ROOT+u.img}" alt=""></div><div class="nm">${A.esc(u.name)}</div><div class="hb"><i style="width:${u.hp0/u.maxHp*100}%"></i><s style="width:0"></s></div></div>`;
  const side=s=>U.map((u,i)=>[u,i]).filter(([u])=>u.side===s).map(([u,i])=>uh(u,i)).join('');
  ar.innerHTML=`<div class="ga-top"><span>${gi('sword-clash')}</span><span class="ga-ttl">${A.esc(title||'战斗')}</span><button data-sp="1" class="on">1×</button><button data-sp="2">2×</button><button data-sp="4">4×</button><button data-skip>跳过</button></div>
   <div class="ga-field"><div class="ga-side">${side(1)}</div><div class="ga-mid" id="gaMid">准备</div><div class="ga-side">${side(0)}</div></div><div class="ga-log" id="gaLog">&nbsp;</div>`;
  document.body.appendChild(ar);
  const hp=U.map(u=>u.hp0),sh=U.map(()=>0),dmg=U.map(()=>0),insIx={};let speed=1,i=0,ended=false,timer=null,combo=0,lastSide=-1,lastHit=0;
  const mid=t=>{const x=ar.querySelector('#gaMid');x.innerHTML=t;x.classList.remove('pop');void x.offsetWidth;x.classList.add('pop')};
  const skillWord=k=>{const u=U[k];if(u.side===0&&G.coll[u.id]&&(G.coll[u.id].ins||[]).length&&window.VOCAB){const L=G.coll[u.id].ins;insIx[k]=((insIx[k]||0)+1)%L.length;return VOCAB.chip(L[insIx[k]],'battle')}return ''};
  const hitSfx=c=>{const n=Date.now();if(n-lastHit<70)return;lastHit=n;synth(c?'crit':'hit')};
  const el_=k=>ar.querySelector('#ga'+k);
  const bar=k=>{const e=el_(k);if(!e)return;e.querySelector('.hb i').style.width=Math.max(0,hp[k]/U[k].maxHp*100)+'%';e.querySelector('.hb s').style.width=Math.min(100,sh[k]/U[k].maxHp*100)+'%'};
  const float=(k,txt,cls)=>{const e=el_(k);if(!e)return;const f=document.createElement('div');f.className='ga-fl '+(cls||'');f.textContent=txt;e.appendChild(f);setTimeout(()=>f.remove(),1000)};
  const say=s=>{ar.querySelector('#gaLog').textContent=s};
  const nm=k=>U[k].name;
  const ev=b.ev;
  function step(){
    if(ended)return;const e=ev[i++];if(!e){finish();return}let wait=380;
    if(e.round){mid(`第 ${e.round} 轮`);wait=260}
    else if(e.start){if(spell){mid(`${gi('magic-swirl')} 词咒「${A.esc(spell.w)}」生效 · 攻击 +${Math.round(spell.pct*100)}%`);say('');const lg=ar.querySelector('#gaLog');lg.innerHTML=window.VOCAB?VOCAB.chip(spell.w,'battle'):'';synth('spell');burst(ar.querySelector('.ga-side:last-child'),['#b58cff','#ffd76a'],18);wait=900}else{mid('开战！');wait=420}}
    else if(e.a!==undefined&&e.d!==undefined){
      const a=el_(e.a),d=el_(e.d);if(!e.x&&a){a.classList.add(U[e.a].side?'lunge-dn':'lunge-up');setTimeout(()=>a.classList.remove('lunge-dn','lunge-up'),170)}
      setTimeout(()=>{if(d){d.classList.remove('hit');void d.offsetWidth;d.classList.add('hit')}},e.x?0:120);
      hp[e.d]=e.hp;sh[e.d]=e.sh;dmg[e.a]+=e.v;bar(e.d);if(e.c)float(e.d,'暴击','c');hitSfx(e.c);
      if(e.c){ar.classList.remove('shake');void ar.offsetWidth;ar.classList.add('shake')}
      if(!e.x){const sd=U[e.a].side;combo=sd===lastSide?combo+1:1;lastSide=sd;if(sd===0&&combo>=3)mid(`<span style="color:#ffd76a">连击 ×${combo}</span>`)}
      say(`${nm(e.a)} ${e.x?'追加伤害':'攻击'} ${nm(e.d)}，造成 ${fmt(e.v)}${e.c?'（暴击）':''}${e.m>1?' · 克制！':e.m<1?' · 被克制':''}`);
    }
    else if(e.dot){hp[e.d]=e.hp;sh[e.d]=e.sh;if(e.src!==undefined)dmg[e.src]+=e.v;bar(e.d);say(`${nm(e.d)} 受到持续伤害 ${fmt(e.v)}`);wait=260}
    else if(e.sk!==undefined&&e.name){const u=el_(e.sk);if(u){u.classList.remove('glow');void u.offsetWidth;u.classList.add('glow')}float(e.sk,e.name,'t');synth('skill');
      const wd=skillWord(e.sk)||wordTag(e.type);ar.querySelector('#gaLog').innerHTML=`${A.esc(nm(e.sk))} 发动「${A.esc(e.name)}」${wd?' · '+wd:''}`;wait=520}
    else if(e.hl!==undefined){const up=e.hp-hp[e.hl],su=e.sh-sh[e.hl];hp[e.hl]=e.hp;sh[e.hl]=e.sh;bar(e.hl);if(up>=1)synth('heal');wait=up>=1||su>=1?240:0}
    else if(e.st!==undefined){float(e.st,'眩晕','t');say(`${nm(e.st)} 被 ${nm(e.by)} 电晕了`);wait=300}
    else if(e.s!==undefined){float(e.s,'眩晕中…','t');say(`${nm(e.s)} 眩晕中，跳过这一轮`);wait=300}
    else if(e.r!==undefined){hp[e.r]=e.hp;sh[e.r]=0;const u=el_(e.r);if(u)u.classList.remove('dead');bar(e.r);float(e.r,'复起！','h');say(`${nm(e.r)} 重新站了起来`);wait=520}
    else if(e.f!==undefined){hp[e.f]=0;sh[e.f]=0;bar(e.f);const u=el_(e.f);if(u){burst(u,U[e.f].side?['#ff8a5b','#ffd76a','#fff']:['#9aa3ad','#fff'],U[e.f].boss?30:12);u.classList.add('dead')}synth('ko');say(`${nm(e.f)} 倒下了${U[e.f].side?'！':''}`);wait=U[e.f].boss?900:420}
    else if(e.end!==undefined){finish();return}
    else wait=0;
    timer=setTimeout(step,wait/speed);
  }
  function finish(){
    if(ended)return;ended=true;clearTimeout(timer);
    // jump to final state
    U.forEach((u,k)=>{hp[k]=u.hp;bar(k);const x=el_(k);if(x)x.classList.toggle('dead',!!u.dead)});
    dmg.fill(0);for(const x of ev){if(x.v&&x.d!==undefined){if(x.a!==undefined)dmg[x.a]+=x.v;else if(x.src!==undefined)dmg[x.src]+=x.v}} // totals from the whole log, so skipping shows the same numbers
    const ours=U.map((u,k)=>[u,k]).filter(([u])=>u.side===0).sort((a,b)=>dmg[b[1]]-dmg[a[1]]),mvp=ours[0];
    const box=document.createElement('div');box.className='ga-end';
    box.innerHTML=`<div class="bx"><div class="big" style="color:${b.win?'#2f9e47':'#e0574a'}">${b.win?'胜利':'失败'}</div><div class="ds" style="color:var(--sub);font-size:13px">${b.rounds} 轮</div>
      ${mvp&&dmg[mvp[1]]>0?`<div style="margin-top:8px"><img src="${ROOT+mvp[0].img}" style="width:64px;height:64px"><div style="font:700 14px 'Noto Sans SC',sans-serif">MVP ${A.esc(mvp[0].name)}</div></div>`:''}
      <table class="gm-tbl">${ours.map(([u,k])=>`<tr><td>${A.esc(u.name)}${u.dead?' · 倒下':''}</td><td>伤害 ${fmt(dmg[k])}</td></tr>`).join('')}</table>
      ${!b.win?'<div class="ds" style="color:var(--sub);font-size:13px;margin-top:6px">建议：多做题升级，换上克制属性的词灵，或在“演武”里先试试。</div>':''}
      <button class="ib pri" data-close style="margin-top:12px;height:44px;min-width:140px">继续</button></div>`;
    ar.appendChild(box);playSfx(b.win?'rift_floor_clear':'rift_failed');if(b.win){synth('win');burst(box.querySelector('.bx'),['#ffd76a','#7de0a0','#7db8ff','#ff8a8a','#d2a6ff'],40)}
  }
  ar.addEventListener('click',e=>{
    let s=e.target.closest('[data-sp]');if(s){s=spCycle(ar,s);speed=+s.dataset.sp;ar.querySelectorAll('[data-sp]').forEach(x=>x.classList.toggle('on',x===s));return}
    if(e.target.closest('[data-skip]')){finish();return}
    if(e.target.closest('[data-close]')){ar.remove();onEnd&&onEnd()}
  });
  setTimeout(step,350);
}

/* ---------- public ---------- */
window.GAME={open,refreshInscriptions,get ready(){return !!EC},reload:load,attention,
  portrait:id=>BYID[id]?{img:ROOT+BYID[id].img,name:BYID[id].name,el:BYID[id].element,color:EL_COLOR[BYID[id].element]}:null,
  inscribed:()=>inscribedAll(),
  settle(detail,seed){const p=CilingStore.draftPending;if(!p||p.question.id!==detail.id)throw Error('没有对应的待结算题');rewardRandom=seeded(seed);try{onAnswer({detail});return detail.reward}finally{rewardRandom=()=>Math.random()}},
  teamInfo(){if(!G||!CR)return[];return team().map(id=>({id,img:ROOT+imgOf(id),name:BYID[id].name,el:BYID[id].element,color:EL_COLOR[BYID[id].element],lv:G.coll[id].lv,awk:G.coll[id].awk||0}))},
  foeFor(sec,n){if(!CR)return null;const el=ELEM_OF_SEC[sec]||'fire',pool=CR.filter(c=>c.element===el&&c.rarity>=3);const c=pool[(n||0)%pool.length];return{img:ROOT+c.img,name:c.name,el,color:EL_COLOR[el]}},
  sceneFor(sec,seed){return W_().sceneURL(ELEM_OF_SEC[sec]||'fire',seed||1)},
  homeInfo(){if(!G||!CR)return null;const next=G.stage+1,ch=chapterOf(next),R=regionOfChapter(ch),Q=EC.quiz;
    return{region:R.name,el:R.el,icon:R.icon,chapter:ch,stage:next,stageName:stageName(next),keys:G.keys,gold:G.gold,soul:G.soul,insight:G.insight,ball:G.correct%Q.captureEveryCorrect,ballMax:Q.captureEveryCorrect,
      owned:Object.keys(G.coll).length,total:CR.length,exp:G.exp?{row:G.exp.row,rows:ROWS,region:W_().regionOf(G.exp.el).name,pending:!!G.exp.pending}:null,attention:attention(),streak:G.streak,scene:W_().sceneURL(R.el,ch),
      ins:inscribedAll().size,awk:Object.values(G.coll).reduce((a,o)=>a+(o.awk||0),0),runs:G.stats.wins}},
  // quiz stage chest (闯关宝箱). Stars scale the reward: ★ ×0.7, ★★ ×1, ★★★ ×1.5. Each stage can be claimed once.
  stageRewardInfo(n,star){const m=star>=3?1.5:star===2?1:0.7,tm=team().length;return{
    gold:{i:'💰',t:`灵石 +${Math.round((40+4*n)*m)}`,d:'马上到账，可以给词灵升级'},
    xp:{i:'📗',t:`经验 +${Math.round(120*m)}`,d:tm?`分给出战的 ${tm} 只词灵`:'还没有队伍时换成灵石'},
    supply:{i:'🎒',t:'远征补给 ×1',d:`下次出发远征时多选一个稀有祝福（现有 ${G.supply||0} 份）`},
    shard:{i:'🗝️',t:`钥匙碎片 +${star>=3?2:1}`,d:`3 片合成 1 把秘境钥匙（现有 ${G.shard||0}/3）`},
    insight:{i:'💡',t:'领悟 +1',d:'用于词灵进化'}}},
  stageReward(n,kind,star){if(!G||!EC)return'';G.stageClaims=G.stageClaims||{};if(G.stageClaims[n]||n<=(G.stageClaimMax||0))return'这一关的宝箱已经领过了';
    const m=star>=3?1.5:star===2?1:0.7,tm=team();let msg='';
    if(kind==='gold'){const g=addGold((40+4*n)*m);msg=`灵石 +${g}`}
    else if(kind==='xp'){if(tm.length){giveXp(Math.round(120*m),tm);autoUpgrade();msg=`经验 +${Math.round(120*m)}`}else{const g=addGold((40+4*n)*m);msg=`灵石 +${g}`}}
    else if(kind==='supply'){G.supply=(G.supply||0)+1;msg='远征补给 +1'}
    else if(kind==='shard'){G.shard=(G.shard||0)+(star>=3?2:1);let k=0;while(G.shard>=3){G.shard-=3;G.keys++;k++}msg=`钥匙碎片 +${star>=3?2:1}${k?`，合成 ${k} 把钥匙`:''}`}
    else if(kind==='insight'){G.insight++;msg='领悟 +1'}
    else return'';
    // stages only move forward: the highest claimed stage is kept for good, so trimming the recent list never reopens one
    G.stageClaims[n]=kind;G.stageClaimMax=Math.max(G.stageClaimMax||0,n);const ks=Object.keys(G.stageClaims);if(ks.length>60)delete G.stageClaims[ks[0]];
    log(`闯关第 ${n} 关宝箱（${'★'.repeat(star||1)}）：${msg}`);changed();sfx('capture_common');return msg},
  stageClaimMax(){return G?G.stageClaimMax||0:0},
  // stages are played in order, so real claims form a chain from the current stage down; a claim far past that chain
  // (a made-up stage number from a test) is dropped so it can neither block a real chest nor move the stage ahead
  stageAudit(limit){if(!G||!(limit>0))return [];const C=G.stageClaims=G.stageClaims||{};const ks=Object.keys(C).map(Number).filter(Number.isFinite).sort((a,b)=>a-b);
    // a full list (trimmed to the last 60) with the stage key behind it is an old copy of the stage key, not a test number
    let top=ks.length>=60&&ks[0]>limit+20?ks[0]:limit;const bad=[];for(const n of ks){if(n<=top+20)top=Math.max(top,n);else bad.push(n)}
    const keep=ks.filter(n=>!bad.includes(n)),max=keep.length?Math.max(...keep):0;
    if(!bad.length&&(G.stageClaimMax||0)<=top+20)return [];
    CilingStore.atomic(()=>{for(const n of bad)delete C[n];G.stageClaimMax=Math.min(G.stageClaimMax||0,max);if(bad.length)log(`闯关记录校正：移除不连续的关号 ${bad.join('、')}`);save()});return bad},
  // daily study goal reward (2.7): once per study day; bigger goals give a second key
  dailyGoal(day,goal){if(!G||!EC)return'';G.goalDays=G.goalDays||{};if(G.goalDays[day])return'';G.goalDays[day]=goal;
    const ks=Object.keys(G.goalDays);if(ks.length>40)delete G.goalDays[ks[0]];
    // keys and insight only for goals of 50 or more, so a tiny custom goal is not a key farm (review 2.7)
    const k=goal>=150?2:goal>=50?1:0,ins=goal>=50?1:0,g=addGold(20+Math.round(goal/4));G.keys+=k;G.insight+=ins;
    const msg='奖励：'+[k?`钥匙 +${k}`:'',`灵石 +${g}`,ins?'领悟 +1':''].filter(Boolean).join('、');log(`每日目标 ${goal} 词（${day}）${msg}`);changed();return msg},
  summary(){if(!G||!EC)return'';const Q=EC.quiz;return `球 ${G.correct%Q.captureEveryCorrect}/${Q.captureEveryCorrect} · 钥匙 ${G.keys}`},
  _debug:{get G(){return G},get EC(){return EC},get SKID(){return SKID},get CR(){return CR},makeUnit,scaleSkill,skDesc,imgOf,evoCost,skillAt,evoOf,evoNext,evolve,canEvolve,evoPassives,showCreature,skillPop,get BYID(){return BYID},reviewPanel,bindReview,fightStart,fightSim,fightAnswer,fightRun,bossStart,bossAnswer,bossAct,bossIntent,steleMark,learnState,newQ,eventAnswer,learnAnswer,chapterRewards,showPendingModals,changed,battle,fightMain,processIdle,capture,startExp,expGo,expResolve,finishExp,expEnemies,mainEnemies,team,synergy,relicTotals,unitFromCreature,arena,genMap}};

async function init(){
  A=window.PTE;
  try{
    const j=n=>fetch(ROOT+n+'.json').then(r=>{if(!r.ok)throw new Error(n);return r.json()});
    [CR,SK,RL,TL,EC]=await Promise.all(['creatures','skills','relics','talents','economy'].map(j));
    RL=RL.concat(W_().EXTRA_RELICS);
    CR.forEach(c=>BYID[c.id]=c);SK.forEach(s=>SKID[s.id]=s);RL.forEach(r=>RLID[r.id]=r);
  }catch(e){console.log('game data failed',e)}
  load();build();
  $('gmOpen').onclick=()=>open();
  window.addEventListener('ciling-rollback',e=>{load();refreshUI();A.toast('保存失败，已退回上次存档：'+e.detail.message,4000)});
  window.addEventListener('vocab-ready',()=>refreshInscriptions());
  if(!CR){badge();return}
  if(G.pendingV1Rift){const R=typeof G.pendingV1Rift==='number'?{floor:G.pendingV1Rift,relics:[]}:G.pendingV1Rift,s=v1RiftSoul(R);G.soul+=s;log(`旧版秘境结算：通过 ${R.floor} 层，魂晶 +${s}`);delete G.pendingV1Rift;changed()}
  else if(G.v1migrated){delete G.v1migrated;changed()} // persist the one-time migration (old state, payout and version in one commit)
  processIdle(true);
  setInterval(()=>{if(document.visibilityState==='visible')processIdle(true)},30000);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')processIdle(false)});
  window.dispatchEvent(new Event('pte-game-change'));badge();
  if(isOpen())render();
}
if(window.__pteReady)init();else window.addEventListener('pte-ready',init,{once:true});
})();
