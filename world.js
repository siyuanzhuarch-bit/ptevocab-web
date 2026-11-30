/* 词灵世界：地域、章节、关卡名、奇遇和场景画。纯数据和绘图函数，不读写存档。
   背景画由程序按地域生成（SVG），所以不需要外部图片；图标来自 game/gi.js（game-icons.net，CC BY 3.0）。 */
(function(){
'use strict';

const REGIONS=[
 {el:'fire',id:'kiln',name:'炉音谷',sec:'RA',icon:'volcano',
  sky:['#ffcf9a','#f07a4a'],far:'#c2563c',mid:'#8e3a2c',near:'#4e2019',accent:'#ffb347',
  blurb:'万词之书碎裂时，"声"的那一页落进了火山谷。这里的词灵靠朗读取暖，说得越响亮，炉火越旺。',
  stages:['灰烬渡口','陶窑小径','余温集市','回音烟囱','熔铃坡','炭笔作坊','火漆长廊','鸣窑台阶','曦钟广场','炉幕王座'],
  intro:'你在灰烬渡口醒来，手里只有一页烧焦的书页。远处的窑火一明一灭，像是在念着什么。',
  boss:'炉幕王座上，守着"声之页"的首领正在等你开口。',
  clear:'炉火安静下来，书页上浮现出第一行字：开口，是一切的开始。'},
 {el:'water',id:'tide',name:'汐语湾',sec:'FIB',icon:'waves',
  sky:['#bfe8ff','#5aa6e0'],far:'#4f86b8',mid:'#2f6496',near:'#173a5e',accent:'#9fe3ff',
  blurb:'"空白"的那一页沉进了海湾。潮水退去时留下句子的空缺，词灵们把合适的词一个个填回去。',
  stages:['退潮滩','漂流信箱','盐雾栈桥','回声礁','空格灯塔','珊瑚书库','逆流水道','月汊浅湾','深井码头','洄湾王庭'],
  intro:'潮声里夹着断断续续的句子，每一句都缺了一个词。',
  boss:'洄湾王庭的首领把所有缺失的词藏进了贝壳。',
  clear:'潮水把句子补完，第二行字浮现：读懂上下文，空白自己会说话。'},
 {el:'wind',id:'gale',name:'风笺原',sec:'WFD',icon:'tornado',
  sky:['#d8f6e4','#7fcfa8'],far:'#5aa889',mid:'#3d8a6c',near:'#21533f',accent:'#e8fff1',
  blurb:'"听写"的那一页被风吹散在草原上。风把听到的句子写成纸鸢，飞过的地方，草都会跟着默念。',
  stages:['纸鸢坡','回旋风车','长草谣','信鸽驿站','云舵渡','听风石阵','折翼峡','笛声谷','倒流风口','风涡高台'],
  intro:'风里飘着写满字的纸片，只有听清楚的人才能接住。',
  boss:'风涡高台上，首领把整句话卷成了旋风。',
  clear:'风停了，第三行字落在你手心：先听全，再落笔。'},
 {el:'thunder',id:'spire',name:'鸣弦高原',sec:'SST',icon:'lightning-storm',
  sky:['#d6d1f5','#6f63b8'],far:'#5a4f9a',mid:'#3f3576',near:'#211a42',accent:'#ffe36b',
  blurb:'"概括"的那一页挂在雷塔顶端。每一道闪电都是一段长长的讲话，词灵要从雷声里抓住要点。',
  stages:['静电草甸','铜线小镇','回声晶洞','雷拍钟楼','线圈集市','离光花田','驰极赛道','余闪织坊','风暴钟塔','雷塔之巅'],
  intro:'雷声连绵不断，像一场没有尽头的讲座。',
  boss:'雷塔之巅的首领一次说出十个要点，只有一个是真的。',
  clear:'雷云散开，第四行字亮起：抓住主干，枝叶自然记得。'},
 {el:'earth',id:'terra',name:'壤典丘',sec:'DRAG',icon:'mountains',
  sky:['#f3e6c4','#c9a46a'],far:'#a7835a',mid:'#7d5f3d',near:'#4b3722',accent:'#fff0c8',
  blurb:'"顺序"的那一页埋进了梯田。土里的段落被打乱了，词灵一层层把它们垒回原来的位置。',
  stages:['苔印田埂','陶尘窑场','层岩栈道','根篮果园','碎页矿坑','纹玛瑙谷','泥砌城墙','盘根古道','阶田神殿','壤庭石座'],
  intro:'梯田里每一层都埋着一段话，顺序全乱了。',
  boss:'壤庭石座的首领把整篇文章拆成了碎石。',
  clear:'最后一行字从土里长出来：理清顺序，意思就站得住。'},
];
const EPILOGUE='五页书都回来了。万词之书合上时，你听见每一只词灵都在小声念着你学过的词。——但书脊上还刻着更深的一行："回响会再来一遍，而且更响。"';
const CYCLE_NAME=n=>n<=1?'':['','','回响','重响','深响','永响'][Math.min(n,5)]||('第'+n+'响');

/* 秘境奇遇：每个选项写清楚代价和结果，不藏数值 */
const EVENTS=[
 {id:'spring',name:'回声泉',icon:'fountain',text:'一汪泉水映出你的队伍。水面上浮着几个你认识的词。',
  opts:[{t:'饮泉',d:'全队恢复 35% 生命，倒下的以 20% 复起',fx:{heal:0.35,revive:0.2}},
        {t:'装一瓶带走',d:'获得祝福「泉瓶」：首个倒下的队友以 30% 复起',fx:{relic:'x_flask'}}]},
 {id:'lost',name:'迷路的小词灵',icon:'hooded-figure',text:'一只小词灵抱着一张撕破的书页，好像找不到家了。',
  opts:[{t:'带它回队伍',d:'获得一只本地域的普通词灵（已有则升星进度 +1）',fx:{creature:1}},
        {t:'给它指路',d:'它塞给你一把灵石：+{g} 灵石',fx:{gold:1}}]},
 {id:'tablet',name:'裂开的碑',icon:'rune-stone',text:'碑上刻着几个词，一半被青苔盖住了。',
  opts:[{t:'仔细拓印',d:'看到 3 个词（点词可听），魂晶 +{s}',fx:{words:3,soul:1}},
        {t:'用力敲开',d:'全队受到 15% 伤害，获得一个稀有祝福',fx:{hurt:0.15,relicTier:2}}]},
 {id:'merchant',name:'游方书商',icon:'swap-bag',text:'书商摊开一张旧地图："拿一个祝福换我的，划算。"',
  opts:[{t:'交换',d:'随机失去一个祝福，从 3 个更高品质的祝福里选 1 个',fx:{swap:1}},
        {t:'只看看',d:'什么都不发生',fx:{}}]},
 {id:'storm',name:'险路',icon:'chain-lightning',text:'前面有一条近路，但看起来很危险。',
  opts:[{t:'冒险穿过',d:'全队受到 20% 伤害，获得 2 个祝福选择',fx:{hurt:0.2,relic:2}},
        {t:'绕远路',d:'全队恢复 10% 生命',fx:{heal:0.1}}]},
 {id:'dice',name:'骰子词灵',icon:'dice-six-faces-five',text:'一只方方正正的词灵邀请你掷骰子。',
  opts:[{t:'掷一次',d:'一半机会：获得一个传奇祝福；另一半：全队受到 25% 伤害',fx:{gamble:1}},
        {t:'婉拒',d:'它不高兴地给了你 +{g} 灵石',fx:{gold:0.5}}]},
 {id:'library',name:'无声书库',icon:'bookshelf',text:'一排书架上放着你行囊里那本词书的复本。',
  opts:[{t:'翻开读一会儿',d:'看到 4 个词（点词可听）。词书的覆盖率越高，奖励越好',fx:{words:4,bookRelic:1}},
        {t:'在书架间休息',d:'全队恢复 25% 生命',fx:{heal:0.25}}]},
 {id:'forge',name:'铭刻炉',icon:'cauldron',text:'一座会唱歌的熔炉，可以把祝福熔成别的形状。',
  opts:[{t:'熔炼',d:'失去最早得到的祝福，获得一个同属性方向、更高品质的祝福',fx:{upgrade:1}},
        {t:'取暖',d:'全队恢复 15% 生命',fx:{heal:0.15}}]},

 {id:'contract',name:'残破契约',icon:'scroll-unfurled',text:'一张写满条款的旧契约，最后一行还空着，等人签名。',
  opts:[{t:'签下名字',d:'全队受到 10% 伤害，从 3 个稀有以上的祝福里选 1 个',fx:{hurt:0.1,relicTier:2}},
        {t:'撕掉它',d:'碎纸里掉出 +{g} 灵石',fx:{gold:0.6}}]},
 {id:'ruins',name:'知识遗迹',icon:'ancient-ruins',text:'倒塌的讲堂里还留着几块写字的石板。',
  opts:[{t:'仔细研读',d:'看到 3 个词（点词进词档），魂晶 +{s}',fx:{words:3,soul:1}},
        {t:'搬走石板卖钱',d:'+{g} 灵石',fx:{gold:1}}]},
 {id:'fork',name:'迷雾岔路',icon:'wooden-sign',text:'雾里有两条路，一条传来笑声，一条传来水声。',
  opts:[{t:'走有笑声的路',d:'遇到同伴：从 3 个祝福里选 1 个',fx:{relic:1}},
        {t:'走有水声的路',d:'全队恢复 20% 生命',fx:{heal:0.2}}]},
 {id:'theatre',name:'回音剧场',icon:'lyre',text:'空无一人的剧场，台上的字幕在等人念出来。',
  opts:[{t:'上台朗读',d:'看到 3 个词，获得祝福「回音」：暴击 +6%',fx:{words:3,relicId:'n_echo'}},
        {t:'在台下休息',d:'全队恢复 15% 生命',fx:{heal:0.15}}]},
 {id:'eye',name:'风暴之眼',icon:'tornado',text:'风暴中心很安静，四周却在怒吼。',
  opts:[{t:'穿过风墙',d:'全队受到 30% 伤害，连选 2 次稀有以上的祝福',fx:{hurt:0.3,relicTier:2,relicMore:1}},
        {t:'等风停',d:'什么都不发生',fx:{}}]},
 {id:'market',name:'词灵市集',icon:'coins',text:'小词灵们摆着摊，吆喝着你听过的词。',
  opts:[{t:'买一个护符',d:'花 {p} 灵石，从 3 个稀有以上的祝福里选 1 个',fx:{pay:1.5,relicTier:2}},
        {t:'吃点心',d:'花 {p} 灵石，全队恢复 40%，倒下的以 20% 复起',fx:{pay:0.5,heal:0.4,revive:0.2}}]},
 {id:'guard',name:'沉睡的守卫',icon:'rock-golem',text:'一只石头词灵靠在门边打盹。',
  opts:[{t:'叫醒它',d:'它决定跟你走：获得一只本地域的普通词灵',fx:{creature:1}},
        {t:'悄悄绕过',d:'在它脚边捡到 +{g} 灵石',fx:{gold:0.5}}]},
 {id:'hourglass',name:'倒流的沙漏',icon:'hourglass',text:'沙子往上流。把它翻过来，时间也许会倒回去。',
  opts:[{t:'翻转沙漏',d:'全队恢复 50%，倒下的以 30% 复起；随机失去一个祝福',fx:{heal:0.5,revive:0.3,loseRelic:1}},
        {t:'放回原处',d:'什么都不发生',fx:{}}]},
 /* 2.6 新增奇遇：更多随机结果 */
 {id:'wishwell',name:'许愿井',icon:'water-drop',text:'井底亮着许多硬币，每一枚上都刻着一个词。',
  opts:[{t:'投一枚灵石',d:'付 {p} 灵石，随机得到：一个稀有祝福 / 全队回复 40% / 一只词灵',fx:{pay:0.5,lottery:[{w:40,t:'井水泛起金光：一个稀有祝福',fx:{relicTier:2}},{w:35,t:'清凉的井水：全队回复 40%',fx:{heal:0.4,revive:0.2}},{w:25,t:'一只小词灵从井里爬了出来',fx:{creature:1}}]}},
        {t:'只是看看',d:'读到 3 个词（点词可听）',fx:{words:3}}]},
 {id:'mirror',name:'双面镜',icon:'crystal-ball',text:'镜子里的队伍在对你眨眼，好像知道一些你不知道的词。',
  opts:[{t:'伸手触碰',d:'随机：复制一个已有祝福 / 失去一个祝福 / 得到一个传说祝福',fx:{lottery:[{w:45,t:'镜面复制了你的一个祝福',fx:{dupRelic:1}},{w:30,t:'镜子吞掉了一个祝福',fx:{loseRelic:1}},{w:25,t:'镜子深处递出一个传说祝福',fx:{relicTier:3,relicMore:0}}]}},
        {t:'绕开它',d:'全队恢复 15%',fx:{heal:0.15}}]},
 {id:'caravan',name:'驼铃商队',icon:'coins',text:'商队的骆驼背上挂满了词卷，领队愿意分你一些。',
  opts:[{t:'帮忙卸货',d:'全队受到 10% 伤害，灵石 +{g}，再选 1 个祝福',fx:{hurt:0.1,gold:1.5,relic:1}},
        {t:'买一卷兵书',d:'付 {p} 灵石，从 3 个削弱敌人的祝福里选 1 个',fx:{pay:0.6,relicKind:'debuff'}}]},
 {id:'shrine',name:'风化神龛',icon:'flower-emblem',text:'神龛前放着三炷香，烟里浮着三个字母。',
  opts:[{t:'上香',d:'随机得到一个祝福，或全队恢复 30%',fx:{lottery:[{w:60,t:'香火缭绕：选一个祝福',fx:{relic:1}},{w:40,t:'暖意流过全队：恢复 30%',fx:{heal:0.3,revive:0.15}}]}},
        {t:'抄下神龛上的词',d:'看到 4 个词（点词可听），魂晶 +{s}',fx:{words:4,soul:1}}]},
 {id:'camp',name:'空营地',icon:'guards',text:'营地里还冒着烟，敌人刚刚离开，留下一张写着弱点的纸条。',
  opts:[{t:'读纸条',d:'从 3 个削弱敌人的祝福里选 1 个',fx:{relicKind:'debuff'}},
        {t:'搜刮补给',d:'灵石 +{g}，全队恢复 10%',fx:{gold:1,heal:0.1}}]},
 {id:'comet',name:'坠落的彗星',icon:'star-formation',text:'一颗小彗星落在路边，碎片还在发烫。',
  opts:[{t:'捡起碎片',d:'随机：传说祝福 / 连选两次祝福 / 全队受到 20% 伤害',fx:{lottery:[{w:25,t:'碎片化成了传说祝福',fx:{relicTier:3,relicMore:0}},{w:45,t:'碎片分成两半：连选两次祝福',fx:{relic:2}},{w:30,t:'碎片炸开了！全队受伤',fx:{hurt:0.2}}]}},
        {t:'远远看着',d:'魂晶 +{s}',fx:{soul:1}}]},
 {id:'echoes',name:'回声洞',icon:'sound-waves',text:'你喊出一个词，洞里传回来三个。',
  opts:[{t:'跟着回声念',d:'看到 4 个词（点词可听），魂晶 +{s}',fx:{words:4,soul:1}},
        {t:'对着洞口大喊',d:'从 3 个削弱敌人的祝福里选 1 个，全队受到 10% 伤害',fx:{relicKind:'debuff',hurt:0.1}}]},
 {id:'thief',name:'偷词的小贼',icon:'run',text:'一只小词灵抱着你的一页笔记跑了！',
  opts:[{t:'追上去',d:'随机：它决定跟你走 / 丢下钱袋 / 扑空，全队受到 10% 伤害',fx:{lottery:[{w:30,t:'追上了！它决定跟你走',fx:{creature:1}},{w:45,t:'它丢下钱袋跑了',fx:{gold:1.2}},{w:25,t:'扑空，还摔了一跤',fx:{hurt:0.1}}]}},
        {t:'算了',d:'什么也不发生',fx:{}}]}
];
/* 远征专属祝福（补充 relics.json） */
const EXTRA_RELICS=[
 {id:'x_flask',name:'泉瓶',tier:2,effect:{type:'reviveOnce',value:0.3},desc:'首个倒下的队友以 30% 复起'},
 {id:'x_rubbing',name:'碑文拓片',tier:1,effect:{type:'teamAtkPct',value:0.05},desc:'全队攻击 +5%（来自你认真读过的碑文）'},
 {id:'x_bookmark',name:'行囊书签',tier:2,effect:{type:'teamHpPct',value:0.15},desc:'全队最大生命 +15%（词书的力量）'},
 {id:'x_quill',name:'会背书的羽毛笔',tier:3,effect:{type:'teamAtkPct',value:0.22},desc:'全队攻击 +22%（词书覆盖率奖励）'},
,
 {id:'n_echo',name:'回音',tier:2,effect:{type:'critPct',value:0.06},desc:'暴击率 +6%'},
 {id:'n_ember',name:'炉心余烬',tier:2,effect:{type:'teamAtkPct',value:0.2,element:'fire'},desc:'火属性队友攻击 +20%'},
 {id:'n_tide',name:'潮汐信标',tier:2,effect:{type:'teamHpPct',value:0.22,element:'water'},desc:'水属性队友最大生命 +22%'},
 {id:'n_kite',name:'纸鸢之翼',tier:2,effect:{type:'teamSpdPct',value:0.12,element:'wind'},desc:'风属性队友速度 +12%'},
 {id:'n_coil',name:'鸣弦线圈',tier:2,effect:{type:'critPct',value:0.08,element:'thunder'},desc:'雷属性队友暴击率 +8%'},
 {id:'n_root',name:'深根石印',tier:2,effect:{type:'shieldStart',value:0.1,element:'earth'},desc:'土属性队友开场护盾 +10% 生命'},
 {id:'n_lexicon',name:'万词残页',tier:3,effect:{type:'teamAtkPct',value:0.18},desc:'全队攻击 +18%'},
 {id:'n_heartwood',name:'心木护符',tier:3,effect:{type:'teamHpPct',value:0.25},desc:'全队最大生命 +25%'},
 {id:'n_leech',name:'汲墨笔',tier:2,effect:{type:'lifestealPct',value:0.08},desc:'造成伤害的 8% 回复自己'},
 {id:'n_purse',name:'书商钱袋',tier:1,effect:{type:'goldPct',value:0.2},desc:'本次远征灵石收益 +20%'},
 {id:'n_lamp',name:'守夜灯',tier:1,effect:{type:'shieldStart',value:0.06},desc:'开场护盾 +6% 生命'},
 {id:'n_quickstep',name:'疾步铃',tier:1,effect:{type:'teamSpdPct',value:0.06},desc:'全队速度 +6%'},
 {id:'n_phoenix',name:'余火之羽',tier:3,effect:{type:'reviveOnce',value:0.4},desc:'首个倒下的队友以 40% 生命复起'},
 /* 2.6 削弱敌人的祝福：敌人攻击、生命、速度、易伤、中毒、眩晕、斩杀、反伤 */
 {id:'w_impair',name:'impair',zh:'损害',w:'impair',tier:1,kind:'debuff',effect:{type:'foeAtkPct',value:0.08},desc:'敌人攻击 -8%'},
 {id:'w_undermine',name:'undermine',zh:'削弱；破坏',w:'undermine',tier:2,kind:'debuff',effect:{type:'foeAtkPct',value:0.13},desc:'敌人攻击 -13%'},
 {id:'w_diminish',name:'diminish',zh:'减少',w:'diminish',tier:3,kind:'debuff',effect:{type:'foeAtkPct',value:0.2},desc:'敌人攻击 -20%'},
 {id:'w_dilute',name:'dilute',zh:'稀释',w:'dilute',tier:1,kind:'debuff',effect:{type:'foeHpPct',value:0.06},desc:'敌人最大生命 -6%'},
 {id:'w_decay',name:'decay',zh:'衰退',w:'decay',tier:2,kind:'debuff',effect:{type:'foeHpPct',value:0.1},desc:'敌人最大生命 -10%'},
 {id:'w_devastate',name:'devastate',zh:'摧毁',w:'devastate',tier:3,kind:'debuff',effect:{type:'foeHpPct',value:0.15},desc:'敌人最大生命 -15%'},
 {id:'w_hinder',name:'hinder',zh:'阻碍',w:'hinder',tier:1,kind:'debuff',effect:{type:'foeSpdPct',value:0.08},desc:'敌人速度 -8%'},
 {id:'w_stagnate',name:'stagnate',zh:'停滞',w:'stagnate',tier:2,kind:'debuff',effect:{type:'foeSpdPct',value:0.13},desc:'敌人速度 -13%'},
 {id:'w_grip',name:'grip',zh:'紧握',w:'grip',tier:3,kind:'debuff',effect:{type:'foeSpdPct',value:0.18},desc:'敌人速度 -18%'},
 {id:'w_target',name:'target',zh:'目标',w:'target',tier:1,kind:'debuff',effect:{type:'foeVulnPct',value:0.08},desc:'敌人受到的伤害 +8%'},
 {id:'w_threaten',name:'threaten',zh:'威胁',w:'threaten',tier:2,kind:'debuff',effect:{type:'foeVulnPct',value:0.14},desc:'敌人受到的伤害 +14%'},
 {id:'w_collapse',name:'collapse',zh:'崩溃',w:'collapse',tier:3,kind:'debuff',effect:{type:'foeVulnPct',value:0.2},desc:'敌人受到的伤害 +20%'},
 {id:'w_infect',name:'infect',zh:'感染',w:'infect',tier:1,kind:'debuff',effect:{type:'foeBurnPct',value:0.015},desc:'开场让所有敌人中毒：前 3 轮每轮损失 1.5% 最大生命'},
 {id:'w_toxic',name:'toxic',zh:'有毒的',w:'toxic',tier:2,kind:'debuff',effect:{type:'foeBurnPct',value:0.025},desc:'开场让所有敌人中毒：前 3 轮每轮损失 2.5% 最大生命'},
 {id:'w_contaminate',name:'contaminate',zh:'污染',w:'contaminate',tier:3,kind:'debuff',effect:{type:'foeBurnPct',value:0.04},desc:'开场让所有敌人中毒：前 3 轮每轮损失 4% 最大生命'},
 {id:'w_prevent',name:'prevent',zh:'阻止',w:'prevent',tier:2,kind:'debuff',effect:{type:'foeStunPct',value:0.12},desc:'开场每个敌人有 12% 概率眩晕一次'},
 {id:'w_eliminate',name:'eliminate',zh:'消除',w:'eliminate',tier:2,kind:'debuff',effect:{type:'executePct',value:0.25},desc:'对生命低于 30% 的敌人伤害 +25%'},
 {id:'w_destroy',name:'destroy',zh:'摧毁',w:'destroy',tier:3,kind:'debuff',effect:{type:'executePct',value:0.4},desc:'对生命低于 30% 的敌人伤害 +40%'},
 {id:'w_penalty',name:'penalty',zh:'惩罚',w:'penalty',tier:2,kind:'debuff',effect:{type:'thornsPct',value:0.2},desc:'受到敌人普攻时反弹 20% 伤害'},
 {id:'n_thorn',name:'荆棘外衣',tier:1,kind:'debuff',effect:{type:'thornsPct',value:0.12},desc:'受到敌人普攻时反弹 12% 伤害'},
 {id:'n_mirror',name:'回击镜',tier:3,kind:'debuff',effect:{type:'thornsPct',value:0.3},desc:'受到敌人普攻时反弹 30% 伤害'},
 {id:'n_bell',name:'麻痹铃',tier:3,kind:'debuff',effect:{type:'foeStunPct',value:0.2},desc:'开场每个敌人有 20% 概率眩晕一次'},
 {id:'n_ember2',name:'余烬火种',tier:1,kind:'debuff',effect:{type:'foeBurnPct',value:0.015},desc:'开场让所有敌人中毒：前 3 轮每轮损失 1.5% 最大生命'},
 {id:'n_frost',name:'霜印',tier:2,kind:'debuff',effect:{type:'foeSpdPct',value:0.12},desc:'敌人速度 -12%'},
 {id:'n_hex',name:'衰弱咒文',tier:2,kind:'debuff',effect:{type:'foeAtkPct',value:0.12},desc:'敌人攻击 -12%'},
 {id:'n_crack',name:'裂甲钉',tier:1,kind:'debuff',effect:{type:'foeVulnPct',value:0.06},desc:'敌人受到的伤害 +6%'},
 {id:'n_reaper',name:'收割镰',tier:2,kind:'debuff',effect:{type:'executePct',value:0.2},desc:'对生命低于 30% 的敌人伤害 +20%'},
 {id:'w_adapt',name:'adapt',zh:'适应',w:'adapt',tier:2,effect:{type:'teamHpPct',value:0.14},desc:'全队最大生命 +14%'},
 {id:'w_exceed',name:'exceed',zh:'超过',w:'exceed',tier:3,effect:{type:'teamAtkPct',value:0.16},desc:'全队攻击 +16%'},
 {id:'w_disperse',name:'disperse',zh:'分散',w:'disperse',tier:2,effect:{type:'critPct',value:0.07},desc:'暴击率 +7%'},
];

/* 词名祝福：用词书里真实的词命名，名字就是效果的意思（enhance 增强攻击、immune 开场护盾……），选到时会读出来 */
const EFF_DESC={teamAtkPct:'攻击',teamHpPct:'最大生命',teamSpdPct:'速度',critPct:'暴击率',lifestealPct:'吸血',shieldStart:'开场护盾（占生命）',reviveOnce:'首个倒下的队友复起（生命）',elementBonus:'克制伤害',goldPct:'本次远征灵石收益',soulPct:'结算魂晶'};
const ELN={fire:'火',water:'水',wind:'风',thunder:'雷',earth:'土'};
const WR=[
 ['enhance','增强','teamAtkPct',1,0.07],['superior','更好的','teamAtkPct',2,0.13],['reinforce','加强','teamHpPct',1,0.1],['durable','耐用的','teamHpPct',2,0.16],['fundamental','根本的','teamHpPct',3,0.24],
 ['accelerate','加速','teamSpdPct',2,0.08],['rapid','迅速的','teamSpdPct',1,0.05],['optimize','优化','teamSpdPct',3,0.12],
 ['accurate','准确的','critPct',1,0.04],['critical','关键的','critPct',3,0.1],
 ['extract','提取','lifestealPct',1,0.04],['consume','消耗','lifestealPct',2,0.07],['remedy','疗法','lifestealPct',3,0.1],
 ['immune','免疫的','shieldStart',2,0.08],['halt','停止','shieldStart',1,0.05],['intervene','干预','shieldStart',3,0.12],
 ['vital','至关重要的','reviveOnce',2,0.3],['sustain','维持','reviveOnce',3,0.45],
 ['magnify','放大','elementBonus',2,0.15],['suppress','压制','elementBonus',3,0.25],
 ['accumulate','积累','goldPct',1,0.15],['abundant','丰富的','goldPct',2,0.3],['essence','本质','soulPct',2,0.2],
 ['ignite','点燃','teamAtkPct',2,0.2,'fire'],['erupt','爆发','critPct',3,0.12,'fire'],
];
const pctTxt=v=>Math.round(v*100)+'%';
for(const [w,zh,type,tier,value,el] of WR)EXTRA_RELICS.push({id:'w_'+w,name:w,zh,w,tier,effect:Object.assign({type,value},el?{element:el}:{}),desc:`${el?ELN[el]+'属性队友':'全队'}${EFF_DESC[type]} +${pctTxt(value)}`.replace('全队本次远征','本次远征').replace('全队结算','结算').replace('全队首个','首个')});

/* ---------- scenery ---------- */
function rng(seed){return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)}
function ridge(W,H,base,amp,r,step){
  const f1=0.8+r()*1.6,f2=2+r()*3,p1=r()*6,p2=r()*6;let d=`M0 ${H}`;
  for(let x=0;x<=W;x+=step){const y=base+Math.sin(x/W*Math.PI*f1+p1)*amp+Math.sin(x/W*Math.PI*f2+p2)*amp*0.35;d+=` L${x} ${y.toFixed(1)}`}
  return d+` L${W} ${H} Z`;
}
function scene(el,seed,opt){
  opt=opt||{};const R=REGIONS.find(x=>x.el===el)||REGIONS[0],r=rng((seed||1)*9301+el.length*49297),W=400,H=240;
  let s=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice"><defs>
   <linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${R.sky[1]}"/><stop offset="1" stop-color="${R.sky[0]}"/></linearGradient>
   <radialGradient id="gl" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="${R.accent}" stop-opacity=".9"/><stop offset="1" stop-color="${R.accent}" stop-opacity="0"/></radialGradient>
   <linearGradient id="vg" x1="0" y1="0" x2="0" y2="1"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></linearGradient></defs>
   <rect width="${W}" height="${H}" fill="url(#sk)"/>`;
  const night=el==='thunder'||opt.night;
  if(night){for(let i=0;i<40;i++)s+=`<circle cx="${(r()*W).toFixed(0)}" cy="${(r()*H*0.5).toFixed(0)}" r="${(r()*1.2+0.3).toFixed(1)}" fill="#fff" opacity="${(r()*0.6+0.2).toFixed(2)}"/>`}
  const sx=60+r()*280,sy=40+r()*30;
  s+=`<circle cx="${sx}" cy="${sy}" r="46" fill="url(#gl)"/><circle cx="${sx}" cy="${sy}" r="${night?12:17}" fill="${night?'#fff8d8':R.accent}" opacity=".95"/>`;
  // clouds
  const clouds=el==='wind'?6:el==='thunder'?5:3;
  for(let i=0;i<clouds;i++){const cx=r()*W,cy=20+r()*70,k=0.6+r()*0.9,c=el==='thunder'?'#2b2350':'#fff',o=el==='thunder'?0.55:0.65;
    s+=`<g opacity="${o}" fill="${c}"><ellipse cx="${cx}" cy="${cy}" rx="${30*k}" ry="${9*k}"/><ellipse cx="${cx+14*k}" cy="${cy-6*k}" rx="${16*k}" ry="${9*k}"/><ellipse cx="${cx-12*k}" cy="${cy-3*k}" rx="${13*k}" ry="${7*k}"/></g>`}
  if(el==='thunder'){for(let i=0;i<3;i++){let x=40+r()*320,y=50,d=`M${x} ${y}`;for(let j=0;j<6;j++){x+=(r()-0.5)*28;y+=14+r()*8;d+=` L${x.toFixed(0)} ${y.toFixed(0)}`}
    s+=`<path d="${d}" stroke="${R.accent}" stroke-width="${(1.5+r()*1.5).toFixed(1)}" fill="none" opacity=".9" stroke-linejoin="round"/>`}}
  s+=`<path d="${ridge(W,H,118,22,r,10)}" fill="${R.far}" opacity=".85"/>`;
  // landmark
  if(el==='fire'){const vx=90+r()*220;s+=`<path d="M${vx-80} 170 L${vx-14} 92 L${vx+14} 92 L${vx+80} 170 Z" fill="${R.mid}"/><ellipse cx="${vx}" cy="92" rx="15" ry="4" fill="${R.accent}"/><circle cx="${vx}" cy="86" r="26" fill="url(#gl)"/><path d="M${vx-6} 94 Q${vx-12} 130 ${vx-30} 168 L${vx-20} 168 Q${vx-4} 132 ${vx+3} 94 Z" fill="#ff8a3d" opacity=".85"/>`;
    for(let i=0;i<14;i++)s+=`<circle cx="${(vx+(r()-0.5)*90).toFixed(0)}" cy="${(30+r()*70).toFixed(0)}" r="${(r()*1.8+0.6).toFixed(1)}" fill="#ffd27a" opacity="${(r()*0.6+0.3).toFixed(2)}"/>`}
  if(el==='thunder'){const tx=120+r()*160;s+=`<g fill="${R.mid}"><rect x="${tx-10}" y="70" width="20" height="110"/><path d="M${tx-16} 74 L${tx} 44 L${tx+16} 74 Z"/><rect x="${tx-16}" y="100" width="32" height="6"/><rect x="${tx-14}" y="130" width="28" height="5"/></g><circle cx="${tx}" cy="40" r="5" fill="${R.accent}"/><circle cx="${tx}" cy="40" r="20" fill="url(#gl)"/>`;
    for(let i=0;i<7;i++){const cx=r()*W,cy=170+r()*20,h=10+r()*18;s+=`<path d="M${cx} ${cy} L${cx+5} ${cy-h} L${cx+10} ${cy} Z" fill="#9b8cff" opacity=".75"/>`}}
  if(el==='wind'){const mx=70+r()*260;s+=`<g stroke="${R.near}" stroke-width="3" fill="${R.near}"><path d="M${mx-6} 160 L${mx-3} 104 L${mx+3} 104 L${mx+6} 160 Z"/></g><g fill="#f5fff9" stroke="${R.near}" stroke-width="1.2"><path d="M${mx} 104 L${mx-4} 72 L${mx+4} 72 Z"/><path d="M${mx} 104 L${mx+32} 100 L${mx+32} 108 Z"/><path d="M${mx} 104 L${mx-4} 136 L${mx+4} 136 Z"/><path d="M${mx} 104 L${mx-32} 100 L${mx-32} 108 Z"/></g>`;
    for(let i=0;i<5;i++){const x=r()*W,y=60+r()*70;s+=`<path d="M${x} ${y} q 20 -10 40 0 t 40 0" stroke="#fff" stroke-width="2" fill="none" opacity=".6" stroke-linecap="round"/>`}
    const kx=r()*W,ky=40+r()*40;s+=`<path d="M${kx} ${ky} l10 -12 l10 12 l-10 14 z" fill="#ffd166" stroke="${R.near}" stroke-width="1"/><path d="M${kx+10} ${ky+14} q 8 20 -6 34 q -10 12 4 24" stroke="${R.near}" stroke-width="1" fill="none"/>`}
  if(el==='earth'){for(let i=0;i<4;i++){const y=150+i*14;s+=`<path d="M0 ${y} Q100 ${y-10-r()*8} 200 ${y} T400 ${y} L400 ${y+16} L0 ${y+16} Z" fill="${i%2?R.mid:'#8f9b4e'}" opacity=".9"/>`}
    const ax=60+r()*260;s+=`<path d="M${ax-28} 150 L${ax-28} 112 Q${ax} 84 ${ax+28} 112 L${ax+28} 150 L${ax+16} 150 L${ax+16} 118 Q${ax} 102 ${ax-16} 118 L${ax-16} 150 Z" fill="${R.near}"/>`}
  s+=`<path d="${ridge(W,H,158,14,r,8)}" fill="${R.mid}"/>`;
  if(el==='water'){s+=`<rect x="0" y="168" width="${W}" height="${H-168}" fill="${R.near}"/>`;for(let i=0;i<9;i++){const y=176+i*7,x=r()*60;s+=`<path d="M${x-60} ${y} q 15 -5 30 0 t 30 0 t 30 0 t 30 0 t 30 0 t 30 0 t 30 0 t 30 0 t 30 0 t 30 0 t 30 0 t 30 0 t 30 0 t 30 0 t 30 0" stroke="${R.accent}" stroke-width="1.2" fill="none" opacity="${(0.5-i*0.04).toFixed(2)}"/>`}
    const lx=40+r()*320;s+=`<g><path d="M${lx-8} 170 L${lx-5} 116 L${lx+5} 116 L${lx+8} 170 Z" fill="#f4f1ea"/><rect x="${lx-5}" y="130" width="10" height="6" fill="#e05a4a"/><rect x="${lx-5}" y="150" width="10" height="6" fill="#e05a4a"/><rect x="${lx-7}" y="108" width="14" height="9" fill="${R.accent}"/><path d="M${lx} 112 L${lx+120} 92 L${lx+120} 128 Z" fill="${R.accent}" opacity=".18"/></g>`}
  else s+=`<path d="${ridge(W,H,190,10,r,8)}" fill="${R.near}"/>`;
  if(el==='earth'||el==='wind')for(let i=0;i<8;i++){const x=r()*W,y=188+r()*30,h=12+r()*14;s+=`<path d="M${x} ${y} L${x+h*0.45} ${y-h} L${x+h*0.9} ${y} Z" fill="${el==='earth'?'#3f5a2c':'#1b4a36'}"/>`}
  if(el==='fire')for(let i=0;i<10;i++){const x=r()*W,y=196+r()*30;s+=`<circle cx="${x}" cy="${y}" r="${(r()*2+1).toFixed(1)}" fill="#ffb347" opacity=".8"/>`}
  s+=`<rect width="${W}" height="${H}" fill="url(#vg)"/></svg>`;
  return s;
}
const sceneURL=(el,seed,opt)=>"url('data:image/svg+xml;charset=utf-8,"+encodeURIComponent(scene(el,seed,opt)).replace(/'/g,'%27')+"')";
function icon(name,cls,style){const b=(window.GI||{})[name];if(!b)return '';return `<svg class="gi ${cls||''}" viewBox="0 0 512 512" aria-hidden="true"${style?` style="${style}"`:''}>${b}</svg>`}

window.CL_WORLD={REGIONS,EPILOGUE,EVENTS,EXTRA_RELICS,CYCLE_NAME,scene,sceneURL,icon,regionOf:el=>REGIONS.find(x=>x.el===el)};
})();
