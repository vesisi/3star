// 031: prisoner actions, new costs, migration, undo, skill area, compact UI and AI safety.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
global.window=global;require('../js/sprites.js');require('../js/data.js');require('../js/game.js');
const G=Game,fresh=()=>G.newGame('shu'),h=(s,id)=>G.hero(s,id),c=(s,id)=>G.city(s,id);
function roll(n,fn){const old=Math.random;Math.random=()=>n;try{return fn();}finally{Math.random=old;}}
function sameReject(s,fn,re){const old=JSON.stringify(s);assert.throws(fn,re);assert.equal(JSON.stringify(s),old);}
function prisoner(s,id='xunyu'){const v=h(s,id);for(const x of s.cities)if(x.governor===id)x.governor=null;v.troops=0;v.city='chengdu';v.capturedBy='shu';return v;}
{
 const s=fresh(),v=prisoner(s),actor=G.prisonerActor(s,v),gold=s.gold, chance=G.prisonerChance(actor,v);
 assert(chance>0&&chance<100);assert.equal(actor.id,'liubei');
 assert.equal(roll(.99,()=>G.recruitPrisoner(s,v.id,actor.id)).won,false);
 assert.equal(v.lastPrisonerAttempt,s.turn);assert.equal(s.gold,gold-100);assert.equal(G.actionPoints(s,actor),0);
 sameReject(s,()=>G.recruitPrisoner(s,v.id,'guanyu'),/이번 달/);
 assert(G.validSave(s));G.nextTurn(s);assert(roll(0,()=>G.recruitPrisoner(s,v.id,actor.id)).won);
 assert.equal(v.capturedBy,null);assert.equal(v.faction,'shu');assert(v.history.some(x=>x.msg.includes('등용')));assert(G.validSave(s));
}
{
 const s=fresh(),v=prisoner(s);G.releasePrisoner(s,v.id);assert.equal(c(s,v.city).owner,'wei');
 const v2=prisoner(s,'dianwei');G.purgePrisoner(s,v2.id);assert(!v2.alive);assert.equal(v2.capturedBy,null);assert(s.log.some(e=>e.msg.includes('달나라')));assert(G.validSave(s));
}
{
 const s=fresh(),v=prisoner(s);for(const city of s.cities.filter(x=>x.owner==='wei')){for(const officer of G.stationed(s,city.id))officer.troops=0;city.owner='neutral';city.governor=null;}
 G.releasePrisoner(s,v.id);assert.equal(v.faction,'free');assert.equal(v.capturedBy,null);assert(G.validSave(s));
}
{
 const s=fresh(),city=c(s,'chengdu'),actor=h(s,'liubei');
 const farm=G.upgradeCost(city,'farm',actor),trade=G.upgradeCost(city,'trade',actor),wall=G.upgradeCost(city,'wall',actor),barracks=G.upgradeCost(city,'barracks',actor);
 assert(farm.gold>farm.food&&farm.food>0);assert(trade.food>trade.gold&&trade.gold>0);assert(wall.gold>0&&wall.food>0);assert(Object.values(barracks).every(v=>v>0));for(const cost of [farm,trade,wall,barracks])assert.deepEqual(Object.keys(cost),['gold','food']);
 const before={gold:s.gold,food:s.food};G.upgrade(s,city.id,'farm',actor.id);for(const k of Object.keys(before))assert.equal(s[k],before[k]-farm[k]);
 assert.deepEqual(s.expenses,farm);G.nextTurn(s);assert.deepEqual(s.monthReport.previousExpenses,farm);assert(G.validSave(s));
 const normal=G.income(s);let old=city.loyalty;city.loyalty=40;assert(G.income(s).food<normal.food);const low=G.draftAmount(city);city.loyalty=old;assert(G.draftAmount(city)>low);
}
{
 const s=fresh();assert.equal(G.cityRisk(s,c(s,'jiangzhou')),'empty');s.raids.wei={from:'hanzhong',to:'jiangzhou',turn:s.turn+1};assert.equal(G.cityRisk(s,c(s,'jiangzhou')),'raid');
 const n=G.autoAllocateAll(s);assert(n>0);assert.equal(G.reserveTroops(s,'chengdu'),0);
 const ids=G.activeHeroes(s).filter(x=>x.loyalty<100).slice(0,2).map(x=>x.id),gold=s.gold;G.rewardMany(s,ids);assert.equal(s.gold,gold-160);
 c(s,'chengdu').governor=null;assert.equal(G.autoAppointAll(s),1);assert(c(s,'chengdu').governor);assert(G.validSave(s));
}
function verifyUndo(s,b){
 b.cells.fill('grass');const u=b.units.find(x=>x.side==='ally'),other=b.units.find(x=>x.side==='ally'&&x!==u);
 const x=u.x,y=u.y;let dest=[...G.reachable(b,u).keys()].map(k=>k.split(',').map(Number)).find(([x,y])=>!G.unitAt(b,x,y));assert(dest);
 assert(G.moveBattle(b,u,...dest));assert(G.canUndoMove(b,u));assert(G.validSave(s));assert.deepEqual(u.moveFrom,{x,y,turn:b.turn});
 if(other)assert(!G.reachable(b,other).has(x+','+y));
 const restored=G.normalizeSave(JSON.parse(JSON.stringify(s))),ru=restored.battle.units.find(x=>x.id===u.id);
 assert(G.undoMove(restored.battle,ru));assert.equal(ru.x,x);assert.equal(ru.y,y);assert(!ru.moved);assert(G.validSave(restored));
 assert(G.undoMove(b,u));assert.equal(u.x,x);assert.equal(u.y,y);assert(!u.moved);assert(G.moveBattle(b,u,...dest));assert(G.waitBattle(b,u));assert(!G.undoMove(b,u));
 assert(!u.moveFrom);assert(G.validSave(s));
}
{
 const s=fresh();const b=G.startBattle(s,'hunt','chengdu');verifyUndo(s,b);
}
{
 const s=fresh();const b=G.startBattle(s,'siege','hanzhong');verifyUndo(s,b);
}
function defense(level){
 const s=fresh(),home=c(s,'chengdu'),enemy=c(s,'hanzhong');home.wall=level;enemy.owner='wei';enemy.garrison=250;for(const v of G.stationed(s,home.id))v.lastActTurn=s.turn;
 s.defenseQueue=[{faction:'wei',from:enemy.id,to:home.id,turn:s.turn}];return {s,b:G.startDefense(s)};
}
{
 const {s,b}=defense(10),weak=defense(1);assert.equal(b.units.filter(u=>u.side==='ally').length,5);assert.equal(b.units[0].def-weak.b.units[0].def,18);
 assert(b.units.filter(u=>u.side==='ally').every(u=>u.hp>0));verifyUndo(s,b);
 const area=G.skillAreaCells(b,{x:0,y:0},{area:1});assert.deepEqual(area,[{x:0,y:0},{x:1,y:0},{x:0,y:1}]);
}
{
 const s=fresh(),target=c(s,'hanzhong');target.owner='wei';target.garrison=200;for(const id of ['caocao','xiahou']){const v=h(s,id);for(const x of s.cities)if(x.governor===id)x.governor=null;v.city=target.id;v.troops=20;}target.governor='caocao';
 const b=G.startBattle(s,'siege',target.id);for(const v of b.units.filter(x=>x.side==='enemy'))v.hp=0;
 G.finishBattle(s,'won');assert.equal(target.loyalty,55);assert.equal(h(s,'xiahou').capturedBy,'shu');assert(h(s,'caocao').alive);assert.equal(h(s,'caocao').capturedBy,'shu');assert(G.validSave(s));
}
{
 const s=fresh();for(const v of s.heroes){delete v.history;delete v.lastPrisonerAttempt;}delete s.monthReport;delete s.expenses;
 assert(G.validSave(s));G.normalizeSave(s);assert(G.validSave(s));assert.deepEqual(s.expenses,{gold:0,food:0});
}
// Actual UI events, using an isolated storage and DOM adapter (no browser binary required).
function boot(seed,random=.5){
 const key='3star_001_save_v1',root=path.resolve(__dirname,'../js');let stored=JSON.stringify(seed),hit,preview,events={},nodes=new Map();
 function node(id){if(!nodes.has(id))nodes.set(id,{id,innerHTML:'',textContent:'',className:'',open:false,disabled:false,value:'',scrollTop:0,showModal(){this.open=true;},close(){this.open=false;},addEventListener(){},classList:{toggle(){}}});return nodes.get(id);}
 const document={getElementById:node,querySelectorAll:()=>[],addEventListener:(k,fn)=>events[k]=fn};
 const ctx={document,localStorage:{getItem:()=>stored,setItem:(k,v)=>{assert.equal(k,key);stored=v;}},console,setTimeout:(f,ms)=>setTimeout(f,1),clearTimeout,WorldMap:{render(){}},Tactics:{mount(el,b,u,m,fn){hit=fn;},update(sel,mode,target){preview=target;},play(){},stop(){}},Math:Object.assign(Object.create(Math),{random:()=>random})};ctx.window=ctx;vm.createContext(ctx);
 for(const name of ['sprites','data','game','ui'])vm.runInContext(fs.readFileSync(path.join(root,name+'.js'),'utf8'),ctx);
 const send=(dataset)=>events.click({target:{closest:()=>({dataset,disabled:false})}});
 return {click:(act,value='')=>send({act,value}),tab:tab=>send({tab}),change:(id,value)=>events.change({target:{id,dataset:{},value}}),hit:(x,y)=>hit(x,y),state:()=>JSON.parse(stored),node,preview:()=>preview,modal:()=>node('modalBody').innerHTML,app:()=>node('app').innerHTML};
}
{
 const s=fresh(),v=prisoner(s),ui=boot(s,.99);ui.click('prisoner-list');assert.match(ui.modal(),/등용 성공률 \d+%/);assert.match(ui.modal(),/숙청/);ui.click('prisoner-recruit',v.id);ui.click('confirm');assert.equal(h(ui.state(),v.id).lastPrisonerAttempt,s.turn);
 ui.click('prisoner-list');assert.match(ui.modal(),/시도 완료/);
 ui.click('close');ui.tab('heroes');assert.match(ui.app(),/id="heroSort"/);assert.match(ui.app(),/hero-name-row/);ui.change('heroSort','war');assert.equal(ui.app().match(/data-act="hero-select" data-value="([^"]+)"/)[1],'guanyu');ui.click('bulk-reward');assert.match(ui.modal(),/포상 실행/);ui.click('close');ui.tab('city');assert.match(ui.app(),/building-compact/);ui.tab('diplomacy');assert.match(ui.app(),/dip-compact/);
 ui.click('finance');assert.match(ui.modal(),/다음 달 예상/);
}
{
 const s=fresh(),b=G.startBattle(s,'hunt','chengdu');b.cells.fill('grass');const u=b.units.find(x=>x.side==='ally'),t=b.units.find(x=>x.side==='enemy');
 let ui=boot(s);const pos=[u.x,u.y];ui.hit(u.x+1,u.y);assert.equal(ui.state().battle.units[0].x,pos[0]+1);assert.match(ui.node('battleSide').innerHTML,/이동 취소/);ui.click('undo-move');assert.equal(ui.state().battle.units[0].x,pos[0]);
 // Area spell: first touch previews without damage/MP spending, execution commits.
 u.kind='fire';u.cost=1;u.mp=20;t.x=u.x+1;t.y=u.y;ui=boot(s);ui.click('battle-mode','skill');const before=JSON.stringify(ui.state());ui.hit(t.x,t.y);assert.equal(ui.preview(),t.id);assert.equal(JSON.stringify(ui.state()),before);assert.match(ui.node('battleSide').innerHTML,/범위 기술 실행/);ui.click('skill-confirm');assert(ui.state().battle.units[0].done);
}
console.log('031 tests passed: prisoner actions, costs, wall defense, mobility rollback, skill preview, finance, UI, old saves, batch officer management.');
// Exercise the real Canvas renderer with a recording 2D context.
{
 const s=fresh(),b=G.startBattle(s,'hunt','chengdu');b.cells.fill('grass');const u=b.units[0],t=b.units.find(v=>v.side==='enemy');
 u.kind='fire';u.mp=30;u.cost=1;t.x=u.x+1;t.y=u.y;
 let frame,styles=[];const ctx=new Proxy({},{get(o,k){return k in o?o[k]:(()=>{});},set(o,k,v){o[k]=v;if(k==='fillStyle')styles.push(v);return true;}});
 const canvas=()=>({isConnected:true,getContext:()=>ctx,getBoundingClientRect:()=>({left:0,top:0,width:585,height:455})});
 const env={window:null,Game:G,DB,SPRITES,Image:class{constructor(){this.complete=false;}},document:{createElement:canvas},requestAnimationFrame(fn){frame=fn;return 1;},cancelAnimationFrame(){},performance:{now:()=>0}};env.window=env;vm.createContext(env);
 vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../js/battle.js'),'utf8'),env);env.Tactics.mount(canvas(),b,u.id,'skill',()=>{});env.Tactics.update(u.id,'skill',t.id);frame(100);
 assert(styles.includes('#ec624c88'),'exact selected damage area must be drawn');env.Tactics.stop();
}
