// Independent exam-oriented probes. Normal quiz answers never grade these cards.
(function () {
  'use strict';
  const KEY = 'pte-ability';
  const HOUR = 3600000;
  const contexts = [
    ['transforms into', 'At high pressure, the material transforms ___ a denser crystal.', 'into', 'from|over|through'],
    ['construct an argument', 'In the final paragraph, use the evidence to construct an ___ for restoring the wetland.', 'argument', 'inventory|instrument|interval'],
    ['in greater depth', 'The first survey was brief. A second interview explored the issue in greater ___.', 'depth', 'height|width|length'],
    ['other than', 'The sealed room contained nothing other ___ a single wooden chair.', 'than', 'as|with|by'],
    ['contribute to', 'Poor drainage and heavy traffic both contribute ___ the rapid erosion of the path.', 'to', 'at|from|about'],
    ['on the move', 'The tracking data show that the herd is constantly on the ___, rarely staying in one valley for two days.', 'move', 'edge|fence|rise'],
    ['in detail', 'The appendix describes each sampling step in ___, down to the temperature of the water.', 'detail', 'advance|return|turn'],
    ['thanks to', 'The lost recordings were recovered thanks ___ a backup made the previous evening.', 'to', 'at|with|by'],
    ['such as', 'Some coastal habitats, such ___ salt marshes, store carbon in deep sediments.', 'as', 'for|with|by'],
    ['be likely to', 'Without improved insulation, tenants would be likely ___ spend more on heating.', 'to', 'for|of|at'],
    ['torn between', 'With only one grant available, the panel was torn ___ funding the clinic and repairing the bridge.', 'between', 'across|among|through'],
    ['in quest of', 'The expedition travelled north in quest ___ a shorter route through the ice.', 'of', 'on|from|at']
  ];
  const read = () => PTE.LS.get(KEY, {});
  const normalized = s => s.trim().toLowerCase().replace(/’/g, "'").replace(/\s+/g, ' ');
  function candidates(mode) {
    if (mode === 'context') return contexts.filter(x => VOCAB.fxOf(x[0])).map(x => ({w:x[0], text:x[1], answer:x[2], options:[x[2]].concat(x[3].split('|'))}));
    const words = new Set([].concat(PTE.D.L.WFD || [], VOCAB.lemmas('m-we')));
    return Array.from(words).filter(w => /^[a-z][a-z '-]+$/i.test(w)).map(w => ({w,answer:w}));
  }
  function select(mode, used) {
    const now = Date.now(), cards = read(), main = PTE.LS.get('pte-quiz-rec', {});
    const rows = candidates(mode).filter(q => !used.has(q.w));
    // Delay first checks after recent instruction. Untaught words are voluntary diagnostics.
    const ready = rows.filter(q => {
      const card = cards[mode + '/' + q.w], word = main[q.w];
      if(word && now-(word.t||word.last||0)<20*HOUR && (!card||card.st==='review'))return false;
      return !card || card.due<=now;
    });
    // Due probes, then previously encountered words, then optional first diagnostics.
    const rank = q => cards[mode + '/' + q.w] ? 0 : main[q.w] || PTE.known[q.w] ? 1 : 2;
    shuffle(ready);
    ready.sort((a,b) => rank(a)-rank(b) || (rank(a)===0 ? cards[mode+'/'+a.w].due-cards[mode+'/'+b.w].due : 0));
    return ready[0];
  }
  function shuffle(items) {
    for(let i=items.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[items[i],items[j]]=[items[j],items[i]]}
    return items;
  }
  function save(id, correct, expected) {
    return CilingStore.atomic(() => {
      const cards=read(), old=cards[id];
      if ((old && old.last || 0) !== expected) return false;
      cards[id]=PLAN.grade(old,correct?3:1,Date.now()).card;
      PTE.LS.set(KEY,cards);
      return true;
    });
  }
  function open() {
    if(!window.VOCAB || !VOCAB.ready) {PTE.toast('词库正在载入');return}
    const panel=document.createElement('div');
    panel.className='qz-pick';panel.style.zIndex='9000';
    panel.innerHTML='<div class="qz-pk pl-sheet" role="dialog" aria-label="能力自测"><div class="qz-pkh">能力自测<button data-close aria-label="关闭">✕</button></div><div data-body></div></div>';
    document.body.appendChild(panel);
    const body=panel.querySelector('[data-body]'), used=new Set();
    const esc=PTE.esc;
    let mode, total=0, hits=0;
    const close=()=>{PTE.stopSay();panel.remove()};
    panel.onclick=e=>{if(e.target===panel||e.target.closest('[data-close]'))close()};
    body.innerHTML='<p>每组最多 3 题，单独安排下次复习。可随时退出。</p><div class="pl-opts"><button class="ib pri" data-ability-mode="spell">听词独立拼写</button><button class="ib" data-ability-mode="context">FIB 新语境填空</button></div>';
    body.onclick=e=>{const b=e.target.closest('[data-ability-mode]');if(b){mode=b.dataset.abilityMode;next()}};
    function next(){
      const q=total<3&&select(mode,used);
      if(!q){body.innerHTML='<p>'+ (total?'本组首答正确 '+hits+' / '+total+'。':'当前没有可测的词，请在下次复习时再来。')+'</p><button class="ib pri" data-close>返回首页</button>';return}
      used.add(q.w);
      const id=mode+'/'+q.w, old=read()[id], expected=old&&old.last||0;
      const shown=PTE.LS.get('pte-context-shown',{}),seen=!!shown[id]||!!old;
      if(mode==='context'&&!seen){shown[id]=Date.now();PTE.LS.set('pte-context-shown',shown)}
      const buttons=mode==='context'?shuffle(q.options.slice()).map(x=>'<button class="ib" data-choice="'+esc(x)+'">'+esc(x)+'</button>').join(' '):'';
      body.innerHTML='<p>'+ (total+1)+' / 3 · '+(mode==='spell'?'听词拼写':seen?'语境复习':'首次新语境')+'</p>'+
        (mode==='spell'?'<button class="ib" data-audio>播放单词</button> <span data-status></span><p><input aria-label="英文拼写" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="输入听到的单词" style="width:100%;padding:10px"></p><button class="ib pri" data-submit>提交拼写</button>':'<p lang="en">'+esc(q.text)+'</p>'+buttons)+
        ' <button class="ib" data-forget>想不起来</button> <button class="ib" data-skip>跳过</button>';
      let done=false,heard=mode!=='spell';
      const input=body.querySelector('input');
      async function play(){
        const b=body.querySelector('[data-audio]'),status=body.querySelector('[data-status]');
        if(!b||b.disabled)return;
        b.disabled=true;status.textContent='播放中…';
        try{heard=(await PTE.sayOnce('snd',q.w,b))||heard}finally{b.disabled=false;status.textContent=heard?'可重听':'未能播放，可重试或跳过'}
      }
      function submit(value){
        if(done)return;
        if(!heard){PTE.toast('请先完整播放单词');return}
        const ok=normalized(value)===normalized(q.answer);
        try{if(!save(id,ok,expected)){PTE.toast('这张卡已更新');next();return}}catch(e){PTE.toast('保存失败，可重新提交');return}
        done=true;
        const failed=()=>{done=false;PTE.toast('未保存，请再答一次')};
        window.addEventListener('ciling-rollback',failed,{once:true});
        CilingStore.whenDurable().then(()=>{
        window.removeEventListener('ciling-rollback',failed);
        total++;if(ok)hits++;
        body.innerHTML='<p>'+ (ok?'首答正确':'本次未能独立答出')+'</p><p lang="en"><b>'+esc(q.answer)+'</b></p>'+
          (q.text?'<p lang="en">'+esc(q.text.replace('___',q.answer))+'</p>':'')+'<button class="ib pri" data-next>'+ (total===3?'查看结果':'下一题')+'</button>';
        });
      }
      body.onclick=e=>{
        const b=e.target.closest('button');if(!b)return;
        if(b.hasAttribute('data-audio'))play();
        else if(b.hasAttribute('data-choice'))submit(b.dataset.choice);
        else if(b.hasAttribute('data-submit')&&input.value.trim())submit(input.value);
        else if(b.hasAttribute('data-forget'))submit('');
        else if(b.hasAttribute('data-next')||b.hasAttribute('data-skip')){PTE.stopSay();next()}
      };
      if(input)input.onkeydown=e=>{if(e.key==='Enter'&&input.value.trim())submit(input.value)};
    }
  }
  window.PTECheck={open};
})();
