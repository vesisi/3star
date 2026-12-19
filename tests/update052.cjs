// 052: cross-resource development costs, manual and governor automation.
const assert=require('node:assert/strict');
global.window=global;
require('../js/sprites.js');require('../js/data.js');require('../js/game.js');
const G=Game;
const fresh=()=>G.newGame('shu');
const quiet=s=>{const old=Math.random;Math.random=()=>.99;try{G.nextTurn(s);}finally{Math.random=old;}};
{
 const c={farm:6,trade:7,wall:2,barracks:1};
 assert.deepEqual(G.upgradeCost(c,'farm'),{gold:546,food:234});
 assert.deepEqual(G.upgradeCost(c,'trade'),{gold:264,food:616});
 assert.deepEqual(G.upgradeCost(c,'wall'),{gold:228,food:152});
 assert.deepEqual(G.upgradeCost(c,'barracks'),{gold:126,food:154});
 for(const k of ['farm','trade']){
  const full=G.upgradeCost(c,k),max=G.upgradeCost(c,k,{intel:100}),above=G.upgradeCost(c,k,{intel:120});
  assert.deepEqual(max,above);for(const r of ['gold','food'])assert(Math.abs(max[r]-full[r]*.75)<=1);
  assert(G.upgradeCost({...c,[k]:c[k]+1},k).gold>full.gold);
  assert(G.upgradeCost({...c,[k]:c[k]+1},k).food>full.food);
 }
}
for(const k of ['farm','trade']){
 const s=fresh(),c=G.city(s,s.location),h=G.hero(s,'liubei'),cost=G.upgradeCost(c,k,h),level=c[k];
 // Both resources must be present; no partial spending, action or upgrade on failure.
 for(const missing of ['gold','food']){
  s.gold=cost.gold;s.food=cost.food;s[missing]--;
  const before=JSON.stringify(s);assert.throws(()=>G.upgrade(s,c.id,k,h.id),/자원이 부족/);assert.equal(JSON.stringify(s),before);
 }
 s.gold=cost.gold;s.food=cost.food;G.upgrade(s,c.id,k,h.id);
 assert.equal(c[k],level+1);assert.equal(s.gold,0);assert.equal(s.food,0);assert.deepEqual(s.expenses,cost);assert.equal(G.actionPoints(s,h),0);assert(G.validSave(s));
 quiet(s);assert.deepEqual(s.monthReport.previousExpenses,cost);
}
for(const k of ['farm','trade']){
 const s=fresh(),c=G.city(s,s.location),h=G.hero(s,c.governor);
 for(const x of ['farm','trade','wall','barracks'])c[x]=x===k?3:10;
 G.setAuto(s,c.id,'develop');const cost=G.upgradeCost(c,k,h),g=s.gold,f=s.food,net=G.monthlyBudget(s).net;
 quiet(s);assert.equal(c[k],4);assert.deepEqual(s.expenses,cost);
 assert.equal(s.gold,g+net.gold-cost.gold);assert.equal(s.food,f+net.food-cost.food);assert.equal(G.actionPoints(s,h),0);assert(G.validSave(s));
}
console.log('052: cost ratios, original wall/barracks, discount cap, two-resource affordability, actual spending, monthly finance and governor automation passed.');
