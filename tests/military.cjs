// 006 — troop accounting, allocation, training, combat losses, transfers, and legacy saves.
const assert=require('node:assert/strict');
global.window=global;require('../js/sprites.js');require('../js/data.js');require('../js/game.js');
const G=Game,fresh=()=>G.newGame('shu'),hero=(s,id)=>G.hero(s,id),city=(s,id)=>G.city(s,id);
function rolls(v,fn){const old=Math.random;Math.random=()=>v;try{return fn();}finally{Math.random=old;}}
function invariant(s){
 assert(G.validSave(s),'save validation failed');
 for(const c of s.cities){
  const m=G.militarySummary(s,c.id);assert.equal(m.total,m.assigned+m.reserve,c.name);
  assert(m.total>=0&&m.assigned>=0&&m.reserve>=0);assert(c.training>=0&&c.training<=100);
 }
}
function rejectUnchanged(s,fn,re){const before=JSON.stringify(s);assert.throws(fn,re);assert.equal(JSON.stringify(s),before);}
{
 const s=fresh(),c=city(s,'chengdu'),h=hero(s,'liubei');const before=G.militarySummary(s,c.id);
 assert.deepEqual(before,{total:175,assigned:126,reserve:49,training:40});
 G.allocateTroops(s,h.id,h.troops+10);assert.equal(c.garrison,before.total);assert.equal(G.reserveTroops(s,c.id),39);
 assert.equal(G.actionPoints(s,h),1);
 rejectUnchanged(s,()=>G.allocateTroops(s,h.id,h.troops+100),/미배정|최대/);
 rejectUnchanged(s,()=>G.allocateTroops(s,h.id,-1),/정수/);
 rejectUnchanged(s,()=>G.allocateTroops(s,h.id,2.5),/정수/);
 G.autoAllocateTroops(s,c.id);assert.equal(G.reserveTroops(s,c.id),0);invariant(s);
}
{
 const s=fresh(),c=city(s,'chengdu'),h=hero(s,'liubei'),orig=s.gold,cost=G.trainingCost(c),gain=G.trainingGain(c,h);
 G.trainTroops(s,c.id,h.id);assert.equal(c.training,40+gain);assert.equal(s.gold,orig-cost.gold);assert.equal(G.actionPoints(s,h),0);assert(!s.party.includes(h.id));
 rejectUnchanged(s,()=>G.trainTroops(s,c.id,h.id),/행동/);
 rejectUnchanged(s,()=>G.recruitTroops(s,c.id,h.id),/행동/);
 const before=c.training,total=c.garrison,assigned=G.assignedTroops(s,c.id);
 G.recruitTroops(s,c.id,'guanyu');const added=c.garrison-total;
 assert.equal(c.training,Math.round((before*total+20*added)/(total+added)));
 assert.equal(G.assignedTroops(s,c.id),assigned);
 assert.equal(G.reserveTroops(s,c.id),c.garrison-assigned);
 c.training=100;rejectUnchanged(s,()=>G.trainTroops(s,c.id,'zhangfei'),/최대/);
 G.allocateTroops(s,h.id,0);assert.equal(G.actionPoints(s,h),0);invariant(s);
}
{
 const s=fresh(),home=city(s,'chengdu'),total=home.garrison,h=hero(s,'liubei');const p=G.partyTroops(s);
 const food=G.battleCost(s,'hunt').food,origFood=s.food;
 G.startBattle(s,'hunt',s.location);assert.equal(s.food,origFood-food);
 const b=s.battle,u=b.units.find(u=>u.hero===h.id),enemy=b.units.find(u=>u.side==='enemy');
 assert.equal(u.maxTroops,h.troops);assert.equal(b.units.filter(u=>u.side==='ally').reduce((n,u)=>n+u.maxTroops,0),p);
 assert(G.combatPower({...u,troops:100,training:90}).atk>G.combatPower({...u,troops:0,training:0}).atk);
 assert(G.combatPower({...u,troops:100,training:90}).atk>G.combatPower({...u,troops:100,training:0}).atk);
 const base=u.troops;rolls(.5,()=>G.damage(b,{...enemy,atk:40},u));assert(u.troops<base);
 assert.equal(h.troops,base); // troop losses are settled once at battle end
 assert.equal(home.garrison,total);
 const freshSave=G.normalizeSave(JSON.parse(JSON.stringify(s)));assert.equal(freshSave.battle.units[0].troops,u.troops);invariant(freshSave);
 const loss=base-u.troops,result=G.finishBattle(s,'won');assert.equal(result.losses,loss);assert.equal(home.garrison,total-loss);assert.equal(h.troops,base-loss);invariant(s);
}
{
 const s=fresh(),home=city(s,'chengdu'),dest=city(s,'jiangzhou'),oldHome=home.garrison,oldDest=dest.garrison;
 home.training=80;dest.training=20;const p=G.partyTroops(s),total=G.militarySummary(s).total,cost=G.transferCost(s).food,food=s.food;
 G.transfer(s,dest.id);assert.equal(s.food,food-cost);assert.equal(home.garrison,oldHome-p);assert.equal(dest.garrison,oldDest+p);
 assert.equal(dest.training,Math.round((20*oldDest+80*p)/(oldDest+p)));assert.equal(G.militarySummary(s).total,total);
 assert(G.localHeroes(s).filter(h=>h.lastAction==='부대 이동').every(h=>G.actionPoints(s,h)===0));invariant(s);
}
{
 const s=fresh(),home=city(s,'chengdu'),dest=city(s,'hanzhong');
 for(const id of s.party)G.allocateTroops(s,id,0);
 rejectUnchanged(s,()=>G.startBattle(s,'siege',dest.id),/50명/);
 G.allocateTroops(s,'liubei',80);const total=G.militarySummary(s).total,start=home.garrison;
 G.startBattle(s,'siege',dest.id);let u=s.battle.units.find(u=>u.hero==='liubei');u.troops-=11;const result=G.finishBattle(s,'won');
 assert.equal(dest.owner,s.player);assert.equal(dest.garrison,69);assert.equal(home.garrison,start-80);
 assert.equal(hero(s,'liubei').troops,69);assert.equal(G.militarySummary(s).total,total-11);assert.equal(result.losses,11);invariant(s);
}
{
 const s=fresh(),h=hero(s,'liubei'),home=city(s,'chengdu'),total=home.garrison,old=h.troops,assigned=G.assignedTroops(s,home.id);
 assert(rolls(0,()=>G.scout(s,'hanzhong',h.id)).captured);assert.equal(h.troops,0);assert.equal(home.garrison,total);
 assert.equal(G.assignedTroops(s,home.id),assigned-old);assert.equal(h.capturedBy,'neutral');G.ransom(s,h.id);assert.equal(h.troops,0);invariant(s);
}
{
 const s=fresh(),h=hero(s,'liubei'),p=G.partyTroops(s),home=city(s,s.location),total=home.garrison;
 G.startBattle(s,'hunt',home.id);const result=G.finishBattle(s,'retreat');assert(result.losses>0&&result.losses<=p);
 assert.equal(home.garrison,total-result.losses);invariant(s);
}
// Migrate old 005 state, including a battle already underway, without creating any soldiers.
{
 const s=fresh(),total=G.militarySummary(s).total;G.startBattle(s,'hunt',s.location);
 for(const c of s.cities)delete c.training;for(const h of s.heroes)delete h.troops;
 for(const u of s.battle.units){delete u.troops;delete u.maxTroops;delete u.training;}
 assert(G.validSave(s));G.normalizeSave(s);assert.equal(G.militarySummary(s).total,total);assert(s.battle.units.filter(u=>u.side==='ally').every(u=>Number.isInteger(u.troops)));invariant(s);
}
console.log('Military allocation, training, combat losses, migration, capture, and movement tests passed.');
