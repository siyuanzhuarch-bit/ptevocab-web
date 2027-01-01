/* 词灵 cloud sync — merge two save snapshots (2.9). Pure functions, also loaded by the Node tests.
   A snapshot is {data:{<save keys>}, stores:{books:{id:v}, memory:{word:v}, senses:{}, evidence:{}}}.
   data['sync-mt'][key] is the last time this device changed that key (written by CilingStore.ls.set).
   Rules:
   - word records (pte-quiz-rec): per word, the one reviewed more recently (formal review time, then reps, then practice);
   - vocabulary memory: per word, the one touched last (seen / looked up / answered), counters at their larger value;
     books (modules): per module, words joined row by row with removals remembered (see mergeBook); senses / evidence: union;
   - game (pte-game): on a conflict, a side with less than half the other's progress (a fresh or long-unused device)
     never becomes the base, else the side changed last, plus every creature from both sides at its best (level, stars, evolution,
     awakening), daily-goal days and stage claims from both (so nothing is paid twice);
   - lessons taken in 研习阁 (pte-lesson): union;
   - plan (pte-plan): newer side, the same study day's words from both, paid receipts from both;
   - stage progress: the further stage; today's quiz count: the larger;
   - anything else: the side changed last. Device-only keys (a running timer) stay local. */
(function(root){
  // kept on each device and never uploaded: a running timer, and the study clock that ticks every few seconds while the
  // app is open (uploading it would make two open devices push and reload each other all the time)
  const LOCAL_ONLY=['pte-timer','pte-study-auto','pte-special-session','pte-pace-log','pte-player-stq','pte-dev','pte-vp2-ask'];
  const clone=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v));
  // key-order independent JSON, so two devices agree on "same content"
  function stable(v){if(v===null||typeof v!=='object')return JSON.stringify(v);if(Array.isArray(v))return '['+v.map(stable).join(',')+']';
    return '{'+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}'}
  const same=(a,b)=>stable(a)===stable(b);
  // short content fingerprint (FNV-1a) of each save key, kept on the device as the "last synced" base of a 3-way merge
  const fnv=s=>{let h=0x811c9dc5;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)>>>0}return h.toString(36)+'.'+s.length.toString(36)};
  const hashOf=v=>fnv(stable(v===undefined?null:v));
  function baseOf(data){const o={};for(const k in data||{})if(k!=='sync-mt'&&!LOCAL_ONLY.includes(k))o[k]=hashOf(data[k]);return o}
  const dayVal=d=>{if(!d)return 0;const m=String(d).match(/^(\d+)-(\d+)-(\d+)$/);return m?(+m[1])*10000+(+m[2])*100+(+m[3]):0};
  const lex=(a,b)=>{for(let i=0;i<a.length;i++){if(a[i]>b[i])return 1;if(a[i]<b[i])return -1}return 0};

  const recKey=r=>[r&&r.last||0,r&&r.reps||0,r&&r.prLast||0,r&&r.c||0,r&&r.due||0];
  function mergeRec(L,R){const out=clone(L)||{};for(const w in R||{}){const a=out[w],b=R[w];if(!a||lex(recKey(b),recKey(a))>0)out[w]=clone(b)}return out}

  // 背模板 (3.1): each sentence card from the side that practised it last; settings from the side changed last
  function mergeTpl(L,R,rWins){const out=clone(rWins?R:L)||{},o=(rWins?L:R)||{};out.c=out.c||{};
    for(const id in o.c||{}){const a=out.c[id],b=o.c[id];if(!a||(b.at||0)>(a.at||0))out.c[id]=clone(b)}return out}
  const progress=g=>{let s=0;for(const id in g&&g.coll||{}){const c=g.coll[id];s+=(c.lv||0)+3*(c.evo||0)+(c.dup||0)+(c.awk||0)}return s+(g&&g.stageClaimMax||0)+((g&&g.correct)||0)/20};
  function mergeGame(L,R,lt,rt){if(!L)return clone(R);if(!R)return clone(L);
    const pl=progress(L),pr=progress(R),rNew=Math.min(pl,pr)<Math.max(pl,pr)*0.5?pr>pl:rt>lt,g=clone(rNew?R:L),o=rNew?L:R;g.coll=g.coll||{};
    for(const id in o.coll||{}){const a=g.coll[id],b=o.coll[id];if(!a){g.coll[id]=clone(b);continue}
      const best=((b.lv||0)>(a.lv||0)||((b.lv||0)===(a.lv||0)&&(b.xp||0)>(a.xp||0)))?clone(b):a;
      const put=(f,v)=>{if(v||best[f]!==undefined)best[f]=v}; // no new empty fields, so merging twice changes nothing
      put('evo',Math.max(a.evo||0,b.evo||0));put('dup',Math.max(a.dup||0,b.dup||0));put('awk',Math.max(a.awk||0,b.awk||0));
      const w=[...new Set([...(a.awkW||[]),...(b.awkW||[])])];if(w.length||best.awkW)best.awkW=w;g.coll[id]=best}
    g.goalDays=Object.assign({},o.goalDays||{},g.goalDays||{});
    g.stageClaims=Object.assign({},o.stageClaims||{},g.stageClaims||{});
    g.stageClaimMax=Math.max(g.stageClaimMax||0,o.stageClaimMax||0);
    return g}

  function mergePlan(L,R,lt,rt){if(!L)return clone(R);if(!R)return clone(L);
    const rNew=rt>lt,p=clone(rNew?R:L),o=rNew?L:R;
    if(o.day&&p.day){if(o.day.d===p.day.d){p.day.w=Object.assign({},o.day.w||{},p.day.w||{});p.day.nw=Object.assign({},o.day.nw||{},p.day.nw||{});
        if(o.day.ok||p.day.ok)p.day.ok=Object.assign({},o.day.ok||{},p.day.ok||{});if(o.day.kn||p.day.kn)p.day.kn=Object.assign({},o.day.kn||{},p.day.kn||{}); // 3.6.0 words completed today
        p.day.reached=(p.day.reached||o.day.reached)?1:0;p.day.extra=Math.max(p.day.extra||0,o.day.extra||0);
        // the start-of-day snapshot (words already seen, words due) comes from the device that had more words then:
        // a device installed today would otherwise make today's reachable goal tiny
        if((o.day.seen0||0)>(p.day.seen0||0)){p.day.seen0=o.day.seen0;p.day.due0=o.day.due0}}
      else if(dayVal(o.day.d)>dayVal(p.day.d))p.day=clone(o.day)}
    else if(o.day&&!p.day)p.day=clone(o.day);
    p.paid=Object.assign({},o.paid||{},p.paid||{});p.owed=Object.assign({},o.owed||{},p.owed||{});for(const d in p.paid)delete p.owed[d];
    if(o.streak&&p.streak){const a=dayVal(o.streak.last),b=dayVal(p.streak.last);if(a>b||(a===b&&(o.streak.n||0)>(p.streak.n||0)))p.streak=clone(o.streak)}
    if(o.log)p.log=Object.assign({},o.log,p.log||{});
    return p}

  function mergeStage(L,R,lt,rt){if(!L)return clone(R);if(!R)return clone(L);
    const c=lex([R.n||0,R.h||0],[L.n||0,L.h||0]);return clone(c>0||(c===0&&rt>lt)?R:L)}
  function mergeDay(L,R){if(!L)return clone(R);if(!R)return clone(L);
    if(L.d===R.d)return Object.assign(clone(L),{n:Math.max(L.n||0,R.n||0),c:Math.max(L.c||0,R.c||0)});
    const a=Date.parse(String(L.d).replace(/-/g,'/'))||0,b=Date.parse(String(R.d).replace(/-/g,'/'))||0;return clone(b>a?R:L)}

  // base: fingerprints of the copy both sides had at the last sync (null on the first sync). A key changed on one side
  // only is taken from that side as is; a key changed on both sides (or on the first sync) is merged by the rules above.
  function mergeSpecial(left,right){
    const winner=(a,b)=>stable(a)>stable(b)?a:b;
    const out=Object.assign({},clone(winner(left,right)),{cards:{}});
    for(const k of new Set([...Object.keys(left.cards||{}),...Object.keys(right.cards||{})])){
      const a=(left.cards||{})[k],b=(right.cards||{})[k];if(!a||!b){out.cards[k]=clone(a||b);continue}
      const cmp=(a.fs&&a.fs.last||0)-(b.fs&&b.fs.last||0);
      const last=cmp>0?a:cmp<0?b:(a.formalOp||'')!==(b.formalOp||'')?((a.formalOp||'')>(b.formalOp||'')?a:b):winner(a,b);
      const c=clone(last);c.events=Object.assign({},a.events);
      for(const [id,e] of Object.entries(b.events||{}))c.events[id]=c.events[id]?winner(c.events[id],e):e;
      c.updated=Math.max(a.updated||0,b.updated||0);
      c.weak=!!(c.formalOp&&c.events[c.formalOp]&&c.events[c.formalOp].grade===1)||Object.values(c.events).some(e=>!e.formal&&e.grade===1&&e.at>=(c.fs&&c.fs.last||0));
      out.cards[k]=c;
    }
    return out;
  }
  // 3.6.0 study time: seconds per minute of each study day; a minute counted on two devices counts once (the larger)
  function mergeTime(L,R){if(!L)return clone(R);if(!R)return clone(L);const out={v:1,days:{},tot:Object.assign({},R.tot||{},L.tot||{})};
    for(const d in (L.tot||{}))if(R.tot&&R.tot[d]!=null)out.tot[d]=Math.max(L.tot[d],R.tot[d]);
    if(L.toth||R.toth){out.toth=Object.assign({},R.toth||{},L.toth||{});for(const d in (L.toth||{}))if(R.toth&&R.toth[d]!=null)out.toth[d]=Math.max(L.toth[d],R.toth[d])}
    const ds=new Set([...Object.keys(L.days||{}),...Object.keys(R.days||{})]);
    for(const d of ds){const a=(L.days||{})[d]||{},b=(R.days||{})[d]||{},m=Object.assign({},b.m||{});for(const i in (a.m||{}))m[i]=Math.max(m[i]||0,a.m[i]);
      out.days[d]={m,base:Math.max(a.base||0,b.base||0)};if(a.h||b.h){const h=Object.assign({},b.h||{});for(const i in (a.h||{}))h[i]=Math.max(h[i]||0,a.h[i]);out.days[d].h=h} // 3.11.9: the part in 研习阁
      const z=[a.z,b.z].filter(Boolean).sort((p,q)=>q.at-p.at)[0];if(z)out.days[d].z=z} // z: the day's clock was reset by hand, the later one counts
    return out}
  // 3.13.0 questions done: each device has its own number per day, so the larger of two copies of the same number is the newer one
  function mergeDone(L,R){const o={v:1,days:{}};for(const s of [L,R])for(const d in (s&&s.days)||{}){const t=o.days[d]||(o.days[d]={});for(const i in s.days[d]){const a=t[i]||[0,0],b=s.days[d][i];t[i]=[Math.max(a[0],b[0]||0),Math.max(a[1],b[1]||0)]}}
    return o}
  // 3.13.0 marks 熟: per word the later change counts, on, off or checked
  function mergeCk(L,R){const o=clone(L)||{};for(const w in R||{}){const a=o[w],b=R[w];if(!a||(b.at||0)>(a.at||0)||((b.at||0)===(a.at||0)&&stable(b)>stable(a)))o[w]=clone(b)}return o}
  function mergeData(L,R,base){L=L||{};R=R||{};const lm=L['sync-mt']||{},rm=R['sync-mt']||{},out={},mt={};
    const keys=new Set([...Object.keys(L),...Object.keys(R)]);keys.delete('sync-mt');
    // first sync of two devices: settings and plan come from the device with more study and game progress, so a
    // freshly installed copy does not replace them with its defaults just because it wrote them a moment ago
    const size=d=>progress(d['pte-game'])+Object.keys(d['pte-quiz-rec']||{}).length;
    const first=!base,rFirst=size(R)>size(L);
    for(const k of keys){const lt=lm[k]||0,rt=rm[k]||0;mt[k]=Math.max(lt,rt);
      if(LOCAL_ONLY.includes(k)){if(k in L)out[k]=clone(L[k]);mt[k]=lt;continue}
      if(!(k in R)){out[k]=clone(L[k]);continue}if(!(k in L)){out[k]=clone(R[k]);continue}
      const lh=hashOf(L[k]),rh=hashOf(R[k]),bh=base&&base[k];
      if(lh===rh){out[k]=clone(L[k]);continue}
      if(k==='pte-special-memory'){out[k]=mergeSpecial(L[k],R[k]);continue}
      if(k==='pte-col-seen'){const a=L[k]||{},b=R[k]||{},o=Object.assign({},b,a);for(const t in b)o[t]=Math.max(a[t]||0,b[t]);out[k]=o;continue} // 3.11.0 collocations met: the higher count
      if(k==='pte-pace-learn'){const a=L[k]||{},b=R[k]||{},n=s=>Object.values(s.n||{}).reduce((x,y)=>x+y,0);out[k]=clone((b.e||0)!==(a.e||0)?((b.e||0)>(a.e||0)?b:a):n(b)>n(a)?b:a);continue} // 3.11.3 翻页 habits: the one that has seen more, unless the other was reset later
      if(k==='pte-lesson'){const a=L[k]||{},b=R[k]||{},o=Object.assign({},b,a);for(const t in b)if(a[t])o[t]=Math.min(a[t],b[t]);out[k]=o;continue} // 3.10.0 topics taught: union, first date
      if(k==='pte-study-time'){out[k]=mergeTime(L[k],R[k]);continue} // always merged: each device adds its own minutes
      if(k==='pte-done'){out[k]=mergeDone(L[k],R[k]);continue}
      if(k==='pte-known-ck'){out[k]=mergeCk(L[k],R[k]);continue}
      if(k==='pte-plan'){out[k]=mergePlan(L[k],R[k],first?(rFirst?0:1):lt,first?(rFirst?1:0):rt);continue} // always merged: day snapshots are per device
      if(bh&&bh===lh){out[k]=clone(R[k]);continue}   // only the other device changed it
      if(bh&&bh===rh){out[k]=clone(L[k]);continue}   // only this device changed it
      const rWins=first?rFirst:rt>lt,lt2=first?(rFirst?0:1):lt,rt2=first?(rFirst?1:0):rt;
      if(k==='pte-quiz-rec'||k==='pte-ability')out[k]=mergeRec(L[k],R[k]);
      else if(k==='pte-game')out[k]=mergeGame(L[k],R[k],lt,rt);
      else if(k==='pte-plan')out[k]=mergePlan(L[k],R[k],lt2,rt2);
      else if(k==='pte-quiz-stage')out[k]=mergeStage(L[k],R[k],lt2,rt2);
      else if(k==='pte-quiz-day')out[k]=mergeDay(L[k],R[k]);
      else if(k==='pte-tpl')out[k]=mergeTpl(L[k],R[k],rWins);
      else out[k]=clone(rWins?R[k]:L[k])}
    // the marks themselves follow their dated changes, so a mark made on one device survives a change made on the other
    if(out['pte-known-ck']){const c=out['pte-known-ck'],K=Object.assign({},R['pte-known']||{},L['pte-known']||{},out['pte-known']||{});for(const w in K)if(!c[w]&&!(out['pte-known']||{})[w])delete K[w];for(const w in c){if(c[w].on)K[w]=1;else delete K[w]}out['pte-known']=K}
    for(const k in mt)if(!mt[k])delete mt[k];
    out['sync-mt']=mt;return out}

  function mergeStore(name,L,R){const out=clone(L)||{};
    for(const k in R||{}){const a=out[k],b=R[k];if(a===undefined){out[k]=clone(b);continue}
      if(name==='memory'){const t=m=>m?Math.max(m.ts||0,m.tl||0,m.ta||0,m.tg||0):0,n=clone(t(b)>t(a)?b:a);for(const f of ['s','l','c','x'])if(typeof a[f]==='number'||typeof b[f]==='number')n[f]=Math.max(a[f]||0,b[f]||0);out[k]=n}
      else if(name==='books')out[k]=mergeBook(a,b)}
    return out}

  // a module (book) changed on two devices (3.0): name and deletion from the side changed last; words are joined
  // row by row, so a word added on each device is kept on both, and a word removed on one device (dated in gone)
  // stays removed unless it was added again later
  const tsOf=b=>b&&(b.updatedAt||b.createdAt)||0;
  function mergeBook(a,b){if(!a)return clone(b);if(!b)return clone(a);
    const newer=tsOf(b)>tsOf(a)?b:a,older=newer===a?b:a;
    if(newer.deleted||older.deleted||!Array.isArray(a.rows)||!Array.isArray(b.rows))return clone(newer);
    const out=clone(newer),gone=Object.assign({},older.gone||{},newer.gone||{});
    for(const k in older.gone||{})if(newer.gone&&newer.gone[k])gone[k]=Math.max(older.gone[k],newer.gone[k]);
    const rows=new Map();for(const r of [...older.rows,...newer.rows]){const p=rows.get(r.k);if(!p||(r.at||0)>=(p.at||0))rows.set(r.k,clone(r))}
    out.rows=[...rows.values()].filter(r=>!(gone[r.k]&&gone[r.k]>(r.at||0)));if(Object.keys(gone).length)out.gone=gone;
    // keep the newer side's order, then rows only the other side has
    const ord=new Map(newer.rows.map((r,i)=>[r.k,i]));out.rows.sort((x,y)=>(ord.has(x.k)?ord.get(x.k):1e9)-(ord.has(y.k)?ord.get(y.k):1e9));
    return out}

  // local and remote snapshots → merged snapshot, plus what has to change on this device
  function merge(local,remote,base){
    if(!remote)return{snap:clone(local),dataChanged:false,writes:[],base:baseOf(local.data)};
    const data=mergeData(local.data,remote.data,base),stores={},writes=[];
    const names=new Set([...Object.keys(local.stores||{}),...Object.keys(remote.stores||{})]);
    for(const s of names){stores[s]=mergeStore(s,(local.stores||{})[s],(remote.stores||{})[s]);
      for(const k in stores[s])if(!same(stores[s][k],((local.stores||{})[s]||{})[k]))writes.push([s,k,stores[s][k]])}
    const noMt=d=>{const c=Object.assign({},d);delete c['sync-mt'];return c};
    return{snap:{data,stores},dataChanged:!same(noMt(data),noMt(local.data||{})),writes,base:baseOf(data)}}

  // the part of a snapshot that goes to the cloud
  function strip(snap){const data=Object.assign({},snap.data),mt=Object.assign({},data['sync-mt']||{});for(const k of LOCAL_ONLY){delete data[k];delete mt[k]}data['sync-mt']=mt;return{data,stores:snap.stores}}
  root.CilingSyncMerge={merge,mergeData,stable,same,baseOf,strip,LOCAL_ONLY};
  if(typeof module!=='undefined')module.exports=root.CilingSyncMerge;
})(typeof window!=='undefined'?window:globalThis);
