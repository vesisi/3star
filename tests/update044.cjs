// 044: two-resource economy, old-save migration, and battle reward regression.
const assert=require('node:assert/strict');
global.window=global;
require('../js/sprites.js');require('../js/data.js');require('../js/game.js');
const G=Game;
const onlyTwo=r=>assert.deepEqual(Object.keys(r).sort(),['food','gold']);
const noOld=s=>{assert(!Object.hasOwn(s,'wood'));assert(!Object.hasOwn(s,'iron'));assert(G.validSave(s));};
{
 const s=G.newGame('shu','테스트');
 noOld(s);onlyTwo(s.expenses);onlyTwo(G.income(s));onlyTwo(G.monthlyBudget(s).net);
 const c=G.city(s,'chengdu'),h=G.hero(s,'liubei');
 for(const type of ['farm','trade','wall','barracks'])onlyTwo(G.upgradeCost(c,type,h));
 const cost=G.upgradeCost(c,'farm',h),g=s.gold,f=s.food;
 G.upgrade(s,c.id,'farm',h.id);assert.equal(s.gold,g-cost.gold);assert.equal(s.food,f-cost.food);
 const old=Math.random;Math.random=()=>.99;try{G.nextTurn(s);}finally{Math.random=old;}
 noOld(s);for(const k of ['revenue','net','previousExpenses'])onlyTwo(s.monthReport[k]);
 assert.deepEqual(s.monthReport.previousExpenses,cost);
 assert.equal(s.inventory.iron,1,'철검 아이템은 유지');
}
{
 const s=G.newGame('shu');Object.assign(s,{gold:1200,food:1500,wood:340,iron:180});
 s.expenses={gold:50,food:20,wood:30,iron:10};
 s.monthReport={turn:s.turn,salary:30,upkeep:100,revenue:{gold:200,food:50,wood:20,iron:10},net:{gold:170,food:-50,wood:20,iron:10},previousExpenses:{gold:12,food:23,wood:34,iron:45}};
 assert(G.validSave(s));G.normalizeSave(s);noOld(s);
 assert.deepEqual([s.gold,s.food],[1380,1840]);
 assert.deepEqual(s.expenses,{gold:60,food:50});
 assert.deepEqual(s.monthReport.revenue,{gold:210,food:70});
 assert.deepEqual(s.monthReport.net,{gold:180,food:-30});
 assert.deepEqual(s.monthReport.previousExpenses,{gold:57,food:57});
 G.normalizeSave(s);assert.deepEqual([s.gold,s.food],[1380,1840]);
 const bad=G.clone(s);bad.wood='abc';assert(!G.validSave(bad));
}
for(const mode of ['hunt','siege']){
 const s=G.newGame('shu'),target=mode==='hunt'?s.location:'hanzhong',b=G.startBattle(s,mode,target,1);
 for(const u of b.units.filter(u=>u.side==='enemy'))u.hp=0;
 const g=s.gold,f=s.food,grade=G.city(s,target).grade;
 G.finishBattle(s,'won');noOld(s);
 assert.equal(s.gold-g,mode==='hunt'?195:325+grade*100);
 assert.equal(s.food-f,mode==='hunt'?120:245);
}
console.log('044: resource consolidation, historical budgets, duplicate migration prevention and tactical rewards passed.');
