window.Game = (() => {
const D=window.DB;
// Fail before changing a save if data from a different deployment is loaded.
const DATA_ERROR='게임 데이터 버전이 맞지 않습니다. 제목 옆 휴지통(최신 파일 갱신)을 누르거나 배포 파일을 확인하세요.';
function assertRelationData(){
 const obj=x=>!!x&&typeof x==='object'&&!Array.isArray(x),groups=(x,n,exact=false)=>Array.isArray(x)&&x.every(g=>Array.isArray(g)&&(exact?g.length===n:g.length>=n)&&g.every(id=>typeof id==='string'));
 if(!D||D.build!=='031'||!groups(D.families,2)||!groups(D.oaths,2)||!groups(D.recommendations,2,true)||!obj(D.specials)||!obj(D.classUltimates)||!obj(D.classes)||!Array.isArray(D.people))throw Error(DATA_ERROR);
 const skill=x=>obj(x)&&typeof x.name==='string'&&typeof x.kind==='string'&&Array.isArray(x.range)&&x.range.length===2&&Number.isFinite(x.cost);
 if(!Object.keys(D.classes).every(k=>skill(D.classUltimates[k]))||!Object.values(D.specials).every(skill))throw Error(DATA_ERROR);
 return true;
}
assertRelationData();
const clone=x=>JSON.parse(JSON.stringify(x));
const rand=(a,b)=>Math.floor(Math.random()*(b-a+1))+a;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const byId=(list,id)=>list.find(x=>x.id===id);
const city=(s,id)=>byId(s.cities,id);
const hero=(s,id)=>byId(s.heroes,id);
const faction=id=>byId(D.factions,id);
const neighbors=id=>D.roads.filter(r=>r.includes(id)).map(r=>r[0]===id?r[1]:r[0]);
const owned=s=>s.cities.filter(c=>c.owner===s.player);
const available=h=>!!h?.alive&&!h.capturedBy;
const stationed=(s,cid)=>s.heroes.filter(h=>available(h)&&h.city===cid&&h.faction===city(s,cid)?.owner&&h.faction!=='neutral');
// Every city's garrison is its total, including all assigned officers' troops.
const commandCapacity=h=>100+Math.round((h.war+h.intel)/2)+(h.level-1)*35;
const assignedTroops=(s,cid)=>stationed(s,cid).reduce((n,h)=>n+(h.troops||0),0);
const reserveTroops=(s,cid)=>Math.max(0,city(s,cid).garrison-assignedTroops(s,cid));
const partyTroops=s=>readyParty(s).reduce((n,h)=>n+(h.troops||0),0);
function militarySummary(s,cid=null){
 const cities=cid?[city(s,cid)].filter(Boolean):owned(s);
 let total=0,assigned=0,quality=0;for(const c of cities){total+=c.garrison;assigned+=assignedTroops(s,c.id);quality+=c.garrison*(c.training??40);}
 return {total,assigned,reserve:Math.max(0,total-assigned),training:total?Math.round(quality/total):0};
}
function addTroops(c,n,quality=20){n=Math.max(0,Math.floor(n));if(!n)return;c.training=clamp(Math.round(((c.training??40)*c.garrison+quality*n)/(c.garrison+n)),0,100);c.garrison+=n;}
function trimAllocations(s,cid){
 const troops=stationed(s,cid);let n=troops.reduce((sum,h)=>sum+(h.troops||0),0),total=city(s,cid).garrison;
 if(n>total)for(const h of troops)h.troops=Math.floor((h.troops||0)*total/n);
}
function assignReserve(s,cid,budget=reserveTroops(s,cid),eligible=null){
 let left=Math.min(Math.max(0,Math.floor(budget)),reserveTroops(s,cid)),start=left;
 const list=eligible||stationed(s,cid);
 while(left>0){const can=list.filter(h=>(h.troops||0)<commandCapacity(h)).sort((a,b)=>(a.troops||0)-(b.troops||0));if(!can.length)break;
  const chunk=Math.max(1,Math.floor(left/can.length));for(const h of can){const n=Math.min(left,chunk,commandCapacity(h)-(h.troops||0));h.troops=(h.troops||0)+n;left-=n;if(!left)break;}
 }
 return start-left;
}
function allocateTroops(s,hid,count){const h=ownOfficer(s,hid);if(!Number.isInteger(count)||count<0||count>commandCapacity(h))throw Error('최대 지휘 병력 범위의 정수를 입력하세요.');
 if(count>(h.troops||0)+reserveTroops(s,h.city))throw Error('이 성의 미배정 병력이 부족합니다.');
 if(count===h.troops)return;h.troops=count;log(s,h.name+'의 병력을 '+count+'명으로 배정했습니다.');
}
function autoAllocateTroops(s,cid){if(s.battle||s.status!=='playing'||city(s,cid)?.owner!==s.player)throw Error('아군 성에서만 병력을 배정할 수 있습니다.');
 const n=assignReserve(s,cid);if(!n)throw Error('배정할 미배정 병력 또는 지휘 여유가 없습니다.');log(s,city(s,cid).name+'의 미배정 병력 '+n+'명을 배정했습니다.');return n;
}
function trainingCost(c){return {gold:40,food:25+Math.ceil(c.garrison/10)};}
function trainingGain(c,h){return Math.min(100-(c.training??40),10+Math.floor(h.war/20)+Math.floor(c.barracks/2));}
function trainTroops(s,cid,hid){const h=actionHero(s,cid,hid),c=city(s,cid);if(c.garrison<=0)throw Error('훈련할 병력이 없습니다.');const gain=trainingGain(c,h);if(gain<=0)throw Error('훈련도가 이미 최대입니다.');pay(s,trainingCost(c));c.training+=gain;spendAction(s,h,'군사 훈련');merit(h,'training');log(s,h.name+'이(가) '+c.name+' 병력 '+c.garrison+'명을 훈련했습니다. 훈련도 +'+gain+' ('+c.training+'/100)');return gain;}
function battleGroupCost(mode,p){return {food:(mode==='siege'?90+p.length*18:40+p.length*10)+(mode==='siege'?Math.ceil(p.reduce((n,h)=>n+(h.troops||0),0)/20):0)};}
function battleCost(s,mode){return battleGroupCost(mode,readyParty(s));}
function transferGroupCost(group){return {food:25*group.length+Math.ceil(group.reduce((n,h)=>n+(h.troops||0),0)/20)};}
function transferCost(s){return transferGroupCost(readyParty(s));}
function moveTroops(s,from,to,group){const n=group.reduce((sum,h)=>sum+(h.troops||0),0);from.garrison=Math.max(0,from.garrison-n);addTroops(to,n,from.training);for(const h of group)h.city=to.id;}
const freeHeroes=(s,cid)=>s.heroes.filter(h=>available(h)&&h.city===cid&&h.faction==='free'&&h.appeared&&h.discovered);
const activeHeroes=s=>s.heroes.filter(h=>h.faction===s.player&&available(h));
const prisoners=s=>s.heroes.filter(h=>h.alive&&h.capturedBy&&(h.faction===s.player||h.capturedBy===s.player));
const localHeroes=s=>activeHeroes(s).filter(h=>h.city===s.location);
const actionPoints=(s,h)=>available(h)&&h.faction===s.player&&vitals(h).hp>0&&(h.lastActTurn||0)<s.turn?1:0;
const readyHeroes=(s,cid=s.location)=>activeHeroes(s).filter(h=>h.city===cid&&actionPoints(s,h));
const readyParty=s=>s.party.map(id=>hero(s,id)).filter(h=>h?.city===s.location&&actionPoints(s,h));
function actionHero(s,cid,hid){
 if(s.battle||s.status!=='playing')throw Error('현재 전략 명령을 실행할 수 없습니다.');
 const c=city(s,cid);if(c?.owner!==s.player)throw Error('아군 성에서만 명령할 수 있습니다.');
 const h=hid?hero(s,hid):readyHeroes(s,cid).find(h=>h.id===c.governor)||readyHeroes(s,cid)[0];
 if(!h||h.city!==cid||!actionPoints(s,h))throw Error('이번 달 행동 가능한 장수를 선택하세요.');
 return h;
}
function recordHero(s,h,msg){if(!h)return;h.history??=[];h.history.unshift({turn:s.turn,msg});h.history=h.history.slice(0,24);}
function spendAction(s,h,label){
 h.lastActTurn=s.turn;h.lastAction=label;recordHero(s,h,label);
 s.party=s.party.filter(id=>id!==h.id);
}
function actionParty(s){
 if(s.battle||s.status!=='playing')throw Error('현재 전략 명령을 실행할 수 없습니다.');
 const p=readyParty(s);
 if(!p.length)throw Error('이번 달 행동 가능한 출전 장수를 선택하세요.');
 if(p.length!==s.party.length)throw Error('행동을 완료한 장수를 출전 부대에서 제외하세요.');
 return p;
}
const makeHero=h=>({...h,appeared:h.faction!=='free'||h.arrival===1,discovered:h.faction!=='free'||h.arrival===1,city:h.city||faction(h.faction).home,level:1,xp:0,loyalty:h.faction==='free'?50:h.name===faction(h.faction)?.lord?100:55+Array.from(h.id).reduce((n,c)=>n+c.charCodeAt(0),0)%36,alive:true,capturedBy:null,troops:0,injured:0,lastActTurn:0,lastAction:'',equip:{weapon:null,armor:null,horse:null,relic:null}});
// 044: consolidate removed resource types without losing existing saved stockpiles.
const mergeResources=r=>({gold:r.gold+(r.iron??0),food:r.food+(r.wood??0)});
function normalizeSave(s){
 assertRelationData();
 s.playerName??=s.lord;s.stage??=1;s.unification??=null;
 s.intel??={};s.raids??={};s.defenseQueue??=[];s.supportCities??=[];s.leaders??={};s.story??={};s.expenses=mergeResources(s.expenses??{gold:0,food:0});s.monthReport??=null;
 if(Object.hasOwn(s,'wood')||Object.hasOwn(s,'iron')){Object.assign(s,mergeResources(s));delete s.wood;delete s.iron;}
 if(s.monthReport)for(const k of ['revenue','net','previousExpenses'])s.monthReport[k]=mergeResources(s.monthReport[k]);
 // 017/earlier: preserve all existing officers, cities, progress, and battle.
 // Only the new unaffiliated officers are appended; never reset existing officers.
 if(s.heroes.length===D.legacyPeopleCount){
  const ids=new Set(s.heroes.map(h=>h.id));
  const additions=D.people.slice(D.legacyPeopleCount).filter(h=>!ids.has(h.id));
  s.heroes.push(...additions.map(d=>{const h=makeHero(d);h.appeared=d.arrival<=s.turn;h.discovered=h.appeared&&!d.rumor;return h;}));
  log(s,'장수 확장: 재야 인재 '+additions.length+'명이 시대별 등장 명단에 추가되었습니다.');
 }
 const legacy=new Set(s.heroes.filter(h=>h.troops===undefined).map(h=>h.id));
 for(const h of s.heroes){h.lastActTurn??=0;h.lastAction??='';h.capturedBy??=null;h.troops??=0;const d=byId(D.people,h.id);h.arrival=d.arrival??1;h.rumor=!!d.rumor;h.appeared??=h.faction!=='free'||!h.alive||!!h.capturedBy||h.arrival<=s.turn;h.discovered??=h.faction!=='free'||!h.alive||h.appeared&&!h.rumor;if(h.faction!=='free'||!h.alive||h.capturedBy){h.appeared=true;h.discovered=true;}syncVitals(h);h.merits??={};h.recommendedBy??=null;h.grudgeFaction??=null;h.lastPrisonerAttempt??=0;h.history??=[];}
 for(const f of D.factions.filter(f=>f.id!=='neutral'))s.leaders[f.id]??=s.heroes.find(h=>h.faction===f.id&&h.name===f.lord&&h.alive)?.id||null;
 for(const c of s.cities){c.training??=40;c.autoOrder??='none';if(legacy.size)assignReserve(s,c.id,Math.max(0,Math.floor(c.garrison*.72)-assignedTroops(s,c.id)),stationed(s,c.id).filter(h=>legacy.has(h.id)));}
 for(const [id,i] of Object.entries(s.intel))i.free=i.free.filter(v=>hero(s,v.id)?.appeared&&hero(s,v.id)?.discovered);
 if(s.battle&&s.battle.mode!=='defense')initBattleTroops(s,s.battle);
 if(s.battle)for(const u of s.battle.units){const h=hero(s,u.hero);if(h){u.ultimate??=ultimateFor(h);u.ultimateUsed??=false;u.trait??=officerTrait(h);u.defeats??=0;}}
 if(s.battle)for(const u of s.battle.units.filter(u=>u.side==='ally')){
  const h=hero(s,u.hero);if(h&&actionPoints(s,h))spendAction(s,h,s.battle.mode==='hunt'?'사냥':'성 공략');
 }
 s.party=s.party.filter(id=>{const h=hero(s,id);return h?.city===s.location&&actionPoints(s,h);});
 if(!s.battle&&owned(s).length===s.cities.length&&!s.unification)updateStatus(s);
 return s;
}
const relation=(s,id)=>s.relations[id]||{type:'war',value:0,until:0};
const log=(s,msg)=>{s.log.unshift({turn:s.turn,msg});s.log=s.log.slice(0,2000)};
const doItem=id=>byId(D.items,id);
const giveItem=(s,id,n=1)=>s.inventory[id]=(s.inventory[id]||0)+n;
function newGame(player='shu',name='',stage=1){
 assertRelationData();
 const f=faction(player);if(!f||player==='neutral')throw Error('세력을 선택하세요.');
 const cities=D.cities.map(c=>({...c,pop:c.grade*2500+4500,food:0,garrison:70+c.grade*35,training:40,farm:c.grade,trade:c.grade,wall:c.grade,barracks:1,loyalty:78,governor:null,autoOrder:'none'}));
 const heroes=D.people.map(makeHero);
 const playerName=name.trim().slice(0,40)||f.lord;
 stage=Number.isSafeInteger(stage)&&stage>=1?stage:1;
 if(stage>1)for(const c of cities.filter(c=>c.owner!==player)){c.garrison=Math.round(c.garrison*(1+Math.min(1.5,(stage-1)*.15)));c.training=Math.min(85,c.training+Math.min(45,(stage-1)*5));}
 const s={version:1,player,lord:playerName,playerName,stage,unification:null,turn:1,gold:1380,food:1840,cities,heroes,location:f.home,party:heroes.filter(h=>h.faction===player).slice(0,4).map(h=>h.id),relations:{},ai:{},intel:{},raids:{},inventory:{iron:1,leather:1,horse:1,talisman:1},log:[],wins:0,hunts:0,losses:0,battle:null,status:'playing'};
 for(const fa of D.factions.filter(x=>x.id!=='neutral'&&x.id!==player)){s.relations[fa.id]={type:'neutral',value:30,until:0};s.ai[fa.id]={gold:600,food:750};}
 for(const c of cities){const h=heroes.find(h=>h.faction===c.owner&&h.city===c.id);c.governor=h?.id||null;assignReserve(s,c.id,Math.floor(c.garrison*.72));}
 for(const h of heroes.filter(h=>h.faction===player))recordHero(s,h,'초기 소속 장수로 출발');
 log(s,(stage>1?stage+'단계 · ':'')+f.name+'의 군주로 출발합니다. 성을 육성하고 천하를 통일하십시오.');
 return normalizeSave(s);
}
function stats(h){let cl=D.classes[h.cls];let st={...cl,hp:cl.hp+(h.level-1)*14+Math.floor(h.war/12),atk:cl.atk+Math.floor(h.war/14)+(h.level-1)*3,def:cl.def+Math.floor(h.war/25)+(h.level-1),mp:cl.mp+Math.floor(h.intel/12)+(h.level-1)*4,move:cl.move};if(cl.kind==='fire'||cl.kind==='heal')st.atk=cl.atk+Math.floor(h.intel/11)+(h.level-1)*3;for(const id of Object.values(h.equip)){const it=doItem(id);if(it)for(const k of ['atk','def','hp','mp','move'])st[k]+=it[k]||0;}return st;}
function vitals(h){const st=stats(h);return {hp:clamp(h.hp??Math.floor(st.hp*(h.injured>0?.65:1)),0,st.hp),maxHp:st.hp,mp:clamp(h.mp??st.mp,0,st.mp),maxMp:st.mp};}
function syncVitals(h){const v=vitals(h);h.hp=v.hp;h.mp=v.mp;return v;}
function recover(h,rate=.10){const v=vitals(h);h.hp=Math.min(v.maxHp,v.hp+Math.ceil(v.maxHp*rate));h.mp=Math.min(v.maxMp,v.mp+Math.ceil(v.maxMp*rate));}
const trait=h=>h.war>=h.intel&&h.war>=h.charm?'무장':h.intel>=h.charm?'지장':'덕장';
const hiddenHeroes=(s,cid)=>s.heroes.filter(h=>available(h)&&h.faction==='free'&&h.city===cid&&h.appeared&&!h.discovered);
function discover(s,cid,hid){const h=actionHero(s,cid,hid),pool=hiddenHeroes(s,cid);if(!pool.length)throw Error('현재 탐색할 새로운 인재가 없습니다.');pay(s,{gold:20});spendAction(s,h,'인재 탐색');const chance=clamp(40+Math.round(h.intel/2),5,95);if(rand(1,100)>chance){log(s,h.name+'의 인재 탐색 실패.');return null;}const found=pool[0];found.discovered=true;log(s,h.name+'이(가) '+found.name+'을(를) 발견했습니다.');return found;}
function emerge(s){let appeared=[];for(const h of s.heroes)if(!h.appeared&&h.arrival<=s.turn){h.appeared=true;h.discovered=!h.rumor;if(city(s,h.city).owner===s.player){appeared.push(h);log(s,city(s,h.city).name+' · '+(h.discovered?'재야 장수 '+h.name+' 등장':'새로운 인재의 소문'));}}return appeared;}
function officerTrait(h){if(h.cls==='healer')return '명의';if(h.id==='liubei'||h.charm>=90)return '인덕';if(h.war>=85)return '용맹';if(h.intel>=85)return '지략';if(h.charm>=75)return '교섭';if(h.intel>=65)return '내정가';return '근면';}
function ultimateFor(h){if(D.specials[h.id])return D.specials[h.id];if(h.cls==='healer')return D.classUltimates.healer;if(h.intel>=75&&h.intel>=h.war&&h.intel>=h.charm&&h.cls!=='mage')return {name:'기책',kind:'weaken',range:[1,3],target:'enemy',cost:16,area:1,desc:'범위 피해와 방어력 감소'};if(h.charm>=75&&h.charm>=h.war&&h.charm>=h.intel)return {name:'결속의 외침',kind:'buff',range:[0,2],target:'ally',cost:15,area:1,desc:'주변 아군 공격·방어 강화'};return D.classUltimates[h.cls];}
function merit(h,key,n=1){if(!h)return;h.merits??={};h.merits[key]=(h.merits[key]||0)+n;}
const kinGroup=(a,b)=>D.families.some(g=>g.includes(a)&&g.includes(b));
const oathGroup=(a,b)=>D.oaths.some(g=>g.includes(a)&&g.includes(b));
function related(s,h){return s.heroes.filter(v=>v.id!==h.id&&(kinGroup(h.id,v.id)||oathGroup(h.id,v.id)||D.recommendations.some(([a,b])=>a===h.id&&b===v.id))).map(v=>({id:v.id,name:v.name,kind:kinGroup(h.id,v.id)?'가족':oathGroup(h.id,v.id)?'의형제':'추천 인재',faction:v.faction,appeared:v.appeared,alive:v.alive}));}
function joinFamily(s,parent,h){if(!available(parent)||!available(h)||h.faction!=='free'||!h.appeared||city(s,parent.city)?.owner!==parent.faction||parent.faction==='free'||parent.faction==='neutral')return false;h.faction=parent.faction;h.city=parent.city;h.troops=0;h.discovered=true;h.loyalty=95;spendAction(s,h,'가족 합류');log(s,'가족 합류: '+h.name+'이(가) '+parent.name+'의 '+city(s,parent.city).name+'에 자동 등용되었습니다.');return true;}
function processRelations(s){
 assertRelationData();
 for(const [parentId,...children] of D.families){const parent=hero(s,parentId);if(available(parent)&&parent.faction!=='free')for(const id of children)joinFamily(s,parent,hero(s,id));}
 // The Sun brothers can reunite even if their father is not serving.
 for(const [a,b] of [['손권','손책'],['손책','손권']]){const x=s.heroes.find(h=>h.name===a),y=s.heroes.find(h=>h.name===b);if(x&&y)joinFamily(s,x,y);}
 for(const [from,to] of D.recommendations){const a=hero(s,from),b=hero(s,to);if(!available(a)||a.faction==='free'||a.faction==='neutral'||city(s,a.city)?.owner!==a.faction||!available(b)||b.faction!=='free'||!b.appeared||s.story['rec:'+to])continue;b.discovered=true;b.city=a.city;b.recommendedBy=a.id;s.story['rec:'+to]=true;log(s,'인재 추천: '+a.name+'이(가) '+b.name+'을(를) '+city(s,a.city).name+'에 초대했습니다. 같은 세력에서 등용 성공률 +15%');}
 for(const g of D.oaths){const hs=g.map(id=>hero(s,id));const k='oath:'+g[0];if(!s.story[k]&&hs.every(h=>available(h)&&h.faction===hs[0].faction&&h.faction!=='free'&&h.city===hs[0].city)){s.story[k]=true;log(s,'의형제 사건: '+hs.map(h=>h.name).join(' · ')+'의 결의. 함께 출전하면 연계 효과를 얻습니다.');}}
 // Historical/novel-inspired scenario milestones, not a claim of historical dates.
 for(const ev of [{key:'three_visits',names:['서서','방통','제갈량'],title:'삼고의 인재 인연',bonus:5},{key:'jiangdong',names:['손책','손권'],title:'강동의 형제 결속',bonus:5},{key:'xiliang',names:['마등','마초'],title:'서량의 결속',bonus:4}]){
  const hs=ev.names.map(n=>s.heroes.find(h=>h.name===n));if(s.story[ev.key]||hs.some(h=>!available(h)||h.faction==='free'||h.faction==='neutral'||h.faction!==hs[0]?.faction))continue;
  s.story[ev.key]=true;for(const h of hs)h.loyalty=Math.min(100,h.loyalty+ev.bonus);log(s,'인연 사건 · '+ev.title+' · '+hs.map(h=>h.name).join('·')+' 충성 +'+ev.bonus);
 }

}
function leaderOf(s,fid){return hero(s,s.leaders?.[fid])||s.heroes.find(h=>h.name===faction(fid)?.lord&&h.faction===fid&&h.alive);}
function succession(s,fid){if(!fid||fid==='free'||fid==='neutral')return;const old=leaderOf(s,fid);if(old?.alive&&old.faction===fid)return;let list=s.heroes.filter(h=>available(h)&&h.faction===fid&&city(s,h.city)?.owner===fid);list.sort((a,b)=>Number(!!old&&kinGroup(old.id,b.id))-Number(!!old&&kinGroup(old.id,a.id))||b.charm-a.charm);const next=list[0];s.leaders[fid]=next?.id||null;if(next){next.loyalty=100;if(fid===s.player)s.lord=next.name;log(s,'군주 계승: '+next.name+'이(가) '+faction(fid).name+'의 새 군주가 되었습니다.');}}
function officerDeath(s,h,killer,reason='전사'){if(!h?.alive)return;const fid=h.faction;h.alive=false;h.hp=0;h.troops=0;h.capturedBy=null;detachGovernor(s,h);s.party=s.party.filter(id=>id!==h.id);log(s,h.name+(reason==='숙청'?'이(가) 숙청되어 달나라에 갔습니다. (사망)':reason==='등용 거부로 사망'?'이(가) 등용을 거부한 뒤 별나라에 갔습니다. (사망)':' 전사'));recordHero(s,h,reason);for(const v of s.heroes.filter(v=>available(v)&&v.faction===fid&&v.id!==h.id&&(kinGroup(h.id,v.id)||oathGroup(h.id,v.id)))){v.grudgeFaction=killer;log(s,v.name+' · '+h.name+'의 전사로 복수의 결의 (해당 세력 상대 공격 +10%)');}if(killer!==fid){if(fid===s.player&&s.relations[killer]){s.relations[killer].type='war';s.relations[killer].value=0;s.relations[killer].until=0;}if(killer===s.player&&s.relations[fid]){s.relations[fid].type='war';s.relations[fid].value=0;s.relations[fid].until=0;}}succession(s,fid);}
function decorateBattle(s,b){
 for(const u of b.units){const h=hero(s,u.hero);if(!h)continue;u.ultimate??=ultimateFor(h);u.ultimateUsed??=false;u.trait=officerTrait(h);u.defeats??=0;u.attackBonus=0;u.defenseBonus=0;const companions=b.units.filter(v=>v!==u&&v.side===u.side&&v.hero&&v.hp>0);if(companions.some(v=>kinGroup(h.id,v.hero))){u.attackBonus+=.08;u.defenseBonus+=2;u.bond='가족';}if(companions.some(v=>oathGroup(h.id,v.hero))){u.attackBonus+=.12;u.defenseBonus+=2;u.bond=(u.bond?u.bond+' · ':'')+'의형제';}const foe=u.side==='ally'?b.enemyOwner:s.player;if(h.grudgeFaction===foe)u.attackBonus+=.10;if(u.trait==='용맹')u.attackBonus+=.04;if(u.trait==='지략')u.defenseBonus+=1;if(u.trait==='근면')u.attackBonus+=.02;}
}
function paySalaries(s,fid){const list=s.heroes.filter(h=>available(h)&&h.faction===fid),a=fid===s.player?s:s.ai[fid],cost=list.length*5;if(!a)return 0;if(a.gold<cost){for(const h of list)if(!isLord(h,s))h.loyalty=Math.max(0,h.loyalty-2);if(fid===s.player)log(s,'봉록 부족 · 군주 외 장수 충성도 -2');}const paid=Math.min(a.gold,cost);a.gold-=paid;return paid;}
function specialty(cid){const c=byId(D.cities,cid);return ({산악:'steel',동굴:'talisman',숲:'bow',초원:'horse',평야:'iron'})[c?.terrain]||'iron';}
function shopPrice(cid,id){const it=doItem(id);return it?Math.round(it.cost*(specialty(cid)===id?0.85:1)):0;}
function setAuto(s,cid,order){const c=city(s,cid);if(s.battle||s.status!=='playing'||c?.owner!==s.player||!['none','develop','train','recruit','draft','balanced'].includes(order))throw Error('자동 경영 명령을 확인하세요.');c.autoOrder=order;}
function autoManage(s){for(const c of owned(s)){const h=hero(s,c.governor);if(!h||h.city!==c.id||!actionPoints(s,h))continue;try{let order=c.autoOrder;if(order==='balanced')order=(c.garrison<Math.max(180,stationed(s,c.id).length*55)&&canPay(s,{gold:90,food:75}))?'draft':freeHeroes(s,c.id).length&&s.gold>=100?'recruit':c.training<75?'train':'develop';if(order==='draft'&&canPay(s,{gold:90,food:75}))recruitTroops(s,c.id,h.id);else if(order==='recruit'&&s.gold>=100){const candidates=freeHeroes(s,c.id).sort((a,b)=>Number(!!b.recommendedBy)-Number(!!a.recommendedBy)||b.war+b.intel+b.charm-a.war-a.intel-a.charm);if(candidates.length)missionResult(s,h,c.id,'recruit',candidates[0]);else if(hiddenHeroes(s,c.id).length&&s.gold>=20)discover(s,c.id,h.id);}else if(order==='train'&&c.garrison>0&&c.training<100)trainTroops(s,c.id,h.id);else if(order==='develop'){const k=['farm','trade','wall','barracks'].filter(k=>c[k]<10&&canPay(s,upgradeCost(c,k,h))).sort((a,b)=>c[a]-c[b])[0];if(k)upgrade(s,c.id,k,h.id);}}catch(e){log(s,c.name+' 자동 경영 보류: '+e.message);}}}

const loyaltyFactor=c=>.65+.35*clamp(c.loyalty,0,100)/100;
function income(s){let a={gold:0,food:0};for(const c of owned(s)){const gov=hero(s,c.governor),bonus=available(gov)&&gov.city===c.id&&gov.faction===s.player?Math.floor(gov.charm/5):0,f=loyaltyFactor(c);a.gold+=Math.round((55+c.trade*36+Math.floor(c.pop/300)+bonus)*f);a.food+=Math.round((110+c.farm*62+bonus)*f);a.food+=Math.round((22+c.farm*7)*f);a.gold+=Math.round((12+c.trade*5)*f);}return a;}
function upgradeCost(c,k,h){const l=c[k],discount=1-(h?Math.min(.25,h.intel/400):0),ratios={farm:[.45,.55],trade:[1,0],wall:[.60,.40],barracks:[.45,.55]}[k];if(!ratios)throw Error('시설을 확인하세요.');const total=(180+l*100)*discount;return Object.fromEntries(['gold','food'].map((key,i)=>[key,Math.ceil(total*ratios[i])]));}
const wallDefense=c=>Math.max(0,(c.wall||0)*2);
const draftAmount=c=>Math.max(1,Math.round((65+c.barracks*12)*loyaltyFactor(c)));
function monthlyBudget(s){const revenue=income(s),salary=activeHeroes(s).length*5,upkeep=owned(s).reduce((n,c)=>n+Math.ceil(c.garrison/8),0)+activeHeroes(s).length*4;return {revenue,salary,upkeep,net:{...revenue,gold:revenue.gold-salary,food:revenue.food-upkeep}};}
function canPay(s,cost){return Object.entries(cost).every(([k,v])=>(s[k]||0)>=v);}
function pay(s,cost){if(!canPay(s,cost))throw Error('자원이 부족합니다.');for(const [k,v] of Object.entries(cost)){s[k]-=v;if(s.version===1){s.expenses??={gold:0,food:0};s.expenses[k]=(s.expenses[k]||0)+v;}}}
function upgrade(s,id,k,hid){const h=actionHero(s,id,hid),c=city(s,id);if(!['farm','trade','wall','barracks'].includes(k)||c[k]>=10)throw Error('최대 개발 단계입니다.');pay(s,upgradeCost(c,k,h));c[k]++;if(officerTrait(h)==='내정가'&&['farm','trade'].includes(k))c.pop+=20;spendAction(s,h,'시설 개발');merit(h,'development');log(s,h.name+'이(가) '+c.name+'의 시설을 '+c[k]+'단계로 개발했습니다.');}
function recruitTroops(s,id,hid){const h=actionHero(s,id,hid),c=city(s,id);pay(s,{gold:90,food:75});const amount=draftAmount(c);addTroops(c,amount,20);c.loyalty=Math.max(40,c.loyalty-2);spendAction(s,h,'징병');merit(h,'drafts');log(s,h.name+'이(가) '+c.name+'에서 ' +amount+'명의 병사를 모집했습니다.');}
function healHero(s,id,method='inn'){const h=ownOfficer(s,id),v=vitals(h);if(method==='inn'){if(v.hp===v.maxHp&&v.mp===v.maxMp&&!h.injured)throw Error('이미 완전히 회복되었습니다.');pay(s,{gold:30});h.hp=v.maxHp;h.mp=v.maxMp;h.injured=0;}else{const it=doItem(method);if(it?.type!=='consumable'||!(s.inventory[method]>0))throw Error('보유한 회복약이 없습니다.');if(!(it.healHp&&v.hp<v.maxHp||it.healMp&&v.mp<v.maxMp))throw Error('이미 최대치입니다.');s.inventory[method]--;h.hp=Math.min(v.maxHp,v.hp+(it.healHp||0));h.mp=Math.min(v.maxMp,v.mp+(it.healMp||0));}log(s,h.name+' · '+(method==='inn'?'객잔 휴식':doItem(method).name)+' · HP '+h.hp+'/'+v.maxHp+' · MP '+h.mp+'/'+v.maxMp);}
function rest(s){const list=localHeroes(s).filter(h=>{const v=vitals(h);return h.injured||v.hp<v.maxHp||v.mp<v.maxMp;});if(!list.length)throw Error('회복할 장수가 없습니다.');if(!canPay(s,{gold:30*list.length}))throw Error('금화가 부족합니다.');for(const h of list)healHero(s,h.id);}

function appoint(s,cid,hid){const c=city(s,cid),h=hero(s,hid);if(!c||c.owner!==s.player||!h||h.city!==cid||h.faction!==s.player||!h.alive)throw Error('해당 성에 있는 장수만 임명할 수 있습니다.');if(c.governor===hid)throw Error('이미 성주입니다.');actionHero(s,cid,hid);for(const x of s.cities)if(x.governor===hid)x.governor=null;c.governor=hid;spendAction(s,h,'성주 임명');log(s,h.name+'을(를) '+c.name+'의 성주로 임명했습니다.');}
const recruitChance=(h,target,s)=>clamp(Math.round(25+h.charm*.65)+(target?.recommendedBy&&s&&hero(s,target.recommendedBy)?.faction===h.faction?15:0),5,95);
const isLord=(h,s)=>s?.leaders?.[h.faction]?s.leaders[h.faction]===h.id:h.name===faction(h.faction)?.lord;
function poachChance(actor,target,s){return isLord(target,s)||target.loyalty>=100?0:clamp(Math.round(12+actor.charm*.5+(100-target.loyalty)*.8-target.loyalty*.6),3,88);}
function roadDistance(from,to){
 if(from===to)return 0;let q=[[from,0]],seen=new Set([from]);
 for(let i=0;i<q.length;i++){const [cid,n]=q[i];for(const next of neighbors(cid)){if(next===to)return n+1;if(!seen.has(next)){seen.add(next);q.push([next,n+1]);}}}return Infinity;
}
const missionRange=h=>h.equip.horse==='redhorse'?3:h.equip.horse||h.cls==='cavalry'?2:1;
function missionActors(s,cid){return activeHeroes(s).filter(h=>actionPoints(s,h)&&city(s,h.city)?.owner===s.player&&roadDistance(h.city,cid)<=missionRange(h));}
function intelSnapshot(s,cid){
 const c=city(s,cid);
 const view=h=>({id:h.id,name:h.name,faction:h.faction,cls:h.cls,level:h.level,loyalty:h.loyalty,war:h.war,intel:h.intel,charm:h.charm,troops:h.troops??0});
 return {turn:s.turn,owner:c.owner,garrison:c.garrison,assigned:assignedTroops(s,cid),training:c.training,pop:c.pop,wall:c.wall,trade:c.trade,farm:c.farm,barracks:c.barracks,loyalty:c.loyalty,governor:c.governor,officers:stationed(s,cid).map(view),free:freeHeroes(s,cid).map(view)};
}
function knownIntel(s,cid){const c=city(s,cid);if(!c)return null;if(c.owner===s.player)return intelSnapshot(s,cid);const i=s.intel?.[cid];return i?.owner===c.owner?i:null;}
function freshIntel(s,cid){const i=knownIntel(s,cid);return !!i&&s.turn-i.turn<=2;}
function gateRisk(s,actor,cid,kind){
 const c=city(s,cid);if(!c||c.owner===actor.faction)return 0;
 const horse=actor.equip.horse?7:actor.cls==='cavalry'?4:0;const diplomacyBonus=officerTrait(actor)==='교섭'?2:0;
 return clamp(Math.round(12+c.wall*4+c.garrison/45-actor.intel*.13-actor.war*.04-horse-diplomacyBonus+(kind==='poach'?9:0)-(c.owner==='neutral'?8:0)),3,65);
}
function missionCost(actor,cid,kind){let d=roadDistance(actor.city,cid);return {gold:kind==='scout'?50:kind==='poach'?260:100,food:15*d};}
function detachGovernor(s,h){for(const c of s.cities)if(c.governor===h.id)c.governor=null;}
function capture(s,h,cid){const c=city(s,cid);detachGovernor(s,h);h.troops=0;h.capturedBy=c.owner;h.city=cid;h.lastPrisonerAttempt??=0;recordHero(s,h,c.name+'에서 포로가 됨');s.party=s.party.filter(id=>id!==h.id);}
function returnPrisoner(s,h){const destination=s.cities.find(c=>c.owner===h.faction&&c.id===faction(h.faction)?.home)||s.cities.find(c=>c.owner===h.faction);h.capturedBy=null;h.troops=0;if(destination)h.city=destination.id;else h.faction='free';h.lastActTurn=s.turn;h.lastAction='포로 석방';recordHero(s,h,destination?destination.name+'으로 귀환':'재야 장수로 석방');}
function freeConqueredPrisoners(s,cid,old){for(const h of s.heroes.filter(h=>h.alive&&h.city===cid&&h.capturedBy===old)){returnPrisoner(s,h);log(s,h.name+'이(가) 성 함락으로 석방되었습니다.');}}
function ransom(s,id){const h=hero(s,id);if(!h?.alive||h.faction!==s.player||!h.capturedBy)throw Error('구출할 아군 포로가 없습니다.');pay(s,{gold:300});returnPrisoner(s,h);log(s,h.name+'이(가) 몸값 300금으로 귀환했습니다.');}
function ownPrisoner(s,id){if(s.battle||s.status!=='playing'||s.defenseQueue?.length)throw Error('현재 포로 명령을 실행할 수 없습니다.');const h=hero(s,id);if(!h?.alive||h.capturedBy!==s.player||city(s,h.city)?.owner!==s.player)throw Error('억류 중인 포로가 없습니다.');return h;}
function releasePrisoner(s,id){const h=ownPrisoner(s,id);returnPrisoner(s,h);log(s,h.name+'을(를) 석방했습니다. '+(h.faction==='free'?'재야 장수 전환':city(s,h.city).name+'으로 귀환'));}
function prisonerActor(s,h){return readyHeroes(s,h.city).sort((a,b)=>b.charm-a.charm||a.id.localeCompare(b.id))[0]||null;}
function prisonerChance(actor,h){return actor?clamp(Math.round(25+actor.charm*.65-h.loyalty*.45),5,90):0;}
function recruitPrisoner(s,id,actorId){const h=ownPrisoner(s,id);if(h.lastPrisonerAttempt===s.turn)throw Error('이 포로는 이번 달에 이미 등용을 시도했습니다.');const actor=actionHero(s,h.city,actorId);const chance=prisonerChance(actor,h);pay(s,{gold:100});h.lastPrisonerAttempt=s.turn;spendAction(s,actor,'포로 등용');const won=rand(1,100)<=chance;if(won){detachGovernor(s,h);h.faction=s.player;h.capturedBy=null;h.troops=0;h.loyalty=65;h.appeared=h.discovered=true;spendAction(s,h,'포로 등용 합류');merit(actor,'recruits');}if(!won&&rand(1,100)<=3){officerDeath(s,h,s.player,'등용 거부로 사망');const msg=h.name+'이(가) 등용을 거부한 뒤 별나라에 갔습니다.';return {won:false,died:true,chance,msg};}const msg=actor.name+' · '+h.name+(won?' 포로 등용 성공!':' 포로 등용 거절 (다음 달 재시도)');recordHero(s,h,won?'등용 성공':'등용 거절');log(s,msg);if(won)processRelations(s);return {won,chance,msg};}
function purgePrisoner(s,id){const h=ownPrisoner(s,id);officerDeath(s,h,s.player,'숙청');}

function missionActor(s,cid,hid){if(!hid)throw Error('등용 또는 정찰을 시도할 장수를 선택하세요.');const actor=hero(s,hid);if(!actor)throw Error('장수를 확인하세요.');actionHero(s,actor.city,hid);if(roadDistance(actor.city,cid)>missionRange(actor))throw Error('이 장수의 이동 가능 범위를 벗어났습니다. 명마를 장착하세요.');return actor;}
function missionResult(s,actor,cid,kind,target,isAI=false){
 assertRelationData();
 const c=city(s,cid),cost=missionCost(actor,cid,kind),risk=gateRisk(s,actor,cid,kind),chance=kind==='scout'?100:kind==='poach'?poachChance(actor,target,s):recruitChance(actor,target,s),origin=actor.city;
 if(isAI){const a=s.ai[actor.faction];if(!a||a.gold<cost.gold||a.food<cost.food)return null;a.gold-=cost.gold;a.food-=cost.food;}else pay(s,cost);
 spendAction(s,actor,kind==='scout'?'정찰':kind==='poach'?'적장 회유':'장수 등용');
 const prefix=isAI?faction(actor.faction).name+'의 ':'';
 if(risk&&rand(1,100)<=risk){
  capture(s,actor,cid);
  const msg=prefix+actor.name+'이(가) '+c.name+' 관문에서 붙잡혀 포로가 되었습니다.';
  if(!isAI&&c.owner!==s.player&&c.owner!=='neutral')s.relations[c.owner].value=clamp(s.relations[c.owner].value-10,0,100);
  log(s,msg);return {won:false,captured:true,chance,risk,msg};
 }
 if(kind==='scout'){s.intel[cid]=intelSnapshot(s,cid);const msg=actor.name+'의 '+c.name+' 정찰 성공!';log(s,msg);return {won:true,captured:false,chance,risk,msg};}
 const won=rand(1,100)<=chance;
 if(won){detachGovernor(s,target);target.troops=0;target.faction=actor.faction;target.city=origin;target.loyalty=kind==='poach'?60:75;target.capturedBy=null;s.party=s.party.filter(id=>id!==target.id);target.appeared=true;target.discovered=true;spendAction(s,target,kind==='poach'?'귀순':'등용 합류');merit(actor,'recruits');if(!s.battle)processRelations(s);}
 const msg=prefix+actor.name+'의 '+(kind==='poach'?'회유':'등용')+(won?' 성공! ':' 실패. ')+target.name+(won?'이(가) '+city(s,origin).name+'에 합류했습니다.':'이(가) 제안을 거절했습니다.');
 if(kind==='poach'){
  let other=isAI?actor.faction:c.owner;
  if(s.relations[other])s.relations[other].value=clamp(s.relations[other].value-(won?20:7),0,100);
 }
 if(!isAI&&c.owner!==s.player&&freshIntel(s,cid))s.intel[cid]=intelSnapshot(s,cid);
 log(s,msg);return {won,captured:false,chance,risk,msg};
}
function scout(s,cid,hid){const c=city(s,cid);if(!c||c.owner===s.player)throw Error('다른 세력의 성을 선택하세요.');const actor=missionActor(s,cid,hid);return missionResult(s,actor,cid,'scout',null);}
function recruit(s,id,hid){
 const h=hero(s,id);if(!available(h)||h.faction!=='free'||!h.appeared||!h.discovered)throw Error('등용 대상이 변경되었습니다. 정찰 정보를 갱신하세요.');
 const c=city(s,h.city),actor=missionActor(s,c.id,hid);
 if(c.owner!==s.player&&(!freshIntel(s,c.id)||!knownIntel(s,c.id).free.some(v=>v.id===id)))throw Error('먼저 이 성을 정찰하세요.');
 return missionResult(s,actor,c.id,'recruit',h);
}
function poach(s,id,hid){
 const target=hero(s,id);if(!available(target)||target.faction===s.player||target.faction==='free'||target.faction==='neutral')throw Error('회유 대상이 변경되었습니다. 정찰 정보를 갱신하세요.');
 const c=city(s,target.city),actor=missionActor(s,c.id,hid),intel=knownIntel(s,c.id);
 if(c.owner!==target.faction||!freshIntel(s,c.id)||!intel.officers.some(h=>h.id===id))throw Error('먼저 이 성을 정찰하세요.');
 if(!poachChance(actor,target,s))throw Error('군주 또는 충성도 100인 장수는 회유할 수 없습니다.');
 return missionResult(s,actor,c.id,'poach',target);
}
// One AI emissary can travel to a nearby player city in each faction's monthly phase.
function aiRecruitMission(s,fid){
 if(['truce','allied'].includes(relation(s,fid).type))return null;
 const a=s.ai[fid];if(!a||a.gold<100)return null;
 let options=[];
 for(const actor of s.heroes.filter(h=>available(h)&&h.faction===fid&&!isLord(h,s)&&h.lastActTurn<s.turn&&city(s,h.city)?.owner===fid)){
  for(const c of owned(s)){const d=roadDistance(actor.city,c.id);if(d>missionRange(actor))continue;
   for(const target of freeHeroes(s,c.id)){if(a.gold>=100&&a.food>=15*d)options.push({actor,c,target,kind:'recruit',score:recruitChance(actor,target,s)-gateRisk(s,actor,c.id,'recruit')});}
   for(const target of stationed(s,c.id)){const chance=poachChance(actor,target,s);if(chance&&a.gold>=260&&a.food>=15*d)options.push({actor,c,target,kind:'poach',score:chance-gateRisk(s,actor,c.id,'poach')+10});}
  }
 }
 options.sort((a,b)=>b.score-a.score);const o=options[0];return o?missionResult(s,o.actor,o.c.id,o.kind,o.target,true):null;
}
function ownOfficer(s,id){if(s.battle||s.status!=='playing')throw Error('현재 명령을 실행할 수 없습니다.');const h=hero(s,id);if(!available(h)||h.faction!==s.player||city(s,h.city)?.owner!==s.player)throw Error('아군 성에 있는 장수만 가능합니다.');return h;}
function rewardGain(s,h,item=null){const c=city(s,h.city),gov=hero(s,c.governor),charm=available(gov)&&gov.city===c.id&&gov.faction===c.owner?gov.charm:50;return item?Math.max(1,Math.round(Math.max(10,Math.min(30,item.cost/20))*(.5+charm/100))):Math.max(1,Math.round(charm/5));}
function rewardItem(s,hid,id){const h=ownOfficer(s,hid),item=doItem(id);if(!item||item.type==='consumable'||!(s.inventory[id]>0))throw Error('보유한 상품이 없습니다.');if(h.loyalty>=100)throw Error('충성도가 이미 최대입니다.');s.inventory[id]--;h.loyalty=clamp(h.loyalty+rewardGain(s,h,item),0,100);log(s,h.name+'에게 '+item.name+'을(를) 포상했습니다.');}
function gift(s,id){let h=ownOfficer(s,id);if(h.loyalty>=100)throw Error('충성도가 이미 최대입니다.');pay(s,{gold:80});h.loyalty=clamp(h.loyalty+rewardGain(s,h),0,100);log(s,h.name+'에게 포상했습니다.');}
function autoAllocateAll(s){if(s.battle||s.status!=='playing')throw Error('현재 명령을 실행할 수 없습니다.');let n=0;for(const c of owned(s))n+=assignReserve(s,c.id);if(!n)throw Error('배정할 병력이 없습니다.');log(s,'전 성 병력 자동 배정 · '+n+'명');return n;}
function rewardMany(s,ids){if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length)throw Error('포상할 장수를 선택하세요.');const hs=ids.map(id=>ownOfficer(s,id));if(hs.some(h=>h.loyalty>=100))throw Error('충성도 최대 장수는 제외하세요.');pay(s,{gold:80*hs.length});for(const h of hs){h.loyalty=clamp(h.loyalty+rewardGain(s,h),0,100);recordHero(s,h,'일괄 금화 포상');}log(s,'일괄 포상 · '+hs.length+'명');return hs.length;}
function autoAppointAll(s){if(s.battle||s.status!=='playing')throw Error('현재 명령을 실행할 수 없습니다.');let n=0;for(const c of owned(s)){const current=hero(s,c.governor);if(available(current)&&current.city===c.id&&current.faction===s.player)continue;const h=readyHeroes(s,c.id).sort((a,b)=>b.intel+b.charm-a.intel-a.charm)[0];if(h){appoint(s,c.id,h.id);n++;}}if(!n)throw Error('임명할 빈 성주 자리 또는 행동 가능 장수가 없습니다.');return n;}
function changeClass(s,id,cls){const h=hero(s,id);if(!h||h.faction!==s.player||!D.classes[cls]||h.cls===cls)throw Error('병종을 확인하세요.');actionHero(s,h.city,id);pay(s,{gold:120});h.cls=cls;syncVitals(h);spendAction(s,h,'병종 전직');log(s,h.name+'의 병종을 '+D.classes[cls].name+'(으)로 변경했습니다.');}
function buy(s,id,cid=s.location){let it=doItem(id);if(!it)throw Error('장비가 없습니다.');if(s.battle||s.status!=='playing'||city(s,cid)?.owner!==s.player)throw Error('아군 성에서만 구매할 수 있습니다.');pay(s,{gold:shopPrice(cid,id)});giveItem(s,id);log(s,it.name+'을(를) 구입했습니다.');}
function equip(s,hid,type,id){let h=ownOfficer(s,hid);if(!Object.hasOwn(h.equip,type))throw Error('장비를 확인하세요.');if(h.equip[type]===(id||null))return;let prev=h.equip[type];if(id){let it=doItem(id);if(!it||it.type!==type||!(s.inventory[id]>0))throw Error('보유하지 않은 장비입니다.');s.inventory[id]--;}if(prev)giveItem(s,prev);h.equip[type]=id||null;syncVitals(h);log(s,h.name+'의 '+({weapon:'무기',armor:'갑옷',horse:'말',relic:'보물'}[type])+'을(를) 변경했습니다.');}
function toggleParty(s,id){const h=hero(s,id);if(!h||h.faction!==s.player||!available(h)||h.city!==s.location)throw Error('현재 성의 장수만 출전할 수 있습니다.');if(s.party.includes(id)){s.party=s.party.filter(x=>x!==id);return;}if(!actionPoints(s,h))throw Error(h.name+'은(는) 이번 달 행동을 완료했습니다.');if(s.party.length>=5)throw Error('출전 부대는 최대 5명입니다.');s.party.push(id);}
// Redeployment is separate from the five-officer combat party and the assembly base.
function transferGroup(s,fromId,toId,ids){
 if(s.battle||s.status!=='playing'||s.defenseQueue?.length)throw Error('현재 전략 명령을 실행할 수 없습니다.');
 const origin=city(s,fromId),target=city(s,toId);
 if(origin?.owner!==s.player||target?.owner!==s.player||!neighbors(fromId).includes(toId))throw Error('인접한 아군 성으로 이동할 수 있습니다.');
 if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length)throw Error('이동할 장수를 선택하세요.');
 const eligible=readyHeroes(s,fromId),group=ids.map(id=>eligible.find(h=>h.id===id));
 if(group.some(h=>!h))throw Error('출발 성의 행동 가능한 장수만 이동할 수 있습니다.');
 const cost=transferGroupCost(group),soldiers=group.reduce((n,h)=>n+(h.troops||0),0);
 pay(s,cost);moveTroops(s,origin,target,group);
 for(const h of group){if(origin.governor===h.id)origin.governor=null;spendAction(s,h,'부대 이동');}
 log(s,origin.name+' → '+target.name+' · 장수 '+group.length+'명, 병력 '+soldiers+'명 이동');
 return {officers:group.length,soldiers,food:cost.food};
}
// Legacy callers can still move their currently assembled party and follow it.
function transfer(s,id){const party=actionParty(s);const result=transferGroup(s,s.location,id,party.map(h=>h.id));s.location=id;return result;}
function selectBase(s,id){const c=city(s,id);if(c?.owner!==s.player)throw Error('아군 성이 아닙니다.');s.location=id;s.party=readyHeroes(s).slice(0,5).map(h=>h.id);}
function diplomacy(s,id,act,hid){if(!s.relations[id]||!s.cities.some(c=>c.owner===id))throw Error('외교 상대가 없습니다.');const h=actionHero(s,hid?hero(s,hid)?.city:s.location,hid),r=s.relations[id];if(act==='gift'){pay(s,{gold:120});r.value=clamp(r.value+Math.round(10+h.charm*.2),0,100);}
 else if(act==='peace'){if(r.value<35)throw Error('우호도 35 이상이 필요합니다.');pay(s,{gold:100});r.type='truce';r.until=s.turn+6;r.value=clamp(r.value+Math.round(5+h.charm*.1),0,100);}
 else if(act==='ally'){if(r.value<65)throw Error('우호도 65 이상이 필요합니다.');pay(s,{gold:200});r.type='allied';r.until=s.turn+12;}
 else if(act==='war'){r.type='war';r.value=0;r.until=0;}
 else if(act==='trade'){if(r.type!=='truce'&&r.type!=='allied')throw Error('화친 또는 동맹 중에만 교역할 수 있습니다.');pay(s,{gold:100});s.food+=420;}
 else throw Error('외교 명령을 확인하세요.');
 spendAction(s,h,'외교');log(s,h.name+' · '+faction(id).name+' · '+({gift:'친선 선물',peace:'화친 체결',ally:'동맹 체결',war:'선전포고',trade:'교역 완료'}[act]));
}
function updateStatus(s){
 const count=owned(s).length;
 if(!count){if(s.status!=='lost')log(s,'모든 성을 잃었습니다.');s.status='lost';return;}
 if(count===s.cities.length&&!s.unification){
  const legacyWon=s.status==='won';
  const old=s.log.find(e=>e.msg.includes('천하통일! 모든 도시'));
  s.status='won';s.raids={};cleanDefenseQueue(s);
  if(!legacyWon||!old)log(s,'천하통일! '+s.playerName+' 님이 모든 성을 통일했습니다.');
  s.unification={turn:legacyWon&&old?old.turn:s.turn,continued:false,wins:s.wins,hunts:s.hunts,losses:s.losses,heroes:activeHeroes(s).length};
 }else if(s.unification?.continued&&s.status==='won')s.status='playing';
}
function continueRule(s){if(!s.unification||s.battle||owned(s).length!==s.cities.length)throw Error('천하통일을 먼저 달성하세요.');s.unification.continued=true;s.status='playing';}
function nextStage(s){if(!s.unification||s.battle||owned(s).length!==s.cities.length)throw Error('천하통일을 먼저 달성하세요.');return newGame(s.player,s.playerName,s.stage+1);}

function cityRisk(s,c){if(c.owner!==s.player)return '';if(Object.values(s.raids||{}).some(q=>q.to===c.id)||(s.defenseQueue||[]).some(q=>q.to===c.id))return 'raid';if(!stationed(s,c.id).length)return 'empty';const hostile=neighbors(c.id).map(id=>city(s,id)).some(o=>o.owner!==s.player&&o.owner!=='neutral'&&!['truce','allied'].includes(relation(s,o.owner).type)&&relation(s,o.owner).value<65);return hostile&&(c.garrison<100||c.wall<2)?'weak':'';}
function aiRedeploy(s,f,own){const front=c=>neighbors(c.id).map(id=>city(s,id)).filter(n=>n.owner!==f.id&&n.owner!=='neutral'&&!(n.owner===s.player&&(['truce','allied'].includes(relation(s,f.id).type)||relation(s,f.id).value>=65))).length;
 const targets=own.filter(c=>front(c)>0).sort((a,b)=>stationed(s,a.id).length-stationed(s,b.id).length||a.garrison-b.garrison);for(const dest of targets){const residents=stationed(s,dest.id);if(residents.length>=3)continue;const origins=neighbors(dest.id).map(id=>city(s,id)).filter(c=>c.owner===f.id&&stationed(s,c.id).length>1&&stationed(s,c.id).length>residents.length+1).sort((a,b)=>front(a)-front(b));for(const from of origins){const h=stationed(s,from.id).filter(h=>h.id!==from.governor&&h.lastActTurn<s.turn&&vitals(h).hp>0).sort((a,b)=>b.war-a.war)[0];if(!h)continue;const cost=transferGroupCost([h]);if(s.ai[f.id].food<cost.food)continue;s.ai[f.id].food-=cost.food;moveTroops(s,from,dest,[h]);spendAction(s,h,'국경 방어 이동');if(!dest.governor)dest.governor=h.id;return;}}}
function aiTurn(s){ // one expansion or raid per faction on scheduled turns
 for(const f of D.factions.filter(f=>f.id!==s.player&&f.id!=='neutral')){
 const own=s.cities.filter(c=>c.owner===f.id);if(!own.length){delete s.raids[f.id];continue;}
 let a=s.ai[f.id];a.gold+=own.length*125;a.food+=own.length*150;paySalaries(s,f.id);
 for(const c of own){const hidden=hiddenHeroes(s,c.id);if(hidden.length&&Math.random()<.35&&stationed(s,c.id).length)hidden[0].discovered=true;}
 for(const c of own){const cap=480+c.barracks*15;if(c.garrison<cap)addTroops(c,Math.min(cap-c.garrison,rand(8,20)),20);assignReserve(s,c.id,Math.max(0,Math.floor(c.garrison*.75)-assignedTroops(s,c.id)));c.pop+=rand(20,65);if(Math.random()<.18&&a.gold>200&&c.trade<10){c.trade++;a.gold-=120;}}
 let mission=null;if(Math.random()<.35)mission=aiRecruitMission(s,f.id);
 if(!mission&&Math.random()<.30&&a.gold>=100){
  const free=own.flatMap(c=>freeHeroes(s,c.id))[0];
  const actor=free&&stationed(s,free.city).filter(h=>h.lastActTurn<s.turn).sort((x,y)=>y.charm-x.charm)[0];
  if(actor)missionResult(s,actor,free.city,'recruit',free,true);
 }
 for(const c of own){const officer=stationed(s,c.id).filter(h=>h.lastActTurn<s.turn).sort((x,y)=>y.war-x.war)[0],cost=trainingCost(c);
  if(officer&&c.garrison>0&&c.training<85&&Math.random()<.22&&a.gold>=cost.gold&&a.food>=cost.food){a.gold-=cost.gold;a.food-=cost.food;c.training+=trainingGain(c,officer);spendAction(s,officer,'군사 훈련');}
 }
 aiRedeploy(s,f,own);
 const pending=s.raids[f.id];if(!pending&&(s.turn<4||((s.turn+D.factions.indexOf(f))%3)!==0))continue;
 let options=[];for(const from of own)if(from.garrison>=95)for(const n of neighbors(from.id)){let dest=city(s,n);if(dest.owner===f.id)continue;if(dest.owner===s.player){let r=relation(s,f.id);if(r.type==='truce'||r.type==='allied'||r.value>=65)continue;}options.push({from,dest,score:from.garrison-dest.garrison-dest.wall*10-stationed(s,dest.id).length*9+rand(-40,25)+(dest.owner==='neutral'?100:0)+(dest.owner===s.player?-15:0)});}
 options.sort((a,b)=>b.score-a.score);let o=pending?options.find(x=>x.from.id===pending.from&&x.dest.id===pending.to&&x.dest.owner===s.player):options[0];if(pending){delete s.raids[f.id];if(!o)continue;}if(!o||o.score<0)continue;if(!pending&&o.dest.owner===s.player){s.raids[f.id]={from:o.from.id,to:o.dest.id,turn:s.turn+1};log(s,'침공 경보: '+f.name+'이(가) 다음 달 '+o.dest.name+'을(를) 공격할 조짐이 있습니다.');continue;}
 let {from,dest}=o,attack=Math.floor(from.garrison*.61);if(dest.owner===s.player){s.defenseQueue.push({faction:f.id,from:from.id,to:dest.id,turn:s.turn});s.relations[f.id].type='war';log(s,'침공 발생: '+f.name+'이(가) '+dest.name+'을(를) 공격했습니다. 방어 명령을 선택하세요.');continue;}from.garrison-=attack;
 const quality=from.training,oldQuality=dest.training,defense=dest.garrison*(.8+oldQuality*.005)+dest.wall*30+(dest.owner===s.player?stationed(s,dest.id).length*18:0);
 if(attack*(.8+quality*.005)+rand(0,65)>defense){
  const old=dest.owner,oldOfficers=stationed(s,dest.id);dest.owner=f.id;dest.loyalty=Math.min(dest.loyalty,55);dest.garrison=Math.max(0,attack-Math.floor(defense*.36));dest.training=quality;dest.governor=null;freeConqueredPrisoners(s,dest.id,old);
  let refuge=city(s,s.location)?.owner===old?city(s,s.location):s.cities.find(c=>c.owner===old);
  for(const h of oldOfficers){const survivors=Math.floor((h.troops||0)*.35);if(refuge){h.troops=survivors;h.city=refuge.id;addTroops(refuge,survivors,oldQuality);h.injured=Math.max(h.injured,1);}else {h.troops=0;h.faction='free';h.city=dest.id;}}
  log(s,f.name+'이(가) '+dest.name+'을(를) 점령했습니다.');if(old===s.player){s.relations[f.id].type='war';if(s.location===dest.id){s.location=owned(s)[0]?.id||dest.id;s.party=readyHeroes(s).slice(0,5).map(h=>h.id);}}
 }else{
  dest.garrison=Math.max(0,dest.garrison-Math.floor(attack*.28));from.garrison+=Math.floor(attack*.42);
  if(dest.owner===s.player){s.relations[f.id].type='war';log(s,f.name+'의 '+dest.name+' 침공을 주둔군이 방어했습니다.');}
 }
 trimAllocations(s,from.id);trimAllocations(s,dest.id);
 }
}
function nextTurn(s){assertRelationData();if(s.status!=='playing'||s.battle||s.defenseQueue?.length)throw Error('방어전 또는 현재 전투를 먼저 완료하세요.');const budget=monthlyBudget(s),previousExpenses={...s.expenses};s.expenses={gold:0,food:0};s.turn++;const inc=budget.revenue;for(const [k,v] of Object.entries(inc))s[k]+=v;
 for(const c of owned(s)){c.pop+=Math.floor(c.pop*.012);c.loyalty=clamp(c.loyalty+1,0,100);}
 for(const h of s.heroes.filter(h=>h.alive&&h.appeared)){recover(h);h.injured=Math.max(0,h.injured-1);}emerge(s);processRelations(s);const salary=paySalaries(s,s.player);
 for(const [id,r] of Object.entries(s.relations)){if(r.until&&s.turn>=r.until){r.type='neutral';r.until=0;log(s,faction(id).name+'과(와)의 협정이 만료되었습니다.');}}
 const upkeep=Math.min(s.food,budget.upkeep);s.food-=upkeep;s.monthReport={turn:s.turn,revenue:inc,salary,upkeep,previousExpenses,net:{...inc,gold:inc.gold-salary,food:inc.food-upkeep}};
 log(s,'새 달: 금화 +'+inc.gold+' · 봉록 -'+salary+', 군량 +'+(inc.food-upkeep)+' · 장수 HP·MP 최대치의 10% 회복.');autoManage(s);aiTurn(s);for(const f of D.factions)succession(s,f.id);cleanDefenseQueue(s);updateStatus(s);
 s.party=readyParty(s).map(h=>h.id);
 if(!s.party.length)s.party=readyHeroes(s).slice(0,5).map(h=>h.id);
}
function xp(h,n){h.xp+=n;while(h.xp>=h.level*70){h.xp-=h.level*70;h.level++;}}
const dist=(a,b)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y);
function makeTerrain(mode,terrain){const w=mode==='hunt'?9:12,h=mode==='hunt'?7:9;let cells=[];for(let y=0;y<h;y++)for(let x=0;x<w;x++){let t='grass';if(x>2&&x<9){let r=Math.random();if(terrain==='산악'||terrain==='동굴')t=r<.2?'hill':r<.30?'rock':r<.38?'forest':'grass';else t=r<.18?'forest':r<.25?'hill':r<.31?'water':'grass';}if(mode==='siege'){if(x===8&&y!==3&&y!==5)t='wall';if(x>=9)t='stone';if(x===8&&(y===3||y===5))t='stone';if(x===11&&y===4)t='fort';}
 if(y===Math.floor(h/2)&&x<(mode==='siege'?8:w))t='road';if(mode==='siege'&&x===7&&(y===3||y===5))t='road';cells.push(t);}return {w,h,cells};}
function terrainAt(b,x,y){return b.cells[y*b.w+x];}
function movementCost(b,u,x,y){let t=terrainAt(b,x,y);if(['rock','water','wall'].includes(t))return Infinity;return t==='hill'||t==='forest'?(u.cls==='cavalry'?3:2):1;}
function living(b,side){return b.units.filter(u=>u.hp>0&&(!side||u.side===side));}
function unitAt(b,x,y){return living(b).find(u=>u.x===x&&u.y===y);}
function reachable(b,u){let q=[{x:u.x,y:u.y,cost:0}],m=new Map([[u.x+','+u.y,0]]);let max=u.moved?0:Math.max(1,u.move-(u.slow?2:0));
 while(q.length){q.sort((a,b)=>a.cost-b.cost);let p=q.shift();if(p.cost!==m.get(p.x+','+p.y))continue;
 for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){let x=p.x+dx,y=p.y+dy;if(x<0||x>=b.w||y<0||y>=b.h||unitAt(b,x,y))continue;let cost=p.cost+movementCost(b,u,x,y);let k=x+','+y;if(cost<=max&&cost<(m.get(k)??Infinity)){m.set(k,cost);q.push({x,y,cost});}}
 }if(u.side==='ally')for(const other of living(b,'ally'))if(other!==u&&!other.done&&other.moveFrom?.turn===b.turn)m.delete(other.moveFrom.x+','+other.moveFrom.y);return m;}
function moveBattle(b,u,x,y){if(!b||b.phase!=='player'||b.outcome||!u||u.side!=='ally'||u.hp<=0||u.done||u.moved||!Number.isInteger(x)||!Number.isInteger(y)||unitAt(b,x,y)||!reachable(b,u).has(x+','+y))return false;u.moveFrom={x:u.x,y:u.y,turn:b.turn};u.x=x;u.y=y;u.moved=true;addCombat(b,u.name+' 이동');return true;}
function canUndoMove(b,u){return !!(b&&u&&b.phase==='player'&&!b.outcome&&u.side==='ally'&&u.hp>0&&!u.done&&u.moved&&u.moveFrom?.turn===b.turn&&!unitAt(b,u.moveFrom.x,u.moveFrom.y));}
function undoMove(b,u){if(!canUndoMove(b,u))return false;const from=u.moveFrom;u.x=from.x;u.y=from.y;u.moved=false;delete u.moveFrom;addCombat(b,u.name+' 이동 취소');return true;}
function skillRange(a,mode='skill'){
 if(mode==='ultimate')return a.ultimate||null;
 if(a.kind==='guard')return {range:[0,0],target:'self',area:0};
 if(a.kind==='heal')return {range:[0,3],target:'ally',area:0};
 if(a.kind==='fire')return {range:[1,4],target:'enemy',area:1};
 if(a.kind==='splash')return {range:[1,1],target:'enemy',area:1};
 if(a.kind==='charge'||a.kind==='strike')return {range:[1,1],target:'enemy',area:0};
 if(a.kind==='pierce')return {range:[a.range[0],a.range[1]+1],target:'enemy',area:0};
 return null;
}
function inRange(a,t,range){let d=dist(a,t);return d>=range[0]&&d<=range[1];}
function canAttack(a,t){return t.hp>0&&a.side!==t.side&&inRange(a,t,a.range);}
function canSkill(a,t,mode='skill'){let spec=skillRange(a,mode);if(!spec||a.mp<(mode==='ultimate'?spec.cost:a.cost)||t.hp<=0||mode==='ultimate'&&a.ultimateUsed)return false;if(spec.target==='self')return a.id===t.id;return (spec.target==='ally'?a.side===t.side:a.side!==t.side)&&inRange(a,t,spec.range);}
function skillAreaCells(b,t,spec){if(!spec||!t)return [];const result=[];for(let y=0;y<b.h;y++)for(let x=0;x<b.w;x++)if(dist(t,{x,y})<=(spec.area||0))result.push({x,y});return result;}
function readyAllies(b){return living(b,'ally').filter(u=>!u.done);}
function initBattleTroops(s,b){
 const home=city(s,b.origin),enemy=city(s,b.target),allies=b.units.filter(u=>u.side==='ally');
 if(b.mode==='hunt'){for(const u of b.units){u.maxTroops=0;u.troops=0;u.training=0;}return;}
 for(const u of allies)if(u.maxTroops===undefined){const h=hero(s,u.hero);u.maxTroops=h?.troops||0;u.troops=u.hp>0?u.maxTroops:Math.floor(u.maxTroops*.5);u.training=home.training??40;}
 if(b.mode==='siege'){
  const units=b.units.filter(u=>u.side==='enemy');
  if(units.some(u=>u.maxTroops===undefined)){
   // The displayed defenders mobilize their own troops and an equal share of reserve.
   const reserve=reserveTroops(s,enemy.id),q=Math.floor(reserve/units.length),rem=reserve%units.length;
   units.forEach((u,i)=>{const h=hero(s,u.hero);const assigned=h?.troops||0;u.maxTroops=assigned+q+(i<rem?1:0);u.troops=u.hp>0?u.maxTroops:Math.floor(u.maxTroops*.5);u.training=enemy.training??40;});
  }
 }
}
function combatPower(u){let troops=u.troops||0,training=u.training??40;return {atk:Math.round(u.atk*(1+Math.min(1.0,troops/140*(.35+training*.006))+(u.attackBonus||0)+(u.buff?0.20:0))),def:Math.max(0,u.def+Math.min(10,Math.round(troops/45*(.4+training*.01)))+(u.defenseBonus||0)+(u.buff?4:0)-(u.weaken?5:0))};}
function settleBattleTroops(s,b,outcome){
 initBattleTroops(s,b);
 if(b.mode==='hunt')return {losses:0,enemyLoss:0};
 const home=city(s,b.origin),enemy=city(s,b.target);let losses=0,enemyLoss=0;
 for(const u of b.units.filter(u=>u.side==='ally')){const h=hero(s,u.hero);if(!h)continue;
  if(outcome!=='won')u.troops=Math.max(0,u.troops-Math.ceil(u.troops*(outcome==='retreat'?.10:.15)));
  const remaining=Math.min(h.troops||0,u.troops),lost=(h.troops||0)-remaining;h.troops=remaining;losses+=lost;
 }
 home.garrison=Math.max(0,home.garrison-losses);
 if(b.mode==='siege'){
  for(const u of b.units.filter(u=>u.side==='enemy')){const lost=Math.max(0,u.maxTroops-u.troops);enemyLoss+=lost;const h=hero(s,u.hero);
   if(h&&u.maxTroops>0)h.troops=Math.max(0,h.troops-Math.round(lost*h.troops/u.maxTroops));
  }
  enemy.garrison=Math.max(0,enemy.garrison-enemyLoss);trimAllocations(s,enemy.id);
 }
 return {losses,enemyLoss};
}
function startBattle(s,mode,target,difficulty=1,dispatch=null){
 assertRelationData();
 if(s.battle||s.defenseQueue?.length||s.status!=='playing')throw Error('침공 방어 또는 현재 전투를 먼저 완료하세요.');
 let host=city(s,dispatch?dispatch.origin:s.location);if(!host||host.owner!==s.player)throw Error('아군 성에서 출전하세요.');
 if(!['hunt','siege'].includes(mode)||!Number.isInteger(difficulty)||difficulty<1||difficulty>3)throw Error('출전 명령을 확인하세요.');
 let party;
 if(dispatch){
  const ids=dispatch.ids;
  if(!Array.isArray(ids)||ids.length<1||ids.length>5||new Set(ids).size!==ids.length)throw Error('출전 장수를 1~5명 선택하세요.');
  const ready=readyHeroes(s,host.id);party=ids.map(id=>ready.find(h=>h.id===id));
  if(party.some(h=>!h))throw Error('출발 성의 행동 가능한 장수만 선택하세요.');
  if(mode==='hunt'&&target!==host.id)throw Error('사냥할 성을 확인하세요.');
 }else party=actionParty(s);
 let enemy=mode==='siege'?city(s,target):host;if(mode==='siege'){
 if(!enemy||enemy.owner===s.player||!neighbors(host.id).includes(target))throw Error('인접 적성만 공격할 수 있습니다.');
 if(['truce','allied'].includes(relation(s,enemy.owner).type))throw Error('화친·동맹을 해제하거나 선전포고해야 합니다.');
 if(party.reduce((n,h)=>n+(h.troops||0),0)<50)throw Error('공략할 출전 장수에게 병력 합계 50명 이상을 배정하세요.');
 }
 pay(s,battleGroupCost(mode,party));
 if(mode==='siege'&&enemy.owner!=='neutral')s.relations[enemy.owner].type='war';
 for(const h of party)spendAction(s,h,mode==='hunt'?'사냥':'성 공략');
 let {w,h,cells}=makeTerrain(mode,enemy.terrain);let b={mode,target:enemy.id,origin:host.id,enemyOwner:enemy.owner,difficulty,w,h,cells,turn:1,phase:'player',units:[],log:[],outcome:null};
 let ys=mode==='hunt'?[3,1,5,0,6]:[4,2,6,1,7];
 for(let i=0;i<party.length;i++){let a=party[i],st=stats(a);b.units.push({id:a.id,hero:a.id,name:a.name,side:'ally',cls:a.cls,sprite:st.sprite,x:1,y:ys[i],hp:vitals(a).hp,maxHp:st.hp,atk:st.atk,def:st.def,mp:vitals(a).mp,maxMp:st.mp,move:st.move,range:st.range,skill:st.skill,kind:st.kind,cost:st.cost,done:false,moved:false,guard:false});}
 if(mode==='hunt'){let pools={'초원':['slime','bandit','orcrider'],'평야':['slime','bandit','bonearcher'],'숲':['wolf','bandit','bear'],'산악':['bear','armorc','elite'],'동굴':['bat','skeleton','necro','greatbone','boneguard']};let pool=pools[enemy.terrain]||pools['평야'];let count=Math.min(5,Math.max(2,party.length-1+difficulty));for(let i=0;i<count;i++){let k=pool[i%pool.length],m=D.monsters[k],scale=.72+(difficulty-1)*.27+Math.min(.6,(s.turn-1)*.012);b.units.push({id:'mon'+i,name:m[0],side:'enemy',sprite:m[1],cls:'monster',x:6+(i%2),y:ys[i],hp:Math.round(m[4]*scale),maxHp:Math.round(m[4]*scale),atk:Math.round(m[5]*scale),def:Math.round(m[6]*scale),move:m[2],range:[1,m[3]],mp:0,maxMp:0,done:false,moved:false,guard:false});}}
 else {let guards=s.heroes.filter(h=>h.faction===enemy.owner&&available(h)&&vitals(h).hp>0&&h.city===target&&h.faction!=='free');let leader=guards.find(h=>h.id===enemy.governor)||guards[0];let count=Math.min(5,Math.max(2,Math.min(party.length,2)+Math.floor(enemy.garrison/150)));for(let i=0;i<count;i++){let h=i===0?leader:guards.filter(h=>h!==leader)[i-1];let cls=h?.cls||['heavy','spear','archer','soldier','cavalry'][i];let st=h?stats(h):D.classes[cls];let scale=.75+enemy.wall*.06+Math.min(.35,enemy.garrison/1000);let hp=Math.round(st.hp*scale);b.units.push({id:'enemy'+i,hero:h?.id||null,name:h?.name||(i===0?enemy.name+' 성주':'수비 '+D.classes[cls].name),leader:i===0,side:'enemy',cls,sprite:st.sprite,x:i===0?11:9+(i%2),y:ys[i],hp:h?Math.max(1,Math.round(hp*vitals(h).hp/vitals(h).maxHp)):hp,maxHp:hp,atk:Math.round(st.atk*scale),def:Math.round(st.def*scale)+wallDefense(enemy)+(i===0?2:0),move:st.move,range:st.range,mp:h?vitals(h).mp:st.mp,maxMp:h?vitals(h).maxMp:st.mp,skill:st.skill,kind:st.kind,cost:st.cost,done:false,moved:false,guard:false});}}
 if(mode==='hunt'){for(const u of b.units)b.cells[u.y*b.w+u.x]='grass';for(let y=0;y<b.h;y++){b.cells[y*b.w+2]='road';b.cells[y*b.w+b.w-2]='road';}}
 initBattleTroops(s,b);decorateBattle(s,b);s.battle=b;if(dispatch){s.location=host.id;s.party=[];}log(s,(mode==='hunt'?'사냥 출전: ':'공성 출전: ')+enemy.name);return b;
}
function startBattleFrom(s,mode,origin,target,ids,difficulty=1){return startBattle(s,mode,target,difficulty,{origin,ids});}
function waitBattle(b,u){if(b.phase!=='player'||b.outcome||u?.side!=='ally'||u.hp<=0||u.done)return false;const hp=u.hp,mp=u.mp;u.hp=Math.min(u.maxHp,u.hp+Math.ceil(u.maxHp*.1));u.mp=Math.min(u.maxMp,u.mp+Math.ceil(u.maxMp*.1));u.done=true;delete u.moveFrom;addCombat(b,u.name+' 대기 · HP +'+(u.hp-hp)+' · MP +'+(u.mp-mp));return true;}
function battlePotion(s,u,id){const b=s.battle,it=doItem(id);if(!b||b.phase!=='player'||b.outcome||!u||u.side!=='ally'||u.hp<=0||u.done||it?.type!=='consumable'||!(s.inventory[id]>0))throw Error('회복약을 사용할 수 없습니다.');if(!(it.healHp&&u.hp<u.maxHp||it.healMp&&u.mp<u.maxMp))throw Error('이미 최대치입니다.');s.inventory[id]--;u.hp=Math.min(u.maxHp,u.hp+(it.healHp||0));u.mp=Math.min(u.maxMp,u.mp+(it.healMp||0));u.done=true;delete u.moveFrom;addCombat(b,u.name+' · '+it.name+' 사용');}
function addCombat(b,msg){b.log.unshift(msg);b.log=b.log.slice(0,24);}
function damage(b,a,t,mult=1,pierce=0){let cover=['forest','hill','fort'].includes(terrainAt(b,t.x,t.y))?3:0;let bonus=a.cls==='spear'&&t.cls==='cavalry'?6:a.cls==='cavalry'&&t.cls==='archer'?5:0;const pa=combatPower(a),pt=combatPower(t);
 let value=Math.max(5,Math.round((pa.atk+bonus+rand(-3,4))*mult-(pt.def+cover)*(1-pierce)));if(t.guard)value=Math.max(3,Math.round(value*.56));let old=t.hp;t.hp=Math.max(0,t.hp-value);let lost=0;
 if(t.troops>0&&t.maxTroops>0){const before=t.troops;const damageRatio=(old-t.hp)/t.maxHp;t.troops=Math.max(0,before-Math.max(1,Math.round(t.maxTroops*damageRatio*(.55+.35*(1-(t.training??40)/100)))));if(t.hp===0)t.troops=Math.floor(t.troops*.7);lost=before-t.troops;}
 if(old>0&&t.hp===0)a.defeats=(a.defeats||0)+1;addCombat(b,a.name+' → '+t.name+' '+(old-t.hp)+' 피해'+(lost?' · 병력 -'+lost:'')+(t.hp===0?' · 격파!':''));return old-t.hp;}
function action(b,a,t,skill=false){if(a.hp<=0||a.done)return false;if(skill==='ultimate')return useUltimate(b,a,t);if(skill){if(!canSkill(a,t))return false;a.mp-=a.cost;let k=a.kind;if(k==='heal'){let n=Math.min(t.maxHp-t.hp,Math.round((a.atk*1.5+17)*(a.trait==='명의'?1.15:1)));t.hp+=n;addCombat(b,a.name+'의 회복술: '+t.name+' +'+n+' HP');}else if(k==='guard'){a.guard=true;addCombat(b,a.name+' 방어 자세');}else if(k==='fire'||k==='splash'){let list=living(b,a.side==='ally'?'enemy':'ally').filter(v=>dist(v,t)<=1);for(let v of list)damage(b,a,v,k==='fire'?1.17:1.1,k==='fire'?.55:.12);}else damage(b,a,t,k==='strike'?1.65:k==='charge'?1.7:1.35,.35);}else {if(!canAttack(a,t))return false;damage(b,a,t);}
 a.done=true;delete a.moveFrom;checkBattle(b);return true;}
function useUltimate(b,a,t){if(!canSkill(a,t,'ultimate'))return false;const spec=a.ultimate;a.mp-=spec.cost;a.ultimateUsed=true;const targets=living(b,spec.target==='enemy'?(a.side==='ally'?'enemy':'ally'):a.side).filter(v=>dist(v,t)<=spec.area);addCombat(b,a.name+' 필살기 · '+spec.name);
 for(const v of targets){if(spec.kind==='heal'){const hp=Math.min(v.maxHp-v.hp,Math.round((a.atk*1.1+20)*(a.trait==='명의'?1.15:1))),mp=Math.min(v.maxMp-v.mp,Math.ceil(v.maxMp*(a.trait==='인덕'?.22:.18)));v.hp+=hp;v.mp+=mp;addCombat(b,v.name+' HP +'+hp+' MP +'+mp);}else if(spec.kind==='buff'){v.buff=2;}else{damage(b,a,v,spec.kind==='strike'?1.95:spec.kind==='blast'?1.35:.9,spec.kind==='strike'?.55:.3);if(v.hp>0){if(spec.kind==='stun')v.stun=1;if(spec.kind==='slow')v.slow=1;if(spec.kind==='weaken')v.weaken=2;}}}
 a.done=true;delete a.moveFrom;checkBattle(b);return true;}
function beginSide(b,side){for(const u of living(b,side)){u.guard=false;u.done=!!u.stun;u.stun=0;u.moved=false;delete u.moveFrom;if(u.buff>0)u.buff--;if(u.weaken>0)u.weaken--;}}
function endSide(b,side){for(const u of living(b,side)){u.slow=0;delete u.moveFrom;}}
function tallyBattle(s,b,outcome){for(const u of b.units){const h=hero(s,u.hero);if(!h)continue;merit(h,'defeats',u.defeats||0);if(u.side==='ally'){merit(h,'battles');recordHero(s,h,(b.mode==='hunt'?'사냥':b.mode==='siege'?'공성':'방어')+' · '+city(s,b.target).name+' · '+(outcome==='won'?'승리':outcome==='retreat'?'퇴각':'패배')+' · 격파 '+(u.defeats||0)+'명');}if(outcome==='won'&&u.side==='ally'&&u.hp>0)merit(h,b.mode==='hunt'?'hunts':b.mode==='defense'?'defenses':'sieges');}}
function checkBattle(b){if(!living(b,'ally').length){b.outcome='lost';return;}if(!living(b,'enemy').length||b.mode==='siege'&&!living(b,'enemy').some(u=>u.leader)){b.outcome='won';return;}if(b.turn>35){b.outcome=b.mode==='defense'?'won':'lost';}}
function finishBattle(s,outcome){const b=s.battle;if(!b)return;if(b.mode==='defense')return finishDefense(s,outcome);tallyBattle(s,b,outcome);let c=city(s,b.target),home=city(s,b.origin),{losses,enemyLoss}=settleBattleTroops(s,b,outcome);for(const u of b.units.filter(u=>u.side==='ally')){const h=hero(s,u.hero);if(h){h.hp=u.hp;h.mp=u.mp;syncVitals(h);}}if(b.mode==='siege')for(const u of b.units.filter(u=>u.side==='enemy'&&u.hero)){const h=hero(s,u.hero);if(h){h.hp=Math.round(vitals(h).maxHp*u.hp/u.maxHp);syncVitals(h);}}if(outcome==='won'){
 s.wins++;const n=b.mode==='hunt'?b.difficulty:2;let gold=b.mode==='hunt'?115+n*80:325+c.grade*100;let food=b.mode==='hunt'?85+n*35:245;s.gold+=gold;s.food+=food;
 let loot=b.mode==='hunt'?['iron','leather','horse','talisman','axe','steel','bow','jade','moon','redhorse'][Math.min(9,rand(0,2)+n*2-1)]:['steel','moon','redhorse','jade'][rand(0,3)];giveItem(s,loot);
 for(const u of b.units.filter(u=>u.side==='ally')){let h=hero(s,u.hero);xp(h,b.mode==='hunt'?45+n*25:125);if(u.hp===0)h.injured=2;else h.injured=0;}
 if(b.mode==='siege'){let old=c.owner;c.owner=s.player;c.loyalty=Math.min(c.loyalty,55);c.autoOrder='none';freeConqueredPrisoners(s,c.id,old);c.garrison=0;c.training=home.training;c.governor=null;for(const u of b.units.filter(x=>x.side==='enemy'&&x.hero)){let h=hero(s,u.hero);if(!h)continue;h.troops=0;if(u.hp===0){capture(s,h,c.id);log(s,h.name+'을(를) 포로로 잡았습니다.');}else {h.faction='free';h.city=c.id;h.loyalty=45;}}
 for(const h of s.heroes.filter(h=>h.faction===old&&h.city===c.id&&available(h))){h.troops=0;h.faction='free';}
 const participants=b.units.filter(u=>u.side==='ally').map(u=>u.hero);const moving=participants.map(id=>hero(s,id)).filter(h=>h?.city===home.id);if(moving.some(h=>h.id===home.governor))home.governor=null;moveTroops(s,home,c,moving);s.location=c.id;s.party=[];c.governor=participants.find(id=>hero(s,id)?.alive)||null;log(s,c.name+'을(를) 점령했습니다!');}
 else s.hunts++;
 let msg='승리! 금화 +'+gold+' · 군량 +'+food+' · '+doItem(loot).name+' 획득'+(b.mode==='siege'?' · 아군 병력 손실 '+losses+'명 · 적 전투 손실 '+enemyLoss+'명':' · 정규군 손실 없음');log(s,msg);s.battle=null;for(const f of D.factions)succession(s,f.id);updateStatus(s);return {won:true,msg,loot,losses,enemyLoss};
 }else {s.losses++;for(const u of b.units.filter(u=>u.side==='ally')){const h=hero(s,u.hero);if(u.hp===0||outcome==='lost')h.injured=2;else h.injured=Math.max(h.injured,1);}
 if(b.mode==='siege'&&outcome==='lost')for(const u of b.units.filter(u=>u.side==='ally'&&u.hp===0&&u.hero)){const h=hero(s,u.hero);if(available(h)){capture(s,h,c.id);log(s,h.name+'이(가) 적군 포로가 되었습니다.');}}
 let msg=(outcome==='retreat'?'퇴각했습니다.':b.mode==='siege'?'패배했습니다. 쓰러진 장수는 적군 포로가 되었습니다.':'패배했습니다. 장수들이 부상당했습니다.')+(b.mode==='siege'?' 아군 병력 손실 '+losses+'명.':' 정규군 손실 없음.');log(s,msg);s.battle=null;return {won:false,msg,losses,enemyLoss};}}
function cleanDefenseQueue(s){s.defenseQueue=(s.defenseQueue||[]).filter(q=>city(s,q.from)?.owner===q.faction&&city(s,q.to)?.owner===s.player&&neighbors(q.from).includes(q.to)&&city(s,q.from).garrison>0);if(!s.defenseQueue.length)s.supportCities=[];return s.defenseQueue[0];}
function defenseOptions(s){const q=s.defenseQueue?.[0];if(!q)return null;const home=city(s,q.to),from=city(s,q.from),local=stationed(s,q.to).filter(h=>vitals(h).hp>0),supports=neighbors(q.to).map(id=>city(s,id)).filter(c=>c.owner===s.player&&stationed(s,c.id).some(h=>vitals(h).hp>0)).map(c=>{const group=stationed(s,c.id).filter(h=>vitals(h).hp>0);return {city:c,group,food:25*group.length+Math.ceil(group.reduce((n,h)=>n+(h.troops||0),0)/20)};});return {q,home,from,local,supports,attack:Math.max(1,Math.floor(from.garrison*.61)),food:supports.filter(x=>s.supportCities.includes(x.city.id)).reduce((n,x)=>n+x.food,0)};}
function toggleSupport(s,cid){if(s.battle)throw Error('방어전 시작 후에는 지원군을 변경할 수 없습니다.');const o=defenseOptions(s);if(!o?.supports.some(x=>x.city.id===cid))throw Error('인접 아군 성만 지원할 수 있습니다.');if(s.supportCities.includes(cid))s.supportCities=s.supportCities.filter(x=>x!==cid);else s.supportCities.push(cid);}
function defenseUnit(h,id,name,side,base,cls,troops,assigned,training,wall=0){const st=h?stats(h):D.classes[cls],v=h?vitals(h):{hp:st.hp,maxHp:st.hp,mp:st.mp,maxMp:st.mp};return {id,hero:h?.id||null,name,side,baseCity:base,cls:h?.cls||cls,sprite:st.sprite,x:0,y:0,hp:v.hp,maxHp:v.maxHp,mp:v.mp,maxMp:v.maxMp,atk:st.atk,def:st.def+wall,move:st.move,range:st.range,skill:st.skill,kind:st.kind,cost:st.cost,done:false,moved:false,guard:false,troops,maxTroops:troops,originalAssigned:assigned,training,defeats:0,ultimate:h?ultimateFor(h):D.classUltimates[cls],ultimateUsed:false};}
function defensePlacement(b,side,units,span){for(let i=0;i<units.length;i++){const row=i%b.h, col=Math.floor(i/b.h);units[i].x=side==='ally'?1+col:b.w-2-col;units[i].y=(row+Math.floor(b.h/2))%b.h;b.cells[units[i].y*b.w+units[i].x]=side==='ally'?'stone':'grass';}}
function startDefense(s){
 assertRelationData();
 if(s.battle||s.status!=='playing')throw Error('현재 방어전을 시작할 수 없습니다.');cleanDefenseQueue(s);const o=defenseOptions(s);if(!o)throw Error('현재 침공이 없습니다.');const {q,home,from,local,attack}=o;if(s.food<o.food)throw Error('지원군 군량이 부족합니다.');
 pay(s,{food:o.food});const allies=[],enemies=[],res=reserveTroops(s,home.id);
 // Unassigned garrison goes to the local defenders; a city with no officers uses militia.
 const distribute=(n,i,count)=>Math.floor(n/count)+(i<n%count?1:0);
 local.forEach((h,i)=>{const added=distribute(res,i,local.length);allies.push(defenseUnit(h,h.id,h.name,'ally',home.id,h.cls,(h.troops||0)+added,h.troops||0,home.training,wallDefense(home)));});
 if(!local.length&&home.garrison>0){const n=Math.min(5,Math.max(1,Math.ceil(home.garrison/100)));for(let i=0;i<n;i++)allies.push(defenseUnit(null,'militia'+i,'성 수비대 '+(i+1),'ally',home.id,'soldier',distribute(home.garrison,i,n),0,home.training,wallDefense(home)));}
 for(const option of o.supports.filter(x=>s.supportCities.includes(x.city.id)))for(const h of option.group){allies.push(defenseUnit(h,h.id,h.name,'ally',option.city.id,h.cls,h.troops||0,h.troops||0,option.city.training,0));spendAction(s,h,'지원 방어전');}
 for(const h of local)spendAction(s,h,'성 방어전');
 const attackers=stationed(s,from.id).filter(h=>vitals(h).hp>0).sort((a,b)=>b.troops-a.troops||b.war-a.war).slice(0,Math.min(5,Math.max(2,Math.ceil(attack/80))));
 const count=Math.max(attackers.length,Math.min(5,Math.max(2,Math.ceil(attack/70))));for(let i=0;i<count;i++){const h=attackers[i],n=distribute(attack,i,count),assigned=Math.min(n,h?.troops||0);enemies.push(defenseUnit(h,'invader'+i,h?.name||'침공군 '+(i+1),'enemy',from.id,h?.cls||['cavalry','spear','archer','soldier','heavy'][i],n,assigned,from.training));if(h)spendAction(s,h,'성 침공');}
 const height=Math.max(9,Math.min(24,Math.ceil(Math.sqrt(allies.length+enemies.length)*2))),leftCols=Math.max(1,Math.ceil(allies.length/height)),rightCols=Math.max(1,Math.ceil(enemies.length/height)),width=Math.max(12,leftCols+rightCols+10),wallX=leftCols+3;
 const cells=[];for(let y=0;y<height;y++)for(let x=0;x<width;x++){let t=x<wallX?'stone':'grass';if(x===wallX)t=(y===Math.floor(height/3)||y===Math.floor(height*2/3))?'road':'wall';else if(x===wallX-2&&y===Math.floor(height/2))t='fort';else if(y===Math.floor(height/3)||y===Math.floor(height*2/3))t='road';cells.push(t);}
 const b={mode:'defense',target:home.id,origin:from.id,enemyOwner:q.faction,difficulty:1,w:width,h:height,cells,turn:1,phase:'player',units:[...allies,...enemies],log:[],outcome:null,attack,defenseFrom:q.from};
 defensePlacement(b,'ally',allies,leftCols);defensePlacement(b,'enemy',enemies,rightCols);decorateBattle(s,b);s.defenseQueue.shift();s.supportCities=[];s.battle=b;log(s,home.name+' 방어전 시작 · 주둔 장수 '+local.length+'명 · 지원 '+(allies.filter(u=>u.hero&&u.baseCity!==home.id).length)+'명 · 적군 '+attack+'명');checkBattle(b);return b;
}
function finishDefense(s,outcome){
 const b=s.battle,home=city(s,b.target),from=city(s,b.origin),won=outcome==='won',attacking=b.enemyOwner;
 tallyBattle(s,b,outcome);let losses=0,enemyLoss=0;
 const survivors=[];for(const u of b.units){const h=hero(s,u.hero),c=city(s,u.baseCity);if(!won&&u.side==='ally'&&u.baseCity===home.id)u.troops=Math.max(0,u.troops-Math.ceil(u.troops*.15));if(won&&u.side==='enemy')u.troops=Math.max(0,u.troops-Math.ceil(u.troops*.1));const lost=Math.max(0,u.maxTroops-u.troops);if(u.side==='ally'){losses+=lost;c.garrison=Math.max(0,c.garrison-lost);}else enemyLoss+=lost;
  if(h){h.hp=Math.min(vitals(h).maxHp,u.hp);h.mp=Math.min(vitals(h).maxMp,u.mp);h.troops=Math.max(0,(h.troops||0)-Math.min(u.originalAssigned,Math.round(lost*u.originalAssigned/Math.max(1,u.maxTroops))));h.injured=u.hp<=0?2:0;if(won&&u.side==='ally')xp(h,100);if(u.side==='enemy'&&u.hp>0&&h.alive)survivors.push([h,u]);}
 }
 from.garrison=Math.max(0,from.garrison-enemyLoss);
 if(won){for(const u of b.units.filter(u=>u.side==='enemy'&&u.hp===0&&u.hero)){const h=hero(s,u.hero);if(available(h)&&h.faction!==s.player){capture(s,h,home.id);log(s,h.name+'을(를) 포로로 잡았습니다.');}}s.wins++;s.gold+=120+home.wall*20;s.food+=40;log(s,home.name+' 방어 성공! 금화 +'+(120+home.wall*20)+' · 군량 +40');}
 else {s.losses++;const old=home.owner,refuge=s.cities.find(c=>c.owner===old&&c.id!==home.id&&neighbors(home.id).includes(c.id))||s.cities.find(c=>c.owner===old&&c.id!==home.id),quality=home.training;const former=stationed(s,home.id);home.owner=attacking;home.loyalty=Math.min(home.loyalty,55);home.governor=null;home.autoOrder='none';home.garrison=0;home.training=from.training;freeConqueredPrisoners(s,home.id,old);
  for(const u of b.units.filter(u=>u.side==='ally'&&u.hp===0&&u.hero&&u.baseCity!==home.id)){const h=hero(s,u.hero);if(available(h)){capture(s,h,home.id);log(s,h.name+'이(가) 적군 포로가 되었습니다.');}}
  for(const h of former){if(vitals(h).hp===0){capture(s,h,home.id);log(s,h.name+'이(가) 적군 포로가 되었습니다.');continue;}if(refuge){addTroops(refuge,h.troops||0,quality);h.city=refuge.id;h.injured=Math.max(1,h.injured);}else{h.troops=0;h.faction='free';h.loyalty=45;}}
  const advance=Math.min(from.garrison,b.units.filter(u=>u.side==='enemy').reduce((n,u)=>n+u.troops,0));from.garrison-=advance;home.garrison=advance;
  let remaining=advance;for(const [h,u] of survivors){detachGovernor(s,h);h.city=home.id;h.troops=Math.min(remaining,u.troops,commandCapacity(h));remaining-=h.troops;}home.governor=survivors[0]?.[0].id||null;
  if(s.location===home.id){s.location=refuge?.id||home.id;s.party=[];}log(s,home.name+' 방어 실패 · '+faction(attacking).name+'이(가) 점령했습니다.');
 }
 for(const c of s.cities)trimAllocations(s,c.id);s.battle=null;for(const f of D.factions)succession(s,f.id);s.party=readyParty(s).map(h=>h.id);cleanDefenseQueue(s);updateStatus(s);return {won,msg:home.name+(won?' 방어 성공!':' 방어 실패.')+' · 아군 병력 손실 '+losses+'명 · 적 손실 '+enemyLoss+'명',losses,enemyLoss};
}
function autoDefense(s){const b=startDefense(s);if(!b.outcome){const sidePower=side=>b.units.filter(u=>u.side===side).reduce((n,u)=>n+(u.troops*.85+combatPower(u).atk*1.4+combatPower(u).def*2)*(u.hp/u.maxHp),0);const allied=sidePower('ally')+city(s,b.target).wall*28,enemy=sidePower('enemy');b.outcome=allied+rand(-30,30)>=enemy?'won':'lost';for(const u of b.units){const victor=u.side===(b.outcome==='won'?'ally':'enemy');u.troops=Math.floor(u.troops*(victor?.80:.48));u.hp=Math.floor(u.hp*(victor?.75:.35));}}return finishDefense(s,b.outcome);}
function validSave(s){
 if(!s||s.version!==1||!D.factions.some(f=>f.id===s.player&&f.id!=='neutral')||typeof s.lord!=='string'||s.lord.length>40||!Array.isArray(s.cities)||s.cities.length!==D.cities.length||!Array.isArray(s.heroes)||![D.legacyPeopleCount,D.people.length].includes(s.heroes.length)||!Array.isArray(s.party)||s.party.length>5||new Set(s.party).size!==s.party.length)return false;
 const rosterIds=new Set(s.heroes.map(h=>h?.id));
 const expectedRoster=s.heroes.length===D.legacyPeopleCount?D.people.slice(0,D.legacyPeopleCount):D.people;
 if(rosterIds.size!==expectedRoster.length||!expectedRoster.every(h=>rosterIds.has(h.id)))return false;
 const num=(x,a=0,b=1e9)=>Number.isFinite(x)&&x>=a&&x<=b;
 const fid=x=>D.factions.some(f=>f.id===x),cid=x=>D.cities.some(c=>c.id===x),hid=x=>rosterIds.has(x);
 const resourcePair=(r,min=0)=>r&&typeof r==='object'&&!Array.isArray(r)&&['gold','food'].every(k=>num(r[k],min))&&['wood','iron'].every(k=>!Object.hasOwn(r,k)||num(r[k],min))&&Object.values(mergeResources(r)).every(v=>num(v,min));
 if(!['gold','food','turn','wins','hunts','losses'].every(k=>num(s[k],k==='turn'?1:0))||!resourcePair(s)||!cid(s.location)||!['playing','won','lost'].includes(s.status)||!s.relations||!s.inventory||!s.ai||!Array.isArray(s.log))return false;
 if(new Set(s.cities.map(c=>c.id)).size!==D.cities.length||!s.cities.every(c=>{let d=byId(D.cities,c.id);return d&&c.name===d.name&&c.x===d.x&&c.y===d.y&&c.terrain===d.terrain&&c.grade===d.grade&&fid(c.owner)&&['pop','garrison','loyalty'].every(k=>num(c[k]))&&(c.training===undefined||Number.isInteger(c.training)&&num(c.training,0,100))&&['farm','trade','wall','barracks'].every(k=>num(c[k],1,10))&&(c.autoOrder===undefined||['none','develop','train','recruit','draft','balanced'].includes(c.autoOrder))&&(c.governor===null||hid(c.governor));}))return false;
 if(!s.heroes.every(h=>{let d=byId(D.people,h.id);return d&&h.name===d.name&&h.war===d.war&&h.intel===d.intel&&h.charm===d.charm&&(fid(h.faction)||h.faction==='free')&&cid(h.city)&&Object.hasOwn(D.classes,h.cls)&&typeof h.alive==='boolean'&&(h.capturedBy===undefined||h.capturedBy===null||fid(h.capturedBy)&&h.capturedBy!==h.faction&&city(s,h.city)?.owner===h.capturedBy)&&num(h.level,1,9999)&&(h.troops===undefined||Number.isInteger(h.troops)&&num(h.troops,0,commandCapacity(h))&&(h.troops===0||available(h)&&city(s,h.city)?.owner===h.faction&&h.faction!=='free'&&h.faction!=='neutral'))&&num(h.xp)&&num(h.loyalty,0,100)&&num(h.injured,0,2)&&(h.lastActTurn===undefined||Number.isInteger(h.lastActTurn)&&num(h.lastActTurn,0,s.turn))&&(h.lastAction===undefined||typeof h.lastAction==='string'&&h.lastAction.length<=40)&&(h.hp===undefined||num(h.hp))&&(h.mp===undefined||num(h.mp))&&(h.appeared===undefined||typeof h.appeared==='boolean')&&(h.discovered===undefined||typeof h.discovered==='boolean')&&h.equip&&['weapon','armor','horse','relic'].every(k=>h.equip[k]===null||doItem(h.equip[k])?.type===k);}))return false;
 if(s.playerName!==undefined&&(typeof s.playerName!=='string'||!s.playerName.trim()||s.playerName.length>40))return false;
 if(s.stage!==undefined&&(!Number.isSafeInteger(s.stage)||s.stage<1))return false;
 if(s.unification!=null){const u=s.unification;if(!u||!Number.isInteger(u.turn)||!num(u.turn,1,s.turn)||typeof u.continued!=='boolean'||!['wins','hunts','losses','heroes'].every(k=>num(u[k])))return false;}
 if(!s.heroes.every(h=>(h.lastPrisonerAttempt===undefined||Number.isInteger(h.lastPrisonerAttempt)&&num(h.lastPrisonerAttempt,0,s.turn))&&(h.history===undefined||Array.isArray(h.history)&&h.history.length<=24&&h.history.every(e=>e&&Number.isInteger(e.turn)&&num(e.turn,1,s.turn)&&typeof e.msg==='string'&&e.msg.length<=200))))return false;
 if(s.expenses!==undefined&&!resourcePair(s.expenses))return false;
 if(s.monthReport!=null){const m=s.monthReport;if(!num(m.turn,1,s.turn)||!num(m.salary)||!num(m.upkeep)||!resourcePair(m.revenue)||!resourcePair(m.previousExpenses)||!resourcePair(m.net,-1e9))return false;}
 if(!s.cities.every(c=>assignedTroops(s,c.id)<=c.garrison))return false;
 if(s.intel!==undefined&&(!s.intel||typeof s.intel!=='object'||Array.isArray(s.intel)||!Object.entries(s.intel).every(([id,i])=>cid(id)&&i&&fid(i.owner)&&num(i.turn,1,s.turn)&&['garrison','pop','wall','trade','farm','barracks','loyalty'].every(k=>num(i[k]))&&(i.training===undefined||num(i.training,0,100))&&(i.assigned===undefined||num(i.assigned,0,i.garrison))&&(i.governor===null||hid(i.governor))&&['officers','free'].every(k=>Array.isArray(i[k])&&i[k].length<=D.people.length&&i[k].every(h=>{const d=byId(D.people,h.id);return d&&hid(h.id)&&h.name===d.name&&(fid(h.faction)||h.faction==='free')&&Object.hasOwn(D.classes,h.cls)&&num(h.loyalty,0,100)&&num(h.level,1,9999)&&(h.troops===undefined||Number.isInteger(h.troops)&&num(h.troops,0,commandCapacity(h)))&&h.war===d.war&&h.intel===d.intel&&h.charm===d.charm;})))))return false;
 if(s.raids!==undefined&&(!s.raids||typeof s.raids!=='object'||Array.isArray(s.raids)||!Object.entries(s.raids).every(([id,r])=>fid(id)&&id!==s.player&&id!=='neutral'&&r&&cid(r.from)&&cid(r.to)&&Number.isInteger(r.turn)&&r.turn>=s.turn)))return false;
 if(!s.party.every(hid)||!Object.entries(s.inventory).every(([k,v])=>doItem(k)&&num(v))||!s.log.every(l=>typeof l.msg==='string'&&num(l.turn,1)))return false;
 for(const f of D.factions.filter(f=>f.id!==s.player&&f.id!=='neutral')){let r=s.relations[f.id],a=s.ai[f.id];if(!r||!['neutral','truce','allied','war'].includes(r.type)||!num(r.value,0,100)||!num(r.until)||!a||!num(a.gold)||!num(a.food))return false;}
 if(!s.heroes.every(h=>(h.merits===undefined||h.merits&&typeof h.merits==='object'&&!Array.isArray(h.merits)&&Object.values(h.merits).every(x=>Number.isInteger(x)&&num(x)))&&(h.recommendedBy===undefined||h.recommendedBy===null||hid(h.recommendedBy))&&(h.grudgeFaction===undefined||h.grudgeFaction===null||fid(h.grudgeFaction))))return false;
 if(s.story!==undefined&&(!s.story||typeof s.story!=='object'||Array.isArray(s.story)||Object.values(s.story).some(x=>typeof x!=='boolean')))return false;
 if(s.defenseQueue!==undefined&&(!Array.isArray(s.defenseQueue)||s.defenseQueue.length>5||!s.defenseQueue.every(q=>q&&fid(q.faction)&&q.faction!==s.player&&q.faction!=='neutral'&&cid(q.from)&&cid(q.to)&&q.turn===s.turn)))return false;
 if(s.supportCities!==undefined&&(!Array.isArray(s.supportCities)||s.supportCities.length>21||!s.supportCities.every(cid)))return false;
 if(s.leaders!==undefined&&(!s.leaders||typeof s.leaders!=='object'||!Object.entries(s.leaders).every(([k,v])=>fid(k)&&(v===null||hid(v)))))return false;
 if(s.battle){let b=s.battle;if(!['hunt','siege','defense'].includes(b.mode)||!cid(b.target)||!cid(b.origin)||!['player','enemy'].includes(b.phase)||!num(b.turn,1,36)||!((b.w===12&&b.h===9)||(b.mode==='hunt'&&b.w===9&&b.h===7)||(b.mode==='defense'&&Number.isInteger(b.w)&&Number.isInteger(b.h)&&b.w>=12&&b.w<=64&&b.h>=9&&b.h<=32))||!Array.isArray(b.cells)||b.cells.length!==b.w*b.h||!b.cells.every(t=>['grass','forest','hill','rock','water','road','stone','wall','fort'].includes(t))||!Array.isArray(b.units)||b.units.length>(b.mode==='defense'?D.people.length+12:10)||!Array.isArray(b.log)||!b.log.every(l=>typeof l==='string')||![null,'won','lost'].includes(b.outcome))return false;
  if(!b.units.every(u=>typeof u.id==='string'&&typeof u.name==='string'&&Object.hasOwn(window.SPRITES||{},u.sprite)&&['ally','enemy'].includes(u.side)&&num(u.x,0,b.w-1)&&num(u.y,0,b.h-1)&&num(u.hp)&&num(u.maxHp,1)&&(u.maxTroops===undefined&&u.troops===undefined||Number.isInteger(u.maxTroops)&&Number.isInteger(u.troops)&&num(u.maxTroops)&&num(u.troops,0,u.maxTroops)&&num(u.training,0,100))&&num(u.atk)&&num(u.def)&&num(u.move,1,12)&&num(u.mp)&&num(u.maxMp)&&Array.isArray(u.range)&&u.range.length===2&&u.range.every(v=>num(v,1,12))&&(u.hero===null||u.hero===undefined||hid(u.hero))&&(u.side==='enemy'||Object.hasOwn(D.classes,u.cls))&&(u.ultimate===undefined||u.ultimate&&typeof u.ultimate.name==='string'&&Array.isArray(u.ultimate.range)&&u.ultimate.range.length===2&&num(u.ultimate.cost,1,30))&&(u.moveFrom===undefined||u.moveFrom&&u.side==='ally'&&u.moved&&!u.done&&b.phase==='player'&&u.moveFrom.turn===b.turn&&Number.isInteger(u.moveFrom.x)&&Number.isInteger(u.moveFrom.y)&&num(u.moveFrom.x,0,b.w-1)&&num(u.moveFrom.y,0,b.h-1))&& (b.mode!=='defense'||cid(u.baseCity)&&Number.isInteger(u.originalAssigned)&&num(u.originalAssigned,0,u.maxTroops))))return false;
 }
 return true;
}
return {build:'031',assertRelationData,recover,trait,officerTrait,ultimateFor,related,leaderOf,processRelations,officerDeath,beginSide,endSide,moveBattle,canUndoMove,undoMove,skillAreaCells,cleanDefenseQueue,defenseOptions,toggleSupport,startDefense,autoDefense,hiddenHeroes,discover,healHero,waitBattle,battlePotion,rewardGain,shopPrice,specialty,setAuto,commandCapacity,assignedTroops,reserveTroops,partyTroops,militarySummary,allocateTroops,autoAllocateTroops,trainingCost,trainingGain,trainTroops,battleCost,battleGroupCost,startBattleFrom,transferCost,transferGroupCost,transferGroup,combatPower,stationed,freeHeroes,prisoners,vitals,knownIntel,freshIntel,roadDistance,missionRange,missionActors,missionCost,gateRisk,scout,poach,poachChance,rewardItem,ransom,releasePrisoner,prisonerActor,prisonerChance,recruitPrisoner,purgePrisoner,aiRecruitMission,actionPoints,readyHeroes,readyParty,normalizeSave,continueRule,nextStage,recruitChance,clone,rand,clamp,city,hero,faction,neighbors,owned,activeHeroes,localHeroes,relation,log,newGame,stats,income,monthlyBudget,wallDefense,draftAmount,cityRisk,autoAllocateAll,rewardMany,autoAppointAll,upgradeCost,canPay,pay,upgrade,recruitTroops,rest,appoint,recruit,gift,changeClass,buy,equip,toggleParty,transfer,selectBase,diplomacy,nextTurn,terrainAt,movementCost,living,unitAt,reachable,skillRange,inRange,canAttack,canSkill,readyAllies,startBattle,addCombat,damage,action,checkBattle,finishBattle,validSave,dist};
})();
