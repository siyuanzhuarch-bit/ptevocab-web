/* 3.14.0 研习阁的思维导图: the topic on the left, its points as branches on the right. It stands between the top of the screen and
   the question, where there used to be an empty gap, and fills up as the question is answered, so a topic always has the same shape.
   A branch has a picture, a few Chinese words (the topic's own 中文事实链, one link per point) and the sentence with its key phrase
   in blue (lesson-v1). When room is short the sentence gives way to the key phrase. Pictures are emoji chosen by Claude as
   memory hooks: [topic, point 1, 2, 3]; they say nothing the material does not say. No sentence is written here. */
(function(){
'use strict';
const SST={
111009:['🧬','🐒','💾','🦠'],111013:['🌞','💊','🏝️','❄️'],111026:['🌌','🎭','🔄','🔭'],111043:['⚠️','🤕','💥','🛡️'],111046:['🦌','🍖','🐟','📷'],
111047:['💥','⏳','⭐','🔮'],111050:['🐝','📉','🌼','💪'],111053:['🛍️','💰','🏠','🧻'],111054:['💊','👶','🤧','🩺'],111072:['🌦️','💣','🎲','🌧️'],
111093:['👶','🤱','⏱️','😊'],111100:['🐵','⚖️','🧠','🙅'],111107:['🌍','📶','🏮','🎬'],111110:['📰','🌐','⚡','📹'],111111:['🦘','🏜️','📈','✈️'],
111112:['👔','🎓','🗺️','📚'],111114:['💳','🎁','🚫','💸'],111116:['💻','🐣','💾','🚀'],111121:['🥫','🧊','🔌','🛒'],111123:['🧪','✂️','🧬','🏭'],
111126:['📋','🌐','💨','🎭'],111127:['🔤','🌏','🏰','👎'],111129:['💡','🤷','🔐','🦋'],111134:['💧','♻️','🏭','🚿'],111136:['🧒','🎓','🕔','🤔'],
111143:['🧲','🏖️','🙅','😌'],111147:['🏢','🧩','📚','🔓'],111184:['👜','💎','☕','🤷'],111185:['🎭','👥','🎢','😌'],111186:['👩‍💼','🎬','🧔','👑'],
111189:['🎬','📖','🤝','🧠'],111195:['👑','🗡️','🥀','🧬'],111196:['🤖','📈','😟','🛠️'],111199:['🔷','🗿','🕵️','🎨'],111206:['🎣','👀','❤️','📊'],
111260:['💃','💬','🌻','🔊'],111266:['📜','🔍','🖼️','🤔'],111021:['🏫','🎓','🏁','💰'],111024:['🌐','🚢','🏭','🔗'],111049:['🏋️','🥗','⚖️','🍰'],
111059:['🧠','🦴','🗺️','🔬'],111062:['💷','💰','🌾','📊'],111064:['🏪','😷','📜','🤲'],111092:['🏥','🍃','🌳','👩‍⚕️'],111096:['🗞️','📉','💸','📱'],
111097:['🚗','⛽','🤖','✋'],111103:['😱','🚨','🧠','🥊'],111122:['🏛️','🌱','⚔️','⛺'],111128:['🌾','🚨','👨‍👩‍👧‍👦','🌍'],111130:['🏚️','🏛️','🦎','🤝'],
111131:['😠','👁️','😡','🛡️'],111135:['🌏','🤨','🚚','🔗'],111139:['📖','💬','💡','⚖️'],111146:['⚙️','🏆','❌','🧵'],111181:['🧳','🏜️','🚢','🌏'],
111183:['📈','🏭','💰','💸'],111194:['📄','📉','✏️','🙌'],111202:['📣','🥇','🔬','🧰'],111219:['✊','🕊️','💔','⛓️']};
const WE={101030:'🏬',101124:'🚌',101128:'🔌',101007:'🏖️',101138:'🏰',101039:'🩺',101132:'🕓',101140:'💰',101004:'🗳️',101015:'📣',101062:'🏡',101139:'🧒',101126:'⚖️',101127:'🧘',101013:'📺',101056:'🏢',101134:'🌟',101009:'📰',101123:'📱',101010:'📡',
101011:'🎧',101135:'⏳',101044:'🎒',101003:'📜',101042:'👨‍👧',101136:'🚙',101016:'🌡️',101055:'🌍',101012:'♻️',101005:'📝',101040:'🧪',101122:'🧭',101137:'🗣️',101143:'🤖',101006:'✈️',101028:'🎭',101043:'⏰'};
const SIDE={精神压力:'😣',就业机会:'💼',社会责任:'🤝',开阔视野:'🔭',职业前景:'📈',效率:'⚡',经济负担:'💸',环境:'🌳',工作积极性:'🔥',企业表现:'🏆',安全:'🦺',动手:'✋',动脑:'🧠',身体健康:'💪',生活成本:'🏷️',信息:'📡',灵活时间:'⏰',环境问题:'🏭',顾客忠诚度:'❤️',
陪伴:'👨‍👩‍👧',工作满意度:'😊',人身安全:'🚸',人类生存:'🌍',减排:'🌱',财政支持:'💰',低碳技术:'🔋',其他科目的学习时间:'📚',历史理解:'🏛️',时间管理:'🗓️',邮件提醒:'📧'};
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
const topicPic=id=>{const n=id.replace(/^\D+/,'');return id.startsWith('we:')?WE[n]||'':(SST[n]||[])[0]||''};
// the picture of a line of a 开刷 card, i: its place among the points
function linePic(c,l,i){if(c.section==='SST')return (SST[c.topic.slice(4)]||[])[i+1]||'';return l.k==='S'?'🚩':l.k[0]==='E'?'📌':SIDE[l.sideZh]||''}
// the sentence with its key phrase marked
function keyed(en,k){const i=k?en.toLowerCase().indexOf(k.toLowerCase()):-1;return i<0?esc(en):esc(en.slice(0,i))+'<strong>'+esc(en.slice(i,i+k.length))+'</strong>'+esc(en.slice(i+k.length))}
/* c: a 开刷 card. o: {keys: lines on the map (all when left out), got: lines put in place, miss, fresh: the one just placed, last: the one placed last,
   hole: the lines being asked, holeHtml, blind: without their sides, zh: with the short Chinese, full: with the whole Chinese too, pics: pictures on branches not filled yet,
   sides: 'WE: the two sides are known', root: html instead of picture and title, top: the topic above its branches instead of beside them, for much text, rec: an open-and-check list, where
   node(l,i) gives [class, attributes, body, picture?] of each branch} */
function map(c,o){
 const li=(cls,at,l,i,body,pic)=>'<li class="h'+i%5+' '+cls+(l.k[0]==='E'&&c.section==='WE'?' sub':'')+'" '+at+'>'+(pic?'<i class="pic">'+linePic(c,l,i)+'</i>':'')+body+'</li>';
 const got=o.got||[],name=(l,t)=>t?'<b><span class="lb">'+l.label+' · </span>'+t+'</b>':'<b>'+l.label+'</b>',side=l=>'<span lang="en">'+esc(l.side)+'</span>'+(o.zh?' '+esc(l.sideZh):'');
 const h=c.lines.map((l,i)=>{
  if(o.keys&&!o.keys.includes(l.k))return '';
  if(o.node){const r=o.node(l,i);return li(r[0],r[1],l,i,r[2],r[3])}
  if((o.hole||[]).includes(l.k)){const s=l.side&&!o.blind;return li('hole','',l,i,name(l,s?side(l):'')+(o.holeHtml||'<span class="q">？</span>'),o.pics||s)}
  if(got.includes(l.k))return li('got'+(!o.full&&l.k!==o.last?' brief':'')+((o.miss||[]).includes(l.k)?' mis':'')+(o.fresh===l.k?' in':''),'data-ln="'+i+'"',l,i,name(l,l.side?side(l):o.zh&&l.short?esc(l.short):'')+'<span lang="en"'+(l.key?' class="fl"':'')+'>'+keyed(l.en,l.key)+'</span>'+(l.key?'<span lang="en" class="key">'+esc(l.key)+'</span>':'')+(o.zh&&(o.full||!l.short)?'<small>'+esc(l.zh)+'</small>':''),true);
  return li('wait','',l,i,name(l,l.side&&o.sides?side(l):''),o.pics||l.side&&o.sides)}).join('');
 return '<div class="mm'+(c.section==='WE'?' we':'')+(o.top?' top':'')+'"><svg class="mm-w" aria-hidden="true"></svg><div class="mm-r">'+(o.root||'<i class="pic">'+topicPic(c.topic)+'</i><b lang="en">'+esc(c.titleEn)+'</b><small>'+esc(c.title)+'</small>')+'</div><ol class="sh-stk'+(o.rec?' rec':'')+'">'+h+'</ol></div>'}
/* the same in one row, for 带我学: [[picture, words, state]], state '' | 's-on' (being learnt) | 's-ok' */
const strip=(id,cells)=>'<div class="mm-s"><i class="pic">'+topicPic(id)+'</i><ol>'+cells.map(e=>'<li class="'+e[2]+'"><i class="pic">'+e[0]+'</i><small>'+(e[1]?esc(e[1]):'&nbsp;')+'</small></li>').join('')+'</ol></div>';
const cover=id=>'<div class="mm-s"><i class="pic">'+topicPic(id)+'</i></div>';
// after the page is laid out: a strip without room for its pictures is left out, long words in the topic's box are set smaller rather than broken, then the curves to the branches
// are drawn (from offsets, so running animations do not matter)
function wires(box){for(const m of (box||document).querySelectorAll('.mm-s')){m.style.visibility='';if(m.scrollHeight>m.clientHeight+1)m.style.visibility='hidden'}
 for(const m of (box||document).querySelectorAll('.mm')){const s=m.querySelector('.mm-w'),r=m.querySelector('.mm-r');if(!s||!r||!m.offsetWidth)continue;
 for(const t of r.querySelectorAll('b,.sh-reveal')){t.style.fontSize='';for(let z=parseFloat(getComputedStyle(t).fontSize);z>9.5&&t.scrollWidth>t.clientWidth;)t.style.fontSize=(z-=.5)+'px'}
 const top=m.classList.contains('top'),x=top?16:r.offsetLeft+r.offsetWidth,y=top?r.offsetTop+r.offsetHeight:r.offsetTop+r.offsetHeight/2;
 s.setAttribute('viewBox','0 0 '+m.offsetWidth+' '+m.offsetHeight);s.innerHTML=[...m.querySelectorAll('.sh-stk>li')].filter(l=>l.offsetHeight).reverse().map(l=>{const a=l.offsetLeft,b=l.offsetTop+(top?Math.min(24,l.offsetHeight/2):l.offsetHeight/2),q=(x+a)/2;
  return '<path class="'+['mis','got','hole'].filter(k=>l.classList.contains(k)).slice(0,1).map(k=>'w-'+k)+'" d="M'+x+' '+y+(top?'V'+(b-9)+'Q'+x+' '+b+' '+(x+9)+' '+b+'H'+a:'C'+q+' '+y+' '+q+' '+b+' '+a+' '+b)+'"/>'}).join('')}}
addEventListener('resize',()=>wires());
window.MIND={SST,WE,SIDE,topicPic,linePic,map,strip,cover,wires};
})();
