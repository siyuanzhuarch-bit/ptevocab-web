/* 3.11.5 词根: one reading of a word's roots, used by the quiz, the word page, 随身听, 研习阁 and the dictionary.
   parse(rt,word) → {kind,parts:[{t,m,k,key}],note,tag}
     k     p prefix · r root · w a word of its own used as the base (原词, no meaning given) · s suffix · x a piece that only joins or ends the word
     m     meaning; for prefixes and suffixes left blank by the source it comes from affix.js (the dictionary's own data)
     key   the page of words that share it (DICT.openRoot), when there is one
     kind  root  the split carries meaning
           memo  not a root: a spelling hint (联想) or a related word (同族、来源)
           none  the source only cuts the word up, with nothing that means anything: not shown as roots */
(function(root){
const F=()=>root.AFFIX||{p:{},s:{},w:[],r:{},k:[]};let KEYS=null;
const sets=()=>{const f=F();if(!KEYS||KEYS.f!==f)KEYS={f,k:new Set(f.k),w:new Set(f.w)};return KEYS},has=k=>sets().k.has(k),isWord=t=>sets().w.has(t);
const PIECE=/^((?:\([a-z]\))?[A-Za-zé'-]+)(?:\(([^()]*)\))?$/;
// the meaning of an ending: listed itself, or a listed one behind a joining letter or two (it+or, i+ence)
function ending(t){const s=F().s;if(s[t])return s[t];for(let i=1;i<=2;i++)if(t.length-i>=2&&s[t.slice(i)]&&!/^(ed|es|en|er|an|al)$/.test(t.slice(i)))return s[t.slice(i)];return ''}
// blanks that end like a suffix without being one, or whose suffix has another sense there (urban-, hinder)
const SKIP=new Set(['bine','line']),pos=w=>{const e=root.PTE&&PTE.D&&PTE.D.W&&PTE.D.W[w];return e?(/^\s*([a-z]+)\./.exec(String(e[2]))||[])[1]||'':''},verb=w=>/^v/.test(pos(w));
// the source has il- as 不 here, which is the other il- (in-: light upon)
const FIX={illustrious:'il(在…上)+lustr(光亮)+ious'};
function parse(rt,word){if(FIX[word])rt=FIX[word];
  const none={kind:'none',parts:[],note:'',tag:''};if(!rt)return none;let raw,note='',tag='';
  if(typeof rt==='string'){let s=rt;const m=/^(联想|[A-Za-z][A-Za-z' -]*)：(.+)$/.exec(s);if(m){tag=m[1];s=m[2]}
    const [l,...x]=s.split(' → ');note=x.join(' → ');const ps=l.split('+').map(v=>PIECE.exec(v.trim()));
    if(tag==='联想'||ps.some(v=>!v)||ps.length<2&&!ps[0][2])return{kind:'memo',parts:[],note:s,tag:tag||''};
    raw=ps.map((v,i)=>[v[1],v[2]||'',''])}
  else{raw=rt.filter(x=>x[2]!=='n').map(x=>x.slice());const n=rt.find(x=>x[2]==='n');note=n?n[1]:''}
  const f=F(),N=raw.length,parts=raw.map(([t,m,k],i)=>{const l=t.toLowerCase().replace(/[()]/g,'');
    if(!k){const later=raw.slice(i+1).some(y=>y[1]);k=N>1&&i<N-1&&f.p[l]&&(later||!i)?'p':i&&(m?f.s[l]&&raw.slice(0,i).some(y=>y[1]&&!f.p[y[0].toLowerCase()]||isWord(y[0].toLowerCase())):ending(l))?'s':'r'}
    let at='';
    if(!m){const left=i<N-1&&!raw.slice(0,i).some(y=>y[1]&&y[2]!=='p');
      if(f.p[l]&&l!=='a'&&N>1&&(k==='p'||left&&!isWord(l))){m=l==='ex'?'出':f.p[l];k='p'} // ex- as 前任 is only written with a hyphen
     
      else if(i&&!SKIP.has(l)&&ending(l)&&!isWord(l)&&!(/^(er|or|ish|al|ant|ent|ive|y)$/.test(l)&&verb(word))&&!(l==='ine'&&!/^a/.test(pos(word)))&&!(l==='an'&&i<N-1)){m=ending(l);k='s'}
      else if(f.r[l]){m=f.r[l][0];at=f.r[l][1];k='r'}
      else k=isWord(l)?'w':'x'}
    const key=at||(k==='p'?l+'-':l);return{t,m,k,key:(k==='p'||k==='r')&&has(key)?key:''}});
  const solid=parts.filter(p=>p.k==='w'||p.k==='r'&&p.m),loose=parts.filter(p=>p.k==='x').reduce((a,p)=>a+p.t.length,0);
  // a prefix alone is enough only when next to nothing is left unexplained (uni+que)
  if(!solid.length&&!(parts.some(p=>p.k==='p')&&loose<=3))return{...none,note};
  return{kind:'root',parts,note,tag}}
// one line of text: re-(回、再) + new(新) + -able(能…的)
const show=p=>p.k==='p'?p.t+'-':p.k==='s'?'-'+p.t:p.t;
const text=(rt,w)=>{const r=parse(rt,w);return r.kind==='root'?r.parts.map(p=>show(p)+(p.m?`(${p.m})`:'')).join(' + ')+(r.note?' → '+r.note:''):r.kind==='memo'?(r.tag?r.tag+'：':'')+r.note:''};
const api={parse,ending,show,text};if(typeof module!=='undefined')module.exports=api;root.ROOTP=api;
})(typeof window!=='undefined'?window:globalThis);
