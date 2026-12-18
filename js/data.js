window.DB = (() => {
const factions = [
 {id:'shu',name:'촉 · 유비',lord:'유비',color:'#46ad8b',home:'chengdu',desc:'서남의 험준한 산악 지대를 기반으로 인재를 모으는 세력.'},
 {id:'wei',name:'위 · 조조',lord:'조조',color:'#5d92e5',home:'xuchang',desc:'중원의 자원과 다수 병력을 바탕으로 빠르게 확장하는 세력.'},
 {id:'wu',name:'오 · 손권',lord:'손권',color:'#d87962',home:'jianye',desc:'장강 동쪽의 풍부한 상업 도시를 다스리는 세력.'},
 {id:'yuan',name:'원소군',lord:'원소',color:'#d4aa58',home:'ye',desc:'북방을 장악한 유력 제후.'},
 {id:'ma',name:'마등군',lord:'마등',color:'#a38bce',home:'wuwei',desc:'서북 변경에서 기병을 운용하는 세력.'},
 {id:'neutral',name:'자립 도시',lord:'',color:'#aaa897',home:'',desc:'독립 세력 또는 미점령 도시.'}
];
const cities = [
 ['wuwei','무위',12,23,'ma','산악',2],['tianshui','천수',20,40,'ma','산악',1],
 ['changan','장안',34,36,'neutral','평야',2],['luoyang','낙양',48,33,'neutral','평야',3],
 ['beiping','북평',78,13,'yuan','초원',2],['ye','업',64,25,'yuan','평야',3],
 ['pingyuan','평원',78,29,'yuan','초원',1],['xuchang','허창',58,46,'wei','평야',3],
 ['chenliu','진류',72,42,'wei','평야',2],['xiapi','하비',87,46,'wei','숲',2],
 ['hanzhong','한중',29,55,'neutral','산악',2],['chengdu','성도',19,72,'shu','산악',3],
 ['jiangzhou','강주',33,80,'shu','숲',1],['xiangyang','양양',47,59,'neutral','숲',2],
 ['jiangling','강릉',54,74,'neutral','평야',2],['changsha','장사',64,89,'neutral','숲',1],
 ['jianye','건업',84,67,'wu','평야',3],['lujiang','여강',70,61,'wu','평야',2],
 ['chaisang','시상',73,78,'wu','숲',2],['wuxian','오군',92,82,'wu','평야',1],
 ['yongchang','영창',16,94,'neutral','동굴',1]
].map(([id,name,x,y,owner,terrain,grade])=>({id,name,x,y,owner,terrain,grade}));
const roads = [
 ['wuwei','tianshui'],['tianshui','changan'],['tianshui','hanzhong'],['changan','luoyang'],['changan','hanzhong'],['luoyang','ye'],['luoyang','xuchang'],['ye','beiping'],['ye','pingyuan'],['ye','chenliu'],['beiping','pingyuan'],['pingyuan','chenliu'],['pingyuan','xiapi'],['xuchang','chenliu'],['chenliu','xiapi'],['xuchang','xiangyang'],['xuchang','lujiang'],['hanzhong','chengdu'],['hanzhong','xiangyang'],['chengdu','jiangzhou'],['chengdu','yongchang'],['jiangzhou','yongchang'],['jiangzhou','jiangling'],['xiangyang','jiangling'],['xiangyang','lujiang'],['jiangling','changsha'],['jiangling','chaisang'],['lujiang','jianye'],['lujiang','chaisang'],['xiapi','jianye'],['jianye','wuxian'],['chaisang','changsha'],['chaisang','wuxian']
];
const classes = {
 soldier:{name:'보병',sprite:'soldier',move:4,range:[1,1],hp:114,atk:19,def:10,mp:30,skill:'방진',kind:'guard',cost:7,desc:'균형 잡힌 전열 보병.'},
 sword:{name:'검병',sprite:'swordsman',move:4,range:[1,1],hp:103,atk:23,def:7,mp:32,skill:'연격',kind:'strike',cost:9,desc:'빠른 연속 공격.'},
 axe:{name:'도끼병',sprite:'armored-axeman',move:3,range:[1,1],hp:120,atk:27,def:5,mp:30,skill:'회전 베기',kind:'splash',cost:10,desc:'주변 여러 적을 공격.'},
 archer:{name:'궁병',sprite:'archer',move:4,range:[2,4],hp:88,atk:22,def:5,mp:35,skill:'관통 화살',kind:'pierce',cost:9,desc:'원거리 사격. 인접 공격 불가.'},
 cavalry:{name:'기병',sprite:'lancer',move:6,range:[1,1],hp:120,atk:25,def:7,mp:32,skill:'돌격',kind:'charge',cost:10,desc:'빠른 이동과 강력한 돌격.'},
 heavy:{name:'중갑병',sprite:'knight',move:3,range:[1,1],hp:145,atk:20,def:14,mp:30,skill:'철벽',kind:'guard',cost:8,desc:'방어와 버티기에 특화.'},
 spear:{name:'창병',sprite:'knight-templar',move:4,range:[1,2],hp:109,atk:23,def:9,mp:30,skill:'창격',kind:'pierce',cost:8,desc:'기병에 유리한 전투 병종.'},
 mage:{name:'책사',sprite:'wizard',move:4,range:[1,3],hp:77,atk:24,def:4,mp:55,skill:'화계',kind:'fire',cost:13,desc:'범위 마법으로 방어를 일부 무시.'},
 healer:{name:'의료병',sprite:'priest',move:4,range:[1,2],hp:84,atk:15,def:6,mp:55,skill:'회복술',kind:'heal',cost:11,desc:'아군의 체력을 회복.'}
};
const people = [
 ['liubei','유비','shu','soldier',73,76,95],['guanyu','관우','shu','cavalry',96,70,92],['zhangfei','장비','shu','axe',95,47,84],['zhaoyun','조운','shu','spear',93,73,91],['mifang','미방','shu','archer',66,63,70],
 ['caocao','조조','wei','sword',82,93,92],['xiahou','하후돈','wei','cavalry',89,58,86],['dianwei','전위','wei','axe',95,42,78],['xunyu','순욱','wei','mage',35,96,91],['caoren','조인','wei','heavy',81,65,80],
 ['sunquan','손권','wu','soldier',68,83,93],['zhouyu','주유','wu','mage',62,95,88],['ganning','감녕','wu','sword',91,56,79],['lvmeng','여몽','wu','spear',82,84,82],['huangai','황개','wu','archer',82,70,83],
 ['yuanshao','원소','yuan','heavy',71,77,88],['yanliang','안량','yuan','cavalry',92,45,74],['wenchou','문추','yuan','spear',90,48,75],['jushou','저수','yuan','mage',40,91,78],
 ['mateng','마등','ma','cavalry',84,61,87],['machao','마초','ma','cavalry',94,55,80],['pangde','방덕','ma','spear',88,64,80],
 ['zhugeliang','제갈량','free','mage',38,98,95,'xiangyang'],['pangtong','방통','free','mage',42,96,76,'jiangling'],['huangzhong','황충','free','archer',92,67,79,'changsha'],['weiyan','위연','free','sword',89,61,70,'hanzhong'],['huatuo','화타','free','healer',29,91,89,'luoyang'],
 ['xushu','서서','free','mage',55,90,85,'xuchang'],['taishici','태사자','free','archer',92,65,78,'beiping'],['luxun','육손','free','mage',60,94,87,'wuxian'],['zhangliao','장료','free','heavy',89,75,86,'changan'],['xuhuang','서황','free','axe',87,70,82,'tianshui'],
 ['jiangwei','강유','free','spear',87,85,85,'tianshui'],['zhoutai','주태','free','heavy',88,51,84,'chaisang'],['liuyan','유언','free','soldier',65,77,80,'yongchang'],['menghuo','맹획','free','axe',88,43,75,'yongchang'],['sunshang','손상향','free','archer',82,71,85,'jianye'],['liufeng','유봉','free','sword',76,62,78,'chengdu'],['lusu','노숙','free','healer',42,92,87,'lujiang'],['guojia','곽가','free','mage',39,97,84,'chenliu'],['chenqun','진군','free','healer',41,89,83,'ye'],['zhurong','축융','free','archer',84,54,75,'jiangzhou']
].map(([id,name,faction,cls,war,intel,charm,city])=>({id,name,faction,cls,war,intel,charm,city}));
const items = [
 {id:'iron',name:'철검',type:'weapon',atk:5,cost:140,icon:'⚔',desc:'공격 +5'},
 {id:'axe',name:'전투도끼',type:'weapon',atk:9,cost:290,icon:'🪓',desc:'공격 +9'},
 {id:'bow',name:'명궁',type:'weapon',atk:8,cost:280,icon:'🏹',desc:'공격 +8'},
 {id:'moon',name:'청월도',type:'weapon',atk:15,cost:760,icon:'⚔',desc:'공격 +15'},
 {id:'leather',name:'가죽 갑옷',type:'armor',def:4,cost:110,icon:'🛡',desc:'방어 +4'},
 {id:'steel',name:'강철 갑옷',type:'armor',def:9,cost:330,icon:'🛡',desc:'방어 +9'},
 {id:'horse',name:'준마',type:'horse',move:1,cost:220,icon:'🐎',desc:'이동 +1'},
 {id:'redhorse',name:'적운마',type:'horse',move:2,cost:670,icon:'🐎',desc:'이동 +2'},
 {id:'talisman',name:'청옥패',type:'relic',mp:15,cost:200,icon:'◆',desc:'기력 +15'},
 {id:'jade',name:'용문옥',type:'relic',hp:25,cost:420,icon:'◆',desc:'체력 +25'}
];
const monsters = {
 slime:['슬라임','slime',3,1,43,12,2],bandit:['산적','orc',4,1,66,17,4],
 wolf:['늑대인간','werewolf',5,1,75,21,3],bear:['곰인간','werebear',3,1,106,24,8],
 bat:['박쥐','bat',6,1,40,13,1],skeleton:['해골병','skeleton',4,1,68,17,4],
 bonearcher:['해골 궁병','skeleton-archer',4,3,52,17,3],boneguard:['해골 중갑병','armored-skeleton',3,1,95,22,9],
 necro:['강령술사','necromancer',3,3,88,25,4],elite:['정예 오크','elite-orc',4,1,110,26,7],
 orcrider:['오크 기병','orc-rider',6,1,91,24,5],greatbone:['해골 대검병','greatsword-skeleton',3,1,100,25,6],
 armorc:['중갑 오크','armored-orc',3,1,114,23,10]
};
return {factions,cities,roads,classes,people,items,monsters};
})();
