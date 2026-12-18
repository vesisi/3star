// 005 city reconnaissance, distance, recruitment, loyalty, and prisoner regression.
const assert=require('node:assert/strict');
global.window=global;
require('../js/sprites.js');require('../js/data.js');require('../js/game.js');
const G=Game;
const fresh=()=>G.newGame('shu');
function rolls(values,fn){let i=0,old=Math.random;Math.random=()=>values[Math.min(i++,values.length-1)];try{return fn();}finally{Math.random=old;}}
const h=(s,id)=>G.hero(s,id);
const c=(s,id)=>G.city(s,id);
const ap=(s,id)=>G.actionPoints(s,h(s,id));
// No AP on giving cash, gifts, buying and equipping, including after another task.
{
 let s=fresh();let officer=h(s,'guanyu');let gold=s.gold;
 G.upgrade(s,s.location,'farm','guanyu');assert.equal(ap(s,'guanyu'),0);
 let old=officer.loyalty;
 G.gift(s,'guanyu');assert.equal(officer.loyalty,Math.min(100,old+G.rewardGain(s,officer)));
 G.rewardItem(s,'guanyu','iron');assert.equal(s.inventory.iron,0);
 G.buy(s,'horse');G.equip(s,'guanyu','horse','horse');assert.equal(officer.equip.horse,'horse');
 assert.equal(ap(s,'guanyu'),0);assert.equal(G.stats(officer).move,7);
 assert.equal(G.vitals(officer).mp,G.stats(officer).mp);assert(s.gold<gold);
}
// Unscouted foreign cities have no roster; successful scouting reveals snapshot only.
{
 let s=fresh();assert.equal(G.stationed(s,'chengdu').length,5);
 assert(G.knownIntel(s,'chengdu').free.some(x=>x.id==='r018_020'));
 assert.equal(G.knownIntel(s,'hanzhong'),null);
 assert.throws(()=>G.recruit(s,'weiyan','liubei'),/정찰/);
 assert.equal(ap(s,'liubei'),1);
 let res=rolls([.99],()=>G.scout(s,'hanzhong','liubei'));assert(res.won&&!res.captured);
 assert.equal(ap(s,'liubei'),0);assert(G.knownIntel(s,'hanzhong').free.some(x=>x.id==='weiyan'));
 assert.equal(G.knownIntel(s,'hanzhong').garrison,c(s,'hanzhong').garrison);
 const old=h(s,'weiyan').loyalty;h(s,'weiyan').loyalty=99;
 assert.equal(G.knownIntel(s,'hanzhong').free.find(x=>x.id==='weiyan').loyalty,old);
 assert.throws(()=>G.recruit(s,'weiyan','liubei'),/행동/);
 res=rolls([.99,0],()=>G.recruit(s,'weiyan','guanyu'));assert(res.won);
 assert.equal(h(s,'weiyan').city,'chengdu');assert.equal(h(s,'weiyan').faction,'shu');assert.equal(ap(s,'guanyu'),0);
 assert.equal(ap(s,'weiyan'),0);assert(!G.knownIntel(s,'hanzhong').free.some(x=>x.id==='weiyan'));assert(G.validSave(s));
}
 // Unmounted two roads fails, cavalry/mounted officer reaches two, fine horse reaches three.
{
 let s=fresh();
 assert.equal(G.roadDistance('chengdu','xiangyang'),2);
 assert.equal(G.missionRange(h(s,'liubei')),1);
 assert.throws(()=>G.scout(s,'xiangyang','liubei'),/범위/);
 G.equip(s,'liubei','horse','horse');assert.equal(G.missionRange(h(s,'liubei')),2);
 assert.equal(ap(s,'liubei'),1);
 assert(G.missionActors(s,'xiangyang').some(x=>x.id==='liubei'));
 assert(rolls([.99],()=>G.scout(s,'xiangyang','liubei')).won);
 assert(G.knownIntel(s,'xiangyang').free.some(x=>x.id==='r018_072'));
 const record=G.normalizeSave(JSON.parse(JSON.stringify(s)));assert(G.validSave(record));
 record.turn+=3;assert.equal(G.freshIntel(record,'xiangyang'),false);
}
 // A failed gate roll captures the emissary, disables AP, and can be ransomed.
{
 let s=fresh();const oldGold=s.gold;
 let result=rolls([0],()=>G.scout(s,'hanzhong','liubei'));
 assert(result.captured&&!result.won);assert.equal(h(s,'liubei').capturedBy,'neutral');
 assert.equal(G.stationed(s,'chengdu').length,4);assert.equal(c(s,'chengdu').governor,null);
 assert(!G.activeHeroes(s).some(x=>x.id==='liubei'));assert.throws(()=>G.toggleParty(s,'liubei'));
 assert(G.validSave(s));G.ransom(s,'liubei');assert.equal(h(s,'liubei').capturedBy,null);
 assert.equal(h(s,'liubei').city,'chengdu');assert.equal(s.gold,oldGold-350);assert.equal(ap(s,'liubei'),0);
}
 // Enemy officers' loyalty drives poaching; lord and loyalty 100 are immune.
{
 let s=fresh();const target=h(s,'dianwei');target.city='xiangyang';c(s,'xiangyang').owner='wei';h(s,'caocao').city='xiangyang';
 target.loyalty=65;assert(G.poachChance(h(s,'liubei'),target)>G.poachChance(h(s,'mifang'),target));
 assert.equal(G.poachChance(h(s,'liubei'),h(s,'caocao')),0);
 assert.equal(G.poachChance(h(s,'liubei'),{...target,loyalty:100}),0);
 G.equip(s,'liubei','horse','horse');
 assert(rolls([.99],()=>G.scout(s,'xiangyang','liubei')).won);
 assert.throws(()=>G.poach(s,'caocao','guanyu'),/회유/);
 const before=s.gold;
 let result=rolls([.99,0],()=>G.poach(s,'dianwei','guanyu'));assert(result.won);
 assert.equal(s.gold,before-260);assert.equal(target.faction,'shu');assert.equal(target.city,'chengdu');assert.equal(target.loyalty,60);assert.equal(ap(s,'guanyu'),0);
 assert.equal(ap(s,'dianwei'),0);assert(G.validSave(s));
}

// AI sends exactly one officer and the same gate/loyalty mechanics apply.
{
 let s=fresh();const enemy=h(s,'xiahou');c(s,'hanzhong').owner='wei';enemy.city='hanzhong';
 const r=rolls([0],()=>G.aiRecruitMission(s,'wei'));assert(r?.captured);
 assert.equal(enemy.capturedBy,'shu');assert.equal(c(s,enemy.city).owner,'shu');assert(G.prisoners(s).some(h=>h.id===enemy.id));assert(G.validSave(s));
 G.releasePrisoner(s,enemy.id);assert.equal(enemy.capturedBy,null);assert.equal(c(s,enemy.city).owner,'wei');
}
{
 let s=fresh();const enemy=h(s,'xiahou');c(s,'hanzhong').owner='wei';enemy.city='hanzhong';
 for(const v of s.heroes.filter(x=>x.faction==='free'&&c(s,x.city).owner==='shu')){v.faction='shu';v.loyalty=100;}
 h(s,'r018_020').loyalty=25;
 for(const v of G.activeHeroes(s))if(v.id!=='r018_020')v.loyalty=100;
 let r=rolls([.99,0],()=>G.aiRecruitMission(s,'wei'));assert(r?.won);assert.equal(h(s,'r018_020').faction,'wei');assert.equal(h(s,'r018_020').city,'hanzhong');
 assert.equal(enemy.lastActTurn,s.turn);assert(G.validSave(s));
}
 // Old saves without new fields migrate.
{
 let s=fresh();delete s.intel;for(const h of s.heroes)delete h.capturedBy;
 assert(G.validSave(s));G.normalizeSave(s);assert(G.validSave(s));assert.deepEqual(s.intel,{});
}
console.log('Intelligence, remote recruitment, poaching, gifts, captivity and AI tests passed.');
