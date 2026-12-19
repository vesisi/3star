// UI event-flow regression tests with a minimal DOM/Canvas adapter; no npm install.
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../js');
const key='3star_001_save_v1';
function boot(seed,roll){
 let stored=seed?JSON.stringify(seed):null,hit=null,events={};
 const nodes=new Map();
 function element(id){if(!nodes.has(id))nodes.set(id,{id,innerHTML:'',textContent:'',className:'',open:false,disabled:false,value:'',showModal(){this.open=true},close(){this.open=false},addEventListener(){},classList:{toggle(){}}});return nodes.get(id);}
 const document={getElementById:element,querySelectorAll:()=>[],addEventListener:(name,fn)=>events[name]=fn};
 const context={document,localStorage:{getItem:()=>stored,setItem:(k,v)=>{assert.equal(k,key);stored=v;}},console,setTimeout:(f,ms)=>setTimeout(f,1),clearTimeout,WorldMap:{render(){}},Tactics:{mount(el,b,sel,mode,fn){hit=fn;},update(){},play(){},stop(){}}};
 if(roll)context.Math=Object.assign(Object.create(Math),{random:roll});context.window=context;vm.createContext(context);
 for(let name of ['sprites','data','game','ui'])vm.runInContext(fs.readFileSync(path.join(root,name+'.js'),'utf8'),context,{filename:name+'.js'});
 return {G:context.Game,D:context.DB,missionChange(value){events.change({target:{id:'missionActor',dataset:{},value}});},change(city,value){events.change({target:{id:'',dataset:{actorCity:city},value}});},click(act,value=''){events.click({target:{closest:()=>({dataset:{act,value},disabled:false})}});},tab(name){events.click({target:{closest:()=>({dataset:{tab:name},disabled:false})}});},hit:(x,y)=>hit(x,y),node:element,state:()=>JSON.parse(stored),modal:()=>element('modalBody').innerHTML};
}
async function until(test){for(let i=0;i<250;i++){if(test())return;await new Promise(r=>setTimeout(r,5));}throw Error('Timed out waiting for UI transition');}
(async()=>{
 let h=boot();h.click('start');h.click('help');
 assert.equal((h.modal().match(/class="help-class"/g)||[]).length,9);
 assert.match(h.modal(),/적군 턴을 자동 진행/);h.click('close');
 h.click('hunt');h.G.readyHeroes(h.state()).slice(0,4).forEach(v=>h.click('dispatch-toggle',v.id));h.click('dispatch-execute');
 let s=h.state(),b=s.battle,n=b.units.filter(u=>u.side==='ally').length;
 for(let i=0;i<n;i++)h.click('wait');
 assert.equal(h.state().battle.phase,'enemy');
 assert.match(h.node('battleSide').innerHTML,/적군 턴 자동 진행 중/);
 await until(()=>h.state().battle?.turn===2&&h.state().battle.phase==='player');
 assert(h.state().battle.units.filter(u=>u.side==='ally'&&u.hp>0).every(u=>!u.done&&!u.moved));
 // Resume an old player-phase save where every ally already waited.
 s=h.state();s.battle.units.filter(u=>u.side==='ally').forEach(u=>u.done=true);
 h=boot(s);assert.equal(h.state().battle.phase,'enemy');
 await until(()=>h.state().battle?.turn===3&&h.state().battle.phase==='player');
 // Last ally attack automatically starts the enemy turn.
 function setup(s,victory=false,skill=false){
  let b=s.battle;b.cells.fill('grass');
  b.units.filter(u=>u.side==='ally').forEach((u,i)=>{u.hp=u.maxHp;u.x=1;u.y=i;u.done=i!==0;u.moved=false;});
  let a=b.units.find(u=>u.side==='ally');a.range=[1,1];a.atk=1000;
  if(skill){a.kind='strike';a.skill='연격';a.cost=1;a.mp=10;}
  b.units.filter(u=>u.side==='enemy').forEach((u,i)=>{u.hp=victory?(i===0?1:0):u.maxHp;u.x=i===0?2:b.w-1;u.y=i;u.done=false;});
  return s;
 }
 h=boot(setup(h.state()));h.click('battle-mode','attack');h.hit(2,0);
 assert.equal(h.state().battle.phase,'enemy');
 await until(()=>h.state().battle?.turn===4&&h.state().battle.phase==='player');
 // Last ally skill has the same automatic transition.
 h=boot(setup(h.state(),false,true));h.click('battle-mode','skill');h.hit(2,0);
 assert.equal(h.state().battle.phase,'enemy');
 await until(()=>h.state().battle?.turn===5&&h.state().battle.phase==='player');
 // Victory takes priority and spent heroes cannot repeat a hunt.
 h=boot(setup(h.state(),true));h.click('battle-mode','attack');h.hit(2,0);
 assert.equal(h.state().battle.outcome,'won');
 assert.equal(h.state().battle.phase,'player');
 await until(()=>h.state().battle===null);
 assert.match(h.modal(),/출전 장수는 이번 달 행동 완료/);
 assert.equal(h.state().hunts,1);h.click('close');h.click('hunt');h.click('dispatch-execute');assert.equal(h.state().battle,null);
 assert.match(h.modal(),/활동 0\/1/);
 let spare=h.G.readyHeroes(h.state())[0];assert(spare);h.click('dispatch-toggle',spare.id);h.click('dispatch-execute');assert.equal(h.state().battle.units.filter(u=>u.side==='ally').length,1);
 // 047: display labels are consistent, including legacy chronicle entries.
 const labels=boot();labels.click('start');
 assert.match(labels.node('resourceBar').innerHTML,/<small>금화<\/small>/);
 assert.match(labels.node('resourceBar').innerHTML,/<small>식량<\/small>/);
 labels.tab('city');assert.match(labels.node('app').innerHTML,/식량 생산/);assert.match(labels.node('app').innerHTML,/농지/);assert.match(labels.node('app').innerHTML,/<small>민심<\/small>/);
 assert.match(labels.node('app').innerHTML,/금화 [0-9,]+ · 식량 [0-9,]+/);
 assert.match(labels.node('app').innerHTML,/활동 1 소모/);
 labels.tab('heroes');assert.match(labels.node('app').innerHTML,/<small>활동<\/small>/);assert.doesNotMatch(labels.node('app').innerHTML,/충성도|훈련도|농경지|민충성/);
 labels.click('finance');assert.match(labels.modal(),/금화/);assert.match(labels.modal(),/식량/);
 labels.click('close');labels.click('help');assert.doesNotMatch(labels.modal(),/군량|행동력|[0-9]+금(?!화)|민충성|농경지|충성도|훈련도/);
 const legacy=labels.state();legacy.log.unshift({turn:legacy.turn,msg:'군량 +40 · 몸값 300금 · 행동력 1 · 민충성 · 농경지 · 충성도가 상승 · 훈련도 +5'});
 const restored=boot(legacy);restored.tab('log');
 assert.match(restored.node('app').innerHTML,/식량 \+40 · 몸값 금화 300 · 활동 1 · 민심 · 농지 · 충성이 상승 · 훈련 \+5/);
 assert.equal(restored.state().log[0].msg,'군량 +40 · 몸값 300금 · 행동력 1 · 민충성 · 농경지 · 충성도가 상승 · 훈련도 +5');
 // 049: warnings always use the existing status row; the full command still works.
 const warnings=boot();warnings.click('start');
 const mapHtml=ui=>ui.node('app').innerHTML;
 const noteRow=ui=>mapHtml(ui).split('class="subtle dock-note"')[1];
 assert(noteRow(warnings));assert.match(noteRow(warnings),/경보 없음/);
 warnings.click('select-city','jiangzhou');
 assert.match(noteRow(warnings),/data-act="map-alert" data-value="jiangzhou"/);
 assert.match(noteRow(warnings),/! 무인/);
 assert.doesNotMatch(mapHtml(warnings),/class="risk-alert"|class="raid-alert"/);
 warnings.click('map-alert','jiangzhou');assert.match(warnings.modal(),/주둔 장수 없음/);
 warnings.click('close');assert(!warnings.node('modal').open);
 const raidSeed=warnings.state();raidSeed.raids.wei={from:'hanzhong',to:'jiangzhou',turn:raidSeed.turn+1};
 const raid=boot(raidSeed);raid.click('select-city','jiangzhou');
 assert.match(noteRow(raid),/침공 예고/);
 raid.click('map-alert','jiangzhou');assert.match(raid.modal(),/다음 달 침공 경보/);
 assert.doesNotMatch(mapHtml(raid),/class="raid-alert"/);
 const defenseSeed=warnings.state();const invader=warnings.G.city(defenseSeed,'hanzhong');invader.owner='wei';invader.garrison=300;
 defenseSeed.defenseQueue=[{faction:'wei',from:'hanzhong',to:'chengdu',turn:defenseSeed.turn}];
 const defense=boot(defenseSeed);
 assert.match(noteRow(defense),/data-act="defense"/);
 assert.doesNotMatch(mapHtml(defense).split('class="subtle dock-note"')[0],/data-act="defense"/);
 defense.click('defense');assert.match(defense.modal(),/방어 명령/);
 // Fresh game: select an explicit recruiter before attempting an offer.
 let city=boot();city.click('start');const recruitGold=city.state().gold;assert.equal((city.node('resourceBar').innerHTML.match(/class="resource"/g)||[]).length,2);assert.doesNotMatch(city.node('resourceBar').innerHTML,/목재|title="철"/);city.click('finance');assert.doesNotMatch(city.modal(),/목재|>철</);city.click('close');city.click('manage-recruit','chengdu');city.click('recruit','r018_020');assert.match(city.node('toast').textContent,/담당 장수/);
 city.change('chengdu','liubei');city.click('recruit','r018_020');assert.match(city.modal(),/유비.*매력 95.*허유/);city.click('confirm');
 assert.match(city.modal(),/YES · 등용 성공|NO · 등용 거절/);
 assert.equal(city.G.actionPoints(city.state(),city.G.hero(city.state(),'liubei')),0);
 assert.equal(city.state().gold,recruitGold-100);
 // City census and two distinct mission actors; deterministic scout/recruit rolls.
 let seq=[.99,.99,0],exp=boot(null,()=>seq.shift()??.99);exp.click('start');
 assert.equal((exp.node('app').innerHTML.match(/data-act="select-city"/g)||[]).length,21);assert.match(exp.node('app').innerHTML,/pin-count/);exp.click('hunt','chengdu');assert.match(exp.modal(),/HP/);exp.click('close');
 exp.click('city-overview');assert.equal((exp.modal().match(/class="city-overview-line"/g)||[]).length,21);
 exp.click('inspect-city','hanzhong');assert.match(exp.node('app').innerHTML,/미정찰/);
 exp.click('mission','hanzhong');assert.match(exp.modal(),/정찰 후 등용/);
 exp.missionChange('liubei');exp.click('mission-attempt','scout|hanzhong');assert.match(exp.modal(),/포획 위험/);exp.click('confirm');
 assert.match(exp.modal(),/정찰 성공/);assert(exp.state().intel.hanzhong.free.some(h=>h.id==='weiyan'));
 exp.click('inspect-city','hanzhong');exp.click('mission','hanzhong');assert.match(exp.modal(),/위연/);
 exp.missionChange('guanyu');exp.click('mission-attempt','recruit|weiyan');exp.click('confirm');
 assert.match(exp.modal(),/등용 성공/);assert.equal(exp.state().heroes.find(h=>h.id==='weiyan').city,'chengdu');
 // A separate mission can capture the chosen officer and expose the ransom button.
 let cap=boot(null,()=>0);cap.click('start');cap.click('mission','hanzhong');cap.missionChange('liubei');cap.click('mission-attempt','scout|hanzhong');cap.click('confirm');
 assert.match(cap.modal(),/관문에 잡힘/);assert.equal(cap.state().heroes.find(h=>h.id==='liubei').capturedBy,'neutral');
 cap.click('inspect-city','chengdu');cap.click('prisoner-list');assert.match(cap.modal(),/구출 금화 300/);
 cap.click('ransom','liubei');cap.click('confirm');assert.equal(cap.state().heroes.find(h=>h.id==='liubei').capturedBy,null);
 // 006: enter an allocation and train with a specifically chosen available officer.
 const military=boot();military.click('start');military.click('manage','chengdu');military.click('city-view','army');
 assert.match(military.node('app').innerHTML,/병력 모집 · 군사 훈련/);
 assert.match(military.node('app').innerHTML,/군사 훈련/);
 assert.match(military.node('app').innerHTML,/175명/);
 const cityBefore=military.state().cities.find(c=>c.id==='chengdu');
 military.node('troops-liubei').value='35';military.click('allocate','liubei');
 assert.equal(military.state().heroes.find(h=>h.id==='liubei').troops,35);
 assert.equal(military.state().cities.find(c=>c.id==='chengdu').garrison,cityBefore.garrison);
 military.click('train','chengdu');assert.match(military.node('toast').textContent,/담당 장수/);
 military.change('chengdu','liubei');military.click('train','chengdu');
 assert.equal(military.state().cities.find(c=>c.id==='chengdu').training,53);
 assert.equal(military.state().heroes.find(h=>h.id==='liubei').lastActTurn,1);
 assert(!military.state().party.includes('liubei'));
 assert.match(military.node('app').innerHTML,/군사 훈련/);
 military.click('open-map');military.click('hunt');military.click('dispatch-all');military.click('dispatch-execute');
 assert.match(military.node('battleSide').innerHTML,/개인 사냥/);assert.match(military.node('battleSide').innerHTML,/battle-chip/);military.click('battle-log');assert.match(military.modal(),/전투 기록/);military.click('close');assert.match(military.node('battleSide').innerHTML,/개인 사냥/);
 // Verify class ranges exactly match actual target validation in all directions.
 for(const [cls,c] of Object.entries(h.D.classes)){
  const a={...c,id:'a',side:'ally',x:0,y:0,hp:10};const skill=h.G.skillRange(a);
  assert(skill,cls);
  for(let y=-5;y<=5;y++)for(let x=-5;x<=5;x++){
   let d=Math.abs(x)+Math.abs(y),t={id:'t',side:'enemy',x,y,hp:10};
   if(d===0)continue;
   assert.equal(h.G.canAttack(a,t),d>=c.range[0]&&d<=c.range[1],cls+' attack '+x+','+y);
   assert.equal(h.G.canSkill(a,t),skill.target==='enemy'&&d>=skill.range[0]&&d<=skill.range[1],cls+' skill '+x+','+y);
  }
 }
 console.log('UI event tests passed: help, all-wait, last attack/skill, old saves, automatic turns, monthly action lock, reconnaissance, expeditions, prisoners, military allocation and training, class ranges.');
})().catch(e=>{console.error(e);process.exitCode=1;});
