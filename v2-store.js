// Polyfills for older Android System WebView (tested on Chrome 83): randomUUID (92+), Object.hasOwn (93+), replaceChildren (86+).
if(window.crypto&&!crypto.randomUUID)crypto.randomUUID=()=>{const b=crypto.getRandomValues(new Uint8Array(16));b[6]=b[6]&15|64;b[8]=b[8]&63|128;const h=[...b].map(x=>x.toString(16).padStart(2,'0')).join('');return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`};
if(!Object.hasOwn)Object.hasOwn=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
if(typeof Element!=='undefined'&&!Element.prototype.replaceChildren)Element.prototype.replaceChildren=function(...n){this.textContent='';this.append(...n)};

/* CilingStore — the single source of truth for V2 (ADR-001 rev.2, one database).
   - Durable storage is IndexedDB `ciling-v2`. The game/quiz snapshot lives in store `meta` under key `state`;
     P0-B vocabulary stores (books, senses, memory, evidence) are in the same database, so one answer can commit
     reward and learning evidence in ONE transaction.
   - Callers keep a synchronous API: reads and atomic() work on an in-memory copy. Each atomic() produces a new
     version that is written to IndexedDB in order. UI callbacks registered with after() run only once that
     version is durable. If a write fails, memory rolls back to the last durable version and 'ciling-rollback'
     fires so modules reload; nothing shown to the player was ever undurable.
   - localStorage now only holds the untouched v1.4 keys (pte-*), read once for migration and kept for rollback.
     A P0-A review save in localStorage (ciling/v2/state) is migrated once and left in place. */
(() => {
  const DB='ciling-v2', DBV=1, STORES=['meta','books','senses','memory','evidence'];
  const LS_ROOT='ciling/v2/state', LS_BACKUP='ciling/v2/legacy';
  const KEEP=2000;
  let db, state, durable, draft, after, ver=0, durableVer=0, writing=null, dirty=false, failed=null;
  const waiters=[]; // {ver, fn}
  const clone=v=>JSON.parse(JSON.stringify(v));
  const legacy=()=>Object.fromEntries(Object.keys(localStorage).filter(k=>k.startsWith('pte-')).sort().map(k=>[k,localStorage.getItem(k)]));
  const checksum=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),x=>x.toString(16).padStart(2,'0')).join('');
  const req=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
  const done=t=>new Promise((ok,no)=>{t.oncomplete=()=>ok();t.onerror=()=>no(t.error||Error('写入失败'));t.onabort=()=>no(t.error||Error('写入被中止'))});
  function open(){return new Promise((ok,no)=>{const r=indexedDB.open(DB,DBV);
    r.onupgradeneeded=()=>{const d=r.result;for(const s of STORES)if(!d.objectStoreNames.contains(s))d.createObjectStore(s)};
    r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);r.onblocked=()=>no(Error('存档数据库被另一页占用'))})}
  async function getMeta(k){return req(db.transaction('meta').objectStore('meta').get(k))}

  /* ---------- durable writes (serialized, latest version wins) ---------- */
  // extra writes for the vocabulary stores can be attached to the current version with stage(store,key,value)
  let staged=[];
  // flush starts on a later microtask so `writing` is set before flush can finish (a synchronous failure used to leave it stuck)
  function schedule(){dirty=true;if(!writing)writing=Promise.resolve().then(flush)}
  async function flush(){
    try{
      while(dirty&&!failed){
        dirty=false;
        const v=ver,snap=clone(state),extra=staged;staged=[];
        try{
          const t=db.transaction(STORES,'readwrite');
          t.objectStore('meta').put(snap,'state');
          for(const [s,k,val] of extra)val===undefined?t.objectStore(s).delete(k):t.objectStore(s).put(val,k);
          await done(t);
        }catch(e){rollback(e);break}
        durable=snap;durableVer=v;try{window.dispatchEvent(new Event('ciling-durable'))}catch(e){}
        for(let i=0;i<waiters.length;){if(waiters[i].ver<=v){const w=waiters.splice(i,1)[0];try{w.fn()}catch(e){setTimeout(()=>{throw e})}}else i++}
      }
    }finally{writing=null;if(dirty&&!failed)schedule()}
  }
  function rollback(e){
    failed=e;state=clone(durable);ver=durableVer;staged=[];dirty=false;
    waiters.length=0; // callbacks of lost versions never run
    failed=null;
    window.dispatchEvent(new CustomEvent('ciling-rollback',{detail:{message:e&&e.message||String(e)}}));
  }

  /* ---------- synchronous API on the in-memory copy ---------- */
  // A transaction that throws leaves nothing behind: its draft is dropped, the vocabulary writes it staged are taken back
  // off the queue, and the in-memory changes registered with onCommit() are never applied.
  let commits=null;
  function atomic(fn){
    if(draft)return fn();
    draft=clone(state);after=[];commits=[];const s0=staged.length;
    let value,callbacks,cm;
    try{value=fn();state=draft;ver++;callbacks=after;cm=commits}
    catch(e){staged.length=s0;throw e}
    finally{draft=null;after=null;commits=null}
    for(const f of cm)f();
    const v=ver;for(const f of callbacks)waiters.push({ver:v,fn:f});
    schedule();
    return value;
  }
  function onCommit(f){if(commits)commits.push(f);else f()}
  const ls={
    get(k,f){const data=(draft||state).data;return Object.hasOwn(data,k)?clone(data[k]):f},
    // the change time is only moved when the content really changes (modules re-save unchanged objects on timers)
    set(k,v){atomic(()=>{const nv=JSON.stringify(v),st=window.CilingSyncMerge?CilingSyncMerge.stable:JSON.stringify,changed=!Object.hasOwn(draft.data,k)||st(v)!==st(draft.data[k]);draft.data[k]=nv===undefined?undefined:JSON.parse(nv);
      if(k!=='sync-mt'&&changed)(draft.data['sync-mt']=draft.data['sync-mt']||{})[k]=Date.now()})}
  };
  function stage(store,key,value){if(!STORES.includes(store)||store==='meta')throw Error('未知存储 '+store);staged.push([store,key,value===undefined?undefined:clone(value)])}

  /* ---------- boot / migration ---------- */
  async function boot(){
    if(!navigator.locks)throw Error('当前浏览器缺少安全存档支持，请升级 Android System WebView 或使用新版 Chrome。');
    if(!window.indexedDB)throw Error('当前浏览器不支持 IndexedDB，无法保存进度。');
    let release;const acquired=new Promise(r=>{release=r});
    navigator.locks.request('ciling-v2-writer',{ifAvailable:true},async lock=>{release(Boolean(lock));if(lock)await new Promise(()=>{})}).catch(()=>release(false));
    if(!await acquired)throw Error('另一页正在使用此存档。关闭另一页后刷新。');
    db=await open();
    // legacy v1.4 keys: back up once, then verify they were never modified
    const raw=legacy(),hash=await checksum(JSON.stringify(raw));
    let backup=await getMeta('legacy');
    if(!backup){
      const lsBackup=localStorage.getItem(LS_BACKUP);
      backup=lsBackup?JSON.parse(lsBackup):{hash,raw};
      const t=db.transaction('meta','readwrite');t.objectStore('meta').put(backup,'legacy');await done(t);
    }
    if(await checksum(JSON.stringify(backup.raw))!==backup.hash)throw Error('原始备份校验失败。');
    if(hash!==backup.hash)throw Error('旧版存档已发生分叉。请先导出两份存档，保留当前进度。');
    let saved=await getMeta('state'),from='idb';
    if(!saved){
      const lsState=localStorage.getItem(LS_ROOT); // P0-A review build kept its save in localStorage
      if(lsState){saved=JSON.parse(lsState);from='p0a-localStorage'}
      else{
        const data=Object.fromEntries(Object.entries(raw).map(([k,v])=>[k,JSON.parse(v)]));
        if(data['pte-game']&&(!data['pte-game'].coll||!data['pte-game'].pity))throw Error('旧游戏存档缺少必要字段，已保留原件。');
        saved={v:2,serial:0,epoch:crypto.randomUUID(),pending:null,last:null,data};from='legacy-v1.4';
      }
      saved.migratedFrom=from;saved.migratedAt=Date.now();
      const t=db.transaction('meta','readwrite');t.objectStore('meta').put(saved,'state');await done(t);
    }
    if(saved.v!==2||!saved.data||!Number.isSafeInteger(saved.serial))throw Error('新版存档无法识别。');
    state=saved;durable=clone(saved);
    // ask the browser not to evict this origin's data under storage pressure
    try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist()}catch(e){}
  }

  /* ---------- durable question issuing and settlement (ADR-002) ---------- */
  function iss(d){if(!d.issue)d.issue={next:1,open:null,settled:[],floor:0};return d.issue}
  const wasSettled=(I,n)=>n<=I.floor||I.settled.includes(n);
  function issue(question){
    return atomic(()=>{
      const I=iss(draft);
      if(draft.pending)throw Error('上一题等待结算');
      // a number at or above `next` was never durably issued (e.g. lost in a rolled-back write) and was never paid,
      // so it is simply replaced; a lower number must not have been settled
      if(Number.isSafeInteger(question.iseq)&&question.iseq<I.next){if(wasSettled(I,question.iseq))throw Error('这道题已经结算过，不能再答')}
      else question.iseq=I.next++;
      I.open={iseq:question.iseq,question:clone(question)};
      return question.iseq;
    });
  }
  function enqueue(question,index){
    return atomic(()=>{
      const I=iss(draft);
      if(draft.pending){if(draft.pending.question.id!==question.id)throw Error('上一题等待结算');return draft.pending}
      const open=I.open;
      if(!open||open.iseq!==question.iseq||open.question.id!==question.id)throw Error('这道题未签发或已关闭');
      const q=clone(open.question);
      // flags set while the question was on screen can only lower the grade (a hint was used, the answer was read out,
      // a 连线 needed retries), so they are taken from the answered copy; before 3.6.0 they were lost here
      for(const k of ['hinted','cued','easy'])if(question[k])q[k]=question[k];
      // 3.9.4: what the player put in (the letters of a spelling, pairing progress) is kept for showing the answer next to
      // the right one; it is display only and never decides the grade (that comes from index)
      if(question.lqs&&typeof question.lqs==='object')q.lqs=clone(question.lqs);
      if(!Number.isInteger(index)||index<-1||index>=(q.opts||[]).length)throw Error('选项无效');
      I.open=null;
      draft.pending={seq:draft.serial+1,iseq:q.iseq,question:q,index,seed:crypto.getRandomValues(new Uint32Array(1))[0],at:Date.now()};
      return draft.pending;
    });
  }
  function settle(fn){
    if(!state.pending)return state.last;
    return atomic(()=>{
      const op=draft.pending;
      if(op.seq!==draft.serial+1)throw Error('结算序列冲突');
      const result=fn(op);
      draft.last={seq:op.seq,question:result};draft.serial=op.seq;draft.pending=null;
      const I=iss(draft);
      if(op.iseq!=null){I.settled.push(op.iseq);I.settled.sort((a,b)=>a-b);while(I.settled.length>KEEP)I.floor=Math.max(I.floor,I.settled.shift());
        I.floor=Math.max(I.floor,I.next-1-KEEP);} // issue numbers older than the kept window are closed for good
      return draft.last;
    });
  }

  /* ---------- reads of the vocabulary stores (async, P0-B) ---------- */
  async function read(store,key){return req(db.transaction(store).objectStore(store).get(key))}
  async function readAll(store){return req(db.transaction(store).objectStore(store).getAll())}

  /* ---------- cloud sync (2.9): full snapshot with keys, and one transaction that puts a merged copy in place ---------- */
  function readEntries(s){return new Promise((ok,no)=>{const out={},r=db.transaction(s).objectStore(s).openCursor();
    r.onsuccess=()=>{const c=r.result;if(c){out[c.key]=c.value;c.continue()}else ok(out)};r.onerror=()=>no(r.error)})}
  async function syncSnapshot(){await whenDurable();const out={data:clone(durable.data),stores:{}};for(const s of STORES)if(s!=='meta')out.stores[s]=await readEntries(s);return out}
  // data replaces the save's data object; writes are [store,key,value] for the vocabulary stores. Questions in flight
  // (issue / pending / last) stay as they are on this device.
  function syncApply(data,writes){return atomic(()=>{draft.data=clone(data);for(const [st,k,v] of writes||[])stage(st,k,v)})}
  function whenDurable(){const v=ver;return v<=durableVer?Promise.resolve():new Promise(r=>waiters.push({ver:v,fn:r}))}
  async function exportJSON(){await whenDurable();const out={schema:3,db:DB,legacy:await getMeta('legacy'),current:clone(durable),legacyNow:legacy(),stores:{}};
    for(const s of STORES)if(s!=='meta')out.stores[s]=await readAll(s);return out}
  async function download(){const blob=new Blob([JSON.stringify(await exportJSON())],{type:'application/json'});
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='ciling-save.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}

  window.CilingStore={boot,ls,atomic,onCommit,issue,enqueue,settle,stage,read,readAll,whenDurable,exportJSON,download,syncSnapshot,syncApply,
    get pending(){return state?.pending},get last(){return state?.last},
    get inTx(){return !!draft},get draftPending(){return draft?draft.pending:null},
    get durableVersion(){return durableVer},get version(){return ver},
    after(fn){if(after)after.push(fn);else if(ver<=durableVer)fn();else waiters.push({ver,fn})}};
})();
