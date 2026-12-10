/* 词灵 cloud sync (2.9) — the same progress on the phone and the tablet.
   The cloud copy is one file in a private GitHub Gist of the player's account; each device signs in once with a token
   that only has the "gist" permission. Every few seconds after a change the device pulls the cloud copy, merges it
   (sync-merge.js) and uploads the result; it also pulls on start, when it comes back to the foreground and every 30 s
   while open. When the merge changes this device's save, the merged copy is written in one transaction and the page
   reloads, so every module reads the same data. Token and gist id stay on this device (localStorage, outside the save). */
(function(){
  const CFG='ciling-sync',FILE='ciling-sync.json',DESC='PTEVocab 词灵 云同步（请勿手动修改）';
  const S={api:'https://api.github.com',log:[],busy:false,again:false,timer:0,poll:0,status:'',lastErr:'',cloud:null,local:null,owe:0};
  const GAP=120000,GAP_HIDE=15000; // least time between two uploads: during study / when leaving the app or on 立即同步
  const cfg=()=>{try{return JSON.parse(localStorage.getItem(CFG)||'{}')}catch(e){return{}}};
  const setCfg=o=>localStorage.setItem(CFG,JSON.stringify(Object.assign(cfg(),o)));
  const M=()=>window.CilingSyncMerge;
  S.cloud=cfg().cloud||null; // what the cloud copy held when this device last read or wrote it
  const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const toast=(m,t)=>{try{window.PTE&&PTE.toast?PTE.toast(m,t||2400):0}catch(e){}};
  async function sha(t){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t));return Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('').slice(0,24)}

  /* ---------- GitHub ---------- */
  async function gh(method,path,body,extra){const c=cfg();
    let r;try{r=await fetch(S.api+path,{method,cache:'no-store',headers:Object.assign({'Authorization':'token '+c.token,'Accept':'application/vnd.github+json'},body?{'Content-Type':'application/json'}:{},extra||{}),body:body?JSON.stringify(body):undefined})}
    catch(e){throw Error('连不上 GitHub（没有网络，或网页预览版不允许联网），有网时会自动重试')}
    if(r.status===304)return{status:304};
    if(r.status===401)throw Object.assign(Error('令牌无效或已过期，请重新填写'),{auth:true});
    if(r.status===403||r.status===429){let msg='';try{msg=(await r.json()).message||''}catch(e){}
      const ra=+r.headers.get('Retry-After'),rs=+r.headers.get('X-RateLimit-Reset'),limited=r.status===429||/rate limit|abuse/i.test(msg)||r.headers.get('X-RateLimit-Remaining')==='0'||ra>0;
      if(!limited)throw Error('GitHub 拒绝了请求'+(msg?'：'+msg:'')+'。请确认令牌勾选了 gist 权限');
      // wait as long as GitHub says; without a time, 2, 4, 8 … up to 30 minutes
      const n=(cfg().holdN||0)+1,wait=ra>0?ra*1000:rs>0&&r.headers.get('X-RateLimit-Remaining')==='0'?Math.max(60000,rs*1000-Date.now()):Math.min(1800000,60000*Math.pow(2,n));
      setCfg({hold:Date.now()+wait,holdN:n});throw Object.assign(Error('GitHub 暂时限制了上传次数，本机 '+Math.ceil(wait/60000)+' 分钟后自动继续，进度先存在本机'),{hold:true})}
    if(!r.ok)throw Error('GitHub 返回 '+r.status);
    return{status:r.status,etag:r.headers.get('ETag'),json:await r.json()}}
  async function findGist(){for(let page=1;page<=5;page++){const r=await gh('GET','/gists?per_page=100&page='+page);const L=r.json||[];
      const g=L.find(x=>x.files&&x.files[FILE]);if(g)return g.id;if(L.length<100)break}return null}
  // the cloud copy: {body, hash, etag} or null when there is none yet; 'same' when it has not changed since the last read
  async function pull(){const c=cfg();if(!c.gist){const id=await findGist();if(!id)return null;setCfg({gist:id})}
    // a copy read earlier but not put in place yet (S.held, in memory only) is asked for with its own tag, so waiting
    // for a sheet to close re-reads only a few bytes; after a reload the tag is gone and the copy is read again
    const H=S.held,tag=S.cloud?cfg().etag||(H&&H.etag):''; // read in full once when the sheet has nothing to show yet
    let r;try{r=await gh('GET','/gists/'+cfg().gist,null,tag?{'If-None-Match':tag}:null)}
    catch(e){if(/返回 404/.test(e.message)){setCfg({gist:'',etag:''});S.held=null;return null}throw e}
    if(r.status===304)return cfg().etag||!H?'same':H.remote;
    S.held=null;
    const f=r.json.files&&r.json.files[FILE];if(!f)return null;
    let text=f.content;if(f.truncated&&f.raw_url){const raw=await fetch(f.raw_url,{cache:'no-store'});text=await raw.text()}
    const env=JSON.parse(text);setCfg({etag:r.etag||''});S.cloud=Object.assign(stats(env.body),{device:env.device||'',at:env.at||0,ver:env.ver||''});setCfg({cloud:S.cloud});
    return{body:env.body,hash:env.hash,device:env.device,at:env.at}}
  // 接触过 / 熟 over the words this device studies, counted the same way as the home page
  function stats(body){try{const d=body&&body.data||{},r=d['pte-quiz-rec']||{},kn=d['pte-known']||{},M=body&&body.stores&&body.stores.memory||{};
      const ws=window.VOCAB&&VOCAB.allWords?VOCAB.allWords():Object.keys(r);let seen=0,ok=0;
      for(const w of ws){const m=M[w];if(r[w]||(m&&(m.s||m.l))||kn[w])seen++;if(kn[w]||(r[w]&&(r[w].b||0)>=4))ok++}
      return{seen,ok,rec:Object.keys(r).length}}catch(e){return{seen:0,ok:0,rec:0}}}
  // what changed against the last uploaded copy (kept in memory for the sync sheet / tests)
  function note(why,body){const p=S.lastBody,d=[];if(p){for(const k of new Set([...Object.keys(p.data),...Object.keys(body.data)]))if(k!=='sync-mt'&&!M().same(p.data[k],body.data[k]))d.push(k);
      for(const st in body.stores)for(const k of new Set([...Object.keys(p.stores[st]||{}),...Object.keys(body.stores[st]||{})]))if(!M().same((p.stores[st]||{})[k],(body.stores[st]||{})[k]))d.push(st+'.'+k)}
    S.log.unshift(new Date().toTimeString().slice(0,8)+' '+why+' 上传 '+(p?d.slice(0,6).join(',')||'（仅时间戳）':'全部'));S.log.length=Math.min(S.log.length,20);S.lastBody=body}
  async function push(body,why){body=M().strip(body);const text=M().stable(body),hash=await sha(text),c=cfg();
    const at=Date.now(),content=JSON.stringify({schema:'ciling-sync-1',device:c.device||'',ver:window.APP_VER||'',at,hash,body});
    if(!c.gist){const r=await gh('POST','/gists',{description:DESC,public:false,files:{[FILE]:{content}}});setCfg({gist:r.json.id,etag:''})}
    else await gh('PATCH','/gists/'+c.gist,{files:{[FILE]:{content}}});
    note(why||'',body);setCfg({hash,etag:'',pushAt:at,hold:0,holdN:0});S.owe=0;S.cloud=Object.assign(stats(body),{device:c.device||'',at,ver:window.APP_VER||''});setCfg({cloud:S.cloud});return hash}
  // uploads during study are spaced out (GAP); leaving the app, 立即同步 and connecting go out sooner
  const urgent=why=>/^(button|connect|hide)/.test(why||'');
  function wait(why){const gap=urgent(why)?(/^hide/.test(why)?GAP_HIDE:0):GAP;return Math.max(0,(cfg().pushAt||0)+gap-Date.now())}
  // upload now, or remember that this device owes an upload and come back when the gap is over
  async function upload(body,why){const w=wait(why);if(w>0){S.owe=Date.now()+w;later(w+200);return false}await push(body,why);return true}

  /* ---------- one sync round ---------- */
  // reloading is safe when no answer is waiting to be settled and no battle, reward card or sheet is on screen
  const safe=()=>!(window.CilingStore&&CilingStore.pending)&&!document.querySelector('.gm-combat,.gm-modal,.qz-pick,.gm-skpop,#studyHall');
  async function syncNow(why){const c=cfg();if(!c.token||!window.CilingStore||!M())return;
    if(S.busy){S.again=true;return}
    // GitHub asked this device to pause: wait it out (立即同步 tries once anyway)
    if((c.hold||0)>Date.now()&&why!=='button'){if(!S.timer)later(c.hold-Date.now()+500);return}
    S.busy=true;
    try{
      // after a local commit: if the uploadable part did not change since the last sync, there is nothing to do
      if(why==='change'&&Date.now()-(S.lastPull||0)<25000){const h=await sha(M().stable(M().strip(await CilingStore.syncSnapshot())));if(h===cfg().hash)return}
      const remote=await pull();S.lastPull=Date.now();
      const local=await CilingStore.syncSnapshot();
      let body=local;
      if(remote&&remote!=='same'){
        const r=M().merge(local,remote.body,cfg().base||null);body=r.snap;
        if(r.dataChanged||r.writes.length){
          const mine=M().stable(M().strip(r.snap))!==M().stable(remote.body); // the merge holds progress the cloud lacks
          if(!safe()){
            // an answer, battle or sheet is open, so the merged copy cannot be put in place yet; this device's progress
            // still goes up (merged with the cloud's), and the next round applies it here
            S.status='另一台设备有新进度，等这一步做完就同步';S.held={etag:cfg().etag,remote};setCfg({etag:''});
            if(mine&&wait(why)===0)await push(r.snap,why+'/合并（本机稍后载入）');later(5000);return}
          S.held=null;CilingStore.syncApply(r.snap.data,r.writes);await CilingStore.whenDurable();
          setCfg(Object.assign({last:Date.now(),base:r.base},remote.device&&remote.device!==cfg().device?{from:remote.device}:{}));
          // after the reload the start-up round uploads it if the gap is not over yet
          if(mine&&wait(why)===0)await push(r.snap,why+'/合并');
          S.status='已同步';toast('☁️ 已同步另一台设备的进度',2000);setTimeout(()=>location.reload(),700);return}
        // same content, only the change times differ: take the merged times quietly (no reload), or the two devices
        // would keep uploading their own times to each other
        if(!M().same(r.snap.data['sync-mt'],local.data['sync-mt']))CilingStore.ls.set('sync-mt',r.snap.data['sync-mt']);
      }
      const text=M().stable(M().strip(body)),hash=await sha(text);S.local=stats(body);
      let sent=true;
      if(remote==='same'?hash!==cfg().hash:(!remote||hash!==remote.hash))sent=await upload(body,why);else{setCfg({hash});S.owe=0}
      if(remote&&remote!=='same'&&!S.lastBody)S.lastBody=M().strip(body);
      // the base of the next 3-way merge is the copy both sides share: only move it once this device's copy is up
      setCfg(Object.assign({err:'',hold:0,holdN:0},sent?{last:Date.now(),base:M().baseOf(body.data)}:{}));
      S.status=sent?'已同步':'本机有新进度，稍后上传';S.lastErr='';
    }catch(e){S.lastErr=e.message||String(e);setCfg({err:S.lastErr});S.status=e.hold?'暂停上传':'同步失败';if(e.auth)setCfg({etag:''});
      if(e.hold&&!S.timer)later(Math.max(1000,(cfg().hold||0)-Date.now()+500))}
    finally{S.busy=false;if(S.again){S.again=false;later(1500)}render()}}
  function later(ms){clearTimeout(S.timer);S.timer=setTimeout(()=>{S.timer=0;syncNow('later')},ms)}

  /* ---------- schedule ---------- */
  function start(){if(!cfg().token)return;
    later(1200);if(S.started)return;S.started=true;
    window.addEventListener('ciling-durable',()=>{if(cfg().token&&!S.timer)S.timer=setTimeout(()=>{S.timer=0;syncNow('change')},4000)});
    document.addEventListener('visibilitychange',()=>{if(!cfg().token)return;if(document.hidden)syncNow('hide');else later(300)});
    clearInterval(S.poll);S.poll=setInterval(()=>{if(cfg().token&&!document.hidden)syncNow('poll')},30000)}

  /* ---------- sheet ---------- */
  const CSS=`.sy-pick{position:fixed;inset:0;z-index:9100;background:rgba(10,8,20,.5);display:flex;align-items:flex-end;justify-content:center}
.sy-in{background:var(--bg,#fbe9dc);width:min(520px,100%);max-height:92vh;overflow:auto;border-radius:22px 22px 0 0;padding:16px 16px calc(18px + env(safe-area-inset-bottom))}
.sy-h{display:flex;align-items:center;justify-content:space-between;font:800 17px "Noto Sans SC",sans-serif}
.sy-h button{border:0;background:var(--chip,#f3dccb);border-radius:16px;width:32px;height:32px;font-size:15px}
.sy-box{background:var(--card,#fff);border-radius:14px;padding:12px;margin-top:10px;font:500 13.5px/1.6 "Noto Sans SC",sans-serif;color:var(--ink,#222)}
.sy-box ol{margin:4px 0 0;padding-left:20px}.sy-box small{color:var(--sub,#7a6a5f)}
.sy-in input{width:100%;box-sizing:border-box;height:42px;border-radius:12px;border:2px solid var(--line,#ecd6c6);padding:0 10px;font:500 14px Inter,sans-serif;margin-top:8px;background:#fff}
.sy-row{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}.sy-row button{flex:1 1 auto;min-width:0;height:42px;border:0;border-radius:21px;font:700 14px "Noto Sans SC",sans-serif;background:var(--chip,#f3dccb);color:var(--ink,#222);padding:0 14px}
.sy-row button.pri{background:var(--blue,#1f5fd1);color:#fff}.sy-err{color:#c0392b}.sy-ok{color:#1f7a3a}`;
  let box=null;
  function open(){if(!document.getElementById('syCss')){const st=document.createElement('style');st.id='syCss';st.textContent=CSS;document.head.appendChild(st)}
    close();box=document.createElement('div');box.className='sy-pick';document.body.appendChild(box);
    box.addEventListener('click',e=>onClick(e).catch(err=>message('操作失败：'+err.message)));
    box.addEventListener('change',async e=>{if(!e.target.matches('[data-file]'))return;
      const panel=box,file=e.target.files[0];clearConfirmation();if(!file)return;
      message('正在读取 '+file.name);
      try{await inspect(await file.text(),panel)}catch(err){message('读取失败：'+err.message)}finally{e.target.value=''}
    });render()}
  function close(){if(box){if(box.downloadURL)URL.revokeObjectURL(box.downloadURL);box.remove();box=null}}
  const when=t=>{if(!t)return '还没有';const s=Math.round((Date.now()-t)/1000);return s<60?'刚刚':s<3600?Math.floor(s/60)+' 分钟前':new Date(t).toLocaleString()};
  function render(){if(!box||box.dataset.transfer)return;const c=cfg();
    box.innerHTML=`<div class="sy-in"><div class="sy-h">存档与同步<button data-x>✕</button></div>${c.token?`
      <div class="sy-box">${c.err?'GitHub 同步需要处理':c.last?'已连接 GitHub':'GitHub 连接待验证'}${c.login?' 账号 <b>'+esc(c.login)+'</b>':''}。在另一台设备上填同一个令牌，两台就共用一份进度。<br>
        本机名称 <b>${esc(c.device||'')}</b> · 上次同步 <b>${when(c.last)}</b>${c.from?` · 刚从“${esc(c.from)}”同步过来`:''}<br>
        ${S.busy?'<span>同步中…</span>':c.err?`<span class="sy-err">${esc(c.err)}</span>`:S.owe>Date.now()?`<span>本机有新进度，约 ${Math.ceil((S.owe-Date.now())/1000)} 秒后上传（学习时最多两分钟传一次，离开 App 时马上传）</span>`:'<span class="sy-ok">自动同步已开启：学习时每两分钟上传一次，离开 App 时马上上传；打开 App 和每 30 秒检查一次。</span>'}</div>
      ${S.cloud||S.local?`<div class="sy-box"><b>两边的进度</b><br>
        ${S.local?`本机：接触过 <b>${S.local.seen}</b> 词 · 熟 <b>${S.local.ok}</b>`:'本机：还没比较'}<br>
        ${S.cloud?`云端：接触过 <b>${S.cloud.seen}</b> 词 · 熟 <b>${S.cloud.ok}</b> · ${when(S.cloud.at)}由“${esc(S.cloud.device||'?')}”${S.cloud.ver?'（'+esc(S.cloud.ver)+'）':''}上传`:'云端：还没读取'}<br>
        <small>两台设备都同步过之后，两行的数字应该一样。不一样时点“立即同步”；还不一样，请截图这一页。</small></div>`:''}
      <div class="sy-row"><button class="pri" data-now>立即同步</button><button data-off>本机断开</button></div>
      <div class="sy-box"><small>合并规则：单词记录按最近一次复习逐词合并；词灵取等级、星级、进化更高的一份；灵石、钥匙等以较新的一台为准。断开只影响本机，云端存档保留。</small></div>`:`
      <div class="sy-box">此网址会自动保存本机进度。需要跨设备时，可用你的 GitHub 账号保存一份云端进度，手机和平板随时同步。只需要做一次：<ol>
        <li>点下面按钮打开 GitHub，确认只勾了 <b>gist</b>，有效期可以选 No expiration，点最下面的 Generate token。</li>
        <li>复制生成的令牌（ghp_ 开头），粘贴到下面，点“连接”。</li>
        <li>在另一台设备上粘贴同一个令牌。</li></ol>
        <small>令牌只存在本机，只能读写你的 Gist，不能访问你的代码仓库。</small></div>
      <div class="sy-row"><button data-new>打开 GitHub 生成令牌</button></div>
      <input id="syTok" type="password" autocomplete="off" placeholder="粘贴令牌 ghp_…">
      <input id="syDev" placeholder="给这台设备起个名字，如：手机" value="${esc(c.device||(/Tablet|iPad/i.test(navigator.userAgent)||Math.min(screen.width,screen.height)>=600?'平板':'手机'))}">
      ${c.err?`<div class="sy-box sy-err">${esc(c.err)}</div>`:''}
      <div class="sy-row"><button class="pri" data-go>连接</button></div>`}
      <div class="sy-box"><b>手动备份</b><br><small>更新 App 时直接覆盖安装就会保留存档，不要先卸载。想多一份保险，可以把整个存档复制成一段文字，存到备忘录或发给自己；需要时粘贴回来恢复。</small>
        <div class="sy-row"><button data-export>下载完整存档</button><button data-import>从文件恢复</button><button data-bk>复制存档</button><button data-rs>粘贴恢复</button></div>
        <p data-msg role="status" aria-live="polite"></p><a data-save hidden download>保存 JSON 文件</a>
        <label hidden data-chooser>选择存档文件<input type="file" data-file accept=".json,.txt,application/json,text/plain"></label>
        <button data-confirm hidden>确认替换本机进度</button>
        <textarea id="syRs" style="display:none;width:100%;box-sizing:border-box;height:90px;margin-top:8px;border-radius:12px;border:2px solid var(--line,#ecd6c6);padding:8px;font:12px monospace" placeholder="把之前复制的存档文字粘贴到这里，再点一次“粘贴恢复”"></textarea></div></div>`}
  function message(text){if(box)box.querySelector('[data-msg]').textContent=text}
  function clearConfirmation(){box.incoming=null;box.querySelector('[data-confirm]').hidden=true}
  async function inspect(raw,panel){
    let j;try{j=JSON.parse(raw)}catch(e){throw Error('文件不完整，请重新导出')}
    if(j && j.body && j.hash && await sha(M().stable(j.body))===j.hash)j={schema:'ciling-backup-1',at:j.at,snap:j.body};
    const obj=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
    if(!j||j.schema!=='ciling-backup-1'||!obj(j.snap)||!obj(j.snap.data)||!Object.keys(j.snap.data).some(k=>k.startsWith('pte-'))||!obj(j.snap.stores)||!['books','senses','memory','evidence'].every(k=>obj(j.snap.stores[k])))throw Error('缺少完整词灵存档');
    if(box!==panel)return;
    box.incoming=j;box.querySelector('[data-confirm]').hidden=false;
    message('已读取 '+new Date(j.at).toLocaleString()+' 的进度，钥匙 '+((j.snap.data['pte-game']||{}).keys||0)+'。请核对后确认替换。')
  }
  async function onClick(e){const t=e.target;
    if(t===box||t.closest('[data-x]')){close();return}
    if(t.closest('[data-new]')){const u='https://github.com/settings/tokens/new?scopes=gist&description=PTEVocab%20sync';
      // in the app a normal link opens the phone's browser; on the web page it opens a new tab
      if(window.PTEApp){const a=document.createElement('a');a.href=u;document.body.appendChild(a);a.click();a.remove()}else window.open(u,'_blank');return}
    if(t.closest('[data-export]')){
      box.dataset.transfer='1';message('正在生成完整存档…');const panel=box,snap=await CilingStore.syncSnapshot();if(box!==panel)return;
      const at=Date.now(),blob=new Blob([JSON.stringify({schema:'ciling-backup-1',at,snap})],{type:'application/json'});
      if(window.PTEApp&&PTEApp.saveBackup){PTEApp.saveBackup(await blob.text());message('请在系统文件窗口选择保存位置。');return}
      if(box.downloadURL)URL.revokeObjectURL(box.downloadURL);
      const link=box.querySelector('[data-save]');link.href=box.downloadURL=URL.createObjectURL(blob);link.download='ciling-'+at+'.json';link.hidden=false;
      message('已准备好 '+Math.ceil(blob.size/1024)+' KB，请点下方“保存 JSON 文件”。');return}
    if(t.closest('[data-import]')){box.dataset.transfer='1';clearConfirmation();box.querySelector('[data-chooser]').hidden=false;
      message('请点下方“选择文件”，选好后会显示备份时间。');return}
    if(t.closest('[data-bk]')){const snap=await CilingStore.syncSnapshot();const text=JSON.stringify({schema:'ciling-backup-1',at:Date.now(),snap});
      let ok=false;try{await navigator.clipboard.writeText(text);ok=true}catch(e){try{const ta=document.createElement('textarea');ta.value=text;document.body.appendChild(ta);ta.select();ok=document.execCommand('copy');ta.remove()}catch(e2){}}
      toast(ok?`存档已复制（${Math.round(text.length/1024)} KB），粘贴到备忘录保存`:'复制失败，请稍后再试',2600);return}
    if(t.closest('[data-rs]')){const ta=box.querySelector('#syRs');if(ta.style.display==='none'){ta.style.display='block';ta.focus();return}
      box.dataset.transfer='1';clearConfirmation();await inspect(ta.value.trim(),box);return}
    if(t.closest('[data-confirm]')){const j=box.incoming;if(!j)return;clearConfirmation();message('正在恢复，请稍候…');
      const before=await CilingStore.syncSnapshot(),writes=[];
      for(const st of Object.keys(before.stores)){
        const incoming=j.snap.stores&&j.snap.stores[st];
        if(!incoming||typeof incoming!=='object'||Array.isArray(incoming)){toast('备份缺少完整资料，请重新复制');return}
        for(const k of Object.keys(before.stores[st]))if(!Object.hasOwn(incoming,k))writes.push([st,k,undefined]);
        for(const k of Object.keys(incoming))writes.push([st,k,incoming[k]]);
      }
      CilingStore.syncApply(j.snap.data,writes);await CilingStore.whenDurable();setCfg({base:null});message('已恢复，正在重新载入');setTimeout(()=>location.reload(),800);return}
    if(t.closest('[data-now]')){setCfg({etag:''});syncNow('button');render();return}
    if(t.closest('[data-off]')){localStorage.removeItem(CFG);render();toast('本机已断开云同步');return}
    if(t.closest('[data-go]')){const tok=(box.querySelector('#syTok').value||'').trim(),dev=(box.querySelector('#syDev').value||'').trim()||'设备';
      if(!tok){toast('先粘贴令牌');return}
      setCfg({token:tok,device:dev,gist:'',etag:'',hash:'',err:'',last:0,login:'',from:'',base:null});t.disabled=true;t.textContent='连接中…';
      try{const u=await gh('GET','/user');setCfg({login:u.json&&u.json.login||''});start();await syncNow('connect');
        if(!cfg().err)toast('☁️ 云同步已连接',2000)}
      catch(err){setCfg({err:err.message||String(err)});if(!err.auth)start()}
      render()}}

  window.SYNC={open,syncNow,start,get status(){return S.status},_S:S,_cfg:cfg};
  if(window.__pteReady)start();else window.addEventListener('pte-ready',start,{once:true});
})();
